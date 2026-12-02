const express = require('express');
const router = express.Router();
const { db, dbReady, run, get, all } = require('../database/db');
const {
  safeParseJson,
  capitalizeSport,
  buildMatchAwareAiEvents,
  buildGeneratedCommentary,
  formatHighlightRow
} = require('../utils/highlightGenerator');

module.exports = (upload) => {
  // POST /api/videos/upload — Upload video directly into SQLite DB (NO files saved to uploads folder)
  router.post('/upload', upload.single('video'), async (req, res) => {
    try {
      await dbReady;
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'No video file provided' });
      }

      const originalName = req.file.originalname || 'video.mp4';
      const matchDetails = safeParseJson(req.body.matchDetails, {}) || {};
      const mode = req.body.mode === 'manual' ? 'manual' : 'ai';
      const cleanTitle = (
        req.body.title ||
        matchDetails.matchTitle ||
        originalName.replace(/\.[^/.]+$/, '').replace(/_/g, ' ')
      ).trim();
      const sport = (req.body.sport || 'cricket').toLowerCase();
      const mimeType = req.file.mimetype || 'video/mp4';
      const size = req.file.size;
      const duration = req.body.duration || '0:16';
      const nowIso = new Date().toISOString();
      const matchDate = matchDetails.matchDate || nowIso.split('T')[0];

      const manualEvents = safeParseJson(req.body.manualEvents, []);
      const voiceEvents = safeParseJson(req.body.voiceEvents, []);
      const voiceTranscript = typeof req.body.voiceTranscript === 'string' ? req.body.voiceTranscript.trim() : '';
      const events =
        mode === 'manual'
          ? (Array.isArray(manualEvents) ? manualEvents : [])
          : (Array.isArray(voiceEvents) && voiceEvents.length > 0
              ? voiceEvents
              : buildMatchAwareAiEvents(sport, matchDetails));

      // Save video directly into SQLite DB as BLOB
      const result = await run(
        `INSERT INTO videos (name, clean_title, sport, mime_type, size, uploaded_at, status, events_json, mode, match_details_json, voice_transcript, video_data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          originalName,
          cleanTitle,
          sport,
          mimeType,
          size,
          nowIso,
          'completed',
          JSON.stringify(events),
          mode,
          JSON.stringify(matchDetails),
          voiceTranscript,
          req.file.buffer
        ]
      );

      const videoId = result.lastID;
      const streamUrl = `/api/videos/${videoId}/stream`;

      const commentary =
        voiceTranscript ||
        req.body.commentary ||
        buildGeneratedCommentary({
          title: cleanTitle,
          sport,
          mode,
          matchDetails,
          events
        });

      const eventsCountLabel =
        mode === 'manual'
          ? `${events.length} Manual ${events.length === 1 ? 'Highlight' : 'Highlights'}`
          : `${events.length} ${voiceEvents.length > 0 ? 'Voice Segments' : 'Key Events'}`;

      // Also persist the generated highlight entry permanently in SQLite highlights table
      let savedHighlight = null;
      if (req.body.skipHighlightCreate !== 'true') {
        const hlRes = await run(
          `INSERT INTO highlights (
            video_id, title, sport, events_count, duration, date,
            is_user_uploaded, is_exported, commentary, events_json,
            mode, match_details_json, edits_json, video_url, voice_transcript, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            videoId,
            cleanTitle,
            capitalizeSport(sport),
            eventsCountLabel,
            duration,
            matchDate,
            1,
            0,
            commentary,
            JSON.stringify(events),
            mode,
            JSON.stringify(matchDetails),
            null,
            streamUrl,
            voiceTranscript,
            nowIso
          ]
        );
        const hlRow = await get(
          'SELECT h.*, v.name AS video_name FROM highlights h LEFT JOIN videos v ON h.video_id = v.id WHERE h.id = ?',
          [hlRes.lastID]
        );
        if (hlRow) {
          savedHighlight = formatHighlightRow(hlRow);
        }
      }

      console.log(`📦 Video saved to SQLite DB: ID ${videoId} ("${cleanTitle}", mode=${mode}, ${(size / (1024 * 1024)).toFixed(1)} MB)`);

      res.json({
        success: true,
        videoId: videoId,
        highlightId: savedHighlight?.backendHighlightId || null,
        message: 'Video uploaded and stored in database successfully.',
        video: {
          id: videoId,
          name: originalName,
          cleanTitle: cleanTitle,
          status: 'completed',
          url: streamUrl,
          sport: sport,
          size: size,
          mode: mode,
          matchDetails: matchDetails,
          voiceTranscript: voiceTranscript,
          events: events
        },
        highlight: savedHighlight
      });
    } catch (error) {
      console.error('❌ Upload to DB error:', error);
      res.status(500).json({ error: 'Failed to save video to database: ' + error.message });
    }
  });

  // GET /api/videos — List all videos stored in DB (lightweight, no video_data BLOB transferred)
  router.get('/', async (req, res) => {
    try {
      await dbReady;
      const rows = await all(
        'SELECT id, name, clean_title, sport, mime_type, size, uploaded_at, status, events_json, mode, match_details_json, voice_transcript FROM videos ORDER BY id ASC'
      );
      const videos = rows.map(v => ({
        id: v.id,
        name: v.name,
        cleanTitle: v.clean_title || v.name.replace(/\.[^/.]+$/, ''),
        sport: v.sport,
        status: v.status,
        uploadedAt: v.uploaded_at,
        size: v.size,
        url: `/api/videos/${v.id}/stream`,
        mode: v.mode || 'ai',
        matchDetails: safeParseJson(v.match_details_json, null),
        voiceTranscript: v.voice_transcript || '',
        events: safeParseJson(v.events_json, [])
      }));
      res.json({ videos });
    } catch (error) {
      console.error('Error fetching videos from DB:', error);
      res.status(500).json({ error: 'Failed to retrieve videos from database' });
    }
  });

  // GET /api/videos/:id — Single video info
  router.get('/:id', async (req, res) => {
    try {
      await dbReady;
      const row = await get(
        'SELECT id, name, clean_title, sport, mime_type, size, uploaded_at, status, events_json, mode, match_details_json, voice_transcript FROM videos WHERE id = ?',
        [parseInt(req.params.id, 10)]
      );
      if (!row) return res.status(404).json({ error: 'Video not found in database' });

      res.json({
        id: row.id,
        name: row.name,
        cleanTitle: row.clean_title,
        sport: row.sport,
        status: row.status,
        uploadedAt: row.uploaded_at,
        size: row.size,
        url: `/api/videos/${row.id}/stream`,
        mode: row.mode || 'ai',
        matchDetails: safeParseJson(row.match_details_json, null),
        voiceTranscript: row.voice_transcript || '',
        events: safeParseJson(row.events_json, [])
      });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch video details' });
    }
  });

  // GET /api/videos/:id/stream — High-performance HTTP 206 video streaming from SQLite BLOB
  router.get('/:id/stream', (req, res) => {
    const videoId = parseInt(req.params.id, 10);
    if (isNaN(videoId)) {
      return res.status(400).json({ error: 'Invalid video ID' });
    }

    db.get(
      'SELECT id, name, mime_type, size, length(video_data) AS blob_len FROM videos WHERE id = ?',
      [videoId],
      (err, meta) => {
        if (err || !meta) {
          return res.status(404).json({ error: 'Video not found in database' });
        }

        const totalSize = meta.blob_len || meta.size;
        const contentType = meta.mime_type || 'video/mp4';
        const range = req.headers.range;

        if (range) {
          const parts = range.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          let end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;

          if (start >= totalSize) {
            res.status(416).set('Content-Range', `bytes */${totalSize}`).end();
            return;
          }
          if (end >= totalSize) {
            end = totalSize - 1;
          }

          const chunkSize = (end - start) + 1;

          // Efficiently read requested slice directly via SQLite substr (1-indexed)
          db.get(
            'SELECT substr(video_data, ?, ?) AS chunk FROM videos WHERE id = ?',
            [start + 1, chunkSize, videoId],
            (chunkErr, row) => {
              if (chunkErr || !row || !row.chunk) {
                return res.status(500).json({ error: 'Failed to read video chunk from database' });
              }
              res.writeHead(206, {
                'Content-Range': `bytes ${start}-${end}/${totalSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunkSize,
                'Content-Type': contentType,
                'Cache-Control': 'public, max-age=3600'
              });
              res.end(row.chunk);
            }
          );
        } else {
          // Full video response
          db.get('SELECT video_data FROM videos WHERE id = ?', [videoId], (dataErr, row) => {
            if (dataErr || !row || !row.video_data) {
              return res.status(500).json({ error: 'Failed to read video from database' });
            }
            res.writeHead(200, {
              'Content-Length': totalSize,
              'Content-Type': contentType,
              'Accept-Ranges': 'bytes',
              'Cache-Control': 'public, max-age=3600'
            });
            res.end(row.video_data);
          });
        }
      }
    );
  });

  // Alias for stream
  router.get('/stream/:id', (req, res) => {
    req.params.id = req.params.id;
    return router.handle(req, res);
  });

  // DELETE /api/videos/:id — Delete video from database
  router.delete('/:id', async (req, res) => {
    try {
      const videoId = parseInt(req.params.id, 10);
      const row = await get('SELECT clean_title FROM videos WHERE id = ?', [videoId]);
      if (!row) return res.status(404).json({ error: 'Video not found in database' });

      await run('DELETE FROM videos WHERE id = ?', [videoId]);
      console.log(`🗑️ Deleted video ID ${videoId} ("${row.clean_title}") from SQLite DB`);
      res.json({ success: true, message: `Video ${row.clean_title} deleted from database` });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete video from database' });
    }
  });

  return router;
};
