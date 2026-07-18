import crypto from 'node:crypto';
import sql from 'mssql/msnodesqlv8.js';
import BaseModel from './BaseModel.js';

const SALT_BYTES = 16;
const HASH_BYTES = 64;

export default class UserModel extends BaseModel {
  static tableName = 'Users';
  static columns = [
    { name: 'Id', definition: 'INT IDENTITY(1,1) PRIMARY KEY' },
    { name: 'Username', definition: 'NVARCHAR(100) NOT NULL UNIQUE' },
    { name: 'Email', definition: 'NVARCHAR(255) NOT NULL UNIQUE' },
    { name: 'Salt', definition: 'NVARCHAR(64) NOT NULL' },
    { name: 'PasswordHash', definition: 'NVARCHAR(256) NOT NULL' },
    { name: 'CreatedAt', definition: 'DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()' },
  ];

  static hashPassword(password, salt) {
    return crypto.scryptSync(password, salt, HASH_BYTES).toString('hex');
  }

  static async create(pool, { username, email, password }) {
    const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
    const passwordHash = this.hashPassword(password, salt);

    const result = await pool.request()
      .input('username', sql.NVarChar, username)
      .input('email', sql.NVarChar, email)
      .input('salt', sql.NVarChar, salt)
      .input('passwordHash', sql.NVarChar, passwordHash)
      .query(`INSERT INTO dbo.${this.tableName} (Username, Email, Salt, PasswordHash)
              OUTPUT INSERTED.Id, INSERTED.Username, INSERTED.Email
              VALUES (@username, @email, @salt, @passwordHash)`);

    return result.recordset[0];
  }

  static async findByUsernameOrEmail(pool, username, email) {
    const result = await pool.request()
      .input('username', sql.NVarChar, username)
      .input('email', sql.NVarChar, email)
      .query(`SELECT Id, Username, Email FROM dbo.${this.tableName} WHERE Username = @username OR Email = @email`);

    return result.recordset[0] ?? null;
  }

  static async verifyPassword(pool, username, password) {
    const result = await pool.request()
      .input('username', sql.NVarChar, username)
      .query(`SELECT Id, Username, Email, Salt, PasswordHash FROM dbo.${this.tableName} WHERE Username = @username`);

    if (result.recordset.length === 0) {
      return null;
    }

    const { Id, Username, Email, Salt, PasswordHash } = result.recordset[0];
    if (this.hashPassword(password, Salt) !== PasswordHash) {
      return null;
    }

    return { Id, Username, Email };
  }

  static async updatePassword(pool, username, newPassword) {
    const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
    const passwordHash = this.hashPassword(newPassword, salt);

    await pool.request()
      .input('username', sql.NVarChar, username)
      .input('salt', sql.NVarChar, salt)
      .input('passwordHash', sql.NVarChar, passwordHash)
      .query(`UPDATE dbo.${this.tableName} SET Salt = @salt, PasswordHash = @passwordHash WHERE Username = @username`);
  }

  static async deleteByUsername(pool, username) {
    await pool.request()
      .input('username', sql.NVarChar, username)
      .query(`DELETE FROM dbo.${this.tableName} WHERE Username = @username`);
  }
}
