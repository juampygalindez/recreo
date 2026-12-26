import { createDatabase, startPostgres, stopPostgres } from './pg.mjs';
if (process.argv[2] === 'stop') {
  stopPostgres();
  console.log('Stopped');
} else {
  startPostgres();
  console.log(`Ready: ${createDatabase('recreo')}\nStop it with: pnpm db stop`);
}
