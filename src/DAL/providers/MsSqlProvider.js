import sql from 'mssql/msnodesqlv8.js';
import DatabaseProvider from './DatabaseProvider.js';

const SCHEMA = 'dbo';

// Maps abstract column definitions to SQL Server column DDL fragments.
const columnToSQL = ({ name, type, length, notNull, unique, default: defaultValue }) => {
  switch (type) {
    case 'id':
      return `${name} INT IDENTITY(1,1) PRIMARY KEY`;
    case 'string':
      return `${name} NVARCHAR(${length ?? 255})${notNull ? ' NOT NULL' : ''}${unique ? ' UNIQUE' : ''}${defaultValue && defaultValue !== 'now' ? ` DEFAULT '${defaultValue}'` : ''}`;
    case 'text':
      return `${name} NVARCHAR(MAX)${notNull ? ' NOT NULL' : ''}`;
    case 'timestamp':
      return `${name} DATETIME2${notNull ? ' NOT NULL' : ''}${defaultValue === 'now' ? ' DEFAULT SYSUTCDATETIME()' : ''}`;
    case 'int':
      return `${name} INT${notNull ? ' NOT NULL' : ''}`;
    case 'date':
      return `${name} DATE${notNull ? ' NOT NULL' : ''}`;
    default:
      throw new Error(`MsSqlProvider: unsupported column type "${type}"`);
  }
};

export default class MsSqlProvider extends DatabaseProvider {
  constructor() {
    super();
    this.config = {
      server: process.env.DB_SERVER,
      database: process.env.DB_DATABASE,
      driver: process.env.DB_DRIVER,
      options: {
        trustedConnection: process.env.DB_TRUSTED_CONNECTION === 'true', // Windows Integrated Auth
        trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE === 'true',
      },
    };
    this.pool = undefined;
  }

  async connect() {
    this.pool = await sql.connect(this.config);
    return this.pool;
  }

  async query(sqlText, params = {}) {
    const request = this.pool.request();
    for (const [name, value] of Object.entries(params)) {
      request.input(name, value);
    }
    const result = await request.query(sqlText);
    return { rows: result.recordset ?? [] };
  }

  async insertReturning(tableName, data, returningColumns) {
    const columns = Object.keys(data);
    const placeholders = columns.map((c) => `@${c}`);
    const outputColumns = returningColumns.map((c) => `INSERTED.${c}`).join(', ');

    const { rows } = await this.query(
      `INSERT INTO ${this.qualifyTable(tableName)} (${columns.join(', ')})
       OUTPUT ${outputColumns}
       VALUES (${placeholders.join(', ')})`,
      data
    );
    return rows[0];
  }

  async tableExists(tableName) {
    const { rows } = await this.query(
      `SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = @schema AND TABLE_NAME = @tableName`,
      { schema: SCHEMA, tableName }
    );
    return rows.length > 0;
  }

  async createTable(tableName, columns) {
    const columnDefs = columns.map(columnToSQL).join(',\n  ');
    await this.query(`CREATE TABLE ${this.qualifyTable(tableName)} (\n  ${columnDefs}\n)`);
    console.log(`Created table ${this.qualifyTable(tableName)}`);
  }

  qualifyTable(tableName) {
    return `${SCHEMA}.${tableName}`;
  }
}
