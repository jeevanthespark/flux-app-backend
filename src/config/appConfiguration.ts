import { AppConfigurationClient } from '@azure/app-configuration';
import { DefaultAzureCredential } from '@azure/identity';
import { logger } from '../utils/logger';

export interface FeatureFlags {
    enableOffers: boolean;
    enablePremiumFeatures: boolean;
    maintenanceMode: boolean;
    enableNewCheckout: boolean;
    enableInventoryAlerts: boolean;
    maxCartItems: number;
}

const DEFAULT_FLAGS: FeatureFlags = {
    enableOffers: true,
    enablePremiumFeatures: true,
    maintenanceMode: false,
    enableNewCheckout: false,
    enableInventoryAlerts: true,
    maxCartItems: 50
};

let client: AppConfigurationClient | null = null;
let cachedFlags: Partial<FeatureFlags> = {};
let lastFetch: number = 0;
const CACHE_TTL = 60000; // 1 minute cache

// Skip Azure calls entirely in local dev mode
const isLocalMode = (): boolean => {
    return process.env.AUTH_MODE === 'local' ||
        (process.env.NODE_ENV === 'development' && !process.env.AZURE_TENANT_ID) ||
        (process.env.NODE_ENV === 'development' && process.env.AZURE_TENANT_ID === 'your-tenant-id');
};

const initializeClient = (): AppConfigurationClient | null => {
    if (client) return client;

    // In local mode, never try to connect to Azure
    if (isLocalMode()) {
        return null;
    }

    const connectionString = process.env.AZURE_APPCONFIG_CONNECTION_STRING;
    const endpoint = process.env.AZURE_APPCONFIG_ENDPOINT;

    try {
        if (connectionString && !connectionString.includes('your-')) {
            client = new AppConfigurationClient(connectionString);
            logger.info('App Configuration client initialized with connection string');
        } else if (endpoint && !endpoint.includes('your-')) {
            client = new AppConfigurationClient(endpoint, new DefaultAzureCredential());
            logger.info('App Configuration client initialized with managed identity');
        } else {
            logger.warn('Azure App Configuration not configured, using defaults');
            return null;
        }
        return client;
    } catch (error) {
        logger.error('Failed to initialize App Configuration client', { error });
        return null;
    }
};

export const getFeatureFlag = async <K extends keyof FeatureFlags>(
    flagName: K
): Promise<FeatureFlags[K]> => {
    // In local mode, always return defaults immediately
    if (isLocalMode()) {
        return DEFAULT_FLAGS[flagName];
    }

    // Check cache first
    const now = Date.now();
    if (now - lastFetch < CACHE_TTL && flagName in cachedFlags) {
        return cachedFlags[flagName] as FeatureFlags[K];
    }

    const appConfigClient = initializeClient();

    if (!appConfigClient) {
        return DEFAULT_FLAGS[flagName];
    }

    try {
        // Feature flags in App Configuration have a special key format
        const featureFlagKey = `.appconfig.featureflag/${flagName}`;
        const setting = await appConfigClient.getConfigurationSetting({
            key: featureFlagKey
        });

        if (setting.value) {
            const parsed = JSON.parse(setting.value);
            const value = parsed.enabled ?? DEFAULT_FLAGS[flagName];
            cachedFlags[flagName] = value;
            lastFetch = now;
            return value;
        }
    } catch (error: unknown) {
        // Check if it's a 404 error (feature flag not found)
        if (error instanceof Error && 'statusCode' in error && (error as { statusCode: number }).statusCode === 404) {
            logger.debug(`Feature flag not found: ${flagName}, using default`);
        } else {
            logger.warn(`Error fetching feature flag: ${flagName}`, { error });
        }
    }

    return DEFAULT_FLAGS[flagName];
};

export const getConfigValue = async (key: string, defaultValue: string = ''): Promise<string> => {
    const appConfigClient = initializeClient();

    if (!appConfigClient) {
        return defaultValue;
    }

    try {
        const setting = await appConfigClient.getConfigurationSetting({ key });
        return setting.value || defaultValue;
    } catch (error) {
        logger.warn(`Error fetching config value: ${key}`, { error });
        return defaultValue;
    }
};

export const getAllFeatureFlags = async (): Promise<FeatureFlags> => {
    const flags: FeatureFlags = { ...DEFAULT_FLAGS };

    await Promise.all(
        (Object.keys(DEFAULT_FLAGS) as Array<keyof FeatureFlags>).map(async (key) => {
            (flags as Record<keyof FeatureFlags, boolean | number>)[key] = await getFeatureFlag(key);
        })
    );

    return flags;
};

// Clear cache (useful for testing)
export const clearCache = (): void => {
    cachedFlags = {};
    lastFetch = 0;
};
