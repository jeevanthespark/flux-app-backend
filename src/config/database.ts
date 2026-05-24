import mongoose from 'mongoose';
import { logger } from '../utils/logger';

export interface DatabaseConfig {
    uri: string;
    options?: mongoose.ConnectOptions;
}

export const getDatabaseConfig = (): DatabaseConfig => {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/ecommerce';
    const maxPoolSize = process.env.MONGODB_MAX_POOL_SIZE 
        ? parseInt(process.env.MONGODB_MAX_POOL_SIZE, 10) 
        : 50;
    const socketTimeoutMS = process.env.MONGODB_SOCKET_TIMEOUT_MS 
        ? parseInt(process.env.MONGODB_SOCKET_TIMEOUT_MS, 10) 
        : 45000;
    const serverSelectionTimeoutMS = process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS 
        ? parseInt(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS, 10) 
        : 5000;

    return {
        uri,
        options: {
            maxPoolSize,
            serverSelectionTimeoutMS,
            socketTimeoutMS,
        }
    };
};

export const connectDatabase = async (): Promise<typeof mongoose> => {
    const config = getDatabaseConfig();

    try {
        mongoose.connection.on('connected', () => {
            logger.info('MongoDB connected successfully');
        });

        mongoose.connection.on('error', (err) => {
            logger.error('MongoDB connection error', { error: err });
        });

        mongoose.connection.on('disconnected', () => {
            logger.warn('MongoDB disconnected');
        });

        // Graceful shutdown
        process.on('SIGINT', async () => {
            await mongoose.connection.close();
            logger.info('MongoDB connection closed due to app termination');
            process.exit(0);
        });

        const conn = await mongoose.connect(config.uri, config.options);
        logger.info(`MongoDB connected: ${conn.connection.host}`);
        return conn;
    } catch (error) {
        logger.error('Failed to connect to MongoDB', { error });
        throw error;
    }
};

export const disconnectDatabase = async (): Promise<void> => {
    try {
        await mongoose.disconnect();
        logger.info('MongoDB disconnected successfully');
    } catch (error) {
        logger.error('Error disconnecting from MongoDB', { error });
        throw error;
    }
};
