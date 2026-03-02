#!/bin/bash
# server/setup-admin.sh - Setup admin account

set -e

echo "========================================="
echo "  ZA Logistics - Setup Admin Account"
echo "========================================="
echo ""

# Database connection
DB_HOST="${DB_HOST:-localhost}"
DB_USER="${DB_USER:-root}"
DB_PASS="${DB_PASS:-}"
DB_NAME="${DB_NAME:-zalogistic}"

read -p "Enter MySQL host (default: $DB_HOST): " input_host
DB_HOST="${input_host:-$DB_HOST}"

read -p "Enter MySQL username (default: $DB_USER): " input_user
DB_USER="${input_user:-$DB_USER}"

read -sp "Enter MySQL password: " input_pass
echo ""
DB_PASS="${input_pass}"

read -p "Enter admin username: " ADMIN_USER
read -sp "Enter admin password: " ADMIN_PASS
echo ""

if [ -z "$ADMIN_USER" ] || [ -z "$ADMIN_PASS" ]; then
  echo "❌ Admin username and password required"
  exit 1
fi

# Run SQL command
echo ""
echo "Creating admin user..."

# Generate password hash using Node.js
node - "$ADMIN_USER" "$ADMIN_PASS" "$DB_HOST" "$DB_USER" "$DB_PASS" "$DB_NAME" << 'NODEJS'
const crypto = require('crypto');
const mysql = require('mysql2/promise');

async function setupAdmin() {
  const [username, password, host, user, pass, dbName] = process.argv.slice(2);

  // Hash password
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(password, salt, 1000, 64, 'sha512')
    .toString('hex');
  const passwordHash = `${salt}:${hash}`;

  try {
    // Connect to MySQL
    const connection = await mysql.createConnection({
      host,
      user,
      password: pass,
      database: dbName
    });

    // Check if admin exists
    const [existing] = await connection.execute('SELECT id FROM users WHERE username = ?', [username]);
    
    if (existing.length > 0) {
      console.log('❌ Admin user already exists');
      await connection.end();
      process.exit(1);
    }

    // Insert admin user
    await connection.execute(
      `INSERT INTO users 
       (username, password_hash, vai_tro, ten_dang_nhap, trang_thai)
       VALUES (?, ?, ?, ?, ?)`,
      [username, passwordHash, 'admin', username, 'active']
    );

    console.log(`✅ Admin user created: ${username}`);
    await connection.end();
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

setupAdmin();
NODEJS
