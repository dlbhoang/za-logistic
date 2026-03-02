#!/usr/bin/env node
// server/setup-admin.js - Setup initial admin account

import crypto from 'crypto';
import mysql from 'mysql2/promise';
import readline from 'readline';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function prompt(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer);
    });
  });
}

async function setupAdmin() {
  console.log('\n========================================');
  console.log('  ZA Logistics - Setup Admin Account');
  console.log('========================================\n');

  try {
    // Get database credentials
    const host = await prompt('MySQL host (default: localhost): ') || 'localhost';
    const user = await prompt('MySQL username (default: root): ') || 'root';
    const password = await prompt('MySQL password (default: empty): ') || '';
    const database = await prompt('Database name (default: zalogistic): ') || 'zalogistic';

    // Get admin credentials
    const adminUsername = await prompt('Admin username: ');
    const adminPassword = await prompt('Admin password: ');

    if (!adminUsername || !adminPassword) {
      console.error('❌ Admin username and password required');
      process.exit(1);
    }

    // Hash password
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto
      .pbkdf2Sync(adminPassword, salt, 1000, 64, 'sha512')
      .toString('hex');
    const passwordHash = `${salt}:${hash}`;

    // Connect to MySQL
    console.log('\n🔄 Connecting to database...');
    const connection = await mysql.createConnection({
      host,
      user,
      password,
      database
    });

    // Check if admin exists
    const [existing] = await connection.execute(
      'SELECT id FROM users WHERE username = ?',
      [adminUsername]
    );

    if (existing.length > 0) {
      console.error('❌ Admin user already exists');
      await connection.end();
      process.exit(1);
    }

    // Insert admin user
    console.log('🔄 Creating admin user...');
    await connection.execute(
      `INSERT INTO users 
       (username, password_hash, vai_tro, ten_dang_nhap, trang_thai, created_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [adminUsername, passwordHash, 'admin', adminUsername, 'active']
    );

    console.log(`✅ Admin user created successfully!`);
    console.log(`\n📋 Admin Account Details:`);
    console.log(`   Username: ${adminUsername}`);
    console.log(`   Password: ••••••••`);
    console.log(`   Role: Admin`);
    console.log(`   Status: Active`);

    await connection.end();
    console.log('\n✅ Setup complete!\n');
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  } finally {
    rl.close();
  }
}

setupAdmin();
