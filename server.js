// server/server.js - Express server chính + WebSocket
import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dataRoutes from './routes/data.js';
import authRoutes, { authMiddleware } from './routes/auth.js';
import finalDataRoutes from './routes/final-data.js';
import chuyenRoutes from './routes/chuyen.js';
import operationsRoutes from './routes/operations.js';
import eupfinRoutes from './routes/eupfin.js';
import { pool } from './db.js';
import { WSHandler } from './sync/wsHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const app = express();
const server = http.createServer(app);
const PORT = process.env.API_PORT || 3001;

// Expose environment configuration to frontend via /config.js
app.get('/config.js', (req, res) => {
  const apiUrl = process.env.FRONTEND_API_BASE_URL
    || `${process.env.API_SCHEME || 'http'}://${process.env.API_HOST || 'localhost'}:${process.env.API_PORT || 3001}`;
  res.type('application/javascript');
  res.send(`window.API_BASE_URL = ${JSON.stringify(apiUrl)};`);
});

// Middleware - CORS Configuration
// ✓ Support localhost:5501, 127.0.0.1:5501 (Live Server)
const corsOptions = {
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-version', 'x-api-key']
};

// Parse CORS_ORIGIN từ .env
const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:3001,http://127.0.0.1:3001,http://0.0.0.0:3001';
const allowedOrigins = corsOrigin === '*' 
  ? (origin) => true  // If wildcard is set, we can't use credentials mode
  : corsOrigin.split(',').map(o => o.trim());

corsOptions.origin = (origin, callback) => {
  // Allow requests with no origin (like mobile apps, curl, or server-to-server requests)
  if (!origin) {
    return callback(null, true);
  }
  // If allowedOrigins is a function (wildcard case), use it
  if (typeof allowedOrigins === 'function') {
    return callback(null, allowedOrigins(origin));
  }
  // Otherwise check if origin is in the list
  if (allowedOrigins.includes(origin)) {
    return callback(null, true);
  }
  console.warn(`[CORS] Rejected origin: ${origin}. Allowed: ${allowedOrigins.join(', ')}`);
  return callback(new Error('Not allowed by CORS'));
};

app.use(cors(corsOptions));
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));

// ✓ Handle preflight OPTIONS requests
app.options('*', cors());

// NOTE: static serving moved below so protected routes (/index.html) can require auth

// Protected routes - Yêu cầu đăng nhập
app.get('/admin', authMiddleware, (req, res) => {
  // Check if user is admin
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin only' });
  }
  res.sendFile(path.join(__dirname, '../frontend/admin.html'));
});

app.get('/admin.html', authMiddleware, (req, res) => {
  // Redirect old URLs to new clean URL
  res.redirect('/admin');
});

app.get('/index.html', authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// Serve the app under /quanly as an alternative entry path (keeps URL /quanly)
app.get('/quanly', authMiddleware, (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.get('/chamcong/index2.html', authMiddleware, (req, res) => {
  // attempt both expected locations in case server is running from a different parent folder
  const possible = [
    path.resolve(__dirname, '../frontend/chamcong/index2.html'),
    path.resolve(__dirname, '../chamcong/index2.html')
  ];
  for (const p of possible) {
    try {
      if (require('fs').existsSync(p)) {
        return res.sendFile(p);
      }
    } catch (_) {}
  }
  // fall back to first path (will trigger 404 if truly absent)
  res.sendFile(possible[0]);
});

// Login route - public, no auth required
app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/login.html'));
});

app.get('/login.html', (req, res) => {
  // Redirect old URL to new clean URL
  res.redirect('/login');
});

// Routes
app.use('/api/filejson', dataRoutes);
app.use('/api/data', dataRoutes);  // ← Mount data routes cho POST/PUT
app.use('/api/data', operationsRoutes);  // ← Mount operations routes (edit, filter, sort, format)
app.use('/api', finalDataRoutes);     // ← Mount final_data.json endpoint for chamcong
app.use('/api/auth', authRoutes);  // ← Mount auth routes
app.use('/api/gps', eupfinRoutes);  // ← Mount Eupfin GPS routes
chuyenRoutes(app, { authMiddleware });  // ← Mount chuyen routes (/api/chuyen/*)

// Mount static files also under /quanly so resource URLs become /quanly/xxx
app.use('/quanly', express.static(path.join(__dirname, '../frontend')));

// Public assets inside chamcong (manifest, icons) should be accessible without auth
app.get('/chamcong/chamcong.webmanifest', (req, res) => {
  res.sendFile(path.resolve(__dirname, '../frontend/chamcong/chamcong.webmanifest'));
});
app.get('/favicon.ico', (req, res) => {
  // serve logo.svg as favicon placeholder
  res.sendFile(path.resolve(__dirname, '../frontend/assets/logo.svg'));
});

// Serve chamcong directory with authentication middleware for everything else
app.use('/chamcong', authMiddleware, express.static(path.join(__dirname, '../frontend/chamcong')));
// also allow legacy folder layout (some deployments keep chamcong at project root)
app.use('/chamcong', authMiddleware, express.static(path.join(__dirname, '../chamcong')));

// Redirect root to login page
app.get('/', (req, res) => {
  return res.redirect('/login');
});

// Static files serving - phục vụ HTML, CSS, JS từ thư mục `frontend`
app.use(express.static(path.join(__dirname, '../frontend')));  // Serve login.html, index.html, chamcong/ từ frontend directory

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ 
    error: err.message || 'Internal Server Error',
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

// Start server
async function startServer() {
  // Try DB connection but don't fail startup if DB is unavailable (helpful for local UI testing)
  let dbAvailable = false;
  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    dbAvailable = true;
    console.log('✓ MySQL database connected');
  } catch (err) {
    console.warn('⚠️ MySQL database not available, continuing without DB features:', err.message);
  }

  if (dbAvailable) {
    // Initialize WebSocket handler that depends on DB
    const dbHelper = {
      saveChange: async (change) => {
        const { changeId, fileId, clientId, type, data, metadata, timestamp } = change;
        const conn = await pool.getConnection();
        try {
          await conn.query(
            'INSERT INTO sync_changes (change_id, file_id, client_id, type, data, metadata, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [changeId, fileId, clientId, type, JSON.stringify(data), JSON.stringify(metadata), new Date(timestamp)]
          );
        } finally {
          conn.release();
        }
      },
      getData: async (fileId) => {
        const conn = await pool.getConnection();
        try {
          const [rows] = await conn.query('SELECT data FROM files WHERE id = ?', [fileId]);
          return rows[0]?.data || null;
        } finally {
          conn.release();
        }
      },
      getVersion: async (fileId) => {
        const conn = await pool.getConnection();
        try {
          const [rows] = await conn.query('SELECT MAX(version) as version FROM files WHERE id = ?', [fileId]);
          return rows[0]?.version || 0;
        } finally {
          conn.release();
        }
      }
    };

    const wsHandler = new WSHandler(server, dbHelper);
    wsHandler.init();

    server.listen(PORT, '0.0.0.0', () => {
      console.log(`✓ Server running on http://0.0.0.0:${PORT}`);
      console.log(`✓ Data API available at http://0.0.0.0:${PORT}/api/filejson/`);
      console.log(`✓ WebSocket available at ws://0.0.0.0:${PORT}`);
    });
  } else {
    // Start server without DB-backed features (useful for UI dev & static preview)
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`✓ Server running (DB unavailable) on http://0.0.0.0:${PORT}`);
      console.log(`✓ Static frontend served from /frontend`);
      console.log(`⚠️ Some API or WebSocket features will be disabled until DB is available.`);
    });
  }
}

startServer();

export default app;
