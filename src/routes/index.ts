import { Router } from 'express';
import usersRouter from './users';
import productsRouter from './products';
import cartRouter from './cart';
import ordersRouter from './orders';
import offersRouter from './offers';
import inventoryRouter from './inventory';
import { validateToken, checkNotBlocked, checkMaintenanceMode } from '../middleware';

const router = Router();

// Health check endpoint (no auth required)
router.get('/health', (_req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        version: process.env.npm_package_version || '1.0.0'
    });
});

// Apply maintenance mode check
router.use(checkMaintenanceMode);

// Public routes (products can be viewed without auth)
router.use('/products', productsRouter);

// Protected routes - require authentication
router.use(validateToken);
router.use(checkNotBlocked);

router.use('/users', usersRouter);
router.use('/cart', cartRouter);
router.use('/orders', ordersRouter);
router.use('/offers', offersRouter);
router.use('/inventory', inventoryRouter);

export default router;
