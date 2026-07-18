export const config = {
  server: 'QA002VS0009.TP.TPNET.INTRA',
  database: 'QA002_NFS_AWP_P01_SQL',
  driver: 'ODBC Driver 18 for SQL Server',
  options: {
    trustedConnection: true, // Windows Integrated Auth
    trustServerCertificate: true,
  },
};
