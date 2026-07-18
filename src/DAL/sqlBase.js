import sql from 'mssql/msnodesqlv8.js';
import { config } from './config.js';
import models from './models/index.js';

let pool;

const ensureSchema = async (pool) => {
  for (const model of models) {
    await model.ensureTable(pool);
  }
};

const connectToDatabase = async () => {
  console.log('DB CONNECTION START');
  try {
    pool = await sql.connect(config);
    console.log('Connected to the database!');
    await ensureSchema(pool);
    return pool;
  } catch (err) {
    console.error('Database connection failed:', err);
  }
};

export const getPool = () => pool;

export default connectToDatabase;
