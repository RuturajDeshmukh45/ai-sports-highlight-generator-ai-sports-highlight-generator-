require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const net = require('net');
const { db } = require('./database/db');

const app = express();
const BASE_PORT = parseInt(process.env.PORT, 10) || 5000;
const ACTIVE_PORT_FILE = path.join(__dirname, '.active-port');

// Middleware
app.use(cors());
app.use(express.json());

// In-Memory Multer storage: Video is NEVER saved to disk upload folder; stored directly in SQLite DB
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/webm', 'video/x-matroska'];
    const isAllowedExt = /\.(mp4|mov|avi|webm|mkv)$/i.test(file.originalname);
    if (allowedMimes.includes(file.mimetype) || isAllowedExt) {
      cb(null, true);
    } else {
      cb(new Error('Only MP4, MOV, AVI, WEBM, MKV video files are allowed'));
    }
  }
});

// Routes
app.use('/api/videos', require('./routes/videos')(upload));
app.use('/api/highlights', require('./routes/highlights'));
app.use('/api/events', require('./routes/events'));

// Serve static highlight clips (preset sample clips)
app.use('/highlights', express.static(path.join(__dirname, 'highlights')));

// Legacy URL fallback: /uploads/:filename -> Streams directly from SQLite DB
app.get('/uploads/:filename', (req, res) => {
  const target = req.params.filename;
  db.get(
    'SELECT id FROM videos WHERE name = ? OR clean_title = ? OR id = ? LIMIT 1',
    [target, target, parseInt(target, 10) || 0],
    (err, row) => {
      if (row && row.id) {
        return res.redirect(`/api/videos/${row.id}/stream`);
      }
      // If unknown, fallback to matching first video in DB
      db.get('SELECT id FROM videos ORDER BY id ASC LIMIT 1', (e, fallback) => {
        if (fallback && fallback.id) {
          return res.redirect(`/api/videos/${fallback.id}/stream`);
        }
        res.status(404).send('Video not found');
      });
    }
  );
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    version: '1.0.0',
    storage: 'SQLite Database (BLOB)',
    message: 'AI Sports Highlight Generator API'
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

function isPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port);
  });
}

async function findAvailablePort(startPort, maxAttempts = 20) {
  for (let offset = 0; offset < maxAttempts; offset++) {
    const candidate = startPort + offset;
    if (await isPortFree(candidate)) {
      return candidate;
    }
  }
  throw new Error(`No available port found in range ${startPort}-${startPort + maxAttempts - 1}`);
}

function writeActivePort(port) {
  try {
    fs.writeFileSync(ACTIVE_PORT_FILE, String(port), 'utf8');
  } catch (e) {}
}

function listenOnPort(port) {
  const server = app.listen(port, () => {
    writeActivePort(port);
    console.log(`🚀 Server running on http://localhost:${port}`);
    console.log(`📡 API available at http://localhost:${port}/api`);
    console.log(`🗄️ Database storage active at database/sports_highlights.db (no videos in uploads folder)`);
  });

  server.on('error', async (err) => {
    if (err.code === 'EADDRINUSE' && port < BASE_PORT + 20) {
      const nextPort = await findAvailablePort(port + 1);
      console.warn(`⚠️ Port ${port} became busy. Automatically switching to port ${nextPort}...`);
      listenOnPort(nextPort);
      return;
    }
    throw err;
  });
}

(async () => {
  try {
    const availablePort = await findAvailablePort(BASE_PORT);
    if (availablePort !== BASE_PORT) {
      console.warn(`⚠️ Port ${BASE_PORT} is already in use. Automatically switching to port ${availablePort}...`);
    }
    listenOnPort(availablePort);
  } catch (err) {
    console.error('❌ Failed to start server:', err.message);
    process.exit(1);
  }
})();
