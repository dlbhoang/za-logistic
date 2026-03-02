// server/routes/operations.js - API cho các thao tác: chỉnh sửa, lọc, sắp xếp, định dạng
import express from 'express';
import { query } from '../db.js';

const router = express.Router();

// ✓ CORS handled by main middleware (app.use(cors()))
// Don't override here to avoid conflicts with credentials mode
router.use((req, res, next) => {
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// =========== POST /api/data/edit - Chỉnh sửa một ô ===========
router.post('/edit', async (req, res) => {
  try {
    const { table, rowId, column, value, conditions } = req.body;

    if (!table || !column) {
      return res.status(400).json({ error: 'table and column required' });
    }

    // Danh sách table hợp lệ
    const validTables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    if (!validTables.includes(table)) {
      return res.status(400).json({ error: `Invalid table: ${table}` });
    }

    // Build WHERE clause
    let whereClause = '';
    let params = [];

    if (conditions && typeof conditions === 'object' && Object.keys(conditions).length > 0) {
      whereClause = Object.keys(conditions)
        .map(key => `${key} = ?`)
        .join(' AND ');
      params = Object.values(conditions);
    } else if (rowId) {
      whereClause = 'id = ?';
      params = [rowId];
    } else {
      return res.status(400).json({ error: 'rowId or conditions required' });
    }

    // convert certain columns to proper formats before dispatching to the database
    if (value !== undefined && value !== null) {
      // normalize datetime for logchuyen.ngay and congno/chamcong/ngay as well
      if ((table === 'logchuyen' && column === 'ngay') ||
          ((table === 'congno' || table === 'chamcong') && column === 'ngay')) {
        const valueStr = String(value).trim();
        
        // Explicitly parse YYYY-MM-DD and YYYY-MM-DD HH:MM:SS formats
        let d = null;
        const isoMatch = valueStr.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
        if (isoMatch) {
          const [, year, month, day, hour, minute, second] = isoMatch;
          d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
          if (hour && minute) {
            d.setHours(parseInt(hour), parseInt(minute), parseInt(second || 0));
          } else {
            const now = new Date();
            d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
          }
        } else {
          // Fallback: try standard Date parsing
          d = new Date(valueStr);
          if (!isNaN(d.getTime()) && !/[T\s]\d{1,2}:\d{2}/.test(valueStr)) {
            const now = new Date();
            d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
          }
        }
        
        if (isNaN(d.getTime())) {
          return res.status(400).json({ error: `Giá trị ngày/giờ không hợp lệ cho cột ${column}` });
        }
        // MySQL DATETIME format
        value = d.toISOString().slice(0, 19).replace('T', ' ');
      }
    }

    // Update query
    params.push(value);
    const sql = `UPDATE ${table} SET ${column} = ? WHERE ${whereClause}`;
    
    try {
      await query(sql, params);
    } catch (err) {
      // if the error is due to invalid datetime, give a friendlier message
      if (/Incorrect datetime value/.test(err.message)) {
        return res.status(400).json({ error: `Giá trị cho cột "${column}" không phải là ngày/giờ hợp lệ` });
      }
      if (/Column 'ngay' cannot be null/.test(err.message)) {
        return res.status(400).json({ error: 'Column "ngay" is required and cannot be empty' });
      }
      throw err;
    }

    res.json({ success: true, message: `Updated ${column} in ${table}` });
  } catch (err) {
    console.error('[POST /edit]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== POST /api/data/batch-edit - Chỉnh sửa nhiều ô ===========
router.post('/batch-edit', async (req, res) => {
  try {
    const { table, updates } = req.body;

    if (!table || !Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({ error: 'table and updates array required' });
    }

    const validTables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    if (!validTables.includes(table)) {
      return res.status(400).json({ error: `Invalid table: ${table}` });
    }

    let updateCount = 0;

    // Process each update
    for (const update of updates) {
      let { rowId, column, value } = update;
      if (!rowId || !column) continue;

      // same datetime handling as single edit
      if (value !== undefined && value !== null) {
        if ((table === 'logchuyen' && column === 'ngay') ||
            ((table === 'congno' || table === 'chamcong') && column === 'ngay')) {
          const valueStr = String(value).trim();
          let d = null;
          const isoMatch = valueStr.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
          if (isoMatch) {
            const [, year, month, day, hour, minute, second] = isoMatch;
            d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
            if (hour && minute) {
              d.setHours(parseInt(hour), parseInt(minute), parseInt(second || 0));
            } else {
              const now = new Date();
              d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
            }
          } else {
            d = new Date(valueStr);
            if (!isNaN(d.getTime()) && !/[T\s]\d{1,2}:\d{2}/.test(valueStr)) {
              const now = new Date();
              d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
            }
          }
          
          if (isNaN(d.getTime())) {
            return res.status(400).json({ error: `Giá trị ngày/giờ không hợp lệ cho cột ${column}` });
          }
          value = d.toISOString().slice(0, 19).replace('T', ' ');
        }
      }

      try {
        await query(
          `UPDATE ${table} SET ${column} = ? WHERE id = ?`,
          [value, rowId]
        );
        updateCount++;
      } catch (err) {
        if (/Column 'ngay' cannot be null/.test(err.message)) {
          return res.status(400).json({ error: 'Column "ngay" is required and cannot be empty' });
        }
        throw err;
      }
    }

    res.json({ success: true, message: `Updated ${updateCount} cells` });
  } catch (err) {
    console.error('[POST /batch-edit]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== GET /api/data/format/:table - Lấy tất cả formatting của bảng ===========
router.get('/format/:table', async (req, res) => {
  try {
    const { table } = req.params;

    const validTables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    if (!validTables.includes(table)) {
      return res.status(400).json({ error: `Invalid table: ${table}` });
    }

    // Query formatting data
    const fmts = await query(
      `SELECT row_idx, col_idx, bold, italic, underline, align, color, bg, font, font_size
       FROM cell_formatting 
       WHERE table_name = ? 
       ORDER BY row_idx, col_idx`,
      [table]
    );

    // Convert to format object
    const fmt = {};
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

    res.json({ 
      success: true, 
      table,
      count: fmts.length,
      fmt: fmt
    });
  } catch (err) {
    console.error('[GET /format/:table]', err);
    // Return 200 with empty format instead of 500 error
    res.json({ success: true, table: req.params.table, count: 0, fmt: {} });
  }
});

// =========== POST /api/data/format - Định dạng cột/ô và LƯU VÀO DB ===========
router.post('/format', async (req, res) => {
  try {
    const { table, format, rows, rowIds, rowId, column } = req.body;

    if (!table || !format || typeof format !== 'object') {
      return res.status(400).json({ error: 'table and format object required' });
    }

    const validTables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    if (!validTables.includes(table)) {
      return res.status(400).json({ error: `Invalid table: ${table}` });
    }

    // Case 1: format là object với keys như "0,0": {bold: true}, "0,1": {italic: true}
    // (từ client khi save format data)
    if (typeof format === 'object' && !Array.isArray(format) && Object.keys(format).length > 0) {
      const firstKey = Object.keys(format)[0];
      if (firstKey.includes(',') || (typeof format[firstKey] === 'object' && !format[firstKey].bold && !format[firstKey].italic)) {
        // Đây là format bulk data
        // Xóa tất cả format cũ của table này
        await query(`DELETE FROM cell_formatting WHERE table_name = ?`, [table]);

        // Insert từng format cell
        let insertCount = 0;
        for (const [key, style] of Object.entries(format)) {
          if (!style || typeof style !== 'object') continue;
          
          const [r, c] = key.split(',').map(Number);
          if (isNaN(r) || isNaN(c) || r < 0 || c < 0) continue;

          await query(
            `INSERT INTO cell_formatting 
             (table_name, row_idx, col_idx, bold, italic, underline, align, color, bg, font, font_size)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [table, r, c, !!style.bold, !!style.italic, !!style.underline, style.align || null, 
             style.color || null, style.bg || null, style.font || null, style.fontSize || null]
          );
          insertCount++;
        }

        return res.json({ 
          success: true, 
          message: `Saved ${insertCount} formatted cells`,
          count: insertCount
        });
      }
    }

    // Case 2: format là một style object, áp dụng cho rows/columns
    // { bold: true, color: "#ff0000" } với rows: [0, 1, 2]
    let targetRows = [];
    if (Array.isArray(rowIds) && rowIds.length > 0) {
      targetRows = rowIds;
    } else if (Array.isArray(rows) && rows.length > 0) {
      targetRows = rows;
    } else if (rowId !== undefined) {
      targetRows = [rowId];
    }

    if (targetRows.length === 0) {
      return res.status(400).json({ error: 'rows, rowIds, or rowId required' });
    }

    const colIdx = column !== undefined ? column : 0;

    for (const rowId of targetRows) {
      // Delete existing format
      await query(
        `DELETE FROM cell_formatting WHERE table_name = ? AND row_idx = ? AND col_idx = ?`,
        [table, rowId, colIdx]
      );

      // Insert new format
      await query(
        `INSERT INTO cell_formatting 
         (table_name, row_idx, col_idx, bold, italic, underline, align, color, bg, font, font_size)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [table, rowId, colIdx, 
         !!format.bold, !!format.italic, !!format.underline,
         format.align || null, format.color || null, format.bg || null, 
         format.font || null, format.fontSize || null]
      );
    }

    res.json({ 
      success: true, 
      message: `Applied format to ${targetRows.length} cells`,
      appliedTo: targetRows
    });
  } catch (err) {
    console.error('[POST /format]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== POST /api/data/filter - Lọc dữ liệu ===========
router.post('/filter', async (req, res) => {
  try {
    const { table, column, value, operator = '=', thang, nam } = req.body;

    if (!table || !column) {
      return res.status(400).json({ error: 'table and column required' });
    }

    const validTables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    if (!validTables.includes(table)) {
      return res.status(400).json({ error: `Invalid table: ${table}` });
    }

    let sql = `SELECT * FROM ${table}`;
    let params = [];
    let conditions = [];

    // Operator mapping
    const operatorMap = {
      '=': '=',
      '!=': '!=',
      '>': '>',
      '>=': '>=',
      '<': '<',
      '<=': '<=',
      'LIKE': 'LIKE',
      'IN': 'IN'
    };

    const op = operatorMap[operator] || '=';

    if (value !== undefined && value !== null && value !== '') {
      if (op === 'IN') {
        const values = Array.isArray(value) ? value : [value];
        conditions.push(`${column} IN (${values.map(() => '?').join(',')})`);
        params.push(...values);
      } else if (op === 'LIKE') {
        conditions.push(`${column} LIKE ?`);
        params.push(`%${value}%`);
      } else {
        conditions.push(`${column} ${op} ?`);
        params.push(value);
      }
    }

    // Thêm month/year filter nếu cần
    if (thang && nam) {
      if (table === 'chamcong') {
        conditions.push('MONTH(gio) = ? AND YEAR(gio) = ?');
        params.push(thang, nam);
      } else if (['logchuyen', 'chamcong', 'congno'].includes(table)) {
        conditions.push('MONTH(ngay) = ? AND YEAR(ngay) = ?');
        params.push(thang, nam);
      }
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ' ORDER BY id ASC LIMIT 1000';

    const rows = await query(sql, params);

    res.json({ 
      success: true, 
      count: rows.length,
      data: rows,
      filter: { table, column, value, operator }
    });
  } catch (err) {
    console.error('[POST /filter]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== POST /api/data/sort - Sắp xếp dữ liệu ===========
router.post('/sort', async (req, res) => {
  try {
    const { table, column, order = 'ASC', thang, nam } = req.body;

    if (!table || !column) {
      return res.status(400).json({ error: 'table and column required' });
    }

    const validTables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    if (!validTables.includes(table)) {
      return res.status(400).json({ error: `Invalid table: ${table}` });
    }

    const sortOrder = ['ASC', 'DESC'].includes(order.toUpperCase()) ? order.toUpperCase() : 'ASC';

    let sql = `SELECT * FROM ${table}`;
    let params = [];

    // Thêm month/year filter nếu cần
    if (thang && nam) {
      if (table === 'chamcong') {
        sql += ' WHERE MONTH(gio) = ? AND YEAR(gio) = ?';
        params.push(thang, nam);
      } else if (['logchuyen', 'chamcong', 'congno'].includes(table)) {
        sql += ' WHERE MONTH(ngay) = ? AND YEAR(ngay) = ?';
        params.push(thang, nam);
      }
    }

    sql += ` ORDER BY ${column} ${sortOrder} LIMIT 1000`;

    const rows = await query(sql, params);

    res.json({
      success: true,
      count: rows.length,
      data: rows,
      sort: { column, order: sortOrder }
    });
  } catch (err) {
    console.error('[POST /sort]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== POST /api/data/delete - Xóa một dòng ===========
router.post('/delete', async (req, res) => {
  try {
    const { table, rowId, conditions } = req.body;

    if (!table) {
      return res.status(400).json({ error: 'table required' });
    }

    const validTables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    if (!validTables.includes(table)) {
      return res.status(400).json({ error: `Invalid table: ${table}` });
    }

    let whereClause = '';
    let params = [];

    if (conditions && typeof conditions === 'object' && Object.keys(conditions).length > 0) {
      whereClause = Object.keys(conditions)
        .map(key => `${key} = ?`)
        .join(' AND ');
      params = Object.values(conditions);
    } else if (rowId) {
      whereClause = 'id = ?';
      params = [rowId];
    } else {
      return res.status(400).json({ error: 'rowId or conditions required' });
    }

    const sql = `DELETE FROM ${table} WHERE ${whereClause}`;
    
    await query(sql, params);

    res.json({ success: true, message: `Deleted row from ${table}` });
  } catch (err) {
    console.error('[POST /delete]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== POST /api/data/insert - Thêm dòng mới ===========
router.post('/insert', async (req, res) => {
  try {
    const { table, row } = req.body;

    if (!table || !row || typeof row !== 'object') {
      return res.status(400).json({ error: 'table and row object required' });
    }

    const validTables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    if (!validTables.includes(table)) {
      return res.status(400).json({ error: `Invalid table: ${table}` });
    }

    const columns = Object.keys(row);
    const values = Object.values(row);
    const placeholders = columns.map(() => '?').join(', ');

    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;
    
    const result = await query(sql, values);

    res.json({ 
      success: true, 
      message: `Inserted new row into ${table}`,
      insertId: result.insertId
    });
  } catch (err) {
    console.error('[POST /insert]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== GET /api/data/tables - Lấy danh sách bảng và cột ===========
router.get('/tables', async (req, res) => {
  try {
    const tables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    
    const tableInfo = {};

    for (const table of tables) {
      try {
        const columns = await query(
          `SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE 
           FROM INFORMATION_SCHEMA.COLUMNS 
           WHERE TABLE_NAME = ? AND TABLE_SCHEMA = DATABASE()`,
          [table]
        );
        tableInfo[table] = columns.map(c => ({
          name: c.COLUMN_NAME,
          type: c.DATA_TYPE,
          nullable: c.IS_NULLABLE === 'YES'
        }));
      } catch (e) {
        console.warn(`Failed to get columns for ${table}:`, e.message);
        tableInfo[table] = [];
      }
    }

    res.json({ success: true, tables: tableInfo });
  } catch (err) {
    console.error('[GET /tables]', err);
    res.status(500).json({ error: err.message });
  }
});

// =========== POST /api/data/search - Tìm kiếm toàn văn ===========
router.post('/search', async (req, res) => {
  try {
    const { table, keyword, columns, thang, nam, limit = 100 } = req.body;

    if (!table || !keyword) {
      return res.status(400).json({ error: 'table and keyword required' });
    }

    const validTables = ['logchuyen', 'chamcong', 'congno', 'luong', 'chuyen', 'khachhang', 'nhanvien', 'phuongtien', 'mucluong'];
    if (!validTables.includes(table)) {
      return res.status(400).json({ error: `Invalid table: ${table}` });
    }

    let sql = `SELECT * FROM ${table}`;
    let params = [];
    let conditions = [];

    // Search in specified columns or all columns
    if (Array.isArray(columns) && columns.length > 0) {
      const searchConditions = columns.map(col => `${col} LIKE ?`).join(' OR ');
      conditions.push(`(${searchConditions})`);
      params.push(...columns.map(() => `%${keyword}%`));
    } else {
      // Default: search in common columns
      const defaultCols = ['ten_nv', 'ten_kh', 'ghi_chu', 'ma_nv', 'username', 'bien_so_cap'];
      const searchConditions = defaultCols.map(col => `${col} LIKE ?`).join(' OR ');
      conditions.push(`(${searchConditions})`);
      params.push(...defaultCols.map(() => `%${keyword}%`));
    }

    // Thêm month/year filter nếu cần
    if (thang && nam) {
      if (table === 'chamcong') {
        conditions.push('MONTH(gio) = ? AND YEAR(gio) = ?');
        params.push(thang, nam);
      } else if (['logchuyen', 'chamcong', 'congno'].includes(table)) {
        conditions.push('MONTH(ngay) = ? AND YEAR(ngay) = ?');
        params.push(thang, nam);
      }
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ` LIMIT ${Math.min(limit, 1000)}`;

    const rows = await query(sql, params);

    res.json({
      success: true,
      count: rows.length,
      data: rows,
      search: { keyword, table, columns }
    });
  } catch (err) {
    console.error('[POST /search]', err);
    res.status(500).json({ error: err.message });
  }
});

export default router;
