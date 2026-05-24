import dotenv from 'dotenv';
dotenv.config();

import createApp from './app';
import { connectDatabase } from './config/database';
import { initializeAppInsights } from './config/appInsights';
import { logger } from './utils/logger';

const PORT = process.env.PORT || 5000;

const startServer = async (): Promise<void> => {
    try {
        // Initialize Application Insights
        initializeAppInsights();

        // Connect to database
        await connectDatabase();

        // Create and start Express app
        const app = createApp();

        app.listen(PORT, () => {
            logger.info(`Server running on port ${PORT}`);
            logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
        });

    } catch (error) {
        logger.error('Failed to start server', { error });
        process.exit(1);
    }
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection', { reason, promise });
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception', { error });
    process.exit(1);
});

startServer();
