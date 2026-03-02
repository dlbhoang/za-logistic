// server/routes/auth.js - Authentication & User Management
import express from 'express';
import crypto from 'crypto';
import { query } from '../db.js';

const router = express.Router();

// ============ UTILITIES ============

// Hash password with salt
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(password, salt, 1000, 64, 'sha512')
    .toString('hex');
  return `${salt}:${hash}`;
}

// Verify password
function verifyPassword(password, hash) {
  const [salt, storedHash] = hash.split(':');
  const computed = crypto
    .pbkdf2Sync(password, salt, 1000, 64, 'sha512')
    .toString('hex');
  return computed === storedHash;
}

// Generate JWT (simple token)
function generateToken(userId, username, role) {
  const payload = {
    userId,
    username,
    role,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 86400 * 7  // 7 days
  };
  
  // Simple token format: base64(payload + signature)
  const token = Buffer.from(JSON.stringify(payload)).toString('base64');
  return token;
}

// Helper that generates a professional employee ID.
// If the provided base already contains letters and digits we keep it as-is.
// Otherwise we create a new code prefixed with the current year (e.g. NV20260001)
// and increment sequentially within that year by querying the database.
async function makeEmpId(base) {
  if (base && /[A-Za-z]/.test(base) && /\d/.test(base)) {
    return base;
  }
  const year = new Date().getFullYear();
  const prefix = 'NV' + year;
  try {
    const rows = await query(
      `SELECT ma_nv FROM nhanvien WHERE ma_nv LIKE ? ORDER BY ma_nv DESC LIMIT 1`,
      [prefix + '%']
    );
    let nextNum = 1;
    if (rows.length && rows[0].ma_nv) {
      const m = rows[0].ma_nv.match(new RegExp(`^${prefix}(\\d+)$`));
      if (m && m[1]) nextNum = Number(m[1]) + 1;
    }
    return prefix + String(nextNum).padStart(4, '0');
  } catch (e) {
    // fallback to random suffix if DB fails
    const rand = Math.floor(1000 + Math.random() * 9000);
    return prefix + rand;
  }
}

// Verify JWT token
function verifyToken(token) {
  try {
    const payload = JSON.parse(Buffer.from(token, 'base64').toString());
    const now = Math.floor(Date.now() / 1000);
    
    if (payload.exp < now) {
      return null;  // Token expired
    }
    
    return payload;
  } catch (err) {
    return null;
  }
}

// Middleware: Check authentication
export function authMiddleware(req, res, next) {
  // Accept token from Authorization header or from cookie `auth_token`
  let token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    const cookieHeader = req.headers.cookie || '';
    const m = cookieHeader.match(/(?:^|;\s*)auth_token=([^;]+)/);
    if (m) {
      try {
        token = decodeURIComponent(m[1]);
      } catch (e) {
        token = m[1];
      }
    }
  }

  if (!token) {
    // If the request expects HTML, redirect to login page for interactive flows
    const acceptsHtml = (req.headers.accept || '').includes('text/html');
    if (acceptsHtml) {
      return res.redirect('/login.html');
    }
    return res.status(401).json({ error: 'Missing token' });
  }

  const payload = verifyToken(token);
  if (!payload) {
    const acceptsHtml = (req.headers.accept || '').includes('text/html');
    if (acceptsHtml) {
      return res.redirect('/login.html');
    }
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  req.user = payload;
  next();
}

// Middleware: Check admin role
export function adminMiddleware(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin only' });
  }
  next();
}

// ============ API ROUTES ============

/**
 * POST /api/auth/login
 * Đăng nhập tài xế, phụ xe, điều phối
 */
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    // Find user
    const rows = await query('SELECT * FROM users WHERE username = ?', [username]);

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const user = rows[0];
    // if no ma_nv stored but there is a matching nhanvien record, use that
    if (!user.ma_nv) {
      try {
        const nvRows = await query('SELECT ma_nv FROM nhanvien WHERE ma_nv = ? OR ten_nv = ? LIMIT 1', [username, username]);
        if (nvRows.length) {
          user.ma_nv = nvRows[0].ma_nv;
        }
      } catch (e) {
        console.warn('[Auth] lookup nhanvien during login failed', e.message);
      }
    }

    // Check status
    if (user.trang_thai !== 'active') {
      return res.status(403).json({ error: `Account ${user.trang_thai}` });
    }

    // Verify password
    if (!verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    // Update last login
    const ip = req.ip || req.connection.remoteAddress;
    const now = new Date();
    await query(
      'UPDATE users SET lan_dang_nhap_cuoi = ?, ip_dang_nhap_cuoi = ? WHERE id = ?',
      [now, ip, user.id]
    );
    // On login, ensure corresponding nhanvien row exists (generate ID if needed)
    const loginId = await makeEmpId(user.ma_nv || user.username);
    try{
      await query(
        `INSERT IGNORE INTO nhanvien (ma_nv, ten_nv, trang_thai) VALUES (?, ?, 'active')`,
        [loginId, user.ten_dang_nhap || user.username]
      );
    }catch(e){
      console.warn('[Auth] failed to ensure nhanvien row on login for', loginId, e.message);
    }
    // If we generated a new ma_nv for this user, persist it back to the users table
    if (!user.ma_nv) {
      try {
        await query('UPDATE users SET ma_nv = ? WHERE id = ?', [loginId, user.id]);
        user.ma_nv = loginId;
      } catch (e) {
        console.warn('[Auth] failed to update users.ma_nv for', user.username, e.message);
      }
    }

    // Generate token
    const token = generateToken(user.id, user.username, user.vai_tro);

    console.log(`[Auth] ${user.vai_tro} login: ${username} (IP: ${ip})`);

    // Set auth cookie so browser navigation includes token automatically
    try {
      res.cookie('auth_token', token, {
        httpOnly: true,
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        sameSite: 'lax'
      });
    } catch (e) {
      // If res.cookie not available for any reason, ignore and continue
      console.warn('[Auth] Failed to set cookie:', e.message || e);
    }

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        ten_dang_nhap: user.ten_dang_nhap,
        email: user.email,
        vai_tro: user.vai_tro,
        ma_nv: user.ma_nv
      }
    });
  } catch (err) {
    console.error('[Auth/Login]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/auth/logout
 * Đăng xuất
 */
router.post('/logout', authMiddleware, async (req, res) => {
  try {
    console.log(`[Auth] User logout: ${req.user?.username}`);
    // Clear auth cookie set during login
    try {
      res.clearCookie('auth_token', { httpOnly: true, sameSite: 'lax', path: '/' });
    } catch (e) {
      // ignore if clearCookie not available
    }
    res.json({ success: true });
  } catch (err) {
    console.error('[Auth/Logout]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/auth/me
 * Lấy thông tin user hiện tại
 */
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const rows = await query('SELECT id, username, ten_dang_nhap, email, vai_tro, ma_nv FROM users WHERE id = ?', [req.user.userId]);
    
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error('[Auth/Me]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/auth/change-password
 * Đổi mật khẩu
 */
router.post('/change-password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password required' });
    }

    // Get current user
    const rows = await query('SELECT password_hash FROM users WHERE id = ?', [req.user.userId]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Verify current password
    if (!verifyPassword(currentPassword, rows[0].password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    // Update password
    const newHash = hashPassword(newPassword);
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.userId]);

    console.log(`[Auth] Password changed for user: ${req.user.username}`);

    res.json({ success: true, message: 'Password changed' });
  } catch (err) {
    console.error('[Auth/ChangePassword]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/auth/admin/create-user
 * Tạo tài khoản (Admin only)
 */
router.post('/admin/create-user', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { username, password, vai_tro, ma_nv, ten_dang_nhap, email, so_dien_thoai } = req.body;

    if (!username || !password || !vai_tro) {
      return res.status(400).json({ error: 'Username, password, and role required' });
    }

    // Check if username exists
    const existing = await query('SELECT id FROM users WHERE username = ?', [username]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Username already exists' });
    }

    // Hash password
    const passwordHash = hashPassword(password);

    // Generate or accept employee id for non-admins, and persist it on the users row.
    // This prevents users.ma_nv and nhanvien.ma_nv from drifting apart.
    let empId = null;
    if (vai_tro !== 'admin') {
      empId = await makeEmpId(ma_nv || username);
    } else {
      empId = ma_nv || null;
    }

    // Ensure nhanvien row exists first when we have an employee id - required because
    // users.ma_nv is a foreign key referencing nhanvien.ma_nv.
    if (empId) {
      try {
        await query(
          `INSERT IGNORE INTO nhanvien (ma_nv, ten_nv, trang_thai) VALUES (?, ?, 'active')`,
          [empId, ten_dang_nhap || username]
        );
      } catch (e) {
        console.warn('[Auth] failed to ensure nhanvien row for', empId, e.message);
      }
    }

    // debug: ensure the nhanvien row is actually present before creating users
    if (empId) {
      try {
        const check = await query('SELECT ma_nv FROM nhanvien WHERE ma_nv = ?', [empId]);
        console.log('[Auth/CreateUser] empId=', empId, 'nhanvienRows=', check.length);
      } catch (e) {
        console.warn('[Auth/CreateUser] failed to verify nhanvien existence for', empId, e.message);
      }
    } else {
      console.log('[Auth/CreateUser] no empId resolved for new user', username);
    }

    // Insert user with the resolved ma_nv (if any)
    await query(
      `INSERT INTO users 
       (username, password_hash, vai_tro, ma_nv, ten_dang_nhap, email, so_dien_thoai, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [username, passwordHash, vai_tro, empId || null, ten_dang_nhap || username, email || null, so_dien_thoai || null, req.user.username]
    );

    console.log(`[Auth] Admin created user: ${username} (${vai_tro})`);

    res.json({ success: true, message: `User ${username} created` });
  } catch (err) {
    console.error('[Auth/CreateUser]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/auth/admin/users
 * Danh sách tài khoản (Admin only)
 */
router.get('/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const rows = await query(
      `SELECT id, username, ten_dang_nhap, email, vai_tro, ma_nv, trang_thai, lan_dang_nhap_cuoi, created_at
       FROM users
       ORDER BY created_at DESC`
    );

    res.json(rows);
  } catch (err) {
    console.error('[Auth/ListUsers]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/auth/admin/users/:id
 * Cập nhật tài khoản (Admin only)
 */
router.put('/admin/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { ten_dang_nhap, email, vai_tro, trang_thai, ma_nv } = req.body;

    // fetch existing to compare and for name fallbacks
    const existingRows = await query('SELECT username, ten_dang_nhap, ma_nv FROM users WHERE id = ?', [id]);
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const existing = existingRows[0];

    const updates = [];
    const values = [];

    if (ten_dang_nhap !== undefined) {
      updates.push('ten_dang_nhap = ?');
      values.push(ten_dang_nhap);
    }
    if (email !== undefined) {
      updates.push('email = ?');
      values.push(email);
    }
    if (vai_tro !== undefined) {
      updates.push('vai_tro = ?');
      values.push(vai_tro);
    }
    if (trang_thai !== undefined) {
      updates.push('trang_thai = ?');
      values.push(trang_thai);
    }
    if (ma_nv !== undefined) {
      updates.push('ma_nv = ?');
      values.push(ma_nv);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Nothing to update' });
    }

    values.push(id);
    await query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);

    // sync nhanvien table if ma_nv changed
    if (ma_nv !== undefined && ma_nv !== existing.ma_nv) {
      try {
        if (existing.ma_nv) {
          await query('UPDATE nhanvien SET ma_nv = ? WHERE ma_nv = ?', [ma_nv, existing.ma_nv]);
        }
        await query(
          `INSERT IGNORE INTO nhanvien (ma_nv, ten_nv, trang_thai) VALUES (?, ?, 'active')`,
          [ma_nv, ten_dang_nhap || existing.ten_dang_nhap || existing.username]
        );
      } catch (e) {
        console.warn('[Auth] failed to sync nhanvien row during user update', e.message);
      }
    }

    console.log(`[Auth] Admin updated user ID: ${id}`);

    res.json({ success: true, message: 'User updated' });
  } catch (err) {
    console.error('[Auth/UpdateUser]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/auth/admin/users/:id
 * Xóa tài khoản (Admin only)
 */
router.delete('/admin/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    // Prevent deleting admin users (soft delete by deactivating instead)
    const user = await query('SELECT vai_tro FROM users WHERE id = ?', [id]);
    if (user.length > 0 && user[0].vai_tro === 'admin') {
      return res.status(403).json({ error: 'Cannot delete admin user' });
    }

    // Soft delete: mark as inactive
    await query("UPDATE users SET trang_thai = 'inactive' WHERE id = ?", [id]);

    console.log(`[Auth] Admin deactivated user ID: ${id}`);

    res.json({ success: true, message: 'User deactivated' });
  } catch (err) {
    console.error('[Auth/DeleteUser]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/auth/admin/reset-password
 * Reset mật khẩu người dùng (Admin only)
 */
router.post('/admin/reset-password', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { userId, newPassword } = req.body;

    if (!userId || !newPassword) {
      return res.status(400).json({ error: 'User ID and new password required' });
    }

    const newHash = hashPassword(newPassword);
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, userId]);

    console.log(`[Auth] Admin reset password for user ID: ${userId}`);

    res.json({ success: true, message: 'Password reset' });
  } catch (err) {
    console.error('[Auth/ResetPassword]', err);
    res.status(500).json({ error: err.message });
  }
});

// -----------------------------------------
// Validate token endpoint (used by client to check active session)
// -----------------------------------------
router.get('/validate', (req, res) => {
  try {
    // Accept token from Authorization header or cookie `auth_token`
    let token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      const cookieHeader = req.headers.cookie || '';
      const m = cookieHeader.match(/(?:^|;\s*)auth_token=([^;]+)/);
      if (m) {
        try { token = decodeURIComponent(m[1]); } catch (e) { token = m[1]; }
      }
    }

    if (!token) return res.status(401).json({ ok: false, error: 'Missing token' });

    const payload = verifyToken(token);
    if (!payload) return res.status(401).json({ ok: false, error: 'Invalid or expired token' });

    res.json({ ok: true, user: payload });
  } catch (err) {
    console.error('[Auth/Validate]', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
