import { Router, Request, Response } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { offerService } from '../services';
import { DiscountType, UserRole } from '../models';
import { asyncHandler, requireAdmin, requirePremiumOrAdmin } from '../middleware';

const router = Router();

const validate = (req: Request, res: Response, next: Function) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ error: 'Validation error', details: errors.array() });
        return;
    }
    next();
};

// GET /api/offers - Get active offers (Premium/Admin only)
router.get(
    '/',
    requirePremiumOrAdmin,
    asyncHandler(async (req: Request, res: Response) => {
        const isPremium = req.user!.role === UserRole.PREMIUM || req.user!.role === UserRole.ADMIN;
        const offers = await offerService.findActiveOffers(isPremium);
        res.json({ offers });
    })
);

// GET /api/offers/all - Get all offers with pagination (Admin only)
router.get(
    '/all',
    requireAdmin,
    [
        query('page').optional().isInt({ min: 1 }),
        query('limit').optional().isInt({ min: 1, max: 100 }),
        query('isActive').optional().isBoolean()
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { page, limit, isActive } = req.query;

        const result = await offerService.findAll({
            page: page ? parseInt(page as string) : undefined,
            limit: limit ? parseInt(limit as string) : undefined,
            isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined
        });

        res.json(result);
    })
);

// GET /api/offers/code/:code - Get offer by code (Premium/Admin only)
router.get(
    '/code/:code',
    requirePremiumOrAdmin,
    [param('code').trim().notEmpty()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const offer = await offerService.findByCode(req.params.code);
        const validation = await offerService.validateOffer(offer._id.toString());

        res.json({ offer, validation });
    })
);

// GET /api/offers/:id - Get offer by ID (Premium/Admin only)
router.get(
    '/:id',
    requirePremiumOrAdmin,
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const offer = await offerService.findById(req.params.id);
        res.json({ offer });
    })
);

// POST /api/offers - Create offer (Admin only)
router.post(
    '/',
    requireAdmin,
    [
        body('name').trim().notEmpty().isLength({ max: 100 }),
        body('description').trim().notEmpty(),
        body('discountType').isIn(Object.values(DiscountType)),
        body('discountValue').isFloat({ min: 0 }),
        body('productIds').optional().isArray(),
        body('productIds.*').optional().isMongoId(),
        body('categoryIds').optional().isArray(),
        body('categoryIds.*').optional().isString(),
        body('minOrderAmount').optional().isFloat({ min: 0 }),
        body('maxDiscountAmount').optional().isFloat({ min: 0 }),
        body('code').optional().trim().isLength({ min: 3, max: 20 }),
        body('startDate').isISO8601(),
        body('endDate').isISO8601(),
        body('isPremiumOnly').optional().isBoolean(),
        body('usageLimit').optional().isInt({ min: 1 })
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const offer = await offerService.create(req.body);
        res.status(201).json({ offer, message: 'Offer created successfully' });
    })
);

// PUT /api/offers/:id - Update offer (Admin only)
router.put(
    '/:id',
    requireAdmin,
    [
        param('id').isMongoId(),
        body('name').optional().trim().notEmpty().isLength({ max: 100 }),
        body('description').optional().trim().notEmpty(),
        body('discountType').optional().isIn(Object.values(DiscountType)),
        body('discountValue').optional().isFloat({ min: 0 }),
        body('startDate').optional().isISO8601(),
        body('endDate').optional().isISO8601(),
        body('isActive').optional().isBoolean(),
        body('isPremiumOnly').optional().isBoolean()
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const offer = await offerService.update(req.params.id, req.body);
        res.json({ offer, message: 'Offer updated successfully' });
    })
);

// DELETE /api/offers/:id - Delete offer (Admin only)
router.delete(
    '/:id',
    requireAdmin,
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        await offerService.delete(req.params.id);
        res.json({ message: 'Offer deleted successfully' });
    })
);

// POST /api/offers/:id/validate - Validate offer
router.post(
    '/:id/validate',
    requirePremiumOrAdmin,
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const validation = await offerService.validateOffer(req.params.id);
        res.json({ validation });
    })
);

export default router;
