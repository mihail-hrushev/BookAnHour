export default class BaseModel {
  static tableName = '';
  static columns = []; // [{ name, type, length?, notNull?, unique?, default? }] — abstract, provider maps to driver SQL

  static async ensureTable(provider) {
    if (await provider.tableExists(this.tableName)) {
      console.log('table model found');
      return;
    }

    await provider.createTable(this.tableName, this.columns);
  }
}
