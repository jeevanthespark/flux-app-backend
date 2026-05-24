import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import crypto from 'crypto';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middleware';
import { logger } from './utils/logger';

const createApp = (): Application => {
    const app = express();

    // Security middleware
    app.use(helmet());

    // Request ID middleware for distributed tracing
    app.use((req: Request, _res: Response, next) => {
        req.headers['x-request-id'] = req.headers['x-request-id'] || crypto.randomUUID();
        next();
    });

    // CORS configuration
    const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000').split(',');
    app.use(cors({
        origin: (origin, callback) => {
            // Allow requests with no origin (like curl, mobile apps, etc.)
            if (!origin || allowedOrigins.includes(origin)) {
                callback(null, true);
            } else {
                callback(new Error('Not allowed by CORS'));
            }
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id']
    }));

    // Body parsing
    app.use(express.json({ limit: '10mb' }));
    app.use(express.urlencoded({ extended: true }));

    // Request logging
    if (process.env.NODE_ENV !== 'test') {
        app.use(morgan('combined', {
            stream: {
                write: (message: string) => logger.info(message.trim())
            }
        }));
    }

    // Health check endpoint for Kubernetes probes
    app.get('/api/health', (_req: Request, res: Response) => {
        res.status(200).json({
            status: 'healthy',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
        });
    });

    // API Routes
    app.use('/api', routes);

    // Error handling
    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
};

export default createApp;
