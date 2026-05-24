import { Router, Request, Response } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { productService } from '../services';
import { asyncHandler, requireAdmin, validateToken } from '../middleware';

const router = Router();

const validate = (req: Request, res: Response, next: Function) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ error: 'Validation error', details: errors.array() });
        return;
    }
    next();
};

// GET /api/products - Get all products (Public)
router.get(
    '/',
    [
        query('page').optional().isInt({ min: 1 }),
        query('limit').optional().isInt({ min: 1, max: 100 }),
        query('category').optional().isString(),
        query('minPrice').optional().isFloat({ min: 0 }),
        query('maxPrice').optional().isFloat({ min: 0 }),
        query('search').optional().isString(),
        query('sortBy').optional().isIn(['price', 'name', 'createdAt']),
        query('sortOrder').optional().isIn(['asc', 'desc'])
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const result = await productService.findAll({
            page: req.query.page ? parseInt(req.query.page as string) : undefined,
            limit: req.query.limit ? parseInt(req.query.limit as string) : undefined,
            category: req.query.category as string,
            minPrice: req.query.minPrice ? parseFloat(req.query.minPrice as string) : undefined,
            maxPrice: req.query.maxPrice ? parseFloat(req.query.maxPrice as string) : undefined,
            search: req.query.search as string,
            sortBy: req.query.sortBy as 'price' | 'name' | 'createdAt',
            sortOrder: req.query.sortOrder as 'asc' | 'desc'
        });

        res.json(result);
    })
);

// GET /api/products/categories - Get all categories
router.get(
    '/categories',
    asyncHandler(async (_req: Request, res: Response) => {
        const categories = await productService.getCategories();
        res.json({ categories });
    })
);

// GET /api/products/:id - Get product by ID
router.get(
    '/:id',
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const product = await productService.findById(req.params.id);
        res.json({ product });
    })
);

// POST /api/products - Create product (Admin only)
router.post(
    '/',
    validateToken,
    requireAdmin,
    [
        body('name').trim().notEmpty().isLength({ max: 200 }),
        body('description').trim().notEmpty(),
        body('price').isFloat({ min: 0 }),
        body('discountedPrice').optional().isFloat({ min: 0 }),
        body('category').trim().notEmpty(),
        body('imageUrl').trim().isURL(),
        body('stock').isInt({ min: 0 })
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const product = await productService.create(req.body);
        res.status(201).json({ product, message: 'Product created successfully' });
    })
);

// PUT /api/products/:id - Update product (Admin only)
router.put(
    '/:id',
    validateToken,
    requireAdmin,
    [
        param('id').isMongoId(),
        body('name').optional().trim().notEmpty().isLength({ max: 200 }),
        body('description').optional().trim().notEmpty(),
        body('price').optional().isFloat({ min: 0 }),
        body('discountedPrice').optional().isFloat({ min: 0 }),
        body('category').optional().trim().notEmpty(),
        body('imageUrl').optional().trim().isURL(),
        body('stock').optional().isInt({ min: 0 }),
        body('isActive').optional().isBoolean()
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const product = await productService.update(req.params.id, req.body);
        res.json({ product, message: 'Product updated successfully' });
    })
);

// DELETE /api/products/:id - Delete product (Admin only)
router.delete(
    '/:id',
    validateToken,
    requireAdmin,
    [param('id').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        await productService.delete(req.params.id);
        res.json({ message: 'Product deleted successfully' });
    })
);

export default router;
