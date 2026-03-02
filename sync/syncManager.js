// sync/syncManager.js - Quản lý đồng bộ dữ liệu real-time client-server
import { EventBus } from '../core/eventBus.js';

export class SyncManager {
  constructor(config = {}) {
    // derive defaults from global configuration if available
    const globalApiBase = window.API_BASE_URL || '';
    const globalApiPrefix = (window.API_CONFIG && window.API_CONFIG.API_PREFIX) || '/api/filejson/';
    const defaultApiBase = globalApiBase ? `${globalApiBase}${globalApiPrefix}` : 'http://localhost:3001/api/filejson/';
    const defaultWsUrl = window.WS_URL || (globalApiBase
      ? `${globalApiBase.replace(/^http/, globalApiBase.startsWith('https') ? 'wss' : 'ws')}/ws`
      : 'ws://localhost:3001/ws');

    this.config = {
      apiBaseUrl: config.apiBaseUrl || window.DATA_BASE_URL || defaultApiBase,
      wsUrl: config.wsUrl || defaultWsUrl,
      syncInterval: config.syncInterval || 5000, // 5s
      enableWebSocket: config.enableWebSocket !== false,
      enableAutoSync: config.enableAutoSync !== false,
      debounceTime: config.debounceTime || 1000,
      maxRetries: config.maxRetries || 3,
      retryDelay: config.retryDelay || 2000,
      ...config
    };

    this.bus = new EventBus();
    this.isConnected = false;
    this.isSyncing = false;
    this.pendingChanges = [];
    this.lastSyncTime = 0;
    this.syncTimer = null;
    this.debounceTimer = null;
    this.ws = null;
    this.retryCount = 0;
    this.clientId = this._generateClientId();
    this.versionMap = new Map(); // Track data versions
    this.listeners = new Map(); // Event listeners
  }

  /**
   * Initialize sync system
   */
  async init() {
    console.log('[SyncManager] Initializing with config:', this.config);
    
    if (this.config.enableWebSocket) {
      this._initWebSocket();
    }
    
    if (this.config.enableAutoSync) {
      this._startAutoSync();
    }
    
    this.emit('ready', { clientId: this.clientId });
    return this;
  }

  /**
   * Initialize WebSocket connection
   */
  _initWebSocket() {
    try {
      this.ws = new WebSocket(this.config.wsUrl);
      
      this.ws.onopen = () => {
        console.log('[WS] Connected to server');
        this.isConnected = true;
        this.retryCount = 0;
        this.emit('connected', { clientId: this.clientId });
        this._flushPendingChanges();
      };

      this.ws.onmessage = (event) => {
        this._handleWSMessage(event.data);
      };

      this.ws.onerror = (error) => {
        console.error('[WS] Error:', error);
        this.emit('error', { type: 'ws-error', error });
      };

      this.ws.onclose = () => {
        console.log('[WS] Disconnected from server');
        this.isConnected = false;
        this.emit('disconnected');
        this._reconnect();
      };
    } catch (err) {
      console.error('[SyncManager] WebSocket init failed:', err);
      this._reconnect();
    }
  }

  /**
   * Handle incoming WebSocket messages
   */
  _handleWSMessage(data) {
    try {
      const message = JSON.parse(data);
      const { type, payload } = message;

      switch (type) {
        case 'sync':
          this._handleRemoteSync(payload);
          break;
        case 'ack':
          this._handleAckMessage(payload);
          break;
        case 'conflict':
          this._handleConflict(payload);
          break;
        default:
          console.warn('[WS] Unknown message type:', type);
      }
    } catch (err) {
      console.error('[WS] Message parse error:', err);
    }
  }

  /**
   * Handle remote sync from server
   */
  _handleRemoteSync(payload) {
    const { fileId, changes, version, timestamp } = payload;
    
    console.log('[Sync] Received remote changes for', fileId, 'v' + version);
    
    // Update version
    this.versionMap.set(fileId, version);
    
    // Apply changes
    this.emit('remote-sync', {
      fileId,
      changes,
      version,
      timestamp,
      source: 'server'
    });
  }

  /**
   * Handle ACK for sent changes
   */
  _handleAckMessage(payload) {
    const { changeId, version, fileId } = payload;
    console.log('[Sync] ACK received for change', changeId);
    
    this.pendingChanges = this.pendingChanges.filter(c => c.id !== changeId);
    this.versionMap.set(fileId, version);
    
    this.emit('ack', { changeId, version, fileId });
  }

  /**
   * Handle conflict resolution
   */
  _handleConflict(payload) {
    const { fileId, changeId, conflictType, serverVersion, clientVersion } = payload;
    
    console.warn('[Sync] Conflict detected for', fileId, ':', conflictType);
    this.emit('conflict', {
      fileId,
      changeId,
      conflictType,
      serverVersion,
      clientVersion
    });
  }

  /**
   * Queue a change for sync
   */
  queueChange(fileId, change, metadata = {}) {
    const changeId = this._generateChangeId();
    const change_obj = {
      id: changeId,
      fileId,
      type: change.type || 'update',
      data: change,
      timestamp: Date.now(),
      clientId: this.clientId,
      version: this.versionMap.get(fileId) || 0,
      ...metadata
    };

    this.pendingChanges.push(change_obj);
    console.log('[Sync] Queued change:', changeId, 'for', fileId);

    // Debounce sync
    this._debouncedSync();

    this.emit('change-queued', change_obj);
    return changeId;
  }

  /**
   * Debounced sync
   */
  _debouncedSync() {
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.sync();
    }, this.config.debounceTime);
  }

  /**
   * Start auto sync timer
   */
  _startAutoSync() {
    if (this.syncTimer) return;
    
    this.syncTimer = setInterval(() => {
      if (this.pendingChanges.length > 0) {
        this.sync();
      }
    }, this.config.syncInterval);

    console.log('[SyncManager] Auto-sync started every', this.config.syncInterval, 'ms');
  }

  /**
   * Stop auto sync
   */
  stopAutoSync() {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
      console.log('[SyncManager] Auto-sync stopped');
    }
  }

  /**
   * Sync pending changes to server
   */
  async sync() {
    if (this.isSyncing || this.pendingChanges.length === 0) {
      return;
    }

    this.isSyncing = true;
    this.emit('sync-start', { count: this.pendingChanges.length });

    try {
      const changesToSync = [...this.pendingChanges];
      
      if (this.isConnected && this.ws) {
        // Send via WebSocket
        await this._syncViaWebSocket(changesToSync);
      } else {
        // Fallback to HTTP
        await this._syncViaHTTP(changesToSync);
      }

      this.lastSyncTime = Date.now();
      console.log('[Sync] Successfully synced', changesToSync.length, 'changes');
      
      this.emit('sync-complete', {
        count: changesToSync.length,
        timestamp: this.lastSyncTime
      });
    } catch (error) {
      console.error('[Sync] Error during sync:', error);
      this.emit('sync-error', { error });
      this._handleSyncError(error);
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Sync via WebSocket
   */
  async _syncViaWebSocket(changes) {
    return new Promise((resolve, reject) => {
      const message = {
        type: 'sync',
        payload: {
          clientId: this.clientId,
          changes: changes,
          timestamp: Date.now()
        }
      };

      const timeout = setTimeout(() => {
        reject(new Error('WebSocket sync timeout'));
      }, 10000);

      // Wait for ACK
      const onAck = () => {
        clearTimeout(timeout);
        this.removeListener('ack', onAck);
        resolve();
      };

      this.on('ack', onAck);
      this.ws.send(JSON.stringify(message));
    });
  }

  /**
   * Sync via HTTP (fallback)
   */
  async _syncViaHTTP(changes) {
    const response = await fetch(this.config.apiBaseUrl + 'sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-ID': this.clientId,
        'X-Version': String(this.versionMap.get(changes[0]?.fileId) || 0)
      },
      body: JSON.stringify({
        clientId: this.clientId,
        changes: changes,
        timestamp: Date.now()
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP sync failed: ${response.status}`);
    }

    const data = await response.json();
    
    // Update versions
    data.versions?.forEach(({ fileId, version }) => {
      this.versionMap.set(fileId, version);
    });

    // Remove synced changes
    const syncedIds = data.syncedIds || changes.map(c => c.id);
    this.pendingChanges = this.pendingChanges.filter(c => !syncedIds.includes(c.id));
  }

  /**
   * Flush pending changes
   */
  async _flushPendingChanges() {
    if (this.pendingChanges.length > 0) {
      console.log('[Sync] Flushing', this.pendingChanges.length, 'pending changes');
      await this.sync();
    }
  }

  /**
   * Handle sync errors
   */
  _handleSyncError(error) {
    this.retryCount++;
    if (this.retryCount < this.config.maxRetries) {
      console.log('[Sync] Retry', this.retryCount, 'after', this.config.retryDelay, 'ms');
      setTimeout(() => this.sync(), this.config.retryDelay);
    } else {
      console.error('[Sync] Max retries reached');
      this.emit('sync-failed', { error, retries: this.retryCount });
    }
  }

  /**
   * Reconnect WebSocket
   */
  _reconnect() {
    if (this.retryCount < this.config.maxRetries) {
      this.retryCount++;
      const delay = this.config.retryDelay * Math.pow(2, this.retryCount - 1);
      console.log('[WS] Reconnecting in', delay, 'ms (attempt', this.retryCount, ')');
      
      setTimeout(() => {
        this._initWebSocket();
      }, delay);
    }
  }

  /**
   * Fetch data from server
   */
  async fetchData(fileId) {
    try {
      const url = `${this.config.apiBaseUrl}${fileId}`;
      const response = await fetch(url, {
        headers: {
          'X-Client-ID': this.clientId
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch ${fileId}: ${response.status}`);
      }

      const data = await response.json();
      
      // Update version
      if (data.version) {
        this.versionMap.set(fileId, data.version);
      }

      this.emit('data-loaded', { fileId, data });
      return data;
    } catch (error) {
      console.error('[Sync] Fetch error:', error);
      this.emit('fetch-error', { fileId, error });
      throw error;
    }
  }

  /**
   * Push data to server
   */
  async pushData(fileId, data, metadata = {}) {
    try {
      const version = this.versionMap.get(fileId) || 0;
      const response = await fetch(`${this.config.apiBaseUrl}${fileId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-ID': this.clientId,
          'X-Version': String(version)
        },
        body: JSON.stringify({
          data,
          metadata,
          clientId: this.clientId,
          timestamp: Date.now()
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to push ${fileId}: ${response.status}`);
      }

      const result = await response.json();
      if (result.version) {
        this.versionMap.set(fileId, result.version);
      }

      this.emit('data-pushed', { fileId, result });
      return result;
    } catch (error) {
      console.error('[Sync] Push error:', error);
      this.emit('push-error', { fileId, error });
      throw error;
    }
  }

  /**
   * Event listener methods
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
    return () => this.removeListener(event, callback);
  }

  off(event, callback) {
    this.removeListener(event, callback);
  }

  removeListener(event, callback) {
    if (this.listeners.has(event)) {
      const callbacks = this.listeners.get(event);
      const index = callbacks.indexOf(callback);
      if (index !== -1) {
        callbacks.splice(index, 1);
      }
    }
  }

  emit(event, data) {
    console.log('[Emit]', event, data);
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach(cb => {
        try {
          cb(data);
        } catch (err) {
          console.error('[EventListener] Error in', event, ':', err);
        }
      });
    }
  }

  /**
   * Utility methods
   */
  _generateClientId() {
    let id = sessionStorage.getItem('CLIENT_ID');
    if (!id) {
      id = 'client_' + Date.now() + '_' + Math.random().toString(36).slice(2);
      sessionStorage.setItem('CLIENT_ID', id);
    }
    return id;
  }

  _generateChangeId() {
    return 'change_' + Date.now() + '_' + Math.random().toString(36).slice(2);
  }

  /**
   * Get sync status
   */
  getStatus() {
    return {
      connected: this.isConnected,
      syncing: this.isSyncing,
      pendingChanges: this.pendingChanges.length,
      lastSyncTime: this.lastSyncTime,
      clientId: this.clientId,
      versionMap: Object.fromEntries(this.versionMap)
    };
  }

  /**
   * Cleanup
   */
  destroy() {
    this.stopAutoSync();
    clearTimeout(this.debounceTimer);
    if (this.ws) {
      this.ws.close();
    }
    this.listeners.clear();
    console.log('[SyncManager] Destroyed');
  }
}

export default SyncManager;
