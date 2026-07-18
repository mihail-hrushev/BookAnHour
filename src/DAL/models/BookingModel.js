import BaseModel from './BaseModel.js';

export default class BookingModel extends BaseModel {
  static tableName = 'Bookings';
  static columns = [
    { name: 'Id', type: 'id' },
    { name: 'CustomerId', type: 'int', notNull: true },
    { name: 'BookingDate', type: 'date', notNull: true },
    { name: 'StartHour', type: 'int', notNull: true },
    { name: 'EndHour', type: 'int', notNull: true },
    { name: 'Status', type: 'string', length: 20, notNull: true, default: 'Pending' },
    { name: 'CreatedAt', type: 'timestamp', notNull: true, default: 'now' },
  ];

  static async findOverlapping(provider, date, startHour, endHour) {
    const { rows } = await provider.query(
      `SELECT * FROM ${provider.qualifyTable(this.tableName)}
       WHERE BookingDate = @date AND Status IN ('Pending', 'Approved')
         AND NOT (EndHour <= @startHour OR StartHour >= @endHour)`,
      { date, startHour, endHour }
    );
    return rows;
  }

  static async create(provider, { customerId, date, startHour, endHour }) {
    return provider.insertReturning(
      this.tableName,
      { CustomerId: customerId, BookingDate: date, StartHour: startHour, EndHour: endHour },
      ['Id', 'CustomerId', 'BookingDate', 'StartHour', 'EndHour', 'Status']
    );
  }

  static async getRange(provider, fromDate, toDate) {
    const { rows } = await provider.query(
      `SELECT b.Id, b.CustomerId, b.BookingDate, b.StartHour, b.EndHour, b.Status, u.Username
       FROM ${provider.qualifyTable(this.tableName)} b
       JOIN ${provider.qualifyTable('Users')} u ON u.Id = b.CustomerId
       WHERE b.BookingDate BETWEEN @fromDate AND @toDate AND b.Status IN ('Pending', 'Approved')`,
      { fromDate, toDate }
    );
    return rows;
  }

  static async listPending(provider) {
    const { rows } = await provider.query(
      `SELECT b.Id, b.CustomerId, b.BookingDate, b.StartHour, b.EndHour, b.Status, u.Username
       FROM ${provider.qualifyTable(this.tableName)} b
       JOIN ${provider.qualifyTable('Users')} u ON u.Id = b.CustomerId
       WHERE b.Status = 'Pending'`
    );
    return rows;
  }

  static async findByCustomerId(provider, customerId) {
    const { rows } = await provider.query(
      `SELECT Id, BookingDate, StartHour, EndHour, Status, CreatedAt
       FROM ${provider.qualifyTable(this.tableName)}
       WHERE CustomerId = @customerId
       ORDER BY BookingDate DESC, StartHour ASC`,
      { customerId }
    );
    return rows;
  }

  static async findById(provider, id) {
    const { rows } = await provider.query(
      `SELECT * FROM ${provider.qualifyTable(this.tableName)} WHERE Id = @id`,
      { id }
    );
    return rows[0] ?? null;
  }

  static async setStatus(provider, id, status) {
    await provider.query(
      `UPDATE ${provider.qualifyTable(this.tableName)} SET Status = @status WHERE Id = @id`,
      { id, status }
    );
  }
}
