import winston from 'winston';

const { combine, timestamp, printf, colorize, errors } = winston.format;

const isProduction = process.env.NODE_ENV === 'production';

// Custom log format for development console
const devLogFormat = printf(({ level, message, timestamp, stack, ...meta }) => {
    let log = `${timestamp} [${level}]: ${message}`;

    if (Object.keys(meta).length > 0) {
        log += ` ${JSON.stringify(meta)}`;
    }

    if (stack) {
        log += `\n${stack}`;
    }

    return log;
});

// Create logger instance
export const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    defaultMeta: { service: 'ecommerce-backend' },
    format: isProduction
        ? combine(
            errors({ stack: true }),
            timestamp(),
            winston.format.json()
          )
        : combine(
            errors({ stack: true }),
            timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
            devLogFormat
          ),
    transports: [
        new winston.transports.Console({
            format: isProduction
                ? undefined // Uses the parent logger JSON format
                : combine(
                    colorize({ all: true }),
                    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
                    devLogFormat
                  )
        })
    ]
});

// Optional file logging only if specifically requested via config/env in production, to keep container stateless
if (isProduction && process.env.ENABLE_FILE_LOGGING === 'true') {
    logger.add(
        new winston.transports.File({
            filename: 'logs/error.log',
            level: 'error',
            maxsize: 5242880, // 5MB
            maxFiles: 5
        })
    );

    logger.add(
        new winston.transports.File({
            filename: 'logs/combined.log',
            maxsize: 5242880, // 5MB
            maxFiles: 5
        })
    );
}

export default logger;
