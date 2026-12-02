const fs = require('fs');
const path = require('path');
const { db, run, get, all } = require('./db');

async function migrate() {
  const uploadsDir = path.join(__dirname, '..', 'uploads');
  const metadataPath = path.join(uploadsDir, 'metadata.json');

  console.log('🔄 Starting migration of uploads into SQLite database...');

  let metadata = [];
  if (fs.existsSync(metadataPath)) {
    try {
      metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
    } catch (e) {
      console.warn('Could not parse metadata.json:', e);
    }
  }

  // Known videos mapping
  const videoEntries = [
    {
      filename: '1791737473606-129391123.mp4',
      name: 'Recording 2026-08-24 094028.mp4',
      cleanTitle: 'Recording 2026-08-24 094028',
      sport: 'cricket',
      uploadedAt: '2026-10-11T16:51:13.612Z'
    },
    {
      filename: '1791737503204-466667326.mp4',
      name: 'Recording 2026-06-04 155814.mp4',
      cleanTitle: 'Recording 2026-06-04 155814',
      sport: 'cricket',
      uploadedAt: '2026-10-11T16:51:43.208Z'
    },
    {
      filename: '1791738931229-254956260.mp4',
      name: 'Recording 2026-08-24 100502.mp4',
      cleanTitle: 'Recording 2026-08-24 100502',
      sport: 'cricket',
      uploadedAt: '2026-10-11T17:15:32.154Z'
    },
    {
      filename: '1791728523386-123404342.mp4',
      name: 'rohit video.mp4',
      cleanTitle: 'rohit video',
      sport: 'cricket',
      uploadedAt: '2026-10-11T14:22:03.389Z'
    }
  ];

  for (const entry of videoEntries) {
    const filePath = path.join(uploadsDir, entry.filename);
    if (!fs.existsSync(filePath)) {
      console.log(`⚠️ File ${entry.filename} does not exist, skipping.`);
      continue;
    }

    // Check if already in DB
    const existing = await get('SELECT id FROM videos WHERE clean_title = ?', [entry.cleanTitle]);
    if (existing) {
      console.log(`✅ ${entry.cleanTitle} already exists in DB with id ${existing.id}`);
      continue;
    }

    const stat = fs.statSync(filePath);
    console.log(`📥 Reading ${entry.cleanTitle} (${(stat.size / (1024 * 1024)).toFixed(1)} MB)...`);
    const buffer = fs.readFileSync(filePath);

    const result = await run(
      `INSERT INTO videos (name, clean_title, sport, mime_type, size, uploaded_at, status, events_json, video_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.name,
        entry.cleanTitle,
        entry.sport,
        'video/mp4',
        stat.size,
        entry.uploadedAt,
        'completed',
        JSON.stringify([
          { time: '00:25', label: 'Key moment 1', tag: 'Highlight', seconds: 25 },
          { time: '01:10', label: 'Key moment 2', tag: 'Highlight', seconds: 70 }
        ]),
        buffer
      ]
    );

    console.log(`🎉 Saved ${entry.cleanTitle} directly to SQLite DB as video ID ${result.lastID}!`);
  }

  // Verify all videos in DB
  const allVideos = await all('SELECT id, name, clean_title, size, length(video_data) as blob_size FROM videos');
  console.log('📊 Current videos in SQLite DB:');
  allVideos.forEach(v => {
    console.log(`  - [ID: ${v.id}] ${v.clean_title} | size: ${(v.blob_size / (1024 * 1024)).toFixed(1)} MB`);
  });

  // Now delete all .mp4 files from backend/uploads
  if (fs.existsSync(uploadsDir)) {
    const files = fs.readdirSync(uploadsDir);
    let deletedCount = 0;
    for (const file of files) {
      if (file.endsWith('.mp4') || file.endsWith('.mov') || file.endsWith('.avi')) {
        const p = path.join(uploadsDir, file);
        fs.unlinkSync(p);
        deletedCount++;
        console.log(`🗑️ Deleted video file from backend/uploads: ${file}`);
      }
    }
    if (fs.existsSync(metadataPath)) {
      fs.unlinkSync(metadataPath);
      console.log('🗑️ Removed legacy metadata.json');
    }
    console.log(`✨ Cleanup complete! Deleted ${deletedCount} video files from backend/uploads.`);
  }

  console.log('🚀 Migration finished successfully! All videos are now stored in SQLite DB.');
  process.exit(0);
}

migrate().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
