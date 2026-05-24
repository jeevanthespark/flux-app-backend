import request from 'supertest';
import createApp from '../../src/app';
import { User, Product, UserRole } from '../../src/models';
import { Application } from 'express';

describe('Products API', () => {
    let app: Application;

    beforeAll(() => { app = createApp(); });

    beforeEach(async () => {
        await Product.create([
            { name: 'Phone', description: 'Smartphone', price: 999, category: 'Electronics', imageUrl: 'http://x.com/1.jpg', stock: 50 },
            { name: 'Laptop', description: 'Gaming laptop', price: 1499, category: 'Electronics', imageUrl: 'http://x.com/2.jpg', stock: 30 },
        ]);
    });

    describe('GET /api/products', () => {
        it('should return products', async () => {
            const res = await request(app).get('/api/products');
            expect(res.status).toBe(200);
            expect(res.body.products).toHaveLength(2);
        });

        it('should filter by category', async () => {
            const res = await request(app).get('/api/products?category=Electronics');
            expect(res.status).toBe(200);
            expect(res.body.products.every((p: { category: string }) => p.category === 'Electronics')).toBe(true);
        });

        it('should sort by price', async () => {
            const res = await request(app).get('/api/products?sortBy=price&sortOrder=asc');
            expect(res.status).toBe(200);
            expect(res.body.products[0].name).toBe('Phone');
        });
    });

    describe('GET /api/products/:id', () => {
        it('should return product by id', async () => {
            const product = await Product.findOne({ name: 'Phone' });
            const res = await request(app).get(`/api/products/${product!._id}`);
            expect(res.status).toBe(200);
            expect(res.body.product.name).toBe('Phone');
        });

        it('should return 404 for invalid id', async () => {
            const res = await request(app).get('/api/products/507f1f77bcf86cd799439011');
            expect(res.status).toBe(404);
        });
    });

    describe('GET /api/products/categories', () => {
        it('should return categories', async () => {
            const res = await request(app).get('/api/products/categories');
            expect(res.status).toBe(200);
            expect(res.body.categories).toContain('Electronics');
        });
    });
});
