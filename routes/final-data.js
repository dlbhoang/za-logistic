// server/routes/final-data.js - API serve danh sách nhân viên + phương tiện
import express from 'express';
import { query } from '../db.js';

const router = express.Router();

/**
 * GET /api/final_data.json
 * Trả về object chứa danh sách nhân viên (NhanVien) và phương tiện (PhuongTien)
 * Format: {NhanVien: {headers, data}, PhuongTien: {headers, data}}
 * Để phục vụ cho data.js trong chamcong/
 */
router.get('/final_data.json', async (req, res) => {
  try {
    // Lấy danh sách nhân viên từ bảng nhanvien
    let employees = await query(
      `SELECT ma_nv AS 'Mã NV', ten_nv AS 'Họ tên', chuc_vu AS 'Chức vụ', 
              so_dien_thoai AS 'SĐT', email AS 'Email'
       FROM nhanvien
       WHERE trang_thai = 'active'
       ORDER BY ma_nv`
    );

    // Nếu không có bản ghi nào (chưa seed nhanvien), fallback sang lấy từ users
    if (employees.length === 0) {
      console.log('[FinalData] no nhanvien rows, falling back to users table');
      employees = await query(
        `SELECT COALESCE(ma_nv, username) AS 'Mã NV',
                COALESCE(ten_dang_nhap, username) AS 'Họ tên',
                NULL AS 'Chức vụ',
                email AS 'SĐT',
                email AS 'Email'
         FROM users
         WHERE vai_tro != 'admin' AND trang_thai = 'active'
         ORDER BY ma_nv, username`
      );
    }

    // Lấy danh sách phương tiện từ bảng phuongtien (nếu tồn tại)
    let vehicles = [];
    try {
      // the current schema has no `bien_so` or `ten_xe` column; use so_xe instead
      vehicles = await query(
        `SELECT so_xe AS 'Biển số', loai_xe AS 'Loại', bien_so_cap AS 'Biển số cấp', 
                trang_thai AS 'Trạng thái'
         FROM phuongtien
         WHERE trang_thai = 'active'
         ORDER BY so_xe`
      );
    } catch (err) {
      console.log('[FinalData] PhuongTien table not found or error:', err.message);
      vehicles = [];
    }

    // Convert array-of-objects to {headers, data} format for data.js
    // Employees format
    if (employees.length === 0) {
      console.warn('[FinalData] No employee records found (nhanvien and users fallback)');
    }
    const employeeHeaders = employees.length > 0 ? Object.keys(employees[0]) : ['Mã NV', 'Họ tên', 'Chức vụ', 'SĐT', 'Email'];
    const employeeData = employees.map(e => employeeHeaders.map(h => e[h] || ''));

    // Vehicles format
    if (vehicles.length === 0) {
      console.warn('[FinalData] No vehicle records found in phuongtien');
    }
    const vehicleHeaders = vehicles.length > 0 ? Object.keys(vehicles[0]) : ['Biển số', 'Loại', 'Biển số cấp', 'Trạng thái'];
    const vehicleData = vehicles.map(v => vehicleHeaders.map(h => v[h] || ''));

    // Trả về object theo format expected bởi data.js (takeSheet function).
    // The front-end looks for a key named 'nhanvien' (or similar), so use
    // lowercase property names to avoid mismatches due to capitalisation.
    const response = {
      nhanvien: {
        headers: employeeHeaders,
        data: employeeData
      },
      phuongtien: {
        headers: vehicleHeaders,
        data: vehicleData
      },
      timestamp: new Date().toISOString()
    };

    // Log for debugging
    console.log(`[FinalData] Returned ${employees.length} employees and ${vehicles.length} vehicles`);

    res.json(response);
  } catch (error) {
    console.error('[FinalData] Error:', error);
    res.status(500).json({ 
      error: error.message,
      'NhanVien': { headers: ['Mã NV', 'Họ tên', 'Chức vụ'], data: [] },
      'PhuongTien': { headers: ['Biển số', 'Tên xe', 'Loại'], data: [] }
    });
  }
});

export default router;
