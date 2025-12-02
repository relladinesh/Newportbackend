'use strict';

const mongoose = require('mongoose');

let connectingPromise = null;

async function connectToDatabase() {
  // reuse existing connection if already connected
  if (mongoose.connection && mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (connectingPromise) {
    await connectingPromise;
    return mongoose;
  }

  const uri = process.env.MONGODB_URI || process.env.MONGO_URI || '';
  if (!uri) {
    throw new Error('MONGODB_URI (or MONGO_URI) environment variable is not set');
  }

  const opts = {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    serverSelectionTimeoutMS: 10_000,
  };

  mongoose.set('strictQuery', false);

  connectingPromise = (async () => {
    try {
      console.log('[mongoose] connecting to', maskUri(uri));
      await mongoose.connect(uri, opts);
      console.log('[mongoose] connected');
      mongoose.connection.on('disconnected', () => console.warn('[mongoose] disconnected'));
      mongoose.connection.on('error', (err) => console.error('[mongoose] connection error:', err));
      return mongoose;
    } catch (err) {
      console.error('[mongoose] connection error:', err && err.message ? err.message : err);
      throw err;
    } finally {
      connectingPromise = null;
    }
  })();

  await connectingPromise;
  return mongoose;
}

function getConnectionInfo() {
  const conn = mongoose.connection || {};
  const readyState = typeof conn.readyState === 'number' ? conn.readyState : 0;
  const stateMap = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

  return {
    readyState,
    state: stateMap[readyState] || 'unknown',
    host: conn.host || (conn.client && conn.client.s && conn.client.s.options && conn.client.s.options.host) || null,
    port: conn.port || null,
    dbName: conn.name || (conn.db && conn.db.databaseName) || null,
    models: Object.keys(mongoose.models || {}).length,
  };
}

function maskUri(uri) {
  try {
    const u = new URL(uri.replace('mongodb+srv://', 'https://'));
    if (u.username || u.password) {
      const user = u.username ? `${u.username}:***@` : '';
      return uri.replace(`${u.username}:${u.password}@`, user);
    }
  } catch (_) { /* ignore */ }
  return uri;
}

module.exports = {
  connectToDatabase,
  getConnectionInfo,
};