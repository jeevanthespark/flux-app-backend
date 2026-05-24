import { cartService } from '../../src/services/cartService';
import { Product, User, Cart } from '../../src/models';
import mongoose from 'mongoose';

describe('CartService', () => {
    let userId: string;
    let productId: string;

    beforeEach(async () => {
        // Create test user
        const user = await User.create({
            azureId: 'cart-test-user',
            email: 'cart@test.com',
            displayName: 'Cart Test User'
        });
        userId = user._id.toString();

        // Create test product
        const product = await Product.create({
            name: 'Test Product',
            description: 'For cart tests',
            price: 100,
            category: 'Test',
            imageUrl: 'https://example.com/test.jpg',
            stock: 50
        });
        productId = product._id.toString();
    });

    describe('getCart', () => {
        it('should create empty cart if not exists', async () => {
            const cart = await cartService.getCart(userId);

            expect(cart).toBeDefined();
            expect(cart.items).toHaveLength(0);
        });

        it('should return existing cart', async () => {
            await Cart.create({
                userId: new mongoose.Types.ObjectId(userId),
                items: [{ productId: new mongoose.Types.ObjectId(productId), quantity: 2, addedAt: new Date() }]
            });

            const cart = await cartService.getCart(userId);

            expect(cart.items).toHaveLength(1);
        });
    });

    describe('addItem', () => {
        it('should add new item to cart', async () => {
            const cart = await cartService.addItem(userId, { productId, quantity: 2 });

            expect(cart.items).toHaveLength(1);
            expect(cart.items[0].quantity).toBe(2);
        });

        it('should increment quantity for existing item', async () => {
            await cartService.addItem(userId, { productId, quantity: 2 });
            const cart = await cartService.addItem(userId, { productId, quantity: 3 });

            expect(cart.items).toHaveLength(1);
            expect(cart.items[0].quantity).toBe(5);
        });

        it('should throw error for non-existent product', async () => {
            const fakeProductId = new mongoose.Types.ObjectId().toString();

            await expect(
                cartService.addItem(userId, { productId: fakeProductId, quantity: 1 })
            ).rejects.toThrow('Product not found');
        });

        it('should throw error for insufficient stock', async () => {
            await expect(
                cartService.addItem(userId, { productId, quantity: 100 })
            ).rejects.toThrow('Insufficient stock');
        });

        it('should throw error for inactive product', async () => {
            const inactiveProduct = await Product.create({
                name: 'Inactive',
                description: 'Not available',
                price: 50,
                category: 'Test',
                imageUrl: 'https://example.com/inactive.jpg',
                stock: 10,
                isActive: false
            });

            await expect(
                cartService.addItem(userId, { productId: inactiveProduct._id.toString(), quantity: 1 })
            ).rejects.toThrow('Product is not available');
        });
    });

    describe('updateItemQuantity', () => {
        beforeEach(async () => {
            await cartService.addItem(userId, { productId, quantity: 5 });
        });

        it('should update item quantity', async () => {
            const cart = await cartService.updateItemQuantity(userId, productId, 3);

            expect(cart.items[0].quantity).toBe(3);
        });

        it('should remove item when quantity is 0', async () => {
            const cart = await cartService.updateItemQuantity(userId, productId, 0);

            expect(cart.items).toHaveLength(0);
        });

        it('should throw error for item not in cart', async () => {
            const otherProductId = new mongoose.Types.ObjectId().toString();

            await expect(
                cartService.updateItemQuantity(userId, otherProductId, 1)
            ).rejects.toThrow('Item not in cart');
        });
    });

    describe('removeItem', () => {
        it('should remove item from cart', async () => {
            await cartService.addItem(userId, { productId, quantity: 2 });
            const cart = await cartService.removeItem(userId, productId);

            expect(cart.items).toHaveLength(0);
        });
    });

    describe('clearCart', () => {
        it('should remove all items from cart', async () => {
            const product2 = await Product.create({
                name: 'Product 2',
                description: 'Second product',
                price: 50,
                category: 'Test',
                imageUrl: 'https://example.com/2.jpg',
                stock: 20
            });

            await cartService.addItem(userId, { productId, quantity: 2 });
            await cartService.addItem(userId, { productId: product2._id.toString(), quantity: 1 });

            const cart = await cartService.clearCart(userId);

            expect(cart.items).toHaveLength(0);
        });
    });

    describe('getCartWithProducts', () => {
        it('should return cart with product details and subtotal', async () => {
            await cartService.addItem(userId, { productId, quantity: 3 });

            const cart = await cartService.getCartWithProducts(userId);

            expect(cart.items[0].product).toBeDefined();
            expect(cart.items[0].product?.name).toBe('Test Product');
            expect(cart.subtotal).toBe(300); // 100 * 3
        });
    });

    describe('getItemCount', () => {
        it('should return total item count', async () => {
            const product2 = await Product.create({
                name: 'Product 2',
                description: 'Second',
                price: 50,
                category: 'Test',
                imageUrl: 'https://example.com/2.jpg',
                stock: 20
            });

            await cartService.addItem(userId, { productId, quantity: 2 });
            await cartService.addItem(userId, { productId: product2._id.toString(), quantity: 3 });

            const count = await cartService.getItemCount(userId);

            expect(count).toBe(5);
        });
    });
});
