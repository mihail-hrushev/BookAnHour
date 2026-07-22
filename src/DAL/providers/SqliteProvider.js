import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import DatabaseProvider from './DatabaseProvider.js';

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../');
const DEFAULT_DB_FILE = 'awp_connect.sqlite';

// Maps abstract column definitions to SQLite column DDL fragments.
const columnToSQL = ({ name, type, notNull, unique, default: defaultValue }) => {
  switch (type) {
    case 'id':
      return `${name} INTEGER PRIMARY KEY AUTOINCREMENT`;
    case 'string':
      return `${name} TEXT${notNull ? ' NOT NULL' : ''}${unique ? ' UNIQUE' : ''}${defaultValue && defaultValue !== 'now' ? ` DEFAULT '${defaultValue}'` : ''}`;
    case 'text':
      return `${name} TEXT${notNull ? ' NOT NULL' : ''}`;
    case 'timestamp':
      return `${name} TEXT${notNull ? ' NOT NULL' : ''}${defaultValue === 'now' ? ' DEFAULT CURRENT_TIMESTAMP' : ''}`;
    case 'int':
      return `${name} INTEGER${notNull ? ' NOT NULL' : ''}`;
    case 'date':
      return `${name} TEXT${notNull ? ' NOT NULL' : ''}`;
    default:
      throw new Error(`SqliteProvider: unsupported column type "${type}"`);
  }
};

export default class SqliteProvider extends DatabaseProvider {
  constructor() {
    super();
    const configuredPath = process.env.DB_DATABASE;
    this.dbPath = configuredPath
      ? path.isAbsolute(configuredPath) ? configuredPath : path.join(APP_ROOT, configuredPath)
      : path.join(APP_ROOT, DEFAULT_DB_FILE);
    this.db = undefined;
  }

  async connect() {
    // better-sqlite3 creates the file automatically if it doesn't exist yet.
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    return this.db;
  }

  async query(sqlText, params = {}) {
    const stmt = this.db.prepare(sqlText);
    if (stmt.reader) {
      return { rows: stmt.all(params) };
    }
    stmt.run(params);
    return { rows: [] };
  }

  async insertReturning(tableName, data, returningColumns) {
    const columns = Object.keys(data);
    const placeholders = columns.map((c) => `@${c}`);

    const { rows } = await this.query(
      `INSERT INTO ${this.qualifyTable(tableName)} (${columns.join(', ')})
       VALUES (${placeholders.join(', ')})
       RETURNING ${returningColumns.join(', ')}`,
      data
    );
    return rows[0];
  }

  async tableExists(tableName) {
    const { rows } = await this.query(
      `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = @tableName`,
      { tableName }
    );
    return rows.length > 0;
  }

  async createTable(tableName, columns) {
    const columnDefs = columns.map(columnToSQL).join(',\n  ');
    await this.query(`CREATE TABLE ${this.qualifyTable(tableName)} (\n  ${columnDefs}\n)`);
    console.log(`Created table ${this.qualifyTable(tableName)}`);
  }

  qualifyTable(tableName) {
    return tableName;
  }
}
