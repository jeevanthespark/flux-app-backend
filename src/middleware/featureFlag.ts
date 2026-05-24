import { Request, Response, NextFunction } from 'express';
import { getFeatureFlag, FeatureFlags } from '../config/appConfiguration';
import { logger } from '../utils/logger';

/**
 * Middleware factory to check if a feature flag is enabled
 * @param flagName - Name of the feature flag to check
 * @param fallback - Fallback value if flag cannot be retrieved (default: false)
 */
export const requireFeatureFlag = (flagName: keyof FeatureFlags, fallback: boolean = false) => {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const isEnabled = await getFeatureFlag(flagName);

            if (!isEnabled) {
                logger.info('Feature flag disabled', { flag: flagName, userId: req.user?._id });
                res.status(404).json({
                    error: 'Feature not available',
                    code: 'FEATURE_DISABLED'
                });
                return;
            }

            next();
        } catch (error) {
            logger.warn('Error checking feature flag, using fallback', {
                flag: flagName,
                fallback,
                error
            });

            if (!fallback) {
                res.status(503).json({
                    error: 'Feature temporarily unavailable',
                    code: 'FEATURE_CHECK_FAILED'
                });
                return;
            }

            next();
        }
    };
};

/**
 * Middleware to attach feature flags to request for use in handlers
 */
export const attachFeatureFlags = async (
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const flags: Partial<FeatureFlags> = {};

        // Get common feature flags
        const flagNames: (keyof FeatureFlags)[] = [
            'enableOffers',
            'enablePremiumFeatures',
            'maintenanceMode',
            'enableNewCheckout'
        ];

        await Promise.all(
            flagNames.map(async (flag) => {
                (flags as any)[flag] = await getFeatureFlag(flag);
            })
        );

        // Attach to request for use in handlers
        (req as Request & { featureFlags: Partial<FeatureFlags> }).featureFlags = flags;
        next();
    } catch (error) {
        logger.warn('Error attaching feature flags', { error });
        next();
    }
};

/**
 * Check maintenance mode - blocks all requests except health checks
 */
export const checkMaintenanceMode = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    // Always allow health check endpoint
    if (req.path === '/api/health') {
        next();
        return;
    }

    try {
        const isMaintenanceMode = await getFeatureFlag('maintenanceMode');

        if (isMaintenanceMode) {
            res.status(503).json({
                error: 'Service temporarily unavailable',
                code: 'MAINTENANCE_MODE',
                message: 'We are currently performing maintenance. Please try again later.'
            });
            return;
        }

        next();
    } catch (error) {
        // If we can't check, assume not in maintenance mode
        logger.warn('Error checking maintenance mode', { error });
        next();
    }
};
