// routes/chuyen.js - API tính chuyến (server-side, ẩn code khỏi client)
import { pool } from '../db.js';

export default function registerChuyenRoutes(app, options = {}) {
  const { authMiddleware } = options;

  /**
   * POST /api/chuyen/compute
   * Tính chuyến từ logchuyen cho tháng/năm
   * Body: { thang: number, nam: number }
   * Returns: { headers: [], data: [[...]], count: number }
   */
  app.post('/api/chuyen/compute', authMiddleware || ((req, res, next) => next()), async (req, res) => {
    try {
      const { thang, nam } = req.body;
      if (!thang || !nam) {
        return res.status(400).json({ error: 'Thiếu thang hoặc nam' });
      }

      // Query logchuyen từ database
      const [rows] = await pool.query(
        `SELECT * FROM logchuyen WHERE MONTH(ngay) = ? AND YEAR(ngay) = ?`,
        [thang, nam]
      );

      // Header output (14 cột)
      const headers = [
        'ID chuyến', 'Ngày', 'Khách hàng', 'Nơi nhận', 'Nơi giao', 'ĐVT', 'Số lượng', 'Số xe',
        'Tên tài xế', 'Tên phụ xe', 'Ca', 'Mã NV (TX)', 'Mã NV (PX)', 'Note'
      ];

      // Transform từ logchuyen rows sang output format
      const data = rows.map(r => [
        r.id_chuyen || '',
        r.ngay ? new Date(r.ngay).toLocaleDateString('vi-VN') : '',
        r.khach_hang || '',
        r.noi_nhan || '',
        r.noi_giao || '',
        r.dvt || '',
        r.so_luong || '',
        r.so_xe || '',
        r.ten_tai_xe || r.ten_nv || '',
        r.ten_phu_xe || '',
        r.ca || '',
        r.ma_nv_tx || r.ma_nv || '',
        r.ma_nv_px || '',
        r.ghi_chu || ''
      ]);

      console.log(`[Chuyen API] Computed ${data.length} rows for ${thang}/${nam}`);

      res.json({
        success: true,
        headers,
        data,
        count: data.length,
        thang,
        nam
      });
    } catch (err) {
      console.error('[Chuyen API] Error:', err.message);
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * GET /api/chuyen/logchuyen
   * Lấy raw logchuyen data (headers + rows)
   * Query: ?thang=2&nam=2026
   */
  app.get('/api/chuyen/logchuyen', authMiddleware || ((req, res, next) => next()), async (req, res) => {
    try {
      const { thang, nam } = req.query;
      if (!thang || !nam) {
        return res.status(400).json({ error: 'Thiếu thang hoặc nam' });
      }

      const [rows] = await pool.query(
        `SELECT * FROM logchuyen WHERE MONTH(ngay) = ? AND YEAR(ngay) = ?`,
        [thang, nam]
      );

      // Tạo headers từ column names
      const headers = rows.length > 0
        ? Object.keys(rows[0])
        : ['id', 'id_chuyen', 'ngay', 'ma_nv', 'ten_nv', 'ca', 'so_xe', 'chuc_vu', 'khach_hang', 'noi_nhan', 'noi_giao', 'dvt', 'so_luong', 'ten_tai_xe', 'ten_phu_xe', 'ma_nv_tx', 'ma_nv_px', 'trang_thai', 'ghi_chu'];

      // Convert rows to array format
      const data = rows.map(r => Object.values(r).map(v => (v === null ? '' : String(v))));

      console.log(`[Logchuyen API] Retrieved ${data.length} rows for ${thang}/${nam}`);

      res.json({
        success: true,
        headers,
        data,
        count: data.length
      });
    } catch (err) {
      console.error('[Logchuyen API] Error:', err.message);
      res.status(500).json({ error: err.message });
    }
  });
}
