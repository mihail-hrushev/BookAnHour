import dotenv from 'dotenv';

dotenv.config({ quiet: true });

export const config = {
  server: process.env.DB_SERVER,
  database: process.env.DB_DATABASE,
  driver: process.env.DB_DRIVER,
  options: {
    trustedConnection: process.env.DB_TRUSTED_CONNECTION === 'true', // Windows Integrated Auth
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE === 'true',
  },
};
