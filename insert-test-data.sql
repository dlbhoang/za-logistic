-- ========================================
-- Insert Test Data cho tháng 01/2026
-- ========================================

USE zalogistic;

-- 1. Insert tài xế mẫu
INSERT IGNORE INTO nhanvien (ma_nv, ten_nv, chuc_vu, so_dien_thoai, trang_thai) VALUES
('NV001', 'Nguyễn Văn A', 'Tài xế', '0901234567', 'active'),
('NV002', 'Trần Thị B', 'Phụ xe', '0901234568', 'active'),
('NV003', 'Lê Văn C', 'Tài xế', '0901234569', 'active');

-- 2. Insert khách hàng mẫu
INSERT IGNORE INTO khachhang (ma_kh, ten_kh, dia_chi, dien_thoai) VALUES
('KH001', 'Công ty A', '123 Đường 1, HCM', '0282222222'),
('KH002', 'Công ty B', '456 Đường 2, HCM', '0283333333');

-- 3. Insert xe mẫu
INSERT IGNORE INTO phuongtien (so_xe, loai_xe, bien_so_cap) VALUES
('XE001', '4 chỗ', '51A-12345'),
('XE002', '4 chỗ', '51A-12346');

-- 4. Insert Chấm công (Chamcong) - Tháng 01/2026
INSERT IGNORE INTO chamcong (ngay, gio, ma_nv, ten_nv, ca, so_xe, chuc_vu, gio_vao, gio_ra, loai_tho, vi_tri, ghi_chu, hash) VALUES
('2026-01-05', '2026-01-05 06:30:00', 'NV001', 'Nguyễn Văn A', 'Sáng', 'XE001', 'Tài xế', '06:30', '18:00', 'checkin', 'Trạm start', 'Vào ca', 'hash1'),
('2026-01-05', '2026-01-05 18:15:00', 'NV001', 'Nguyễn Văn A', 'Sáng', 'XE001', 'Tài xế', '06:30', '18:00', 'checkout', 'Trạm end', 'Về ca', 'hash2'),
('2026-01-06', '2026-01-06 06:45:00', 'NV002', 'Trần Thị B', 'Sáng', 'XE002', 'Phụ xe', '06:45', '18:30', 'checkin', 'Trạm start', 'Vào ca', 'hash3'),
('2026-01-06', '2026-01-06 18:45:00', 'NV002', 'Trần Thị B', 'Sáng', 'XE002', 'Phụ xe', '06:45', '18:30', 'checkout', 'Trạm end', 'Về ca', 'hash4');

-- 5. Insert Log chuyến (Logchuyen) - Tháng 01/2026
INSERT IGNORE INTO logchuyen (ngay, ma_nv, ten_nv, ca, so_xe, chuc_vu, khach_hang, dia_diem_di, dia_diem_den, trang_thai, ghi_chu) VALUES
('2026-01-05 07:00:00', 'NV001', 'Nguyễn Văn A', 'Sáng', 'XE001', 'Tài xế', 'KH001', 'Thủ Dầu Một', 'HCM', 'Hoàn thành', 'Chuyến bình thường'),
('2026-01-05 14:30:00', 'NV001', 'Nguyễn Văn A', 'Chiều', 'XE001', 'Tài xế', 'KH002', 'HCM', 'Biên Hòa', 'Hoàn thành', 'Chuyến chiều'),
('2026-01-06 07:30:00', 'NV002', 'Trần Thị B', 'Sáng', 'XE002', 'Phụ xe', 'KH001', 'Thủ Dầu Một', 'HCM', 'Hoàn thành', 'Chuyến bình thường');

-- 6. Insert Công nợ (Congno) - Tháng 01/2026
INSERT IGNORE INTO congno (ngay, ma_nv, ten_nv, tien_no, ly_do, trang_thai, ghi_chu) VALUES
('2026-01-05 17:00:00', 'NV001', 'Nguyễn Văn A', 500000, 'Tiền xăng', 'tra_het', 'Đã thanh toán'),
('2026-01-06 17:30:00', 'NV002', 'Trần Thị B', 200000, 'Tiền cơm', 'no', 'Chưa thanh toán');

-- 7. Insert Lương (Luong) - Tháng 01/2026
INSERT IGNORE INTO luong (ma_nv, ten_nv, thang, nam, luong_co_ban, phu_cap, thuong, tru, luong_thuc_te, ghi_chu) VALUES
('NV001', 'Nguyễn Văn A', 1, 2026, 5000000, 500000, 1000000, 200000, 6300000, 'Lương tháng 1'),
('NV002', 'Trần Thị B', 1, 2026, 3000000, 200000, 0, 100000, 3100000, 'Lương tháng 1'),
('NV003', 'Lê Văn C', 1, 2026, 5000000, 500000, 500000, 0, 6000000, 'Lương tháng 1');

-- 8. Insert Chuyến (Chuyen) - Tháng 01/2026
INSERT IGNORE INTO chuyen (ma_nv, ten_nv, thang, nam, so_xe, so_chuyen, km_di, km_ve, tong_km, tien_chuyen, ghi_chu) VALUES
('NV001', 'Nguyễn Văn A', 1, 2026, 'XE001', 15, 150, 150, 300, 1500000, 'Tháng 1 - 15 chuyến'),
('NV002', 'Trần Thị B', 1, 2026, 'XE002', 12, 120, 120, 240, 1200000, 'Tháng 1 - 12 chuyến'),
('NV003', 'Lê Văn C', 1, 2026, 'XE001', 18, 180, 180, 360, 1800000, 'Tháng 1 - 18 chuyến');

-- Verify data
SELECT COUNT(*) as chamcong_count FROM chamcong WHERE MONTH(gio) = 1 AND YEAR(gio) = 2026;
SELECT COUNT(*) as logchuyen_count FROM logchuyen WHERE MONTH(ngay) = 1 AND YEAR(ngay) = 2026;
SELECT COUNT(*) as congno_count FROM congno WHERE MONTH(ngay) = 1 AND YEAR(ngay) = 2026;
SELECT COUNT(*) as luong_count FROM luong WHERE thang = 1 AND nam = 2026;
SELECT COUNT(*) as chuyen_count FROM chuyen WHERE thang = 1 AND nam = 2026;
