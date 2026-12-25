import { app } from './app';
import { hostname } from 'os';
import { checkServer, closePools, one } from './config/database';
import { config, missingSettings } from './config/env';
import { MODULES } from './models/storeMapping';
import { read } from './services/store.service';

if (missingSettings.length) {
  console.error(`Not started: ${missingSettings.join(', ')} missing in the environment file`);
  process.exit(1);
}

const server = app.listen(config.port, async () => {
  console.log(`API running on port ${config.port}`);
  const { host, port, database, user } = config.db;
  try {
    await checkServer();
    const info = (await one('SELECT @@hostname server, VERSION() version, (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()) tables'))!;
    console.log([
      '---------------- DATABASE ----------------',
      `  Status   : CONNECTED`,
      `  Server   : ${info.server} (${info.server.toLowerCase() === hostname().toLowerCase() ? 'LOCAL, this computer' : 'REMOTE server'})`,
      `  Database : ${database} (${info.tables} tables)`,
      `  Address  : ${host}:${port}`,
      `  User     : ${user}`,
      `  MySQL    : ${info.version}`,
      '------------------------------------------',
    ].join('\n'));
    // Load the shared data now, so the first person to open the application does not wait for it.
    const start = Date.now();
    await Promise.all(MODULES.map(read));
    console.log(`Hospital data loaded in ${((Date.now() - start) / 1000).toFixed(1)} s`);
  } catch (error: any) {
    console.error(`DATABASE NOT CONNECTED: "${database}" on ${host}:${port}: ${error.message || error.code}`);
  }
});
server.requestTimeout = 120_000;
server.on('error', (error) => {
  console.error(`Could not start on port ${config.port}:`, error.message);
  process.exit(1);
});

// One failed promise must not stop the API for every user.
process.on('unhandledRejection', (reason) => console.error('[unhandledRejection]', reason));

function shutDown(signal: string) {
  console.log(`${signal} received, finishing open requests...`);
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(() => closePools().finally(() => process.exit(0)));
}
process.once('SIGTERM', () => shutDown('SIGTERM'));
process.once('SIGINT', () => shutDown('SIGINT'));
