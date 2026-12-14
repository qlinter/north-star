// The test server has no network worker. Simulate an already attached process
// while exercising registration against real local routes and fixture records.
if (!process.send || !process.env.NORTHSTAR_DATA_DIR)
  throw Error('UI fixture requires an isolated server');
globalThis.northstarWorker = {};
process.on('message', (message) => {
  if (message === 'pause-collection') {
    process.env.NORTHSTAR_DISABLE_WORKER = '1';
    process.send('collection-paused');
  }
});
