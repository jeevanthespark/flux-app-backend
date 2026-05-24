import { Order, IOrder, IShippingAddress, OrderStatus, Product, IOrderItem, Offer } from '../models';
import { NotFoundError, BadRequestError } from '../middleware';
import { logger } from '../utils/logger';
import { trackEvent } from '../config/appInsights';
import { cartService } from './cartService';
import { offerService } from './offerService';
import { Types } from 'mongoose';

export interface CreateOrderInput {
    shippingAddress: IShippingAddress;
    offerId?: string;
}

export interface OrderQuery {
    page?: number;
    limit?: number;
    status?: OrderStatus;
    userId?: string;
    startDate?: Date;
    endDate?: Date;
}

export const orderService = {
    async findById(id: string): Promise<IOrder> {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestError('Invalid order ID');
        }

        const order = await Order.findById(id);
        if (!order) {
            throw new NotFoundError('Order not found');
        }
        return order;
    },

    async findByIdForUser(id: string, userId: string): Promise<IOrder> {
        const order = await this.findById(id);

        if (order.userId.toString() !== userId) {
            throw new NotFoundError('Order not found');
        }

        return order;
    },

    async findAll(query: OrderQuery = {}): Promise<{
        orders: IOrder[];
        total: number;
        page: number;
        totalPages: number;
    }> {
        const { page = 1, limit = 20, status, userId, startDate, endDate } = query;
        const skip = (page - 1) * limit;

        const filter: Record<string, unknown> = {};
        if (status) filter.status = status;
        if (userId) filter.userId = new Types.ObjectId(userId);
        if (startDate || endDate) {
            filter.createdAt = {};
            if (startDate) (filter.createdAt as Record<string, Date>).$gte = startDate;
            if (endDate) (filter.createdAt as Record<string, Date>).$lte = endDate;
        }

        const [orders, total] = await Promise.all([
            Order.find(filter).skip(skip).limit(limit).sort({ createdAt: -1 }),
            Order.countDocuments(filter)
        ]);

        return {
            orders,
            total,
            page,
            totalPages: Math.ceil(total / limit)
        };
    },

    async findByUser(userId: string, query: Omit<OrderQuery, 'userId'> = {}): Promise<{
        orders: IOrder[];
        total: number;
        page: number;
        totalPages: number;
    }> {
        return this.findAll({ ...query, userId });
    },

    async create(userId: string, input: CreateOrderInput, isPremiumUser: boolean = false): Promise<IOrder> {
        // Get cart with products (already uses batch query)
        const cart = await cartService.getCartWithProducts(userId);

        if (cart.items.length === 0) {
            throw new BadRequestError('Cart is empty');
        }

        // Validate all items — product data is already populated from getCartWithProducts
        const orderItems: IOrderItem[] = [];
        let totalAmount = 0;

        // Batch verify stock with a single query
        const productIds = cart.items.map(item => item.productId);
        const freshProducts = await Product.find({ _id: { $in: productIds } }).lean();
        const productMap = new Map(freshProducts.map(p => [p._id.toString(), p]));

        for (const item of cart.items) {
            if (!item.product || !item.product.isActive) {
                throw new BadRequestError(`Product ${item.productId} is no longer available`);
            }

            const freshProduct = productMap.get(item.productId.toString());
            if (!freshProduct || freshProduct.stock < item.quantity) {
                throw new BadRequestError(`Insufficient stock for ${item.product.name}`);
            }

            const price = item.product.discountedPrice || item.product.price;
            orderItems.push({
                productId: item.productId,
                name: item.product.name,
                price,
                quantity: item.quantity
            });

            totalAmount += price * item.quantity;
        }

        const decrementedProducts: { productId: string; quantity: number }[] = [];
        let discountApplied = 0;
        let appliedOfferId: string | undefined = undefined;

        try {
            // Deduct stock conditionally one by one
            for (const item of orderItems) {
                const updatedProduct = await Product.findOneAndUpdate(
                    { _id: item.productId, stock: { $gte: item.quantity }, isActive: true },
                    { $inc: { stock: -item.quantity } },
                    { new: true }
                );
                if (!updatedProduct) {
                    throw new BadRequestError(`Insufficient stock or inactive product: ${item.name}`);
                }
                decrementedProducts.push({ productId: item.productId.toString(), quantity: item.quantity });
            }

            // Apply offer discount if provided
            if (input.offerId && isPremiumUser) {
                try {
                    discountApplied = await offerService.calculateDiscount(input.offerId, totalAmount);
                    appliedOfferId = input.offerId;
                } catch (error) {
                    logger.warn('Error applying offer', { offerId: input.offerId, error });
                }
            }

            const finalAmount = totalAmount - discountApplied;

            // Create order
            const order = await Order.create({
                userId: new Types.ObjectId(userId),
                items: orderItems,
                totalAmount,
                discountApplied,
                finalAmount,
                status: OrderStatus.PENDING,
                shippingAddress: input.shippingAddress
            });

            // Clear cart
            await cartService.clearCart(userId);

            // Track event
            trackEvent('OrderCreated', {
                orderId: order._id.toString(),
                userId,
                totalAmount: totalAmount.toString(),
                itemCount: orderItems.length.toString()
            });

            logger.info('Order created', { orderId: order._id, userId, finalAmount });
            return order;
        } catch (error) {
            // Roll back decremented stock
            if (decrementedProducts.length > 0) {
                await Promise.all(
                    decrementedProducts.map(p =>
                        Product.findByIdAndUpdate(p.productId, { $inc: { stock: p.quantity } })
                    )
                );
            }
            // Roll back coupon usage increment
            if (appliedOfferId) {
                await Offer.updateOne(
                    { _id: appliedOfferId },
                    { $inc: { usageCount: -1 } }
                );
            }
            throw error;
        }
    },

    async updateStatus(id: string, status: OrderStatus): Promise<IOrder> {
        const order = await this.findById(id);

        if (!Object.values(OrderStatus).includes(status)) {
            throw new BadRequestError('Invalid order status');
        }

        // Validate status transitions
        const validTransitions: Record<OrderStatus, OrderStatus[]> = {
            [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
            [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
            [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
            [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
            [OrderStatus.DELIVERED]: [],
            [OrderStatus.CANCELLED]: []
        };

        if (!validTransitions[order.status].includes(status)) {
            throw new BadRequestError(`Cannot transition from ${order.status} to ${status}`);
        }

        // If cancelling, restore stock
        if (status === OrderStatus.CANCELLED) {
            for (const item of order.items) {
                await Product.findByIdAndUpdate(item.productId, {
                    $inc: { stock: item.quantity }
                });
            }
        }

        order.status = status;
        await order.save();

        trackEvent('OrderStatusUpdated', {
            orderId: id,
            newStatus: status
        });

        logger.info('Order status updated', { orderId: id, status });
        return order;
    },

    async getOrderStats(): Promise<{
        totalOrders: number;
        pendingOrders: number;
        totalRevenue: number;
        averageOrderValue: number;
    }> {
        const [totalOrders, pendingOrders, revenueAgg] = await Promise.all([
            Order.countDocuments(),
            Order.countDocuments({ status: OrderStatus.PENDING }),
            Order.aggregate([
                { $match: { status: { $ne: OrderStatus.CANCELLED } } },
                { $group: { _id: null, total: { $sum: '$finalAmount' }, count: { $sum: 1 } } }
            ])
        ]);

        const revenue = revenueAgg[0] || { total: 0, count: 0 };

        return {
            totalOrders,
            pendingOrders,
            totalRevenue: revenue.total,
            averageOrderValue: revenue.count > 0 ? revenue.total / revenue.count : 0
        };
    }
};
