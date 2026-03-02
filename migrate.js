// server/migrate.js - Migrate data từ JSON files sang MySQL
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { query } from './db.js';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function migrate() {
  try {
    console.log('🔄 Starting migration from JSON to MySQL...');

    // Load JSON files từ thư mục parent
    const basePath = join(__dirname, '..');

    // 1. Load final_data.json
    console.log('📥 Loading final_data.json...');
    const finalDataPath = join(basePath, 'filejson', 'final_data.json');
    let finalData = {};
    try {
      const content = readFileSync(finalDataPath, 'utf8');
      const parsed = JSON.parse(content);
      finalData = parsed.sheets || parsed;
    } catch (e) {
      console.warn('⚠️  final_data.json not found or invalid');
    }

    // Import khachhang
    if (finalData.khachhang && finalData.khachhang.data) {
      console.log('  → Importing khachhang...');
      for (const row of finalData.khachhang.data) {
        const [ma_kh, ten_kh, dia_chi, dien_thoai, email] = row;
        await query(
          `INSERT INTO khachhang (ma_kh, ten_kh, dia_chi, dien_thoai, email) 
           VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE ten_kh = VALUES(ten_kh)`,
          [ma_kh, ten_kh, dia_chi, dien_thoai, email]
        );
      }
      console.log(`  ✓ Imported ${finalData.khachhang.data.length} customers`);
    }

    // Import nhanvien
    if (finalData.nhanvien && finalData.nhanvien.data) {
      console.log('  → Importing nhanvien...');
      for (const row of finalData.nhanvien.data) {
        const [ma_nv, ten_nv, chuc_vu, dien_thoai, email, cccd, ngay_sinh, dia_chi] = row;
        await query(
          `INSERT INTO nhanvien (ma_nv, ten_nv, chuc_vu, so_dien_thoai, email, so_can_cuoc, ngay_sinh, dia_chi, trang_thai) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active') ON DUPLICATE KEY UPDATE ten_nv = VALUES(ten_nv)`,
          [ma_nv, ten_nv, chuc_vu, dien_thoai, email, cccd, ngay_sinh || null, dia_chi]
        );
      }
      console.log(`  ✓ Imported ${finalData.nhanvien.data.length} employees`);
    }

    // Import phuongtien
    if (finalData.phuongtien && finalData.phuongtien.data) {
      console.log('  → Importing phuongtien...');
      for (const row of finalData.phuongtien.data) {
        const [so_xe, loai_xe, bien_so_cap, trang_thai] = row;
        await query(
          `INSERT INTO phuongtien (so_xe, loai_xe, bien_so_cap, trang_thai) 
           VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE loai_xe = VALUES(loai_xe)`,
          [so_xe, loai_xe, bien_so_cap, trang_thai || 'active']
        );
      }
      console.log(`  ✓ Imported ${finalData.phuongtien.data.length} vehicles`);
    }

    // 2. Load monthly files (Logchuyen, Chamcong, etc.)
    const filePatterns = [
      { prefix: 'Logchuyen', table: 'logchuyen' },
      { prefix: 'Chamcong', table: 'chamcong' },
      { prefix: 'Congno', table: 'congno' },
      { prefix: 'Luong', table: 'luong' },
      { prefix: 'Chuyen', table: 'chuyen' }
    ];

    for (const { prefix, table } of filePatterns) {
      console.log(`\n📥 Loading ${prefix} files...`);
      const dirPath = join(basePath, 'filejson');

      // Find all files matching pattern
      try {
        const files = require('fs').readdirSync(dirPath).filter(f => f.startsWith(prefix) && f.endsWith('.json'));
        
        for (const file of files) {
          const filePath = join(dirPath, file);
          try {
            const content = readFileSync(filePath, 'utf8');
            const data = JSON.parse(content);
            const headers = data.headers || [];
            const rows = data.data || [];

            // Parse month/year from filename
            const match = file.match(/_(\d{2})_(\d{4})/);
            if (!match) continue;
            const [, mm, yyyy] = match;
            const thang = parseInt(mm, 10);
            const nam = parseInt(yyyy, 10);

            console.log(`  → ${file} (${rows.length} rows)`);

            // Insert rows
            for (const row of rows) {
              await insertRow(table, row, headers, thang, nam);
            }
          } catch (e) {
            console.warn(`  ⚠️  Error processing ${file}:`, e.message);
          }
        }
      } catch (e) {
        console.warn(`  ⚠️  Cannot read directory or files`);
      }
    }

    console.log('\n✓ Migration completed!');
    process.exit(0);
  } catch (err) {
    console.error('✗ Migration failed:', err.message);
    process.exit(1);
  }
}

async function insertRow(table, row, headers, thang, nam) {
  try {
    function normalizeDatetime(val) {
      if (val === undefined || val === null || val === '') return null;

      val = String(val).trim();
      if (!val) return null;

      // helper to format a Date object in local YYYY-MM-DD HH:mm:ss
      function formatLocal(d) {
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      }

      // Explicitly parse YYYY-MM-DD and YYYY-MM-DD HH:MM:SS formats
      const isoMatch = val.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
      if (isoMatch) {
        const [, year, month, day, hour, minute, second] = isoMatch;
        const d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        if (!isNaN(d.getTime())) {
          if (hour && minute) {
            d.setHours(parseInt(hour), parseInt(minute), parseInt(second || 0));
          } else {
            const now = new Date();
            d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
          }
          return formatLocal(d);
        }
      }

      let d = new Date(val);
      if (!isNaN(d.getTime())) {
        if (!/[T\s]\d{1,2}:\d{2}/.test(val)) {
          const now = new Date();
          d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
        }
        return formatLocal(d);
      }

      const formats = [
        /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/,
      ];

      for (const fmt of formats) {
        const m = val.match(fmt);
        if (m) {
          let month, day, year;
          if (m[3]) {
            if (m[1] > 31) {
              year = parseInt(m[1]);
              month = parseInt(m[2]);
              day = parseInt(m[3]);
            } else {
              day = parseInt(m[1]);
              month = parseInt(m[2]);
              year = parseInt(m[3]);
              if (month > 12) {
                [day, month] = [month, day];
              }
            }
          }
          d = new Date(year, month - 1, day);
          if (!isNaN(d.getTime())) {
            const now = new Date();
            d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
            return d.toISOString().slice(0, 19).replace('T', ' ');
          }
        }
      }

      const dayOnly = parseInt(val);
      if (!isNaN(dayOnly) && dayOnly >= 1 && dayOnly <= 31) {
        const today = new Date();
        const d = new Date(today.getFullYear(), today.getMonth(), dayOnly);
        const now = new Date();
        d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
        return d.toISOString().slice(0, 19).replace('T', ' ');
      }

      return null;
    }

    switch (table) {
      case 'logchuyen':
        await query(
          `INSERT INTO logchuyen (ngay, ma_nv, ten_nv, ca, so_xe, chuc_vu, khach_hang, dia_diem_di, dia_diem_den, trang_thai, ghi_chu)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            normalizeDatetime(row[0]),
            row[1] || '',
            row[2] || '',
            row[3] || '',
            row[4] || '',
            row[5] || '',
            row[6] || '',
            row[7] || '',
            row[8] || '',
            row[9] || '',
            row[10] || ''
          ]
        );
        break;

      case 'chamcong':
        const ngay_str = row[0];
        const ngay_date = ngay_str ? new Date(ngay_str).toISOString().split('T')[0] : null;
        await query(
          `INSERT INTO chamcong (ngay, gio, ma_nv, ten_nv, ca, so_xe, chuc_vu, gio_vao, gio_ra, ghi_chu, vi_tri, hash)
           VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [ngay_date, row[1] || '', row[2] || '', row[3] || '', row[4] || '', row[5] || '', 
           row[6] || null, row[7] || null, row[8] || '', row[9] || '', row[10] || '']
        );
        break;

      case 'congno':
        await query(
          `INSERT INTO congno (ngay, ma_nv, ten_nv, tien_no, ly_do, trang_thai, ghi_chu)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [row[0] || null, row[1] || '', row[2] || '', parseFloat(row[3]) || 0, row[4] || '', row[5] || '', row[6] || '']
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
  } catch (e) {
    console.warn(`    ⚠️  Error inserting row:`, e.message.slice(0, 100));
  }
}

migrate();
