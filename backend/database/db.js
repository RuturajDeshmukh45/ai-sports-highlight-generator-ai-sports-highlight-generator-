const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbDir = path.join(__dirname);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, 'sports_highlights.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('❌ Failed to open SQLite database:', err.message);
  } else {
    console.log('📦 Connected to SQLite database:', dbPath);
  }
});

// Configure SQLite for high performance with BLOBs
db.serialize(() => {
  db.run('PRAGMA journal_mode = WAL;');
  db.run('PRAGMA synchronous = NORMAL;');

  // Table for videos (storing video binary BLOB directly in DB, NOT in upload folder)
  db.run(`
    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      clean_title TEXT,
      sport TEXT DEFAULT 'cricket',
      mime_type TEXT DEFAULT 'video/mp4',
      size INTEGER,
      uploaded_at TEXT,
      status TEXT DEFAULT 'completed',
      events_json TEXT,
      video_data BLOB NOT NULL
    )
  `);

  // Table for highlights metadata
  db.run(`
    CREATE TABLE IF NOT EXISTS highlights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id INTEGER,
      title TEXT NOT NULL,
      sport TEXT DEFAULT 'Cricket',
      events_count TEXT DEFAULT '3 Key Events',
      duration TEXT DEFAULT '0:16',
      date TEXT,
      is_user_uploaded INTEGER DEFAULT 1,
      is_exported INTEGER DEFAULT 0,
      commentary TEXT,
      events_json TEXT,
      mode TEXT DEFAULT 'ai',
      match_details_json TEXT,
      edits_json TEXT,
      video_url TEXT,
      voice_transcript TEXT,
      created_at TEXT,
      FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
    )
  `);
});

// Safely add new columns to existing tables without losing existing data
const ensureColumn = (table, column, definition) =>
  new Promise((resolve) => {
    db.all(`PRAGMA table_info(${table})`, (err, rows) => {
      if (err || !Array.isArray(rows)) return resolve();
      const exists = rows.some((r) => r.name === column);
      if (exists) return resolve();
      db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`, (alterErr) => {
        if (alterErr) {
          console.warn(`Column migration note (${table}.${column}):`, alterErr.message);
        }
        resolve();
      });
    });
  });

const dbReady = Promise.all([
  ensureColumn('videos', 'mode', "TEXT DEFAULT 'ai'"),
  ensureColumn('videos', 'match_details_json', 'TEXT'),
  ensureColumn('videos', 'voice_transcript', 'TEXT'),
  ensureColumn('highlights', 'mode', "TEXT DEFAULT 'ai'"),
  ensureColumn('highlights', 'match_details_json', 'TEXT'),
  ensureColumn('highlights', 'edits_json', 'TEXT'),
  ensureColumn('highlights', 'video_url', 'TEXT'),
  ensureColumn('highlights', 'voice_transcript', 'TEXT'),
  ensureColumn('highlights', 'created_at', 'TEXT')
]);

// Helper functions for Promise-based queries
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

module.exports = {
  db,
  dbPath,
  dbReady,
  run,
  get,
  all
};
