import dotenv from 'dotenv';
import MsSqlProvider from './MsSqlProvider.js';

dotenv.config({ quiet: true });

// Register additional providers here (e.g. postgres: PostgresProvider) as they're implemented.
const PROVIDERS = {
  mssql: MsSqlProvider,
};

// DB_PROVIDER selects the implementation; defaults to mssql for backward compatibility.
export const createDatabaseProvider = () => {
  const name = process.env.DB_PROVIDER || 'mssql';
  const Provider = PROVIDERS[name];
  if (!Provider) {
    throw new Error(`Unknown DB_PROVIDER "${name}". Available: ${Object.keys(PROVIDERS).join(', ')}`);
  }
  return new Provider();
};
