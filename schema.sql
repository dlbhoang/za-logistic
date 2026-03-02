-- ========================================
-- MySQL Schema cho Quản lý Chấm công & Lương
-- ========================================

CREATE DATABASE IF NOT EXISTS zalogistic;
USE zalogistic;

-- ========== 1. Reference Data (final_data.json) ==========

-- Bảng nhân viên (tạo trước users vì users tham chiếu nhanvien)
CREATE TABLE IF NOT EXISTS nhanvien (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ma_nv VARCHAR(50) UNIQUE NOT NULL,
  ten_nv VARCHAR(255) NOT NULL,
  chuc_vu VARCHAR(100),
  so_dien_thoai VARCHAR(20),
  email VARCHAR(100),
  so_can_cuoc VARCHAR(20),
  ngay_sinh DATE,
  dia_chi VARCHAR(500),
  ngay_vao_lam DATE,
  trang_thai VARCHAR(20) DEFAULT 'active', -- active, inactive
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng khách hàng
CREATE TABLE IF NOT EXISTS khachhang (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ma_kh VARCHAR(50) UNIQUE NOT NULL,
  ten_kh VARCHAR(255) NOT NULL,
  dia_chi VARCHAR(500),
  dien_thoai VARCHAR(20),
  email VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng phương tiện
CREATE TABLE IF NOT EXISTS phuongtien (
  id INT AUTO_INCREMENT PRIMARY KEY,
  so_xe VARCHAR(50) UNIQUE NOT NULL,
  loai_xe VARCHAR(100),
  bien_so_cap VARCHAR(20),
  trang_thai VARCHAR(20) DEFAULT 'active', -- active, inactive
  ghi_chu VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng mức lương
CREATE TABLE IF NOT EXISTS mucluong (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ma_nv VARCHAR(50) NOT NULL,
  thang INT NOT NULL,
  nam INT NOT NULL,
  luong_co_ban DECIMAL(12, 2),
  luong_thuong DECIMAL(12, 2),
  tro_cap DECIMAL(12, 2),
  khau_tru DECIMAL(12, 2),
  luong_thuc_te DECIMAL(12, 2),
  ghi_chu VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_nv_month (ma_nv, thang, nam),
  FOREIGN KEY (ma_nv) REFERENCES nhanvien(ma_nv) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ========== 0. Authentication & User Management ==========

-- Bảng tài khoản người dùng (Tài xế, Phụ xe, Điều phối)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  ma_nv VARCHAR(50),  -- Linked to employee ID (if employee)
  ten_dang_nhap VARCHAR(255),  -- Display name
  email VARCHAR(100) UNIQUE,
  so_dien_thoai VARCHAR(20),
  vai_tro VARCHAR(50) NOT NULL DEFAULT 'driver',  -- driver (tài xế), assistant (phụ xe), dispatcher (điều phối), admin
  trang_thai VARCHAR(20) DEFAULT 'active',  -- active, inactive, suspended
  lan_dang_nhap_cuoi DATETIME,
  ip_dang_nhap_cuoi VARCHAR(45),
  created_by VARCHAR(100),  -- Created by admin user
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_username (username),
  INDEX idx_ma_nv (ma_nv),
  INDEX idx_vai_tro (vai_tro),
  FOREIGN KEY (ma_nv) REFERENCES nhanvien(ma_nv) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ========== 2. Transaction Data (Monthly Sheets) ==========

-- Bảng log chuyến
CREATE TABLE IF NOT EXISTS logchuyen (
  id INT AUTO_INCREMENT PRIMARY KEY,
  id_chuyen VARCHAR(50),
  ngay DATETIME NOT NULL,
  ma_nv VARCHAR(50),
  ten_nv VARCHAR(255),
  ca VARCHAR(50),
  so_xe VARCHAR(50),
  chuc_vu VARCHAR(100),
  khach_hang VARCHAR(255),
  noi_nhan VARCHAR(255),
  noi_giao VARCHAR(255),
  dvt VARCHAR(50),
  so_luong DECIMAL(10, 2),
  dia_diem_di VARCHAR(255),
  dia_diem_den VARCHAR(255),
  ten_tai_xe VARCHAR(255),
  ten_phu_xe VARCHAR(255),
  ma_nv_tx VARCHAR(50),
  ma_nv_px VARCHAR(50),
  trang_thai VARCHAR(50),
  ghi_chu TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ngay (ngay),
  INDEX idx_ma_nv (ma_nv),
  INDEX idx_so_xe (so_xe),
  INDEX idx_id_chuyen (id_chuyen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng chấm công
CREATE TABLE IF NOT EXISTS chamcong (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ngay DATE NOT NULL,
  gio DATETIME NOT NULL,
  ma_nv VARCHAR(50) NOT NULL,
  ten_nv VARCHAR(255),
  ca VARCHAR(50),
  so_xe VARCHAR(50),
  chuc_vu VARCHAR(100),
  gio_vao TIME,
  gio_ra TIME,
  loai_tho VARCHAR(20), -- checkin, checkout
  vi_tri VARCHAR(500),
  accuracy FLOAT,
  ghi_chu TEXT,
  hash VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ngay (ngay),
  INDEX idx_ma_nv (ma_nv),
  INDEX idx_gio (gio),
  FOREIGN KEY (ma_nv) REFERENCES nhanvien(ma_nv) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng công nợ
CREATE TABLE IF NOT EXISTS congno (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ngay DATETIME NOT NULL,
  ma_nv VARCHAR(50),
  ten_nv VARCHAR(255),
  tien_no DECIMAL(12, 2),
  ly_do VARCHAR(500),
  trang_thai VARCHAR(50), -- no, tra_het
  ghi_chu TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ngay (ngay),
  INDEX idx_ma_nv (ma_nv)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng lương (tháng)
CREATE TABLE IF NOT EXISTS luong (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ma_nv VARCHAR(50) NOT NULL,
  ten_nv VARCHAR(255),
  thang INT NOT NULL,
  nam INT NOT NULL,
  luong_co_ban DECIMAL(12, 2),
  phu_cap DECIMAL(12, 2),
  thuong DECIMAL(12, 2),
  tru DECIMAL(12, 2),
  luong_thuc_te DECIMAL(12, 2),
  ghi_chu TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_nv_month (ma_nv, thang, nam),
  INDEX idx_thang_nam (thang, nam),
  FOREIGN KEY (ma_nv) REFERENCES nhanvien(ma_nv) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng chuyến (tháng)
CREATE TABLE IF NOT EXISTS chuyen (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ma_nv VARCHAR(50) NOT NULL,
  ten_nv VARCHAR(255),
  thang INT NOT NULL,
  nam INT NOT NULL,
  so_xe VARCHAR(50),
  so_chuyen INT,
  km_di DECIMAL(10, 2),
  km_ve DECIMAL(10, 2),
  tong_km DECIMAL(10, 2),
  tien_chuyen DECIMAL(12, 2),
  ghi_chu TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_nv_month (ma_nv, thang, nam),
  INDEX idx_thang_nam (thang, nam),
  FOREIGN KEY (ma_nv) REFERENCES nhanvien(ma_nv) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ========== 3. Formatting & Metadata ==========

-- Bảng lưu định dạng cells
CREATE TABLE IF NOT EXISTS cell_formatting (
  id INT AUTO_INCREMENT PRIMARY KEY,
  table_name VARCHAR(100) NOT NULL,
  row_idx INT NOT NULL,
  col_idx INT NOT NULL,
  bold BOOLEAN DEFAULT FALSE,
  italic BOOLEAN DEFAULT FALSE,
  underline BOOLEAN DEFAULT FALSE,
  align VARCHAR(20),
  color VARCHAR(20),
  bg VARCHAR(20),
  font VARCHAR(100),
  font_size INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_cell (table_name, row_idx, col_idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ========== 4. Audit & Tracking ==========

-- Bảng lưu version/revision
CREATE TABLE IF NOT EXISTS data_version (
  id INT AUTO_INCREMENT PRIMARY KEY,
  table_name VARCHAR(100) NOT NULL,
  version_num BIGINT NOT NULL,
  last_modified TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_version (table_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng audit log (tùy chọn)
CREATE TABLE IF NOT EXISTS audit_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  action VARCHAR(50), -- INSERT, UPDATE, DELETE
  table_name VARCHAR(100),
  record_id INT,
  user_id VARCHAR(100),
  changes JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ========== Indexes tối ưu ==========
CREATE INDEX idx_chamcong_ngay_ma_nv ON chamcong(ngay, ma_nv);
CREATE INDEX idx_logchuyen_ngay ON logchuyen(ngay);
CREATE INDEX idx_congno_ngay_ma_nv ON congno(ngay, ma_nv);
