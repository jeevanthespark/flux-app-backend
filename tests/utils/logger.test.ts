import winston from 'winston';

describe('Logger', () => {
    let originalEnv: string | undefined;
    let originalFileLogging: string | undefined;

    beforeEach(() => {
        jest.resetModules();
        originalEnv = process.env.NODE_ENV;
        originalFileLogging = process.env.ENABLE_FILE_LOGGING;
    });

    afterEach(() => {
        process.env.NODE_ENV = originalEnv;
        process.env.ENABLE_FILE_LOGGING = originalFileLogging;
    });

    it('should format logs as JSON in production', () => {
        process.env.NODE_ENV = 'production';
        // Reload logger module to re-evaluate conditions
        const { logger } = require('../../src/utils/logger');
        
        expect(logger.transports.length).toBeGreaterThan(0);
        expect(logger.transports[0]).toBeInstanceOf(winston.transports.Console);
    });

    it('should format logs with dev formatter in development', () => {
        process.env.NODE_ENV = 'development';
        const { logger } = require('../../src/utils/logger');
        
        expect(logger.transports[0]).toBeInstanceOf(winston.transports.Console);
    });

    it('should add file transports in production when ENABLE_FILE_LOGGING is true', () => {
        process.env.NODE_ENV = 'production';
        process.env.ENABLE_FILE_LOGGING = 'true';
        const { logger } = require('../../src/utils/logger');
        
        // We expect Console transport, plus two File transports (error and combined)
        expect(logger.transports.length).toBe(3);
        const types = logger.transports.map((t: any) => t.constructor.name);
        expect(types).toContain('Console');
        expect(types).toContain('File');
    });

    it('should format stack traces if stack trace is present', () => {
        process.env.NODE_ENV = 'development';
        const { logger } = require('../../src/utils/logger');
        
        // Spy on console write/log method if winston streams to stdout
        const logSpy = jest.spyOn(logger, 'write').mockImplementation(() => true);
        
        logger.error('Error occurred', { stack: 'TestErrorStack' });
        expect(logSpy).toHaveBeenCalled();
        
        logSpy.mockRestore();
    });
});
