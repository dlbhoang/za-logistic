// server/routes/eupfin.js - Proxy cho Eupfin GPS API
import express from 'express';
import https from 'https';

const router = express.Router();

// Cấu hình Eupfin API
const EUPFIN_BASE_URL = 'https://gps-api.eup.net.vn/gateway2/zalogistics';
const EUPFIN_HEADERS = {
  'Consumer-Id': process.env.EUPFIN_CONSUMER_ID || 'QQnbP59SEjt4PEVaKr3I',
  'X-Eupfin-Api-Key': process.env.EUPFIN_API_KEY || '236799fb-1490-42af-b4cb-3399386c1cb4',
  'Content-Type': 'application/json',
};

/**
 * Helper: Gọi Eupfin API (HTTPS)
 */
function callEupfinAPI(endpoint, data = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${EUPFIN_BASE_URL}${endpoint}`);
    const options = {
      hostname: url.hostname,
      port: 443,
      path: url.pathname + url.search,
      method: 'POST',
      headers: EUPFIN_HEADERS,
      rejectUnauthorized: false, // TODO: Fix SSL cert validation nếu cần
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          resolve({ status: res.statusCode, data: json });
        } catch (err) {
          reject(new Error(`Parse error: ${err.message}`));
        }
      });
    });

    req.on('error', reject);
    req.write(JSON.stringify(data));
    req.end();
  });
}

/**
 * POST /api/gps/realtimeAll
 * Lấy vị trí hiện tại của tất cả xe
 */
router.post('/realtimeAll', async (req, res) => {
  try {
    const result = await callEupfinAPI('/realtimeAll', req.body || {});
    res.status(result.status || 200).json(result.data);
  } catch (err) {
    console.error('[Eupfin] realtimeAll error:', err.message);
    res.status(500).json({ error: 'Failed to fetch realtime data', details: err.message });
  }
});

/**
 * POST /api/gps/history
 * Lấy lịch sử hành trình của 1 xe (tối đa 7 ngày)
 */
router.post('/history', async (req, res) => {
  try {
    const result = await callEupfinAPI('/history', req.body || {});
    res.status(result.status || 200).json(result.data);
  } catch (err) {
    console.error('[Eupfin] history error:', err.message);
    res.status(500).json({ error: 'Failed to fetch history data', details: err.message });
  }
});

/**
 * POST /api/gps/distance
 * Lấy tổng quãng đường xe đi được (tối đa 1 tháng)
 */
router.post('/distance', async (req, res) => {
  try {
    const result = await callEupfinAPI('/distance', req.body || {});
    res.status(result.status || 200).json(result.data);
  } catch (err) {
    console.error('[Eupfin] distance error:', err.message);
    res.status(500).json({ error: 'Failed to fetch distance data', details: err.message });
  }
});

export default router;
