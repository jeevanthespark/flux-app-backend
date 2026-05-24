import { Product, IProduct } from '../models';
import { NotFoundError, BadRequestError } from '../middleware';
import { logger } from '../utils/logger';
import { trackEvent } from '../config/appInsights';
import { Types } from 'mongoose';

export interface InventoryItem {
    productId: Types.ObjectId;
    name: string;
    category: string;
    stock: number;
    price: number;
    isLowStock: boolean;
    isOutOfStock: boolean;
}

export interface InventoryStats {
    totalProducts: number;
    totalStock: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalInventoryValue: number;
}

const LOW_STOCK_THRESHOLD = 10;

export const inventoryService = {
    async getInventory(options: {
        page?: number;
        limit?: number;
        category?: string;
        lowStockOnly?: boolean;
        outOfStockOnly?: boolean;
    } = {}): Promise<{
        items: InventoryItem[];
        total: number;
        page: number;
        totalPages: number;
    }> {
        const { page = 1, limit = 50, category, lowStockOnly, outOfStockOnly } = options;
        const skip = (page - 1) * limit;

        const filter: Record<string, unknown> = { isActive: true };
        if (category) filter.category = category;
        if (lowStockOnly) filter.stock = { $lte: LOW_STOCK_THRESHOLD, $gt: 0 };
        if (outOfStockOnly) filter.stock = 0;

        const [products, total] = await Promise.all([
            Product.find(filter)
                .select('name category stock price')
                .skip(skip)
                .limit(limit)
                .sort({ stock: 1 }),
            Product.countDocuments(filter)
        ]);

        const items: InventoryItem[] = products.map(product => ({
            productId: product._id as Types.ObjectId,
            name: product.name,
            category: product.category,
            stock: product.stock,
            price: product.price,
            isLowStock: product.stock <= LOW_STOCK_THRESHOLD && product.stock > 0,
            isOutOfStock: product.stock === 0
        }));

        return {
            items,
            total,
            page,
            totalPages: Math.ceil(total / limit)
        };
    },

    async getInventoryStats(): Promise<InventoryStats> {
        const stats = await Product.aggregate([
            { $match: { isActive: true } },
            {
                $group: {
                    _id: null,
                    totalProducts: { $sum: 1 },
                    totalStock: { $sum: '$stock' },
                    lowStockCount: {
                        $sum: {
                            $cond: [
                                { $and: [{ $lte: ['$stock', LOW_STOCK_THRESHOLD] }, { $gt: ['$stock', 0] }] },
                                1,
                                0
                            ]
                        }
                    },
                    outOfStockCount: {
                        $sum: { $cond: [{ $eq: ['$stock', 0] }, 1, 0] }
                    },
                    totalInventoryValue: { $sum: { $multiply: ['$stock', '$price'] } }
                }
            }
        ]);

        return stats[0] || {
            totalProducts: 0,
            totalStock: 0,
            lowStockCount: 0,
            outOfStockCount: 0,
            totalInventoryValue: 0
        };
    },

    async updateStock(productId: string, quantity: number, operation: 'set' | 'add' | 'subtract' = 'set'): Promise<IProduct> {
        if (!Types.ObjectId.isValid(productId)) {
            throw new BadRequestError('Invalid product ID');
        }

        const product = await Product.findById(productId);
        if (!product) {
            throw new NotFoundError('Product not found');
        }

        let newStock: number;

        switch (operation) {
            case 'set':
                newStock = quantity;
                break;
            case 'add':
                newStock = product.stock + quantity;
                break;
            case 'subtract':
                newStock = product.stock - quantity;
                break;
        }

        if (newStock < 0) {
            throw new BadRequestError('Stock cannot be negative');
        }

        const previousStock = product.stock;
        product.stock = newStock;
        await product.save();

        // Track low stock alert
        if (previousStock > LOW_STOCK_THRESHOLD && newStock <= LOW_STOCK_THRESHOLD) {
            trackEvent('LowStockAlert', {
                productId: product._id.toString(),
                productName: product.name,
                currentStock: newStock.toString()
            });

            logger.warn('Low stock alert', { productId, productName: product.name, stock: newStock });
        }

        logger.info('Stock updated', { productId, previousStock, newStock, operation });
        return product;
    },

    async bulkUpdateStock(updates: Array<{ productId: string; quantity: number; operation?: 'set' | 'add' | 'subtract' }>): Promise<IProduct[]> {
        if (!updates || updates.length === 0) {
            return [];
        }

        // Validate IDs first to avoid partial operations
        for (const update of updates) {
            if (!Types.ObjectId.isValid(update.productId)) {
                throw new BadRequestError(`Invalid product ID: ${update.productId}`);
            }
        }

        // Fetch the current products to validate stock limits
        const productIds = updates.map(u => new Types.ObjectId(u.productId));
        const currentProducts = await Product.find({ _id: { $in: productIds } });
        const productMap = new Map(currentProducts.map(p => [p._id.toString(), p]));

        const bulkOps = [];
        for (const update of updates) {
            const product = productMap.get(update.productId);
            if (!product) {
                throw new NotFoundError(`Product not found: ${update.productId}`);
            }

            let newStock = product.stock;
            const op = update.operation || 'set';
            if (op === 'set') {
                newStock = update.quantity;
            } else if (op === 'add') {
                newStock = product.stock + update.quantity;
            } else if (op === 'subtract') {
                newStock = product.stock - update.quantity;
            }

            if (newStock < 0) {
                throw new BadRequestError(`Stock cannot be negative for product ${product.name}`);
            }

            bulkOps.push({
                updateOne: {
                    filter: { _id: product._id },
                    update: { $set: { stock: newStock } }
                }
            });
        }

        // Execute bulk operation
        await Product.bulkWrite(bulkOps);

        // Fetch and return the updated products
        const updatedProducts = await Product.find({ _id: { $in: productIds } });

        // Proactively fire LowStockAlert for any products that transitioned below threshold
        for (const prevProduct of currentProducts) {
            const updated = updatedProducts.find(p => p._id.toString() === prevProduct._id.toString());
            if (updated) {
                if (prevProduct.stock > LOW_STOCK_THRESHOLD && updated.stock <= LOW_STOCK_THRESHOLD) {
                    trackEvent('LowStockAlert', {
                        productId: updated._id.toString(),
                        productName: updated.name,
                        currentStock: updated.stock.toString()
                    });
                    logger.warn('Low stock alert in bulk update', { productId: updated._id, productName: updated.name, stock: updated.stock });
                }
            }
        }

        logger.info('Bulk stock update completed', { count: updates.length });
        return updatedProducts;
    },

    async getLowStockAlerts(): Promise<InventoryItem[]> {
        const products = await Product.find({
            isActive: true,
            stock: { $lte: LOW_STOCK_THRESHOLD }
        })
            .select('name category stock price')
            .sort({ stock: 1 });

        return products.map(product => ({
            productId: product._id as Types.ObjectId,
            name: product.name,
            category: product.category,
            stock: product.stock,
            price: product.price,
            isLowStock: product.stock > 0,
            isOutOfStock: product.stock === 0
        }));
    }
};
