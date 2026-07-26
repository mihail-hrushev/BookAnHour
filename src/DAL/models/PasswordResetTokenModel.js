import BaseModel from './BaseModel.js';

export default class PasswordResetTokenModel extends BaseModel {
  static tableName = 'PasswordResetTokens';
  static columns = [
    { name: 'Id', type: 'id' },
    { name: 'UserId', type: 'int', notNull: true },
    { name: 'TokenHash', type: 'string', length: 128, notNull: true, unique: true },
    { name: 'ExpiresAt', type: 'timestamp', notNull: true },
    { name: 'UsedAt', type: 'timestamp' },
    { name: 'CreatedAt', type: 'timestamp', notNull: true, default: 'now' },
  ];

  static async create(provider, { userId, tokenHash, expiresAt }) {
    return provider.insertReturning(
      this.tableName,
      { UserId: userId, TokenHash: tokenHash, ExpiresAt: expiresAt },
      ['Id', 'UserId', 'TokenHash', 'ExpiresAt']
    );
  }

  static async findValidByHash(provider, tokenHash, now) {
    const { rows } = await provider.query(
      `SELECT Id, UserId, ExpiresAt, UsedAt FROM ${provider.qualifyTable(this.tableName)}
       WHERE TokenHash = @tokenHash AND UsedAt IS NULL AND ExpiresAt > @now`,
      { tokenHash, now }
    );
    return rows[0] ?? null;
  }

  static async markUsed(provider, id, usedAt) {
    await provider.query(
      `UPDATE ${provider.qualifyTable(this.tableName)} SET UsedAt = @usedAt WHERE Id = @id`,
      { id, usedAt }
    );
  }

  static async findLatestByUserId(provider, userId) {
    const { rows } = await provider.query(
      `SELECT Id, CreatedAt FROM ${provider.qualifyTable(this.tableName)}
       WHERE UserId = @userId ORDER BY CreatedAt DESC`,
      { userId }
    );
    return rows[0] ?? null;
  }
}
