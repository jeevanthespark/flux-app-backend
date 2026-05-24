import { orderService } from '../../src/services/orderService';
import { Order, OrderStatus, User, Product, Cart, Offer } from '../../src/models';
import mongoose from 'mongoose';

describe('OrderService', () => {
    let userId: string;
    let otherUserId: string;
    let productId: string;
    let offerId: string;

    beforeEach(async () => {
        const user = await User.create({ azureId: 'order-test', email: 'order@test.com', displayName: 'Order Test' });
        userId = user._id.toString();

        const otherUser = await User.create({ azureId: 'other-test', email: 'other@test.com', displayName: 'Other Test' });
        otherUserId = otherUser._id.toString();

        const product = await Product.create({
            name: 'Order Product', description: 'Test', price: 100, category: 'Test',
            imageUrl: 'https://example.com/test.jpg', stock: 50
        });
        productId = product._id.toString();

        const offer = await Offer.create({
            name: 'Order Discount',
            description: 'Test description',
            code: 'TENOFF',
            discountType: 'percentage',
            discountValue: 10,
            startDate: new Date(),
            endDate: new Date(Date.now() + 86400000),
            isActive: true
        });
        offerId = offer._id.toString();

        await Cart.create({
            userId: user._id,
            items: [{ productId: product._id, quantity: 2, addedAt: new Date() }]
        });
    });

    describe('findById', () => {
        it('should return order if found', async () => {
            const order = await orderService.create(userId, {
                shippingAddress: { street: '123 Main', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            });
            const found = await orderService.findById(order._id.toString());
            expect(found).toBeDefined();
            expect(found._id.toString()).toBe(order._id.toString());
        });

        it('should throw BadRequestError for invalid ID', async () => {
            await expect(orderService.findById('invalid-id')).rejects.toThrow('Invalid order ID');
        });

        it('should throw NotFoundError for non-existent order', async () => {
            const randomId = new mongoose.Types.ObjectId().toString();
            await expect(orderService.findById(randomId)).rejects.toThrow('Order not found');
        });
    });

    describe('findByIdForUser', () => {
        it('should return order if it belongs to user', async () => {
            const order = await orderService.create(userId, {
                shippingAddress: { street: '123 Main', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            });
            const found = await orderService.findByIdForUser(order._id.toString(), userId);
            expect(found._id.toString()).toBe(order._id.toString());
        });

        it('should throw NotFoundError if order belongs to different user', async () => {
            const order = await orderService.create(userId, {
                shippingAddress: { street: '123 Main', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            });
            await expect(orderService.findByIdForUser(order._id.toString(), otherUserId)).rejects.toThrow('Order not found');
        });
    });

    describe('findAll', () => {
        it('should return paginated orders with filters', async () => {
            await orderService.create(userId, {
                shippingAddress: { street: '123 Main', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            });
            const result = await orderService.findAll({ userId, status: OrderStatus.PENDING });
            expect(result.orders.length).toBe(1);
            expect(result.total).toBe(1);
        });

        it('should filter by date ranges', async () => {
            await orderService.create(userId, {
                shippingAddress: { street: '123 Main', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            });
            const startDate = new Date(Date.now() - 3600000);
            const endDate = new Date(Date.now() + 3600000);
            const result = await orderService.findAll({ startDate, endDate });
            expect(result.orders.length).toBe(1);
        });
    });

    describe('create', () => {
        it('should create order from cart', async () => {
            const order = await orderService.create(userId, {
                shippingAddress: { street: '123 Main', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            });
            expect(order).toBeDefined();
            expect(order.items).toHaveLength(1);
            expect(order.status).toBe(OrderStatus.PENDING);

            // Verify stock was deducted
            const p = await Product.findById(productId);
            expect(p!.stock).toBe(48);
        });

        it('should apply discount if premium user', async () => {
            const order = await orderService.create(userId, {
                shippingAddress: { street: '123 Main', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' },
                offerId
            }, true);
            expect(order.discountApplied).toBe(20); // 10% of 200
            expect(order.finalAmount).toBe(180);
        });

        it('should throw error for empty cart', async () => {
            await Cart.findOneAndUpdate({ userId: new mongoose.Types.ObjectId(userId) }, { items: [] });
            await expect(orderService.create(userId, {
                shippingAddress: { street: '123', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            })).rejects.toThrow('Cart is empty');
        });

        it('should throw error if product is inactive', async () => {
            await Product.findByIdAndUpdate(productId, { isActive: false });
            await expect(orderService.create(userId, {
                shippingAddress: { street: '123', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            })).rejects.toThrow('no longer available');
        });

        it('should rollback stock deductions if database write fails', async () => {
            // Force save failure by making cart have invalid quantities or similar, or mock order creation to fail
            // We pass invalid empty shipping address fields
            await expect(orderService.create(userId, {
                shippingAddress: { street: '', city: '', state: '', zipCode: '', country: '' }
            })).rejects.toThrow();

            // Verify stock was rolled back to original 50
            const p = await Product.findById(productId);
            expect(p!.stock).toBe(50);
        });
    });

    describe('updateStatus', () => {
        it('should update order status and restore stock if cancelled', async () => {
            const order = await orderService.create(userId, {
                shippingAddress: { street: '123', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            });
            const updated = await orderService.updateStatus(order._id.toString(), OrderStatus.CANCELLED);
            expect(updated.status).toBe(OrderStatus.CANCELLED);

            // Verify stock was restored
            const p = await Product.findById(productId);
            expect(p!.stock).toBe(50);
        });

        it('should throw error for invalid transition', async () => {
            const order = await orderService.create(userId, {
                shippingAddress: { street: '123', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            });
            await expect(orderService.updateStatus(order._id.toString(), OrderStatus.DELIVERED)).rejects.toThrow();
        });
    });

    describe('getOrderStats', () => {
        it('should compute aggregate stats correctly', async () => {
            await orderService.create(userId, {
                shippingAddress: { street: '123', city: 'NYC', state: 'NY', zipCode: '10001', country: 'USA' }
            });
            const stats = await orderService.getOrderStats();
            expect(stats.totalOrders).toBe(1);
            expect(stats.totalRevenue).toBe(200);
        });
    });
});
