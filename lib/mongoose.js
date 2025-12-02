'use strict';

const mongoose = require('mongoose');

async function connectToDatabase() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI || '';
  if (!uri) {
    throw new Error('MONGODB_URI (or MONGO_URI) environment variable is not set');
  }

  // Helpful defaults; connection string (SRV or non-SRV) controls TLS by default for Atlas.
  const opts = {
    // Mongoose uses these internally; left for clarity.
    useNewUrlParser: true,
    useUnifiedTopology: true,
    // Fail fast while debugging so we get errors quickly
    serverSelectionTimeoutMS: 10_000,
    // NOTE: The next option is ONLY for debugging TLS/cert issues; do NOT use in production.
    // tlsAllowInvalidCertificates: true,
  };

  // Optional: enable strictQuery if you want consistent behavior
  mongoose.set('strictQuery', false);

  try {
    console.log('[mongoose] connecting to', maskUri(uri));
    await mongoose.connect(uri, opts);
    console.log('[mongoose] connected');
    mongoose.connection.on('disconnected', () => console.warn('[mongoose] disconnected'));
    mongoose.connection.on('error', (err) => console.error('[mongoose] connection error:', err));
  } catch (err) {
    // Print a helpful hint for commonly-seen Atlas errors
    console.error('[mongoose] connection error:', err && err.message ? err.message : err);

    if (err.name === 'MongooseServerSelectionError' || (err.message && err.message.includes('Could not connect to any servers'))) {
      console.error('[mongoose] Server selection error. Common causes:');
      console.error('  - IP address not whitelisted in Atlas (Network Access -> Add IP Address).');
      console.error('  - Wrong connection string / credentials.');
      console.error('  - Local firewall / corporate proxy / TLS interception interfering with TLS handshake.');
      console.error('  - DNS/SRV resolution issues for the cluster SRV record.');
    }

    // Re-throw so the caller/server can decide to exit or retry
    throw err;
  }
}

// Utility to partially mask credentials when logging the URI
function maskUri(uri) {
  try {
    const u = new URL(uri.replace('mongodb+srv://', 'https://')); // quick parse trick for SRV strings
    if (u.username || u.password) {
      const user = u.username ? `${u.username}:***@` : '';
      return uri.replace(`${u.username}:${u.password}@`, user);
    }
  } catch (_) { /* ignore parse errors */ }
  return uri;
}

module.exports = { connectToDatabase };