import { Router, Request, Response } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { userService } from '../services';
import { UserRole } from '../models';
import { asyncHandler, requireAdmin, BadRequestError } from '../middleware';

const router = Router();

// Validation middleware
const validate = (req: Request, res: Response, next: Function) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ error: 'Validation error', details: errors.array() });
        return;
    }
    next();
};

// GET /api/users - Get all users (Admin only)
router.get(
    '/',
    requireAdmin,
    [
        query('page').optional().isInt({ min: 1 }),
        query('limit').optional().isInt({ min: 1, max: 100 }),
        query('role').optional().isIn(Object.values(UserRole)),
        query('isBlocked').optional().isBoolean()
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { page, limit, role, isBlocked } = req.query;

        const result = await userService.findAll({
            page: page ? parseInt(page as string) : undefined,
            limit: limit ? parseInt(limit as string) : undefined,
            role: role as UserRole,
            isBlocked: isBlocked === 'true'
        });

        res.json(result);
    })
);

// GET /api/users/me - Get current user profile
router.get(
    '/me',
    asyncHandler(async (req: Request, res: Response) => {
        res.json({
            user: {
                id: req.user!._id,
                email: req.user!.email,
                displayName: req.user!.displayName,
                role: req.user!.role,
                createdAt: req.user!.createdAt
            }
        });
    })
);

// GET /api/users/:id - Get user by ID (Admin only)
router.get(
    '/:id',
    requireAdmin,
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const user = await userService.findById(req.params.id);
        res.json({ user });
    })
);

// PATCH /api/users/:id/role - Update user role (Admin only)
router.patch(
    '/:id/role',
    requireAdmin,
    [
        param('id').isMongoId(),
        body('role').isIn(Object.values(UserRole))
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { role } = req.body;

        // Prevent admin from demoting themselves
        if (req.params.id === req.user!._id.toString() && role !== UserRole.ADMIN) {
            throw new BadRequestError('Cannot change your own admin role');
        }

        const user = await userService.updateRole(req.params.id, role);
        res.json({ user, message: `User role updated to ${role}` });
    })
);

// PATCH /api/users/:id/block - Block user (Admin only)
router.patch(
    '/:id/block',
    requireAdmin,
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        // Prevent admin from blocking themselves
        if (req.params.id === req.user!._id.toString()) {
            throw new BadRequestError('Cannot block yourself');
        }

        const user = await userService.blockUser(req.params.id);
        res.json({ user, message: 'User blocked successfully' });
    })
);

// PATCH /api/users/:id/unblock - Unblock user (Admin only)
router.patch(
    '/:id/unblock',
    requireAdmin,
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const user = await userService.unblockUser(req.params.id);
        res.json({ user, message: 'User unblocked successfully' });
    })
);

export default router;
