import { createDatabaseProvider } from './providers/index.js';
import models from './models/index.js';

let provider;

const ensureSchema = async () => {
  for (const model of models) {
    await model.ensureTable(provider);
  }
};

const connectToDatabase = async () => {
  console.log('DB CONNECTION START');
  try {
    provider = createDatabaseProvider();
    await provider.connect();
    console.log('Connected to the database!');
    await ensureSchema();
    return provider;
  } catch (err) {
    console.error('Database connection failed:', err);
  }
};

export const getDatabaseProvider = () => provider;

export default connectToDatabase;
