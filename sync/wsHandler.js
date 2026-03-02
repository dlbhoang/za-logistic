// server/sync/wsHandler.js - WebSocket handler cho server
import { WebSocketServer } from 'ws';

export class WSHandler {
  constructor(server, db) {
    this.server = server;
    this.db = db;
    this.clients = new Map(); // clientId -> { ws, data }
    this.dataVersions = new Map(); // fileId -> version
    this.wss = null;
  }

  /**
   * Initialize WebSocket with Express server
   */
  init() {
    try {
      this.wss = new WebSocketServer({ server: this.server });

      this.wss.on('connection', (ws) => {
        console.log('[WS] New client connected');

        ws.on('message', async (data) => {
          await this.handleMessage(ws, data);
        });

        ws.on('close', () => {
          this.handleClientDisconnect(ws);
        });

        ws.on('error', (error) => {
          console.error('[WS] Error:', error);
        });

        // Send welcome message
        ws.send(JSON.stringify({
          type: 'welcome',
          payload: { timestamp: Date.now() }
        }));
      });

      console.log('[WS] WebSocket server initialized');
      return this;
    } catch (error) {
      console.error('[WS] Failed to initialize:', error);
      throw error;
    }
  }

  /**
   * Handle incoming messages
   */
  async handleMessage(ws, data) {
    try {
      const message = JSON.parse(data);
      const { type, payload } = message;

      switch (type) {
        case 'sync':
          await this.handleSync(ws, payload);
          break;
        case 'fetch':
          await this.handleFetch(ws, payload);
          break;
        default:
          console.warn('[WS] Unknown message type:', type);
      }
    } catch (error) {
      console.error('[WS] Message error:', error);
      this.sendError(ws, error.message);
    }
  }

  /**
   * Handle sync from client
   */
  async handleSync(ws, payload) {
    const { clientId, changes, timestamp } = payload;

    console.log('[WS Sync] Received', changes.length, 'changes from client', clientId);

    const syncedIds = [];
    const versions = [];

    for (const change of changes) {
      const { id: changeId, fileId, type, data, metadata } = change;

      try {
        // Save change to database
        await this.db.saveChange({
          changeId,
          fileId,
          clientId,
          type,
          data,
          metadata,
          timestamp
        });

        // Update version
        const version = await this.db.getVersion(fileId);
        this.dataVersions.set(fileId, version);

        syncedIds.push(changeId);
        versions.push({ fileId, version });

        // Broadcast to other clients
        this.broadcastToOthers(ws, {
          type: 'sync',
          payload: {
            fileId,
            changes: [change],
            version,
            timestamp,
            source: 'client:' + clientId
          }
        });
      } catch (err) {
        console.error('[WS Sync] Error saving change:', err);
        this.sendConflict(ws, {
          changeId,
          fileId,
          conflictType: 'save_error',
          error: err.message
        });
      }
    }

    // Send ACK
    ws.send(JSON.stringify({
      type: 'ack',
      payload: {
        syncedIds,
        versions,
        timestamp: Date.now()
      }
    }));
  }

  /**
   * Handle fetch request
   */
  async handleFetch(ws, payload) {
    const { fileId, clientId } = payload;

    try {
      const data = await this.db.getData(fileId);
      const version = await this.db.getVersion(fileId);

      this.dataVersions.set(fileId, version);

      ws.send(JSON.stringify({
        type: 'fetch-response',
        payload: {
          fileId,
          data,
          version,
          timestamp: Date.now()
        }
      }));

      console.log('[WS Fetch] Sent', fileId, 'v' + version);
    } catch (error) {
      console.error('[WS Fetch] Error:', error);
      this.sendError(ws, error.message);
    }
  }

  /**
   * Broadcast to all clients except sender
   */
  broadcastToOthers(senderWs, message) {
    this.wss.clients.forEach((client) => {
      if (client !== senderWs && client.readyState === 1) {
        client.send(JSON.stringify(message));
      }
    });
  }

  /**
   * Broadcast to all clients
   */
  broadcastToAll(message) {
    this.wss.clients.forEach((client) => {
      if (client.readyState === 1) {
        client.send(JSON.stringify(message));
      }
    });
  }

  /**
   * Send error message
   */
  sendError(ws, message) {
    ws.send(JSON.stringify({
      type: 'error',
      payload: { message, timestamp: Date.now() }
    }));
  }

  /**
   * Send conflict message
   */
  sendConflict(ws, conflict) {
    ws.send(JSON.stringify({
      type: 'conflict',
      payload: { ...conflict, timestamp: Date.now() }
    }));
  }

  /**
   * Handle client disconnect
   */
  handleClientDisconnect(ws) {
    console.log('[WS] Client disconnected');
  }

  /**
   * Get connected clients count
   */
  getConnectedCount() {
    return this.wss.clients.size;
  }
}

export default WSHandler;
