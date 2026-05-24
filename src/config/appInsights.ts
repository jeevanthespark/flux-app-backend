import * as appInsights from 'applicationinsights';
import { logger } from '../utils/logger';

let isInitialized = false;

export const initializeAppInsights = (): void => {
    const connectionString = process.env.APPINSIGHTS_CONNECTION_STRING;

    // Skip in local auth mode or if connection string is missing/placeholder
    const isLocal = process.env.AUTH_MODE === 'local' ||
        (process.env.NODE_ENV === 'development' && !process.env.AZURE_TENANT_ID) ||
        (process.env.NODE_ENV === 'development' && process.env.AZURE_TENANT_ID === 'your-tenant-id');

    if (isLocal) {
        logger.info('Application Insights disabled in local mode');
        return;
    }

    if (!connectionString || connectionString.includes('your-key') || connectionString.includes('your-')) {
        logger.warn('Application Insights connection string not configured or is a placeholder');
        return;
    }

    if (isInitialized) {
        return;
    }

    try {
        appInsights.setup(connectionString)
            .setAutoDependencyCorrelation(true)
            .setAutoCollectRequests(true)
            .setAutoCollectPerformance(true, true)
            .setAutoCollectExceptions(true)
            .setAutoCollectDependencies(true)
            .setAutoCollectConsole(true, true)
            .setUseDiskRetryCaching(true)
            .setSendLiveMetrics(true)
            .setDistributedTracingMode(appInsights.DistributedTracingModes.AI_AND_W3C)
            .start();

        isInitialized = true;
        logger.info('Application Insights initialized successfully');
    } catch (error) {
        logger.error('Failed to initialize Application Insights', { error });
    }
};

export const trackEvent = (name: string, properties?: Record<string, string>): void => {
    if (appInsights.defaultClient) {
        appInsights.defaultClient.trackEvent({ name, properties });
    }
};

export const trackMetric = (name: string, value: number): void => {
    if (appInsights.defaultClient) {
        appInsights.defaultClient.trackMetric({ name, value });
    }
};

export const trackException = (error: Error, properties?: Record<string, string>): void => {
    if (appInsights.defaultClient) {
        appInsights.defaultClient.trackException({ exception: error, properties });
    }
};

export const trackDependency = (
    dependencyTypeName: string,
    name: string,
    data: string,
    duration: number,
    resultCode: number,
    success: boolean
): void => {
    if (appInsights.defaultClient) {
        appInsights.defaultClient.trackDependency({
            dependencyTypeName,
            name,
            data,
            duration,
            resultCode,
            success
        });
    }
};

export const flush = async (): Promise<void> => {
    if (appInsights.defaultClient) {
        return new Promise((resolve) => {
            appInsights.defaultClient.flush({
                callback: () => resolve()
            });
        });
    }
};

export default appInsights;
