import { Request, Response, NextFunction } from 'express';
import { UserRole } from '../models';
import { logger } from '../utils/logger';

type RoleCheck = UserRole | UserRole[];

/**
 * Middleware factory to check if user has required role(s)
 * @param allowedRoles - Single role or array of allowed roles
 */
export const requireRole = (allowedRoles: RoleCheck) => {
    const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

    return (req: Request, res: Response, next: NextFunction): void => {
        if (!req.user) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }

        if (!roles.includes(req.user.role)) {
            logger.warn('Access denied - insufficient role', {
                userId: req.user._id,
                userRole: req.user.role,
                requiredRoles: roles
            });
            res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to access this resource'
            });
            return;
        }

        next();
    };
};

/**
 * Middleware to require admin role
 */
export const requireAdmin = requireRole(UserRole.ADMIN);

/**
 * Middleware to require premium or admin role
 */
export const requirePremiumOrAdmin = requireRole([UserRole.PREMIUM, UserRole.ADMIN]);

/**
 * Middleware to check if user is accessing their own resource or is admin
 * @param userIdParam - Request param name containing user ID to check
 */
export const requireOwnerOrAdmin = (userIdParam: string = 'id') => {
    return (req: Request, res: Response, next: NextFunction): void => {
        if (!req.user) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }

        const targetUserId = req.params[userIdParam];
        const isOwner = req.user._id.toString() === targetUserId;
        const isAdmin = req.user.role === UserRole.ADMIN;

        if (!isOwner && !isAdmin) {
            logger.warn('Access denied - not owner or admin', {
                userId: req.user._id,
                targetUserId,
                userRole: req.user.role
            });
            res.status(403).json({
                error: 'Access denied',
                message: 'You can only access your own resources'
            });
            return;
        }

        next();
    };
};

/**
 * Helper to check role in templates/controllers
 */
export const hasRole = (user: Express.Request['user'], role: UserRole | UserRole[]): boolean => {
    if (!user) return false;
    const roles = Array.isArray(role) ? role : [role];
    return roles.includes(user.role);
};

/**
 * Check if user is admin
 */
export const isAdmin = (user: Express.Request['user']): boolean => {
    return hasRole(user, UserRole.ADMIN);
};

/**
 * Check if user is premium or admin
 */
export const isPremiumOrAdmin = (user: Express.Request['user']): boolean => {
    return hasRole(user, [UserRole.PREMIUM, UserRole.ADMIN]);
};
