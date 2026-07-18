// Driver-agnostic contract every concrete provider (MsSqlProvider, future PostgresProvider, SqliteProvider, ...) must implement.
// Models talk only to this interface (abstract column types, @name placeholders, generic row shapes) so swapping the
// underlying database means writing a new provider here, not touching src/DAL/models/*.
export default class DatabaseProvider {
  /** Opens the underlying connection. */
  async connect() {
    throw new Error('connect() not implemented');
  }

  /**
   * Runs a parameterized query.
   * @param {string} sqlText - SQL using @name placeholders (e.g. "SELECT * FROM Users WHERE Username = @username").
   * @param {Record<string, unknown>} params
   * @returns {Promise<{ rows: Array<Record<string, unknown>> }>}
   */
  async query(sqlText, params = {}) {
    throw new Error('query() not implemented');
  }

  /**
   * Inserts a row and returns the requested columns of the inserted record,
   * abstracting over vendor-specific syntax (OUTPUT INSERTED.*, RETURNING, last_insert_rowid(), ...).
   * @param {string} tableName
   * @param {Record<string, unknown>} data
   * @param {string[]} returningColumns
   * @returns {Promise<Record<string, unknown>>}
   */
  async insertReturning(tableName, data, returningColumns) {
    throw new Error('insertReturning() not implemented');
  }

  /** @param {string} tableName */
  async tableExists(tableName) {
    throw new Error('tableExists() not implemented');
  }

  /**
   * Creates a table from abstract column definitions.
   * @param {string} tableName
   * @param {Array<{ name: string, type: 'id'|'string'|'text'|'timestamp'|'int'|'date', length?: number, notNull?: boolean, unique?: boolean, default?: string }>} columns
   */
  async createTable(tableName, columns) {
    throw new Error('createTable() not implemented');
  }

  /** Returns the fully-qualified, driver-appropriate reference for a table name (schema prefix, quoting, ...). */
  qualifyTable(tableName) {
    throw new Error('qualifyTable() not implemented');
  }
}
