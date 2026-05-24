import { Router, Request, Response } from 'express';
import { body, param, validationResult } from 'express-validator';
import { cartService } from '../services';
import { asyncHandler } from '../middleware';

const router = Router();

const validate = (req: Request, res: Response, next: Function) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ error: 'Validation error', details: errors.array() });
        return;
    }
    next();
};

// GET /api/cart - Get user's cart
router.get(
    '/',
    asyncHandler(async (req: Request, res: Response) => {
        const cart = await cartService.getCartWithProducts(req.user!._id.toString());
        res.json({ cart });
    })
);

// GET /api/cart/count - Get cart item count
router.get(
    '/count',
    asyncHandler(async (req: Request, res: Response) => {
        const count = await cartService.getItemCount(req.user!._id.toString());
        res.json({ count });
    })
);

// POST /api/cart/items - Add item to cart
router.post(
    '/items',
    [
        body('productId').isMongoId(),
        body('quantity').isInt({ min: 1 })
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { productId, quantity } = req.body;
        // addItem now returns populated cart directly — no double-fetch
        const cart = await cartService.addItem(req.user!._id.toString(), { productId, quantity });
        res.status(201).json({ cart, message: 'Item added to cart' });
    })
);

// PATCH /api/cart/items/:productId - Update cart item quantity
router.patch(
    '/items/:productId',
    [
        param('productId').isMongoId(),
        body('quantity').isInt({ min: 0 })
    ],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        const { quantity } = req.body;
        // updateItemQuantity now returns populated cart directly — no double-fetch
        const cart = await cartService.updateItemQuantity(
            req.user!._id.toString(),
            req.params.productId,
            quantity
        );
        res.json({ cart, message: 'Cart updated' });
    })
);

// DELETE /api/cart/items/:productId - Remove item from cart
router.delete(
    '/items/:productId',
    [param('productId').isMongoId()],
    validate,
    asyncHandler(async (req: Request, res: Response) => {
        // removeItem now returns populated cart directly — no double-fetch
        const cart = await cartService.removeItem(req.user!._id.toString(), req.params.productId);
        res.json({ cart, message: 'Item removed from cart' });
    })
);

// DELETE /api/cart - Clear cart
router.delete(
    '/',
    asyncHandler(async (req: Request, res: Response) => {
        await cartService.clearCart(req.user!._id.toString());
        res.json({ message: 'Cart cleared' });
    })
);

export default router;
