import sql from 'mssql/msnodesqlv8.js';

export default class BaseModel {
  static tableName = '';
  static columns = []; // [{ name, definition }]

  static async tableExists(pool) {
    const result = await pool.request()
      .input('tableName', sql.NVarChar, this.tableName)
      .query(`SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = @tableName`);
    return result.recordset.length > 0;
  }

  static async ensureTable(pool) {
    if (await this.tableExists(pool)) {
      console.log("table model found");
      return;
    }    

    const columnDefs = this.columns.map(c => `${c.name} ${c.definition}`).join(',\n  ');
    await pool.request().query(`CREATE TABLE dbo.${this.tableName} (\n  ${columnDefs}\n)`);
    console.log(`Created table dbo.${this.tableName}`);
  }
}
