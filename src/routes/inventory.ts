import { Router, Request, Response } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { inventoryService } from '../services';
import { asyncHandler, requireAdmin } from '../middleware';

const router = Router();

const validate = (req: Request, res: Response, next: Function) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ error: 'Validation error', details: errors.array() });
        return;
    }
    next();
};

// GET /api/inventory - Get inventory (Admin only)
router.get(
    '/',
    requireAdmin,
    [
        query('page').optional().isInt({ min: 1 }),
        query('limit').optional().isInt({ min: 1, max: 100 }),
        query('category').optional().isString(),
        query('lowStockOnly').optional().isBoolean(),
        query('outOfStockOnly').optional().isBoolean()
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { page, limit, category, lowStockOnly, outOfStockOnly } = req.query;

        const result = await inventoryService.getInventory({
            page: page ? parseInt(page as string) : undefined,
            limit: limit ? parseInt(limit as string) : undefined,
            category: category as string,
            lowStockOnly: lowStockOnly === 'true',
            outOfStockOnly: outOfStockOnly === 'true'
        });

        res.json(result);
    })
);

// GET /api/inventory/stats - Get inventory statistics (Admin only)
router.get(
    '/stats',
    requireAdmin,
    asyncHandler(async (_req: Request, res: Response) => {
        const stats = await inventoryService.getInventoryStats();
        res.json({ stats });
    })
);

// GET /api/inventory/alerts - Get low stock alerts (Admin only)
router.get(
    '/alerts',
    requireAdmin,
    asyncHandler(async (_req: Request, res: Response) => {
        const alerts = await inventoryService.getLowStockAlerts();
        res.json({ alerts });
    })
);

// PATCH /api/inventory/:productId - Update stock (Admin only)
router.patch(
    '/:productId',
    requireAdmin,
    [
        param('productId').isMongoId(),
        body('quantity').isInt(),
        body('operation').optional().isIn(['set', 'add', 'subtract'])
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { quantity, operation = 'set' } = req.body;

        const product = await inventoryService.updateStock(
            req.params.productId,
            quantity,
            operation
        );

        res.json({
            product: {
                id: product._id,
                name: product.name,
                stock: product.stock
            },
            message: 'Stock updated successfully'
        });
    })
);

// POST /api/inventory/bulk - Bulk update stock (Admin only)
router.post(
    '/bulk',
    requireAdmin,
    [
        body('updates').isArray({ min: 1 }),
        body('updates.*.productId').isMongoId(),
        body('updates.*.quantity').isInt(),
        body('updates.*.operation').optional().isIn(['set', 'add', 'subtract'])
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { updates } = req.body;

        const products = await inventoryService.bulkUpdateStock(updates);

        res.json({
            products: products.map(p => ({
                id: p._id,
                name: p.name,
                stock: p.stock
            })),
            message: `${products.length} products updated successfully`
        });
    })
);

export default router;
