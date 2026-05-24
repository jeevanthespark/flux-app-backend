import { productService } from '../../src/services/productService';
import { Product } from '../../src/models';

describe('ProductService', () => {
    describe('create', () => {
        it('should create a new product', async () => {
            const input = {
                name: 'Test Product',
                description: 'Test description',
                price: 99.99,
                category: 'Electronics',
                imageUrl: 'https://example.com/image.jpg',
                stock: 100
            };

            const product = await productService.create(input);

            expect(product).toBeDefined();
            expect(product.name).toBe(input.name);
            expect(product.price).toBe(input.price);
            expect(product.stock).toBe(input.stock);
            expect(product.isActive).toBe(true);
        });

        it('should throw error for negative price', async () => {
            const input = {
                name: 'Negative Price',
                description: 'Invalid',
                price: -10,
                category: 'Test',
                imageUrl: 'https://example.com/image.jpg',
                stock: 10
            };

            await expect(productService.create(input)).rejects.toThrow('Price cannot be negative');
        });

        it('should throw error for negative stock', async () => {
            const input = {
                name: 'Negative Stock',
                description: 'Invalid',
                price: 10,
                category: 'Test',
                imageUrl: 'https://example.com/image.jpg',
                stock: -5
            };

            await expect(productService.create(input)).rejects.toThrow('Stock cannot be negative');
        });
    });

    describe('findById', () => {
        it('should find product by ID', async () => {
            const created = await productService.create({
                name: 'Find Product',
                description: 'To find',
                price: 50,
                category: 'Test',
                imageUrl: 'https://example.com/image.jpg',
                stock: 10
            });

            const found = await productService.findById(created._id.toString());

            expect(found._id.toString()).toBe(created._id.toString());
        });

        it('should throw error for non-existent product', async () => {
            const fakeId = '507f1f77bcf86cd799439011';
            await expect(productService.findById(fakeId)).rejects.toThrow('Product not found');
        });
    });

    describe('findAll', () => {
        beforeEach(async () => {
            await Product.create([
                { name: 'Phone', description: 'Smartphone', price: 999, category: 'Electronics', imageUrl: 'https://example.com/1.jpg', stock: 50 },
                { name: 'Laptop', description: 'Gaming laptop', price: 1499, category: 'Electronics', imageUrl: 'https://example.com/2.jpg', stock: 30 },
                { name: 'Shirt', description: 'Cotton shirt', price: 29, category: 'Clothing', imageUrl: 'https://example.com/3.jpg', stock: 100 },
                { name: 'Inactive', description: 'Not visible', price: 10, category: 'Test', imageUrl: 'https://example.com/4.jpg', stock: 0, isActive: false }
            ]);
        });

        it('should return active products with pagination', async () => {
            const result = await productService.findAll({ page: 1, limit: 2 });

            expect(result.products).toHaveLength(2);
            expect(result.total).toBe(3); // Inactive not counted
            expect(result.products.every(p => p.isActive)).toBe(true);
        });

        it('should filter by category', async () => {
            const result = await productService.findAll({ category: 'Electronics' });

            expect(result.products).toHaveLength(2);
            expect(result.products.every(p => p.category === 'Electronics')).toBe(true);
        });

        it('should filter by price range', async () => {
            const result = await productService.findAll({ minPrice: 100, maxPrice: 1000 });

            expect(result.products).toHaveLength(1);
            expect(result.products[0].name).toBe('Phone');
        });

        it('should sort by price ascending', async () => {
            const result = await productService.findAll({ sortBy: 'price', sortOrder: 'asc' });

            expect(result.products[0].name).toBe('Shirt');
        });
    });

    describe('update', () => {
        it('should update product fields', async () => {
            const product = await productService.create({
                name: 'Original',
                description: 'Original desc',
                price: 100,
                category: 'Test',
                imageUrl: 'https://example.com/image.jpg',
                stock: 10
            });

            const updated = await productService.update(product._id.toString(), {
                name: 'Updated',
                price: 150
            });

            expect(updated.name).toBe('Updated');
            expect(updated.price).toBe(150);
            expect(updated.description).toBe('Original desc'); // Unchanged
        });

        it('should deactivate product', async () => {
            const product = await productService.create({
                name: 'To Deactivate',
                description: 'Desc',
                price: 100,
                category: 'Test',
                imageUrl: 'https://example.com/image.jpg',
                stock: 10
            });

            const updated = await productService.update(product._id.toString(), { isActive: false });

            expect(updated.isActive).toBe(false);
        });
    });

    describe('updateStock', () => {
        it('should add to stock', async () => {
            const product = await productService.create({
                name: 'Stock Test',
                description: 'Desc',
                price: 100,
                category: 'Test',
                imageUrl: 'https://example.com/image.jpg',
                stock: 10
            });

            const updated = await productService.updateStock(product._id.toString(), 5);

            expect(updated.stock).toBe(15);
        });

        it('should subtract from stock', async () => {
            const product = await productService.create({
                name: 'Stock Subtract',
                description: 'Desc',
                price: 100,
                category: 'Test',
                imageUrl: 'https://example.com/image.jpg',
                stock: 10
            });

            const updated = await productService.updateStock(product._id.toString(), -3);

            expect(updated.stock).toBe(7);
        });

        it('should throw error for insufficient stock', async () => {
            const product = await productService.create({
                name: 'Insufficient',
                description: 'Desc',
                price: 100,
                category: 'Test',
                imageUrl: 'https://example.com/image.jpg',
                stock: 5
            });

            await expect(
                productService.updateStock(product._id.toString(), -10)
            ).rejects.toThrow('Insufficient stock');
        });
    });

    describe('getCategories', () => {
        it('should return unique categories', async () => {
            await Product.create([
                { name: 'P1', description: 'D1', price: 10, category: 'A', imageUrl: 'https://example.com/1.jpg', stock: 1 },
                { name: 'P2', description: 'D2', price: 20, category: 'B', imageUrl: 'https://example.com/2.jpg', stock: 2 },
                { name: 'P3', description: 'D3', price: 30, category: 'A', imageUrl: 'https://example.com/3.jpg', stock: 3 }
            ]);

            const categories = await productService.getCategories();

            expect(categories).toHaveLength(2);
            expect(categories).toContain('A');
            expect(categories).toContain('B');
        });
    });
});
