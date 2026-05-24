import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import jwksClient from 'jwks-rsa';
import { User, IUser, UserRole } from '../models';
import { logger } from '../utils/logger';

// Extend Express Request to include user
declare global {
    namespace Express {
        interface Request {
            user?: IUser;
            azureUser?: AzureTokenPayload;
        }
    }
}

interface AzureTokenPayload {
    oid: string;
    preferred_username: string;
    name: string;
    email?: string;
    roles?: string[];
    tid: string;
    aud: string;
    iss: string;
    exp: number;
    iat: number;
}

// JWKS client for Azure AD token validation
const jwksUri = `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID || 'common'}/discovery/v2.0/keys`;

const client = jwksClient({
    jwksUri,
    cache: true,
    cacheMaxAge: 86400000, // 24 hours
    rateLimit: true,
    jwksRequestsPerMinute: 10
});

const getSigningKey = (header: jwt.JwtHeader, callback: jwt.SigningKeyCallback): void => {
    if (!header.kid) {
        callback(new Error('No key id in token header'));
        return;
    }

    client.getSigningKey(header.kid, (err, key) => {
        if (err) {
            callback(err);
            return;
        }
        const signingKey = key?.getPublicKey();
        callback(null, signingKey);
    });
};

// Local auth mode: check if we should bypass Azure auth for development
const isLocalAuthMode = (): boolean => {
    return process.env.AUTH_MODE === 'local' ||
        (process.env.NODE_ENV === 'development' && !process.env.AZURE_TENANT_ID);
};

export const validateToken = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        // LOCAL AUTH MODE: For development without Azure credentials
        if (isLocalAuthMode()) {
            await handleLocalAuth(req, res, next);
            return;
        }

        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            res.status(401).json({ error: 'No token provided' });
            return;
        }

        const token = authHeader.split(' ')[1];

        // For testing, allow mock tokens
        if (process.env.NODE_ENV === 'test' && token.startsWith('mock-token-')) {
            const mockUser = JSON.parse(Buffer.from(token.split('.')[1] || '', 'base64').toString());
            req.azureUser = mockUser as AzureTokenPayload;
            await syncUserFromToken(req);
            next();
            return;
        }

        // Verify JWT token with Azure
        jwt.verify(
            token,
            getSigningKey,
            {
                audience: process.env.JWT_AUDIENCE || process.env.AZURE_CLIENT_ID,
                issuer: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}/v2.0`,
                algorithms: ['RS256']
            },
            async (err, decoded) => {
                if (err) {
                    logger.warn('Token validation failed', { error: err.message });
                    res.status(401).json({ error: 'Invalid token', details: err.message });
                    return;
                }

                req.azureUser = decoded as AzureTokenPayload;
                await syncUserFromToken(req);
                next();
            }
        );
    } catch (error) {
        logger.error('Auth middleware error', { error });
        res.status(500).json({ error: 'Authentication error' });
    }
};

// In-memory cache for local dev users to avoid DB hit on every request
const localUserCache = new Map<string, Express.Request['user']>();

// Handle local authentication for development
async function handleLocalAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
    const authHeader = req.headers.authorization;

    // Check for dev token in header: "Bearer dev-{role}" or "Bearer dev-{userId}"
    if (authHeader && authHeader.startsWith('Bearer dev-')) {
        const devToken = authHeader.split(' ')[1];
        const tokenParts = devToken.replace('dev-', '').split('-');
        const roleOrId = tokenParts[0];

        // Check if it's a role (admin, premium, normal) or a user ID
        const validRoles = ['admin', 'premium', 'normal'];

        if (validRoles.includes(roleOrId)) {
            const cacheKey = `dev-${roleOrId}`;

            // Check cache first
            if (localUserCache.has(cacheKey)) {
                req.user = localUserCache.get(cacheKey)!;
                next();
                return;
            }

            // Create or find dev user with specified role
            let user = await User.findOne({ email: `dev-${roleOrId}@local.dev` });
            if (!user) {
                user = await User.create({
                    azureId: `local-${roleOrId}`,
                    email: `dev-${roleOrId}@local.dev`,
                    displayName: `Dev ${roleOrId.charAt(0).toUpperCase() + roleOrId.slice(1)} User`,
                    role: roleOrId as UserRole,
                    isBlocked: false
                });
                logger.info('Dev user created', { role: roleOrId });
            }
            localUserCache.set(cacheKey, user);
            req.user = user;
            next();
            return;
        } else {
            // Try to find user by ID
            const user = await User.findById(roleOrId);
            if (user) {
                req.user = user;
                next();
                return;
            }
        }
    }

    // Default: create/use a default dev user
    const cacheKey = 'dev-default';
    if (localUserCache.has(cacheKey)) {
        req.user = localUserCache.get(cacheKey)!;
        next();
        return;
    }

    let user = await User.findOne({ email: 'dev@local.dev' });
    if (!user) {
        user = await User.create({
            azureId: 'local-dev-user',
            email: 'dev@local.dev',
            displayName: 'Dev User',
            role: UserRole.ADMIN,
            isBlocked: false
        });
        logger.info('Default dev user created with admin role');
    }
    localUserCache.set(cacheKey, user);
    req.user = user;
    next();
}

// Sync user from Azure token to our database
async function syncUserFromToken(req: Request): Promise<void> {
    if (!req.azureUser) return;

    const { oid, preferred_username, name, email } = req.azureUser;

    try {
        let user = await User.findOne({ azureId: oid });

        if (!user) {
            // Create new user on first login
            user = await User.create({
                azureId: oid,
                email: email || preferred_username,
                displayName: name || preferred_username,
                role: UserRole.NORMAL,
                isBlocked: false
            });
            logger.info('New user created', { userId: user._id, email: user.email });
        } else {
            // Update display name if changed
            if (user.displayName !== name && name) {
                user.displayName = name;
                await user.save();
            }
        }

        req.user = user;
    } catch (error) {
        logger.error('Error syncing user from token', { error, azureId: oid });
        throw error;
    }
}

// Check if user is blocked
export const checkNotBlocked = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    if (req.user?.isBlocked) {
        res.status(403).json({ error: 'Your account has been blocked' });
        return;
    }
    next();
};
