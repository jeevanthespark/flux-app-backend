import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import * as appInsights from 'applicationinsights';

export interface ApiError extends Error {
    statusCode?: number;
    code?: string;
    details?: unknown;
}

export class HttpError extends Error implements ApiError {
    statusCode: number;
    code: string;
    details?: unknown;

    constructor(message: string, statusCode: number = 500, code?: string, details?: unknown) {
        super(message);
        this.name = 'HttpError';
        this.statusCode = statusCode;
        this.code = code || 'INTERNAL_ERROR';
        this.details = details;
    }
}

export class BadRequestError extends HttpError {
    constructor(message: string = 'Bad request', details?: unknown) {
        super(message, 400, 'BAD_REQUEST', details);
    }
}

export class UnauthorizedError extends HttpError {
    constructor(message: string = 'Unauthorized') {
        super(message, 401, 'UNAUTHORIZED');
    }
}

export class ForbiddenError extends HttpError {
    constructor(message: string = 'Forbidden') {
        super(message, 403, 'FORBIDDEN');
    }
}

export class NotFoundError extends HttpError {
    constructor(message: string = 'Resource not found') {
        super(message, 404, 'NOT_FOUND');
    }
}

export class ConflictError extends HttpError {
    constructor(message: string = 'Resource conflict') {
        super(message, 409, 'CONFLICT');
    }
}

export class ValidationError extends HttpError {
    constructor(message: string = 'Validation error', details?: unknown) {
        super(message, 422, 'VALIDATION_ERROR', details);
    }
}

// Error handler middleware
export const errorHandler = (
    err: ApiError,
    req: Request,
    res: Response,
    _next: NextFunction
): void => {
    const statusCode = err.statusCode || 500;
    const isServerError = statusCode >= 500;

    // Log error
    if (isServerError) {
        logger.error('Server error', {
            error: err.message,
            stack: err.stack,
            path: req.path,
            method: req.method,
            userId: req.user?._id
        });
    } else {
        logger.warn('Client error', {
            error: err.message,
            code: err.code,
            path: req.path,
            method: req.method
        });
    }

    // Track exception in Application Insights
    if (appInsights.defaultClient) {
        appInsights.defaultClient.trackException({
            exception: err,
            properties: {
                path: req.path,
                method: req.method,
                statusCode: statusCode.toString(),
                userId: req.user?._id?.toString()
            }
        });
    }

    // Send response
    res.status(statusCode).json({
        error: isServerError ? 'Internal server error' : err.message,
        code: err.code || 'INTERNAL_ERROR',
        ...(process.env.NODE_ENV === 'development' ? {
            stack: err.stack,
            details: err.details
        } : {}),
        ...(err.details && !isServerError ? { details: err.details } : {})
    });
};

// Not found handler for undefined routes
export const notFoundHandler = (req: Request, res: Response): void => {
    res.status(404).json({
        error: 'Route not found',
        code: 'ROUTE_NOT_FOUND',
        path: req.path
    });
};

// Async handler wrapper to catch async errors
export const asyncHandler = <T>(
    fn: (req: Request, res: Response, next: NextFunction) => Promise<T>
) => {
    return (req: Request, res: Response, next: NextFunction): void => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
};
