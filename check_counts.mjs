import { createDatabaseProvider } from './src/DAL/providers/index.js';

const provider = createDatabaseProvider();
await provider.connect();
for (const t of ['Users', 'Bookings', 'BookingLogs']) {
  const { rows } = await provider.query(`SELECT COUNT(*) AS c FROM dbo.${t}`, {});
  console.log(t, rows[0].c);
}
process.exit(0);
