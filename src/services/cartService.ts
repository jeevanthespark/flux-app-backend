import { Cart, ICart, Product } from '../models';
import { NotFoundError, BadRequestError } from '../middleware';
import { logger } from '../utils/logger';
import { Types } from 'mongoose';

export interface CartItemInput {
    productId: string;
    quantity: number;
}

export interface PopulatedCartItem {
    productId: Types.ObjectId;
    quantity: number;
    addedAt: Date;
    product?: {
        _id: Types.ObjectId;
        name: string;
        price: number;
        discountedPrice?: number;
        imageUrl: string;
        stock: number;
        isActive: boolean;
    };
}

export interface CartWithProducts extends Omit<ICart, 'items'> {
    items: PopulatedCartItem[];
    subtotal: number;
}

export const cartService = {
    async getCart(userId: string): Promise<ICart> {
        let cart = await Cart.findOne({ userId: new Types.ObjectId(userId) });

        if (!cart) {
            cart = await Cart.create({ userId: new Types.ObjectId(userId), items: [] });
        }

        return cart;
    },

    async getCartWithProducts(userId: string): Promise<CartWithProducts> {
        const cart = await this.getCart(userId);

        if (cart.items.length === 0) {
            return { ...cart.toObject(), items: [], subtotal: 0 };
        }

        // Batch fetch all products in one query instead of N+1
        const productIds = cart.items.map(item => item.productId);
        const products = await Product.find({ _id: { $in: productIds } }).lean();
        const productMap = new Map(products.map(p => [p._id.toString(), p]));

        const populatedItems: PopulatedCartItem[] = cart.items.map((item) => {
            const product = productMap.get(item.productId.toString());
            return {
                productId: item.productId,
                quantity: item.quantity,
                addedAt: item.addedAt,
                product: product ? {
                    _id: product._id as Types.ObjectId,
                    name: product.name,
                    price: product.price,
                    discountedPrice: product.discountedPrice,
                    imageUrl: product.imageUrl,
                    stock: product.stock,
                    isActive: product.isActive
                } : undefined
            };
        });

        // Calculate subtotal
        const subtotal = populatedItems.reduce((total, item) => {
            if (!item.product || !item.product.isActive) return total;
            const price = item.product.discountedPrice || item.product.price;
            return total + (price * item.quantity);
        }, 0);

        return {
            ...cart.toObject(),
            items: populatedItems,
            subtotal
        };
    },

    async addItem(userId: string, input: CartItemInput): Promise<CartWithProducts> {
        if (!Types.ObjectId.isValid(input.productId)) {
            throw new BadRequestError('Invalid product ID');
        }

        if (input.quantity < 1) {
            throw new BadRequestError('Quantity must be at least 1');
        }

        // Verify product exists and is active
        const product = await Product.findById(input.productId).lean();
        if (!product) {
            throw new NotFoundError('Product not found');
        }
        if (!product.isActive) {
            throw new BadRequestError('Product is not available');
        }
        if (product.stock < input.quantity) {
            throw new BadRequestError('Insufficient stock');
        }

        const cart = await this.getCart(userId);

        // Check if item already in cart
        const existingItemIndex = cart.items.findIndex(
            item => item.productId.toString() === input.productId
        );

        if (existingItemIndex > -1) {
            const newQuantity = cart.items[existingItemIndex].quantity + input.quantity;
            if (newQuantity > product.stock) {
                throw new BadRequestError('Insufficient stock');
            }
            cart.items[existingItemIndex].quantity = newQuantity;
        } else {
            cart.items.push({
                productId: new Types.ObjectId(input.productId),
                quantity: input.quantity,
                addedAt: new Date()
            });
        }

        await cart.save();
        logger.info('Item added to cart', { userId, productId: input.productId, quantity: input.quantity });

        // Return populated cart directly — we already have the product data
        return this.buildCartResponse(cart, product);
    },

    async updateItemQuantity(userId: string, productId: string, quantity: number): Promise<CartWithProducts> {
        if (!Types.ObjectId.isValid(productId)) {
            throw new BadRequestError('Invalid product ID');
        }

        if (quantity < 0) {
            throw new BadRequestError('Quantity cannot be negative');
        }

        const cart = await this.getCart(userId);

        const itemIndex = cart.items.findIndex(
            item => item.productId.toString() === productId
        );

        if (itemIndex === -1) {
            throw new NotFoundError('Item not in cart');
        }

        if (quantity === 0) {
            cart.items.splice(itemIndex, 1);
        } else {
            const product = await Product.findById(productId).lean();
            if (!product || product.stock < quantity) {
                throw new BadRequestError('Insufficient stock');
            }
            cart.items[itemIndex].quantity = quantity;
        }

        await cart.save();
        logger.info('Cart item updated', { userId, productId, quantity });

        // Return fully populated cart
        return this.getCartWithProducts(userId);
    },

    async removeItem(userId: string, productId: string): Promise<CartWithProducts> {
        return this.updateItemQuantity(userId, productId, 0);
    },

    async clearCart(userId: string): Promise<ICart> {
        const cart = await this.getCart(userId);
        cart.items = [];
        await cart.save();
        logger.info('Cart cleared', { userId });
        return cart;
    },

    async getItemCount(userId: string): Promise<number> {
        const cart = await this.getCart(userId);
        return cart.items.reduce((count, item) => count + item.quantity, 0);
    },

    // Helper: build a cart response when we already have some product data
    async buildCartResponse(cart: ICart, knownProduct?: Record<string, unknown>): Promise<CartWithProducts> {
        if (cart.items.length === 0) {
            return { ...cart.toObject(), items: [], subtotal: 0 };
        }

        const productIds = cart.items.map(item => item.productId);
        const products = await Product.find({ _id: { $in: productIds } }).lean();
        const productMap = new Map(products.map(p => [p._id.toString(), p]));

        const populatedItems: PopulatedCartItem[] = cart.items.map((item) => {
            const product = productMap.get(item.productId.toString());
            return {
                productId: item.productId,
                quantity: item.quantity,
                addedAt: item.addedAt,
                product: product ? {
                    _id: product._id as Types.ObjectId,
                    name: product.name,
                    price: product.price,
                    discountedPrice: product.discountedPrice,
                    imageUrl: product.imageUrl,
                    stock: product.stock,
                    isActive: product.isActive
                } : undefined
            };
        });

        const subtotal = populatedItems.reduce((total, item) => {
            if (!item.product || !item.product.isActive) return total;
            const price = item.product.discountedPrice || item.product.price;
            return total + (price * item.quantity);
        }, 0);

        return { ...cart.toObject(), items: populatedItems, subtotal };
    }
};
