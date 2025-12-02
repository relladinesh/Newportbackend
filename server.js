'use strict';

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fetch = globalThis.fetch || require('node-fetch');
const { connectToDatabase, getConnectionInfo } = require('./lib/mongoose');
const Contact = require('./models/Contact');

const app = express();

const PORT = process.env.PORT || 4000;
const FRONTEND_URL = process.env.FRONTEND_URL || '*'; // set to your Vercel origin in production, e.g. https://your-site.vercel.app

app.use(express.json());

// CORS - allow only your frontend origin in production
app.use(cors({
  origin: FRONTEND_URL,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.options('*', cors());

// Lightweight health endpoint
app.get('/health', async (req, res) => {
  try {
    const before = getConnectionInfo();
    if (before.readyState !== 1) {
      try { await connectToDatabase(); } catch (err) { console.warn('Health connect failed', err && err.message); }
    }

    const info = getConnectionInfo();
    let pingOk = false;
    try {
      const mongoose = require('mongoose');
      if (mongoose.connection.readyState === 1) {
        const admin = mongoose.connection.db.admin();
        // admin.ping returns an object; treat truthy as ok
        const pong = await admin.ping();
        pingOk = !!pong;
      }
    } catch (err) {
      console.warn('Health ping failed', err && err.message);
    }

    return res.json({ ok: true, mongoose: info, pingOk });
  } catch (err) {
    console.error('Health error', err && (err.stack || err));
    return res.status(500).json({ ok: false, error: String(err?.message || 'unknown') });
  }
});

// Endpoint to reveal outbound public IP for whitelisting (temporary)
app.get('/outbound-ip', async (req, res) => {
  try {
    const r = await fetch('https://api.ipify.org?format=json', { timeout: 5000 });
    const json = await r.json();
    return res.json({ ok: true, ip: json.ip });
  } catch (err) {
    console.error('outbound-ip error', err);
    return res.status(500).json({ ok: false, error: String(err?.message || 'failed') });
  }
});

// Create contact
app.post('/contacts', async (req, res) => {
  try {
    const { name, email, subject = '', message, honey = '' } = req.body || {};

    // honeypot anti-spam
    if (honey && honey.length > 0) {
      return res.status(200).json({ ok: true }); // silently accept
    }

    if (!name || !email || !message) {
      return res.status(400).json({ ok: false, error: 'Missing required fields: name, email, message' });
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

// List recent contacts (use caution - protect in production)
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

// Start server
app.listen(PORT, () => {
  console.log(`Contacts backend listening on http://localhost:${PORT} (CORS origin: ${FRONTEND_URL})`);
});