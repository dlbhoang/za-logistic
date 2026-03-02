// server/db.js - Kết nối MySQL
import mysql from 'mysql2/promise.js';
import dotenv from 'dotenv';

dotenv.config();

// Connection pool
export const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'chamcong_db',
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Helper để execute query
export async function query(sql, values) {
  const conn = await pool.getConnection();
  try {
    const [results] = await conn.execute(sql, values);
    return results;
  } finally {
    conn.release();
  }
}

// Helper để execute với connection
export async function queryWithConn(conn, sql, values) {
  const [results] = await conn.execute(sql, values);
  return results;
}

console.log('✓ MySQL pool initialized');
