// config/syncConfig.js - Sync configuration và utilities
export const syncConfig = {
  // Server Configuration
  server: {
    protocol: 'http', // 'http' or 'https'
    host: 'localhost',
    port: 3001,
    apiPrefix: '/api/filejson'
  },

  // WebSocket Configuration
  websocket: {
    enabled: true,
    protocol: 'ws', // 'ws' or 'wss'
    host: 'localhost',
    port: 3001,
    reconnectAttempts: 5,
    reconnectDelay: 2000
  },

  // Sync Behavior
  sync: {
    enabled: true,
    interval: 5000, // Auto-sync interval in ms
    debounceTime: 1000, // Debounce user changes in ms
    maxRetries: 3,
    retryDelay: 2000,
    timeout: 10000 // Request timeout in ms
  },

  // Conflict Resolution
  conflict: {
    strategy: 'client-wins', // 'client-wins', 'server-wins', 'manual'
    autoResolve: true,
    keepBothVersions: false
  },

  // Storage
  storage: {
    enableLocalCache: true,
    cacheExpiry: 3600000, // 1 hour
    maxCacheSize: 52428800 // 50MB
  },

  // Logging
  logging: {
    enabled: true,
    level: 'info', // 'debug', 'info', 'warn', 'error'
    logToConsole: true,
    logToServer: false
  },

  // Features
  features: {
    enableOfflineMode: true,
    enableChangeTracking: true,
    enableVersionControl: true,
    enableCollaborativeEditing: true
  }
};

/**
 * Build API URL from config
 */
export function buildApiUrl() {
  const { protocol, host, port, apiPrefix } = syncConfig.server;
  return `${protocol}://${host}:${port}${apiPrefix}/`;
}

/**
 * Build WebSocket URL from config
 */
export function buildWSUrl() {
  const { protocol, host, port } = syncConfig.websocket;
  return `${protocol}://${host}:${port}`;
}

/**
 * Get sync config from environment or localStorage
 */
export function loadSyncConfig() {
  // Try to load from localStorage first
  try {
    const saved = localStorage.getItem('SYNC_CONFIG');
    if (saved) {
      const config = JSON.parse(saved);
      Object.assign(syncConfig, config);
      console.log('[SyncConfig] Loaded from localStorage');
    }
  } catch (e) {
    console.warn('[SyncConfig] Failed to load from localStorage:', e);
  }

  // Override with environment variables if available
  if (typeof window !== 'undefined') {
    if (window.API_CONFIG) {
      syncConfig.server = Object.assign(syncConfig.server, window.API_CONFIG);
    }
    if (window.DATA_BASE_URL) {
      try {
        const url = new URL(window.DATA_BASE_URL);
        syncConfig.server.protocol = url.protocol.replace(':', '');
        syncConfig.server.host = url.hostname;
        syncConfig.server.port = url.port ? parseInt(url.port, 10) : (url.protocol === 'https:' ? 443 : 80);
      } catch (e) {
        console.warn('[SyncConfig] Failed to parse DATA_BASE_URL:', e);
      }
    }
    if (window.WS_URL) {
      try {
        const url = new URL(window.WS_URL);
        syncConfig.websocket.protocol = url.protocol.replace(':', '');
        syncConfig.websocket.host = url.hostname;
        syncConfig.websocket.port = url.port ? parseInt(url.port, 10) : 80;
      } catch (e) {
        console.warn('[SyncConfig] Failed to parse WS_URL:', e);
      }
    }
  }

  return syncConfig;
}

/**
 * Save sync config to localStorage
 */
export function saveSyncConfig(config) {
  try {
    Object.assign(syncConfig, config);
    localStorage.setItem('SYNC_CONFIG', JSON.stringify(syncConfig));
    console.log('[SyncConfig] Saved to localStorage');
    return true;
  } catch (e) {
    console.error('[SyncConfig] Failed to save:', e);
    return false;
  }
}

/**
 * Reset sync config to defaults
 */
export function resetSyncConfig() {
  try {
    localStorage.removeItem('SYNC_CONFIG');
    console.log('[SyncConfig] Reset to defaults');
    return true;
  } catch (e) {
    console.error('[SyncConfig] Failed to reset:', e);
    return false;
  }
}

// Load config on module initialization
loadSyncConfig();

export default syncConfig;
