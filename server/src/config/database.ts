import Database from "better-sqlite3";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(__dirname, "../..");
const dataDir = path.join(projectRoot, "data");
const dbPath = process.env.DB_PATH || path.join(dataDir, "database.sqlite");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const db: Database.Database = new Database(dbPath);

export function query(sql: string, params?: unknown[]): unknown[] {
  return db.prepare(sql).all(params || []);
}

export function run(sql: string, params?: unknown[]): Database.RunResult {
  return db.prepare(sql).run(params || []);
}

export function get(sql: string, params?: unknown[]): unknown {
  return db.prepare(sql).get(params || []);
}

export function all(sql: string, params?: unknown[]): unknown[] {
  return db.prepare(sql).all(params || []);
}

export function exec(sql: string): void {
  db.exec(sql);
}
