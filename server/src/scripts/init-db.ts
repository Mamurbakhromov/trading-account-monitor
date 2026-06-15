import { exec } from "../config/database.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(__dirname, "../..");
const dataDir = path.join(projectRoot, "data");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

function initDatabase() {
  try {
    exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        trader TEXT DEFAULT '',
        strategy TEXT DEFAULT '',
        funded_amount REAL NOT NULL,
        current_equity REAL NOT NULL,
        month_starting_equity REAL NOT NULL,
        week_starting_equity REAL NOT NULL,
        current_week INTEGER NOT NULL DEFAULT 1,
        current_week_note TEXT DEFAULT '',
        weekly_notes TEXT DEFAULT '{}',
        completed_weeks TEXT DEFAULT '[]',
        monthly_archives TEXT DEFAULT '[]',
        weekly_target REAL DEFAULT 0,
        monthly_target REAL DEFAULT 0,
        weekly_loss_limit REAL DEFAULT 0,
        monthly_drawdown_limit REAL DEFAULT 0,
        peak_equity REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        notes TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    exec(`
      CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id)
    `);

    exec(`
      CREATE INDEX IF NOT EXISTS idx_accounts_status ON accounts(status)
    `);

    console.log("Database initialized successfully");
  } catch (error) {
    console.error("Database initialization failed:", error);
    process.exit(1);
  }
}

initDatabase();
