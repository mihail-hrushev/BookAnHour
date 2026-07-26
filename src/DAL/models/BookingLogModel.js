import BaseModel from './BaseModel.js';

export default class BookingLogModel extends BaseModel {
  static tableName = 'BookingLogs';
  static columns = [
    { name: 'Id', type: 'id' },
    { name: 'BookingId', type: 'int', notNull: true },
    { name: 'ActorId', type: 'int', notNull: true },
    { name: 'Action', type: 'string', length: 30, notNull: true },
    { name: 'CreatedAt', type: 'timestamp', notNull: true, default: 'now' },
  ];

  static async create(provider, { bookingId, actorId, action }) {
    return provider.insertReturning(
      this.tableName,
      { BookingId: bookingId, ActorId: actorId, Action: action },
      ['Id', 'BookingId', 'ActorId', 'Action', 'CreatedAt']
    );
  }

  static async listAll(provider) {
    const { rows } = await provider.query(
      `SELECT bl.Id, bl.Action, bl.CreatedAt,
              actor.Username AS ActorUsername,
              COALESCE(cust.Username, actor.Username) AS CustomerUsername,
              b.BookingDate, b.StartHour, b.EndHour
       FROM ${provider.qualifyTable(this.tableName)} bl
       JOIN ${provider.qualifyTable('Users')} actor ON actor.Id = bl.ActorId
       LEFT JOIN ${provider.qualifyTable('Bookings')} b ON b.Id = bl.BookingId
       LEFT JOIN ${provider.qualifyTable('Users')} cust ON cust.Id = b.CustomerId
       ORDER BY bl.CreatedAt DESC`,
      {}
    );
    return rows;
  }

  static async findByCustomerId(provider, customerId) {
    const { rows } = await provider.query(
      `SELECT bl.Id, bl.Action, bl.CreatedAt,
              actor.Username AS ActorUsername,
              COALESCE(cust.Username, actor.Username) AS CustomerUsername,
              b.BookingDate, b.StartHour, b.EndHour
       FROM ${provider.qualifyTable(this.tableName)} bl
       JOIN ${provider.qualifyTable('Users')} actor ON actor.Id = bl.ActorId
       LEFT JOIN ${provider.qualifyTable('Bookings')} b ON b.Id = bl.BookingId
       LEFT JOIN ${provider.qualifyTable('Users')} cust ON cust.Id = b.CustomerId
       WHERE b.CustomerId = @customerId OR (bl.BookingId = -1 AND bl.ActorId = @customerId)
       ORDER BY bl.CreatedAt DESC`,
      { customerId }
    );
    return rows;
  }
}
