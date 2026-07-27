import crypto from 'node:crypto';
import BaseModel from './BaseModel.js';

const SALT_BYTES = 16;
const HASH_BYTES = 64;

export default class UserModel extends BaseModel {
  static tableName = 'Users';
  static columns = [
    { name: 'Id', type: 'id' },
    { name: 'Username', type: 'string', length: 100, notNull: true, unique: true },
    { name: 'Email', type: 'string', length: 255, notNull: true, unique: true },
    { name: 'Salt', type: 'string', length: 64, notNull: true },
    { name: 'PasswordHash', type: 'string', length: 256, notNull: true },
    { name: 'Role', type: 'string', length: 20, notNull: true, default: 'customer' },
    { name: 'CreatedAt', type: 'timestamp', notNull: true, default: 'now' },
  ];

  static hashPassword(password, salt) {
    return crypto.scryptSync(password, salt, HASH_BYTES).toString('hex');
  }

  static async create(provider, { username, email, password }) {
    const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
    const passwordHash = this.hashPassword(password, salt);

    return provider.insertReturning(
      this.tableName,
      { Username: username, Email: email, Salt: salt, PasswordHash: passwordHash },
      ['Id', 'Username', 'Email', 'Role']
    );
  }

  static async findByUsernameOrEmail(provider, username, email) {
    const { rows } = await provider.query(
      `SELECT Id, Username, Email, Role FROM ${provider.qualifyTable(this.tableName)} WHERE Username = @username OR Email = @email`,
      { username, email }
    );

    return rows[0] ?? null;
  }

  static async verifyPassword(provider, username, password) {
    const { rows } = await provider.query(
      `SELECT Id, Username, Email, Role, Salt, PasswordHash FROM ${provider.qualifyTable(this.tableName)} WHERE Username = @username`,
      { username }
    );

    if (rows.length === 0) {
      return null;
    }

    const { Id, Username, Email, Role, Salt, PasswordHash } = rows[0];
    const computedHash = this.hashPassword(password, Salt);
    // HASH_BYTES is fixed, so both sides are always 128 hex chars - safe to compare
    // directly without a length guard (timingSafeEqual throws on mismatched lengths).
    const isMatch = crypto.timingSafeEqual(Buffer.from(computedHash, 'hex'), Buffer.from(PasswordHash, 'hex'));
    if (!isMatch) {
      return null;
    }

    return { Id, Username, Email, Role };
  }

  static async listAll(provider) {
    const { rows } = await provider.query(
      `SELECT Id, Username, Email, Role, CreatedAt FROM ${provider.qualifyTable(this.tableName)} ORDER BY CreatedAt DESC`,
      {}
    );
    return rows;
  }

  static async findByEmail(provider, email) {
    const { rows } = await provider.query(
      `SELECT Id, Username, Email, Role FROM ${provider.qualifyTable(this.tableName)} WHERE Email = @email`,
      { email }
    );
    return rows[0] ?? null;
  }

  static async findById(provider, id) {
    const { rows } = await provider.query(
      `SELECT Id, Username, Email, Role, CreatedAt FROM ${provider.qualifyTable(this.tableName)} WHERE Id = @id`,
      { id }
    );
    return rows[0] ?? null;
  }

  static async updatePassword(provider, username, newPassword) {
    const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
    const passwordHash = this.hashPassword(newPassword, salt);

    await provider.query(
      `UPDATE ${provider.qualifyTable(this.tableName)} SET Salt = @salt, PasswordHash = @passwordHash WHERE Username = @username`,
      { username, salt, passwordHash }
    );
  }

  static async deleteByUsername(provider, username) {
    await provider.query(
      `DELETE FROM ${provider.qualifyTable(this.tableName)} WHERE Username = @username`,
      { username }
    );
  }
}
