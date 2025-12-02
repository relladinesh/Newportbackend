require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { connectToDatabase, getConnectionInfo } = require('./lib/mongoose');
const Contact = require('./models/Contact');

const app = express();
const PORT = process.env.PORT || 4000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

app.use(express.json());
app.use(cors({ origin: FRONTEND_URL }));

// Health route - shows mongoose readyState and attempts a light ping
app.get('/health', async (req, res) => {
  try {
    const before = getConnectionInfo();
    if (before.readyState !== 1) {
      try { await connectToDatabase(); } catch (err) { console.error('Health connect failed', err); }
    }

    const info = getConnectionInfo();
    let pingOk = false;
    try {
      const mongoose = require('mongoose');
      if (mongoose.connection.readyState === 1) {
        const admin = mongoose.connection.db.admin();
        const pong = await admin.ping();
        pingOk = !!pong;
      }
    } catch (err) { console.warn('Health ping failed', err && err.message); }

    return res.json({ ok: true, mongoose: info, pingOk });
  } catch (err) {
    console.error('Health error', err && (err.stack || err));
    return res.status(500).json({ ok: false, error: String(err?.message || 'unknown') });
  }
});

// POST /contacts - create a contact message
app.post('/contacts', async (req, res) => {
  try {
    const { name, email, subject = '', message, address = '' } = req.body || {};

    // Simple honeypot anti-bot: bots may fill the hidden 'address' field
    if (address && address.length > 0) {
      return res.status(200).json({ ok: true }); // silently accept
    }

    if (!name || !email || !message) {
      return res.status(400).json({ ok: false, error: 'Missing required fields (name, email, message)' });
    }

    await connectToDatabase();

    const doc = await Contact.create({
      name: String(name).trim().slice(0, 200),
      email: String(email).trim().slice(0, 200),
      subject: String(subject || '').trim().slice(0, 500),
      message: String(message).trim().slice(0, 5000),
    });

    return res.status(201).json({ ok: true, id: doc._id.toString() });
  } catch (err) {
    console.error('POST /contacts error:', err && (err.stack || err));
    return res.status(500).json({ ok: false, error: String(err?.message || 'Failed to save') });
  }
});

// GET /contacts - returns recent contacts (use caution in prod!)
app.get('/contacts', async (req, res) => {
  try {
    await connectToDatabase();
    const docs = await Contact.find().sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ ok: true, results: docs });
  } catch (err) {
    console.error('GET /contacts error:', err && (err.stack || err));
    return res.status(500).json({ ok: false, error: 'Failed to query contacts' });
  }
});

app.listen(PORT, () => {
  console.log(`Contacts backend listening on http://localhost:${PORT} (CORS origin: ${FRONTEND_URL})`);
});