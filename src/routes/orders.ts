import { Router, Request, Response } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { orderService } from '../services';
import { OrderStatus, UserRole } from '../models';
import { asyncHandler, requireAdmin, isPremiumOrAdmin } from '../middleware';

const router = Router();

const validate = (req: Request, res: Response, next: Function) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ error: 'Validation error', details: errors.array() });
        return;
    }
    next();
};

// GET /api/orders - Get orders (own orders for users, all for admin)
router.get(
    '/',
    [
        query('page').optional().isInt({ min: 1 }),
        query('limit').optional().isInt({ min: 1, max: 100 }),
        query('status').optional().isIn(Object.values(OrderStatus))
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const isAdmin = req.user!.role === UserRole.ADMIN;
        const { page, limit, status } = req.query;

        const queryOptions = {
            page: page ? parseInt(page as string) : undefined,
            limit: limit ? parseInt(limit as string) : undefined,
            status: status as OrderStatus,
            // Non-admins only see their own orders
            ...(!isAdmin && { userId: req.user!._id.toString() })
        };

        const result = await orderService.findAll(queryOptions);
        res.json(result);
    })
);

// GET /api/orders/stats - Get order statistics (Admin only)
router.get(
    '/stats',
    requireAdmin,
    asyncHandler(async (_req: Request, res: Response) => {
        const stats = await orderService.getOrderStats();
        res.json({ stats });
    })
);

// GET /api/orders/:id - Get order by ID
router.get(
    '/:id',
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const isAdmin = req.user!.role === UserRole.ADMIN;

        const order = isAdmin
            ? await orderService.findById(req.params.id)
            : await orderService.findByIdForUser(req.params.id, req.user!._id.toString());

        res.json({ order });
    })
);

// POST /api/orders - Create order
router.post(
    '/',
    [
        body('shippingAddress.street').trim().notEmpty(),
        body('shippingAddress.city').trim().notEmpty(),
        body('shippingAddress.state').trim().notEmpty(),
        body('shippingAddress.zipCode').trim().notEmpty(),
        body('shippingAddress.country').trim().notEmpty(),
        body('offerId').optional().isMongoId()
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { shippingAddress, offerId } = req.body;

        const order = await orderService.create(
            req.user!._id.toString(),
            { shippingAddress, offerId },
            isPremiumOrAdmin(req.user)
        );

        res.status(201).json({ order, message: 'Order placed successfully' });
    })
);

// PATCH /api/orders/:id/status - Update order status (Admin only)
router.patch(
    '/:id/status',
    requireAdmin,
    [
        param('id').isMongoId(),
        body('status').isIn(Object.values(OrderStatus))
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { status } = req.body;
        const order = await orderService.updateStatus(req.params.id, status);
        res.json({ order, message: `Order status updated to ${status}` });
    })
);

// POST /api/orders/:id/cancel - Cancel order (User can cancel pending orders)
router.post(
    '/:id/cancel',
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const isAdmin = req.user!.role === UserRole.ADMIN;

        // Verify ownership if not admin
        if (!isAdmin) {
            await orderService.findByIdForUser(req.params.id, req.user!._id.toString());
        }

        const order = await orderService.updateStatus(req.params.id, OrderStatus.CANCELLED);
        res.json({ order, message: 'Order cancelled successfully' });
    })
);

export default router;
