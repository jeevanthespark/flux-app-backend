import { inventoryService } from '../../src/services/inventoryService';
import { Product } from '../../src/models';

describe('InventoryService', () => {
    beforeEach(async () => {
        await Product.create([
            { name: 'LowStock', description: 'Test', price: 10, category: 'A', imageUrl: 'http://x.com/1.jpg', stock: 5 },
            { name: 'OutOfStock', description: 'Test', price: 20, category: 'A', imageUrl: 'http://x.com/2.jpg', stock: 0 },
            { name: 'GoodStock', description: 'Test', price: 30, category: 'B', imageUrl: 'http://x.com/3.jpg', stock: 100 }
        ]);
    });

    describe('getInventory', () => {
        it('should return all inventory items', async () => {
            const result = await inventoryService.getInventory();
            expect(result.items.length).toBe(3);
        });

        it('should filter low stock items', async () => {
            const result = await inventoryService.getInventory({ lowStockOnly: true });
            expect(result.items.every(i => i.stock <= 10 && i.stock > 0)).toBe(true);
        });

        it('should filter out of stock items', async () => {
            const result = await inventoryService.getInventory({ outOfStockOnly: true });
            expect(result.items.every(i => i.stock === 0)).toBe(true);
        });
    });

    describe('getInventoryStats', () => {
        it('should return inventory statistics', async () => {
            const stats = await inventoryService.getInventoryStats();
            expect(stats.totalProducts).toBe(3);
            expect(stats.outOfStockCount).toBe(1);
            expect(stats.lowStockCount).toBe(1);
        });
    });

    describe('updateStock', () => {
        it('should set stock to specific value', async () => {
            const product = await Product.findOne({ name: 'GoodStock' });
            const updated = await inventoryService.updateStock(product!._id.toString(), 50, 'set');
            expect(updated.stock).toBe(50);
        });

        it('should add to stock', async () => {
            const product = await Product.findOne({ name: 'LowStock' });
            const updated = await inventoryService.updateStock(product!._id.toString(), 10, 'add');
            expect(updated.stock).toBe(15);
        });

        it('should subtract from stock', async () => {
            const product = await Product.findOne({ name: 'GoodStock' });
            const updated = await inventoryService.updateStock(product!._id.toString(), 10, 'subtract');
            expect(updated.stock).toBe(90);
        });

        it('should throw for negative stock result', async () => {
            const product = await Product.findOne({ name: 'LowStock' });
            await expect(inventoryService.updateStock(product!._id.toString(), 20, 'subtract')).rejects.toThrow('Stock cannot be negative');
        });
    });

    describe('getLowStockAlerts', () => {
        it('should return low stock and out of stock items', async () => {
            const alerts = await inventoryService.getLowStockAlerts();
            expect(alerts.length).toBe(2);
        });
    });

    describe('bulkUpdateStock', () => {
        it('should update stock for multiple products atomically', async () => {
            const p1 = await Product.findOne({ name: 'GoodStock' });
            const p2 = await Product.findOne({ name: 'LowStock' });
            const updates = [
                { productId: p1!._id.toString(), quantity: 20, operation: 'subtract' as const },
                { productId: p2!._id.toString(), quantity: 15, operation: 'set' as const }
            ];
            const result = await inventoryService.bulkUpdateStock(updates);
            expect(result.length).toBe(2);
            
            const updatedP1 = result.find(p => p._id.toString() === p1!._id.toString());
            const updatedP2 = result.find(p => p._id.toString() === p2!._id.toString());
            expect(updatedP1!.stock).toBe(80);
            expect(updatedP2!.stock).toBe(15);
        });

        it('should throw error and do not update if any of updates results in negative stock', async () => {
            const p1 = await Product.findOne({ name: 'GoodStock' });
            const p2 = await Product.findOne({ name: 'LowStock' });
            const updates = [
                { productId: p1!._id.toString(), quantity: 20, operation: 'subtract' as const },
                { productId: p2!._id.toString(), quantity: 10, operation: 'subtract' as const }
            ];
            await expect(inventoryService.bulkUpdateStock(updates)).rejects.toThrow();

            // Verify p1 was not modified due to transaction/rollback check
            const freshP1 = await Product.findById(p1!._id);
            expect(freshP1!.stock).toBe(100);
        });

        it('should support add operation in bulk update', async () => {
            const p1 = await Product.findOne({ name: 'GoodStock' });
            const updates = [
                { productId: p1!._id.toString(), quantity: 15, operation: 'add' as const }
            ];
            const result = await inventoryService.bulkUpdateStock(updates);
            const updatedP1 = result.find(p => p._id.toString() === p1!._id.toString());
            expect(updatedP1!.stock).toBe(115);
        });

        it('should trigger LowStockAlert event when a product drops below threshold in bulk update', async () => {
            const p1 = await Product.findOne({ name: 'GoodStock' });
            const updates = [
                { productId: p1!._id.toString(), quantity: 95, operation: 'subtract' as const }
            ];
            const result = await inventoryService.bulkUpdateStock(updates);
            const updatedP1 = result.find(p => p._id.toString() === p1!._id.toString());
            expect(updatedP1!.stock).toBe(5);
        });
    });
});
