require("dotenv").config();

const provider = process.env.DATABASE_PROVIDER || "mysql";

let rawPool;
let queryWrapper;

if (provider === "supabase") {
  const { Pool } = require("pg");

  const poolConfig = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
        max: 10,
      }
    : {
        host: process.env.SUPABASE_DB_HOST,
        port: process.env.SUPABASE_DB_PORT || 5432,
        database: process.env.SUPABASE_DB_NAME || "postgres",
        user: process.env.SUPABASE_DB_USER,
        password: process.env.SUPABASE_DB_PASSWORD,
        ssl: { rejectUnauthorized: false },
        max: 10,
      };

  rawPool = new Pool(poolConfig);

  // Query wrapper to mimic mysql2's pool.query(sql, params) -> [rows, fields]
  queryWrapper = async (sql, params) => {
    // Convert MySQL placeholder '?' to PostgreSQL placeholder '$1', '$2', etc.
    let index = 1;
    const pgSql = sql.replace(/\?/g, () => `$${index++}`);

    let finalSql = pgSql;
    const isInsert = finalSql.trim().toUpperCase().startsWith("INSERT INTO");

    // Append RETURNING id for INSERT queries to simulate insertId
    if (isInsert && !finalSql.toUpperCase().includes("RETURNING")) {
      finalSql += " RETURNING id";
    }

    const result = await rawPool.query(finalSql, params);

    if (isInsert && result.rows.length > 0) {
      result.insertId = result.rows[0].id;
    }

    const mockRows = isInsert ? { insertId: result.insertId } : result.rows;
    return [mockRows, result.fields];
  };
} else {
  const mysql = require("mysql2/promise");

  rawPool = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "sultan",
    database: process.env.DB_NAME || "laximind_ai",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
  });

  queryWrapper = async (sql, params) => {
    return await rawPool.query(sql, params);
  };
}

const pool = {
  query: queryWrapper,
};

async function initDB() {
  try {
    if (provider === "supabase") {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL UNIQUE,
          password VARCHAR(255) NOT NULL,
          avatar_url VARCHAR(1024),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS guest_sessions (
          id VARCHAR(255) PRIMARY KEY,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          expires_at TIMESTAMP NOT NULL,
          conversation_state JSONB DEFAULT '{}'::jsonb
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS conversations (
          id SERIAL PRIMARY KEY,
          user_id INTEGER REFERENCES users(id) NULL,
          guest_session_id VARCHAR(255) REFERENCES guest_sessions(id) NULL,
          title VARCHAR(255) DEFAULT 'New Conversation',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS messages (
          id SERIAL PRIMARY KEY,
          conversation_id INTEGER REFERENCES conversations(id) ON DELETE CASCADE,
          role VARCHAR(50) NOT NULL,
          content TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS documents (
          id SERIAL PRIMARY KEY,
          user_id INTEGER REFERENCES users(id) NULL,
          guest_session_id VARCHAR(255) REFERENCES guest_sessions(id) NULL,
          filename VARCHAR(255) NOT NULL,
          original_name VARCHAR(255) NOT NULL,
          filepath VARCHAR(1024),
          filetype VARCHAR(100),
          filesize INTEGER,
          status VARCHAR(50) DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS transcriptions (
          id SERIAL PRIMARY KEY,
          user_id INTEGER REFERENCES users(id) NULL,
          conversation_id INTEGER REFERENCES conversations(id) NULL,
          guest_session_id VARCHAR(255) REFERENCES guest_sessions(id) NULL,
          original_filepath VARCHAR(1024),
          transcript_text TEXT,
          language VARCHAR(100) DEFAULT 'en',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS reports (
          id SERIAL PRIMARY KEY,
          user_id INTEGER REFERENCES users(id) NULL,
          guest_session_id VARCHAR(255) REFERENCES guest_sessions(id) NULL,
          conversation_id INTEGER REFERENCES conversations(id) NULL,
          title VARCHAR(255) NOT NULL,
          content TEXT,
          report_type VARCHAR(50) DEFAULT 'summary',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      console.log("✅ Supabase tables initialized: users, guest_sessions, conversations, messages, documents, transcriptions, reports");
    } else {
      const mysql = require("mysql2/promise");
      const connection = await mysql.createConnection({
        host: process.env.DB_HOST || "localhost",
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "sultan",
      });

      const dbName = process.env.DB_NAME || "laximind_ai";
      await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\`;`);
      await connection.end();

      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL UNIQUE,
          password VARCHAR(255) NOT NULL,
          avatar_url VARCHAR(1024),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS guest_sessions (
          id VARCHAR(255) PRIMARY KEY,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          expires_at TIMESTAMP NOT NULL,
          conversation_state JSON DEFAULT '{}'
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS conversations (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NULL,
          guest_session_id VARCHAR(255) NULL,
          title VARCHAR(255) DEFAULT 'New Conversation',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS messages (
          id INT AUTO_INCREMENT PRIMARY KEY,
          conversation_id INT NULL,
          role VARCHAR(50) NOT NULL,
          content TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS documents (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NULL,
          guest_session_id VARCHAR(255) NULL,
          filename VARCHAR(255) NOT NULL,
          original_name VARCHAR(255) NOT NULL,
          filepath VARCHAR(1024),
          filetype VARCHAR(100),
          filesize INTEGER,
          status VARCHAR(50) DEFAULT 'pending'
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS transcriptions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NULL,
          conversation_id INT NULL,
          guest_session_id VARCHAR(255) NULL,
          original_filepath VARCHAR(1024),
          transcript_text TEXT,
          language VARCHAR(100) DEFAULT 'en'
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS reports (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_id INT NULL,
          guest_session_id VARCHAR(255) NULL,
          conversation_id INT NULL,
          title VARCHAR(255) NOT NULL,
          content TEXT,
          report_type VARCHAR(50) DEFAULT 'summary'
        )
      `);

      console.log("✅ MySQL tables initialized: users, guest_sessions, conversations, messages, documents, transcriptions, reports");
    }

    // Add guest_session_id column to users table if not exists
    try {
      await pool.query("ALTER TABLE users ADD COLUMN guest_session_id VARCHAR(255)");
    } catch (err) {
      // Ignore if column already exists
    }

    console.log("✅ Database connection is ready and all tables are available.");
  } catch (err) {
    console.error("❌ Database initialization failed:", err.message, err.stack);
    throw err;
  }
}

module.exports = { pool, initDB };