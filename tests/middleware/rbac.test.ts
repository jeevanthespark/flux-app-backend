import { Request, Response, NextFunction } from 'express';
import { requireRole, requireAdmin, requirePremiumOrAdmin, requireOwnerOrAdmin, hasRole } from '../../src/middleware/rbac';
import { UserRole, IUser } from '../../src/models';
import mongoose from 'mongoose';

// Mock user factory
const createMockUser = (role: UserRole, id?: string): IUser => ({
    _id: new mongoose.Types.ObjectId(id || undefined),
    azureId: 'azure-123',
    email: 'test@example.com',
    displayName: 'Test User',
    role,
    isBlocked: false,
    createdAt: new Date(),
    updatedAt: new Date()
} as IUser);

// Mock Express objects
const mockResponse = (): Response => {
    const res = {} as Response;
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

const mockNext = (): NextFunction => jest.fn();

describe('RBAC Middleware', () => {
    describe('requireRole', () => {
        it('should allow access for user with correct role', () => {
            const req = { user: createMockUser(UserRole.ADMIN) } as Request;
            const res = mockResponse();
            const next = mockNext();

            requireRole(UserRole.ADMIN)(req, res, next);

            expect(next).toHaveBeenCalled();
            expect(res.status).not.toHaveBeenCalled();
        });

        it('should deny access for user with incorrect role', () => {
            const req = { user: createMockUser(UserRole.NORMAL) } as Request;
            const res = mockResponse();
            const next = mockNext();

            requireRole(UserRole.ADMIN)(req, res, next);

            expect(next).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(403);
        });

        it('should allow access for any of multiple allowed roles', () => {
            const req = { user: createMockUser(UserRole.PREMIUM) } as Request;
            const res = mockResponse();
            const next = mockNext();

            requireRole([UserRole.PREMIUM, UserRole.ADMIN])(req, res, next);

            expect(next).toHaveBeenCalled();
        });

        it('should return 401 if no user is present', () => {
            const req = {} as Request;
            const res = mockResponse();
            const next = mockNext();

            requireRole(UserRole.ADMIN)(req, res, next);

            expect(res.status).toHaveBeenCalledWith(401);
        });
    });

    describe('requireAdmin', () => {
        it('should allow admin users', () => {
            const req = { user: createMockUser(UserRole.ADMIN) } as Request;
            const res = mockResponse();
            const next = mockNext();

            requireAdmin(req, res, next);

            expect(next).toHaveBeenCalled();
        });

        it('should deny non-admin users', () => {
            const req = { user: createMockUser(UserRole.NORMAL) } as Request;
            const res = mockResponse();
            const next = mockNext();

            requireAdmin(req, res, next);

            expect(res.status).toHaveBeenCalledWith(403);
        });
    });

    describe('requirePremiumOrAdmin', () => {
        it('should allow premium users', () => {
            const req = { user: createMockUser(UserRole.PREMIUM) } as Request;
            const res = mockResponse();
            const next = mockNext();

            requirePremiumOrAdmin(req, res, next);

            expect(next).toHaveBeenCalled();
        });

        it('should allow admin users', () => {
            const req = { user: createMockUser(UserRole.ADMIN) } as Request;
            const res = mockResponse();
            const next = mockNext();

            requirePremiumOrAdmin(req, res, next);

            expect(next).toHaveBeenCalled();
        });

        it('should deny normal users', () => {
            const req = { user: createMockUser(UserRole.NORMAL) } as Request;
            const res = mockResponse();
            const next = mockNext();

            requirePremiumOrAdmin(req, res, next);

            expect(res.status).toHaveBeenCalledWith(403);
        });
    });

    describe('requireOwnerOrAdmin', () => {
        it('should allow owner to access their resource', () => {
            const userId = new mongoose.Types.ObjectId().toString();
            const req = {
                user: createMockUser(UserRole.NORMAL, userId),
                params: { id: userId }
            } as unknown as Request;
            const res = mockResponse();
            const next = mockNext();

            requireOwnerOrAdmin()(req, res, next);

            expect(next).toHaveBeenCalled();
        });

        it('should allow admin to access any resource', () => {
            const req = {
                user: createMockUser(UserRole.ADMIN),
                params: { id: new mongoose.Types.ObjectId().toString() }
            } as unknown as Request;
            const res = mockResponse();
            const next = mockNext();

            requireOwnerOrAdmin()(req, res, next);

            expect(next).toHaveBeenCalled();
        });

        it('should deny non-owner non-admin users', () => {
            const req = {
                user: createMockUser(UserRole.NORMAL),
                params: { id: new mongoose.Types.ObjectId().toString() }
            } as unknown as Request;
            const res = mockResponse();
            const next = mockNext();

            requireOwnerOrAdmin()(req, res, next);

            expect(res.status).toHaveBeenCalledWith(403);
        });
    });

    describe('hasRole', () => {
        it('should return true if user has the role', () => {
            const user = createMockUser(UserRole.ADMIN);
            expect(hasRole(user, UserRole.ADMIN)).toBe(true);
        });

        it('should return false if user does not have the role', () => {
            const user = createMockUser(UserRole.NORMAL);
            expect(hasRole(user, UserRole.ADMIN)).toBe(false);
        });

        it('should return true if user has one of multiple roles', () => {
            const user = createMockUser(UserRole.PREMIUM);
            expect(hasRole(user, [UserRole.PREMIUM, UserRole.ADMIN])).toBe(true);
        });

        it('should return false if user is undefined', () => {
            expect(hasRole(undefined, UserRole.ADMIN)).toBe(false);
        });
    });
});
