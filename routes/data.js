// server/routes/data.js - API endpoint cho dữ liệu tháng
import express from 'express';
import { query } from '../db.js';

const router = express.Router();

// ✓ Thêm CORS headers vào tất cả routes
router.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, x-version, x-api-key');
  res.header('Access-Control-Allow-Credentials', 'true');
  
  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// utility used when the server needs to supply a professional employee code.
// if caller passes a valid "NV1234" string we return it unchanged, otherwise
// we look up the highest existing NV code in the table and increment it.
async function nextMaNv(base) {
  if (base && /^NV\d+$/.test(base)) return base;
  try {
    const rows = await query(`SELECT ma_nv FROM nhanvien WHERE ma_nv LIKE 'NV%' ORDER BY ma_nv DESC LIMIT 1`);
    let nextNum = 1;
    if (rows.length && rows[0].ma_nv) {
      const m = rows[0].ma_nv.match(/^NV(\d+)$/);
      if (m && m[1]) nextNum = Number(m[1]) + 1;
    }
    return 'NV' + String(nextNum).padStart(4, '0');
  } catch (e) {
    console.warn('[data] nextMaNv failed, using random', e.message);
    const rand = Math.floor(1000 + Math.random() * 9000);
    return 'NV' + rand;
  }
}

// =========== GET /api/filejson/Logchuyen_MM_YYYY.json ===========
router.get('/Logchuyen_:mm(\\d{2})_:yyyy(\\d{4})\\.json', async (req, res) => {
  try {
    const { mm, yyyy } = req.params;
    const thang = parseInt(mm, 10);
    const nam = parseInt(yyyy, 10);

    let rows = [];
    try {
      rows = await query(
        `SELECT * FROM logchuyen WHERE MONTH(ngay) = ? AND YEAR(ngay) = ? ORDER BY ngay ASC`,
        [thang, nam]
      );
    } catch (dbErr) {
      console.warn(`[Logchuyen] DB query failed for ${thang}/${nam}:`, dbErr.message);
      // Return empty data instead of error
      rows = [];
    }

    console.log(`[Logchuyen] Query for ${thang}/${nam}: returned ${rows?.length || 0} rows`);

    // Return 14-column structure aligned with sheet template
    const headers = [
      'ID chuyến','Ngày','Khách hàng','Nơi nhận','Nơi giao','ĐVT','Số lượng','Số xe',
      'Tên tài xế','Tên phụ xe','Ca','Mã NV (TX)','Mã NV (PX)','Note'
    ];

    const data = rows.map(r => [
      r.id_chuyen || '',
      r.ngay ? new Date(r.ngay).toISOString().slice(0, 19) : '',
      r.khach_hang || '',
      r.noi_nhan || r.dia_diem_di || '',
      r.noi_giao || r.dia_diem_den || '',
      r.dvt || '',
      r.so_luong != null ? String(r.so_luong) : '',
      r.so_xe || '',
      r.ten_tai_xe || r.ten_nv || '',
      r.ten_phu_xe || '',
      r.ca || '',
      r.ma_nv_tx || r.ma_nv || '',
      r.ma_nv_px || '',
      r.ghi_chu || ''
    ]);

    const fmt = await getFmtForTable('logchuyen', data.length, headers.length).catch(() => ({}));

    res.json({ headers, data, fmt, version: Date.now() });
  } catch (err) {
    console.error('Error loading logchuyen:', err.message, err.stack);
    res.status(500).json({ 
      error: 'Failed to load logchuyen',
      message: err.message,
      headers: ['ID chuyến','Ngày','Khách hàng','Nơi nhận','Nơi giao','ĐVT','Số lượng','Số xe','Tên tài xế','Tên phụ xe','Ca','Mã NV (TX)','Mã NV (PX)','Note'],
      data: [],
      fmt: {}
    });
  }
});

// =========== GET /api/filejson/Chamcong_MM_YYYY.json ===========
router.get('/Chamcong_:mm(\\d{2})_:yyyy(\\d{4})\\.json', async (req, res) => {
  try {
    const { mm, yyyy } = req.params;
    const thang = parseInt(mm, 10);
    const nam = parseInt(yyyy, 10);

    let rows = [];
    try {
      rows = await query(
        `SELECT * FROM chamcong WHERE MONTH(gio) = ? AND YEAR(gio) = ? ORDER BY gio ASC`,
        [thang, nam]
      );
    } catch (dbErr) {
      console.warn(`[Chamcong] DB query failed for ${thang}/${nam}:`, dbErr.message);
      rows = [];
    }

    console.log(`[Chamcong] Query for ${thang}/${nam}: returned ${rows?.length || 0} rows`);

    const headers = [
      'Ngày', 'Mã NV', 'Tên nhân viên', 'Ca', 'Số xe', 'Chức vụ',
      'Giờ vào', 'Giờ ra', 'Ghi chú', 'Vị trí', '#'
    ];

    const data = rows.map(r => [
      r.ngay ? r.ngay.toISOString().split('T')[0] : '',
      r.ma_nv || '',
      r.ten_nv || '',
      r.ca || '',
      r.so_xe || '',
      r.chuc_vu || '',
      r.gio_vao ? r.gio_vao.toString().slice(0, 5) : '',
      r.gio_ra ? r.gio_ra.toString().slice(0, 5) : '',
      r.ghi_chu || '',
      r.vi_tri || '',
      r.hash || ''
    ]);

    const fmt = await getFmtForTable('chamcong', data.length, headers.length).catch(() => ({}));

    res.json({ headers, data, fmt, version: Date.now() });
  } catch (err) {
    console.error('Error loading chamcong:', err.message, err.stack);
    res.status(500).json({ 
      error: 'Failed to load chamcong',
      message: err.message,
      headers: ['Ngày', 'Mã NV', 'Tên nhân viên', 'Ca', 'Số xe', 'Chức vụ', 'Giờ vào', 'Giờ ra', 'Ghi chú', 'Vị trí', '#'],
      data: [],
      fmt: {}
    });
  }
});

// =========== GET /api/filejson/Congno_MM_YYYY.json ===========
router.get('/Congno_:mm(\\d{2})_:yyyy(\\d{4})\\.json', async (req, res) => {
  try {
    const { mm, yyyy } = req.params;
    const thang = parseInt(mm, 10);
    const nam = parseInt(yyyy, 10);

    const rows = await query(
      `SELECT * FROM congno WHERE MONTH(ngay) = ? AND YEAR(ngay) = ? ORDER BY ngay ASC`,
      [thang, nam]
    );

    console.log(`[Congno] Query for ${thang}/${nam}: returned ${rows?.length || 0} rows`);

    const headers = ['Ngày', 'Mã NV', 'Tên NV', 'Tiền nợ', 'Lý do', 'Trạng thái', 'Ghi chú'];

    const data = rows.map(r => [
      r.ngay ? new Date(r.ngay).toISOString().slice(0, 19) : '',
      r.ma_nv || '',
      r.ten_nv || '',
      r.tien_no ? String(r.tien_no) : '0',
      r.ly_do || '',
      r.trang_thai || '',
      r.ghi_chu || ''
    ]);

    const fmt = await getFmtForTable('congno', data.length, headers.length);
    res.json({ headers, data, fmt, version: Date.now() });
  } catch (err) {
    console.error('Error loading congno:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// =========== GET /api/filejson/Luong_MM_YYYY.json ===========
router.get('/Luong_:mm(\\d{2})_:yyyy(\\d{4})\\.json', async (req, res) => {
  try {
    const { mm, yyyy } = req.params;
    const thang = parseInt(mm, 10);
    const nam = parseInt(yyyy, 10);

    const rows = await query(
      `SELECT * FROM luong WHERE thang = ? AND nam = ? ORDER BY ma_nv ASC`,
      [thang, nam]
    );

    const headers = [
      'Mã NV', 'Tên NV', 'Lương cơ bản', 'Phụ cấp', 'Thưởng', 'Trừ', 'Lương thực tế', 'Ghi chú'
    ];

    const data = rows.map(r => [
      r.ma_nv || '',
      r.ten_nv || '',
      r.luong_co_ban ? String(r.luong_co_ban) : '0',
      r.phu_cap ? String(r.phu_cap) : '0',
      r.thuong ? String(r.thuong) : '0',
      r.tru ? String(r.tru) : '0',
      r.luong_thuc_te ? String(r.luong_thuc_te) : '0',
      r.ghi_chu || ''
    ]);

    const fmt = await getFmtForTable('luong', data.length, headers.length);
    res.json({ headers, data, fmt, version: Date.now() });
  } catch (err) {
    console.error('Error loading luong:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// =========== GET /api/filejson/Chuyen_MM_YYYY.json ===========
router.get('/Chuyen_:mm(\\d{2})_:yyyy(\\d{4})\\.json', async (req, res) => {
  try {
    const { mm, yyyy } = req.params;
    const thang = parseInt(mm, 10);
    const nam = parseInt(yyyy, 10);

    const rows = await query(
      `SELECT * FROM chuyen WHERE thang = ? AND nam = ? ORDER BY ma_nv ASC`,
      [thang, nam]
    );

    const headers = ['Mã NV', 'Tên NV', 'Số xe', 'Số chuyến', 'KM đi', 'KM về', 'Tổng KM', 'Tiền chuyến', 'Ghi chú'];

    const data = rows.map(r => [
      r.ma_nv || '',
      r.ten_nv || '',
      r.so_xe || '',
      r.so_chuyen ? String(r.so_chuyen) : '0',
      r.km_di ? String(r.km_di) : '0',
      r.km_ve ? String(r.km_ve) : '0',
      r.tong_km ? String(r.tong_km) : '0',
      r.tien_chuyen ? String(r.tien_chuyen) : '0',
      r.ghi_chu || ''
    ]);

    const fmt = await getFmtForTable('chuyen', data.length, headers.length);
    res.json({ headers, data, fmt, version: Date.now() });
  } catch (err) {
    console.error('Error loading chuyen:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// =========== PUT /api/filejson/final_data.json - Update reference data ===========
// ⚠️ PHẢI đặt TRƯỚC router.put('/:fileName') vì Express match từ trên xuống
router.put('/final_data.json', async (req, res) => {
  try {
    const { sheets } = req.body;

    // Update khachhang
    if (sheets.khachhang) {
      for (const row of sheets.khachhang.data) {
        const [ma_kh, ten_kh, dia_chi, dien_thoai, email] = row;
        await query(
          `INSERT INTO khachhang (ma_kh, ten_kh, dia_chi, dien_thoai, email) 
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE ten_kh = VALUES(ten_kh), dia_chi = VALUES(dia_chi), 
           dien_thoai = VALUES(dien_thoai), email = VALUES(email)`,
          [ma_kh, ten_kh, dia_chi, dien_thoai, email]
        );
      }
    }

    // Update nhanvien
    if (sheets.nhanvien) {
      for (let row of sheets.nhanvien.data) {
        let [ma_nv, ten_nv, chuc_vu, dien_thoai, email, cccd, ngay_sinh, dia_chi] = row;
        // if the ID got mangled in the sheet, replace with new professional one
        if (!/^NV\d+$/.test(ma_nv)) {
          const newId = await nextMaNv();
          console.warn('[data] replacing invalid ma_nv', ma_nv, '->', newId);
          ma_nv = newId;
        }
        await query(
          `INSERT INTO nhanvien (ma_nv, ten_nv, chuc_vu, so_dien_thoai, email, so_can_cuoc, ngay_sinh, dia_chi) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE ten_nv = VALUES(ten_nv), chuc_vu = VALUES(chuc_vu), 
           so_dien_thoai = VALUES(so_dien_thoai), email = VALUES(email)`,
          [ma_nv, ten_nv, chuc_vu, dien_thoai, email, cccd, ngay_sinh || null, dia_chi]
        );
      }
    }

    // Update phuongtien
    if (sheets.phuongtien) {
      for (const row of sheets.phuongtien.data) {
        const [so_xe, loai_xe, bien_so_cap, trang_thai] = row;
        await query(
          `INSERT INTO phuongtien (so_xe, loai_xe, bien_so_cap, trang_thai) 
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE loai_xe = VALUES(loai_xe), bien_so_cap = VALUES(bien_so_cap), 
           trang_thai = VALUES(trang_thai)`,
          [so_xe, loai_xe, bien_so_cap, trang_thai]
        );
      }
    }

    res.json({ success: true, version: Date.now() });
  } catch (err) {
    console.error('Error saving final_data:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// =========== PUT /api/filejson/<file>.json - Cập nhật dữ liệu tháng ===========
router.put('/:fileName', async (req, res) => {
  try {
    const { fileName } = req.params;
    const { headers, data, fmt } = req.body;
    const version = parseInt(req.headers['x-version'] || '0');

    console.log(`[PUT] ${fileName} - ${data?.length || 0} rows, ${headers?.length || 0} headers`);

    // Parse tên file để xác định bảng & tháng/năm
    const match = fileName.match(/^(\w+)_(\d{2})_(\d{4})\.json$/);
    if (!match) {
      return res.status(400).json({ error: 'Invalid file format' });
    }

    const [, prefix, mm, yyyy] = match;
    const thang = parseInt(mm, 10);
    const nam = parseInt(yyyy, 10);

    // Ánh xạ prefix → table
    const tableMap = {
      'Logchuyen': 'logchuyen',
      'Chamcong': 'chamcong',
      'Congno': 'congno',
      'Luong': 'luong',
      'Chuyen': 'chuyen'
    };

    const table = tableMap[prefix];
    if (!table) {
      return res.status(400).json({ error: `Unsupported table: ${prefix}` });
    }

    // Xóa dữ liệu cũ
    if (table === 'logchuyen' || table === 'chamcong' || table === 'congno') {
      await query(
        `DELETE FROM ${table} WHERE MONTH(${table === 'chamcong' ? 'gio' : 'ngay'}) = ? AND YEAR(${table === 'chamcong' ? 'gio' : 'ngay'}) = ?`,
        [thang, nam]
      );
    } else {
      await query(
        `DELETE FROM ${table} WHERE thang = ? AND nam = ?`,
        [thang, nam]
      );
    }

    // Insert dữ liệu mới - skip empty rows
    for (const [idx, row] of data.entries()) {
      // Skip rows where all cells are empty
      const isEmptyRow = !row || row.length === 0 || row.every(cell => cell === null || cell === undefined || cell === '');
      if (isEmptyRow) continue;
      
      if (idx === 0 && !isEmptyRow) {
        console.log(`[Row 1] First non-empty row:`, row.slice(0, 5));
      }
      
      try {
        await insertRowToTable(table, row, headers, thang, nam);
      } catch (err) {
        // If there's an error, log which row and what the first cell was
        console.error(`Error at row ${idx + 1}:`, 'First cell:', row[0], 'Full row:', row.slice(0, 5));
        console.error(`Error details:`, err.message);
        throw err;
      }
    }

    // Lưu formatting nếu client gửi thông tin
    if (fmt && typeof fmt === 'object') {
      await saveFmtForTable(table, fmt, headers.length);
    }

    // Cập nhật version
    await query(
      `INSERT INTO data_version (table_name, version_num) VALUES (?, ?) 
       ON DUPLICATE KEY UPDATE version_num = VALUES(version_num), last_modified = NOW()`,
      [table, Date.now()]
    );

    res.json({ success: true, version: Date.now() });
  } catch (err) {
    console.error('Error saving:', err.message);
    // nếu thông báo liên quan đến ngày/giờ, trả 400
    const statusCode = /ngày[/ ]giờ|ngày không hợp lệ|cột ngày/.test(err.message) ? 400 : 500;
    res.status(statusCode).json({ error: err.message });
  }
});

// =========== GET /api/filejson/Mucluong.json ===========
router.get('/Mucluong.json', async (req, res) => {
  try {
    const rows = await query(`SELECT * FROM mucluong ORDER BY ma_nv ASC`);
    
    const headers = [
      'Mã NV', 'Tên NV', 'Chức vụ', 'Lương cơ bản', 'Phụ cấp', 'Tính từ tháng'
    ];

    const data = rows.map(r => [
      r.ma_nv || '',
      r.ten_nv || '',
      r.chuc_vu || '',
      r.luong_co_ban ? String(r.luong_co_ban) : '0',
      r.phu_cap ? String(r.phu_cap) : '0',
      r.tinh_tu_thang ? r.tinh_tu_thang.toString() : ''
    ]);

    res.json({
      headers,
      data,
      version: Date.now()
    });
  } catch (err) {
    console.error('Error loading Mucluong:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// =========== GET /api/filejson/final_data.json ===========
router.get('/final_data.json', async (req, res) => {
  try {
    const sheets = {};

    // Load khachhang
    try {
      const khachhangs = await query(`SELECT * FROM khachhang ORDER BY ma_kh ASC`);
      sheets.khachhang = {
        headers: ['Mã KH', 'Tên KH', 'Địa chỉ', 'Điện thoại', 'Email'],
        data: khachhangs.map(r => [
          r.ma_kh || '',
          r.ten_kh || '',
          r.dia_chi || '',
          r.dien_thoai || '',
          r.email || ''
        ])
      };
    } catch (err) {
      console.warn('[final_data] khachhang query failed:', err.message);
      sheets.khachhang = {
        headers: ['Mã KH', 'Tên KH', 'Địa chỉ', 'Điện thoại', 'Email'],
        data: []
      };
    }

    // Load nhanvien
    try {
      const nhanviens = await query(`SELECT * FROM nhanvien WHERE trang_thai = 'active' ORDER BY ma_nv ASC`);
      sheets.nhanvien = {
        headers: ['Mã NV', 'Tên NV', 'Chức vụ', 'SĐT', 'Email', 'CCCD', 'Ngày sinh', 'Địa chỉ'],
        data: nhanviens.map(r => [
          r.ma_nv || '',
          r.ten_nv || '',
          r.chuc_vu || '',
          r.so_dien_thoai || '',
          r.email || '',
          r.so_can_cuoc || '',
          r.ngay_sinh ? r.ngay_sinh.toISOString().split('T')[0] : '',
          r.dia_chi || ''
        ])
      };
    } catch (err) {
      console.warn('[final_data] nhanvien query failed:', err.message);
      sheets.nhanvien = {
        headers: ['Mã NV', 'Tên NV', 'Chức vụ', 'SĐT', 'Email', 'CCCD', 'Ngày sinh', 'Địa chỉ'],
        data: []
      };
    }

    // Load phuongtien
    try {
      const phuongtiens = await query(`SELECT * FROM phuongtien WHERE trang_thai = 'active' ORDER BY so_xe ASC`);
      sheets.phuongtien = {
        headers: ['Số xe', 'Loại xe', 'Biển số cấp', 'Trạng thái'],
        data: phuongtiens.map(r => [
          r.so_xe || '',
          r.loai_xe || '',
          r.bien_so_cap || '',
          r.trang_thai || ''
        ])
      };
    } catch (err) {
      console.warn('[final_data] phuongtien query failed:', err.message);
      sheets.phuongtien = {
        headers: ['Số xe', 'Loại xe', 'Biển số cấp', 'Trạng thái'],
        data: []
      };
    }

    // Load mucluong (mức lương)
    try {
      const mucluongs = await query(`SELECT * FROM mucluong ORDER BY ma_nv ASC`);
      sheets.mucluong = {
        headers: ['Mã NV', 'Tên NV', 'Chức vụ', 'Lương cơ bản', 'Phụ cấp', 'Tính từ tháng'],
        data: mucluongs.map(r => [
          r.ma_nv || '',
          r.ten_nv || '',
          r.chuc_vu || '',
          r.luong_co_ban ? String(r.luong_co_ban) : '0',
          r.phu_cap ? String(r.phu_cap) : '0',
          r.tinh_tu_thang ? r.tinh_tu_thang.toString() : ''
        ])
      };
    } catch (err) {
      console.warn('[final_data] mucluong query failed:', err.message);
      sheets.mucluong = {
        headers: ['Mã NV', 'Tên NV', 'Chức vụ', 'Lương cơ bản', 'Phụ cấp', 'Tính từ tháng'],
        data: []
      };
    }

    res.json({ sheets, version: Date.now() });
  } catch (err) {
    console.error('Error loading final_data:', err.message, err.stack);
    res.status(500).json({ 
      error: 'Failed to load final_data',
      message: err.message,
      sheets: { khachhang: { headers: [], data: [] }, nhanvien: { headers: [], data: [] }, phuongtien: { headers: [], data: [] }, mucluong: { headers: [], data: [] } }
    });
  }
});

// =========== Helper Functions ===========

async function insertRowToTable(table, row, headers, thang, nam) {
  // helper to turn various inputs into a MySQL DATETIME string or null
  function normalizeDatetime(val) {
    if (val === undefined || val === null || val === '') return null;

    val = String(val).trim();
    if (!val) return null;
    console.log('[normalizeDatetime] parsing', val);

    // helper to format a Date object in local YYYY-MM-DD HH:mm:ss
    function formatLocal(d) {
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    }

    // Explicitly parse YYYY-MM-DD and YYYY-MM-DD HH:MM:SS formats
    const isoMatch = val.match(/^([\d]{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (isoMatch) {
      const [, year, month, day, hour, minute, second] = isoMatch;
      console.log('[normalizeDatetime] isoMatch', {year,month,day});
      const d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
      if (!isNaN(d.getTime())) {
        if (hour && minute) {
          // Time was provided, use it
          d.setHours(parseInt(hour), parseInt(minute), parseInt(second || 0));
        } else {
          // No time, use current time
          const now = new Date();
          d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
        }
        const out = formatLocal(d);
        console.log('[normalizeDatetime] iso result', out);
        return out;
      }
    }

    // Try parsing D-M-YYYY or DD-MM-YYYY formats with day/month swap detection
    const dmy = val.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (dmy) {
      const [, g1, g2, year] = dmy;
      console.log('[normalizeDatetime] dmy components', g1, g2, year);
      const p1 = parseInt(g1);
      const p2 = parseInt(g2);
      let day = p1, month = p2;
      
      // If p2 > 12, it must be day (MM-DD-YYYY interpretation failed), so swap
      if (month > 12) {
        [day, month] = [month, day];
      }
      // Validate ranges
      if (day > 31 || month > 12 || month < 1 || day < 1) {
        return null;
      }
      
      let d = new Date(parseInt(year), month - 1, day);
      if (!isNaN(d.getTime())) {
        const now = new Date();
        d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
        const out = formatLocal(d);
        console.log('[normalizeDatetime] dmy result', out);
        return out;
      }
    }

    // Try to parse as-is (for JS Date() compatible formats)
    let d = new Date(val);
    if (!isNaN(d.getTime())) {
      // Successfully parsed, now check if it needs time component
      if (!/[T\s]\d{1,2}:\d{2}/.test(val)) {
        const now = new Date();
        d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
      }
      return formatLocal(d);
    }

    // Try as day-of-month if it's 1-31
    const dayOnly = parseInt(val);
    if (!isNaN(dayOnly) && dayOnly >= 1 && dayOnly <= 31) {
      const today = new Date();
      const d = new Date(today.getFullYear(), today.getMonth(), dayOnly);
      const now = new Date();
      d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
      return formatLocal(d);
    }

    // All parsing failed
    return null;
  }

  // validate required date columns
  if (['logchuyen', 'congno'].includes(table)) {
    let dateVal = table === 'logchuyen' ? row[1] : row[0];  // logchuyen date is in column 1
    const norm = normalizeDatetime(dateVal);
    if (!norm) {
      throw new Error(`Hàng có giá trị ngày không hợp lệ: "${dateVal}". Vui lòng nhập định dạng như: 2026-03-01 hoặc 01-03-2026`);
    }
  }
  if (table === 'chamcong') {
    const ngay_val = row[0];
    if (!ngay_val || isNaN(new Date(ngay_val).getTime())) {
      throw new Error(`Hàng có giá trị ngày không hợp lệ: "${ngay_val}". Vui lòng nhập ngày hợp lệ`);
    }
  }

  switch (table) {
    case 'logchuyen':
      // Row structure: [ID, Ngày, Khách, Nơi nhận, Nơi giao, ĐVT, Số lượng, Số xe, Tên tài xế, Tên phụ xe, Ca, Mã NV TX, Mã NV PX, Note]
      const insertValues = [
          row[0] || null,                                    // id_chuyen (string/num)
          normalizeDatetime(row[1]),                         // ngay (date in column 1)
          row[2] || null,                                    // khach_hang
          row[3] || null,                                    // noi_nhan
          row[4] || null,                                    // noi_giao
          row[5] || null,                                    // dvt
          (row[6] !== undefined && row[6] !== null && row[6] !== '') ? parseFloat(row[6]) : null,  // so_luong (numeric)
          row[7] || null,                                    // so_xe
          row[8] || null,                                    // ten_tai_xe
          row[9] || null,                                    // ten_phu_xe
          row[10] || null,                                   // ca
          row[11] || null,                                   // ma_nv_tx
          row[12] || null,                                   // ma_nv_px
          row[13] || null                                    // ghi_chu
      ];
      console.log('[logchuyen] inserting values:', insertValues);
      await query(
        `INSERT INTO logchuyen (id_chuyen, ngay, khach_hang, noi_nhan, noi_giao, dvt, so_luong, so_xe, ten_tai_xe, ten_phu_xe, ca, ma_nv_tx, ma_nv_px, ghi_chu)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        insertValues
      );
      break;

    case 'chamcong':
      const [ngay, ma_nv, ten_nv, ca, so_xe, chuc_vu, gio_vao, gio_ra, ghi_chu, vi_tri, hash] = row;
      const normalized_ngay = normalizeDatetime(ngay);
      const ngay_date = normalized_ngay ? normalized_ngay.split(' ')[0] : null;  // Extract date part only
      await query(
        `INSERT INTO chamcong (ngay, gio, ma_nv, ten_nv, ca, so_xe, chuc_vu, gio_vao, gio_ra, ghi_chu, vi_tri, hash)
         VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [ngay_date, ma_nv || null, ten_nv || null, ca || null, so_xe || null, chuc_vu || null, 
         gio_vao || null, gio_ra || null, ghi_chu || null, vi_tri || null, hash || null]
      );
      break;

    case 'congno':
      await query(
        `INSERT INTO congno (ngay, ma_nv, ten_nv, tien_no, ly_do, trang_thai, ghi_chu)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [normalizeDatetime(row[0]), row[1] || null, row[2] || null, parseFloat(row[3]) || null, row[4] || null, row[5] || null, row[6] || null]
      );
      break;

    case 'luong':
      await query(
        `INSERT INTO luong (ma_nv, ten_nv, thang, nam, luong_co_ban, phu_cap, thuong, tru, luong_thuc_te, ghi_chu)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [row[0] || '', row[1] || '', thang, nam, parseFloat(row[2]) || 0, parseFloat(row[3]) || 0, 
         parseFloat(row[4]) || 0, parseFloat(row[5]) || 0, parseFloat(row[6]) || 0, row[7] || '']
      );
      break;

    case 'chuyen':
      await query(
        `INSERT INTO chuyen (ma_nv, ten_nv, thang, nam, so_xe, so_chuyen, km_di, km_ve, tong_km, tien_chuyen, ghi_chu)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [row[0] || '', row[1] || '', thang, nam, row[2] || '', parseInt(row[3]) || 0, 
         parseFloat(row[4]) || 0, parseFloat(row[5]) || 0, parseFloat(row[6]) || 0, parseFloat(row[7]) || 0, row[8] || '']
      );
      break;
  }
}

async function getFmtForTable(tableName, rowCount, colCount) {
  const fmt = {};
  const fmts = await query(
    `SELECT * FROM cell_formatting WHERE table_name = ? LIMIT 1000`,
    [tableName]
  );

  fmts.forEach(row => {
    const key = `${row.row_idx},${row.col_idx}`;
    fmt[key] = {};
    if (row.bold) fmt[key].bold = true;
    if (row.italic) fmt[key].italic = true;
    if (row.underline) fmt[key].underline = true;
    if (row.align) fmt[key].align = row.align;
    if (row.color) fmt[key].color = row.color;
    if (row.bg) fmt[key].bg = row.bg;
    if (row.font) fmt[key].font = row.font;
    if (row.font_size) fmt[key].fontSize = row.font_size;
  });

  return fmt;
}

async function saveFmtForTable(tableName, fmt, colCount) {
  // Xóa fmt cũ
  await query(`DELETE FROM cell_formatting WHERE table_name = ?`, [tableName]);

  // Insert fmt mới
  for (const [key, style] of Object.entries(fmt)) {
    if (!style || typeof style !== 'object') continue;
    const [r, c] = key.split(',').map(Number);
    if (r < 0 || c < 0 || c >= colCount) continue;

    await query(
      `INSERT INTO cell_formatting 
       (table_name, row_idx, col_idx, bold, italic, underline, align, color, bg, font, font_size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tableName, r, c, !!style.bold, !!style.italic, !!style.underline, style.align || null, 
       style.color || null, style.bg || null, style.font || null, style.fontSize || null]
    );
  }
}

// =========== POST /api/data/khachhang ===========
router.post('/khachhang', async (req, res) => {
  try {
    const { maKH, tenKH, diaChi, dienThoai, email } = req.body;
    
    if (!maKH || !tenKH) {
      return res.status(400).json({ error: 'maKH và tenKH là bắt buộc' });
    }

    // Check trùng
    const existing = await query('SELECT id FROM khachhang WHERE ma_kh = ?', [maKH]);
    if (existing && existing.length > 0) {
      return res.status(400).json({ error: 'Mã KH đã tồn tại' });
    }

    await query(
      `INSERT INTO khachhang (ma_kh, ten_kh, dia_chi, dien_thoai, email) 
       VALUES (?, ?, ?, ?, ?)`,
      [maKH, tenKH, diaChi || null, dienThoai || null, email || null]
    );

    res.json({ success: true, message: 'Thêm khách hàng thành công' });
  } catch (err) {
    console.error('[POST khachhang]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== POST /api/data/nhanvien ===========
router.post('/nhanvien', async (req, res) => {
  try {
    let { maNV, tenNV, dienThoai, email, chucVu, ngayVao, ghiChu } = req.body;
    
    if (!tenNV) {
      return res.status(400).json({ error: 'tenNV là bắt buộc' });
    }

    // generate / sanitize ID
    maNV = await nextMaNv(maNV);

    // ensure unique
    const existing = await query('SELECT id FROM nhanvien WHERE ma_nv = ?', [maNV]);
    if (existing && existing.length > 0) {
      return res.status(400).json({ error: 'Mã NV đã tồn tại' });
    }

    await query(
      `INSERT INTO nhanvien (ma_nv, ten_nv, dien_thoai, email, chuc_vu, ngay_vao, ghi_chu) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [maNV, tenNV, dienThoai || null, email || null, chucVu || null, 
       ngayVao ? new Date(ngayVao) : null, ghiChu || null]
    );

    res.json({ success: true, message: 'Thêm nhân viên thành công', maNV });
  } catch (err) {
    console.error('[POST nhanvien]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== POST /api/data/phuongtien ===========
router.post('/phuongtien', async (req, res) => {
  try {
    const { soXe, loaiXe, namSX, mauSac, maNV, trangThai, ghiChu } = req.body;
    
    if (!soXe || !loaiXe) {
      return res.status(400).json({ error: 'soXe và loaiXe là bắt buộc' });
    }

    // Check trùng
    const existing = await query('SELECT id FROM phuongtien WHERE so_xe = ?', [soXe]);
    if (existing && existing.length > 0) {
      return res.status(400).json({ error: 'Số xe đã tồn tại' });
    }

    await query(
      `INSERT INTO phuongtien (so_xe, loai_xe, nam_sx, mau_sac, ma_nv, trang_thai, ghi_chu) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [soXe, loaiXe, namSX ? parseInt(namSX) : null, mauSac || null, maNV || null, 
       trangThai || 'Hoạt động', ghiChu || null]
    );

    res.json({ success: true, message: 'Thêm phương tiện thành công' });
  } catch (err) {
    console.error('[POST phuongtien]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== POST /api/data/mucluong ===========
router.post('/mucluong', async (req, res) => {
  try {
    const { maNV, luongCoBan, phuCap, heSoLuong, thangApDung, trangThai, ghiChu } = req.body;
    
    if (!maNV || !luongCoBan || !thangApDung) {
      return res.status(400).json({ error: 'maNV, luongCoBan, thangApDung là bắt buộc' });
    }

    // Check trùng
    const existing = await query('SELECT id FROM mucluong WHERE ma_nv = ? AND thang_ap_dung = ?', 
      [maNV, thangApDung]);
    if (existing && existing.length > 0) {
      return res.status(400).json({ error: 'Mức lương nhân viên này đã tồn tại' });
    }

    await query(
      `INSERT INTO mucluong (ma_nv, luong_co_ban, phu_cap, he_so_luong, thang_ap_dung, trang_thai, ghi_chu) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [maNV, parseInt(luongCoBan), phuCap ? parseInt(phuCap) : 0, 
       heSoLuong ? parseFloat(heSoLuong) : 1.0, thangApDung, 
       trangThai || 'Hiệu lực', ghiChu || null]
    );

    res.json({ success: true, message: 'Thêm mức lương thành công' });
  } catch (err) {
    console.error('[POST mucluong]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== SYNC ENDPOINT ===========
// POST /api/filejson/sync - Sync changes từ client
router.post('/sync', async (req, res) => {
  try {
    const { clientId, changes, timestamp } = req.body;
    const xClientId = req.headers['x-client-id'];
    const xVersion = req.headers['x-version'];

    console.log('[Sync] Received', changes?.length || 0, 'changes from client', clientId);

    const syncedIds = [];
    const versions = [];

    if (changes && Array.isArray(changes)) {
      for (const change of changes) {
        const { id: changeId, fileId, type, data } = change;

        try {
          // Save change to database
          await query(
            'INSERT INTO sync_changes (change_id, file_id, client_id, type, data, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
            [changeId, fileId, clientId, type, JSON.stringify(data)]
          );

          // Update file version
          await query(
            'UPDATE files SET version = version + 1, updated_at = NOW() WHERE id = ?',
            [fileId]
          );

          // Get updated version
          const [versionRows] = await query('SELECT version FROM files WHERE id = ?', [fileId]);
          const newVersion = versionRows[0]?.version || 0;

          syncedIds.push(changeId);
          versions.push({ fileId, version: newVersion });

          console.log('[Sync] Saved change', changeId, 'for', fileId);
        } catch (err) {
          console.error('[Sync] Error saving change:', err);
        }
      }
    }

    res.json({
      success: true,
      syncedIds,
      versions,
      timestamp: Date.now()
    });
  } catch (err) {
    console.error('[POST /sync]', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/filejson/:fileId/version - Get current version
router.get('/:fileId/version', async (req, res) => {
  try {
    const { fileId } = req.params;
    const [rows] = await query('SELECT version FROM files WHERE id = ?', [fileId]);
    const version = rows[0]?.version || 0;
    res.json({ fileId, version, timestamp: Date.now() });
  } catch (err) {
    console.error('[GET version]', err);
    res.status(500).json({ error: err.message });
  }
});

export default router;

