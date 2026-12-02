const express = require('express');
const router = express.Router();
const { dbReady, run, get, all } = require('../database/db');
const {
  safeParseJson,
  capitalizeSport,
  buildMatchAwareAiEvents,
  buildGeneratedCommentary,
  formatHighlightRow
} = require('../utils/highlightGenerator');

// GET /api/highlights — List all highlights stored permanently in SQLite DB
router.get('/', async (req, res) => {
  try {
    await dbReady;
    const rows = await all(
      `SELECT h.*, v.name AS video_name
       FROM highlights h
       LEFT JOIN videos v ON h.video_id = v.id
       ORDER BY h.id DESC`
    );
    let results = rows.map(formatHighlightRow);

    if (req.query.sport) {
      const qSport = String(req.query.sport).toLowerCase();
      results = results.filter(h => (h.sport || '').toLowerCase() === qSport);
    }
    if (req.query.mode) {
      const qMode = String(req.query.mode).toLowerCase();
      results = results.filter(h => (h.mode || 'ai').toLowerCase() === qMode);
    }
    if (req.query.search) {
      const q = String(req.query.search).toLowerCase();
      results = results.filter(h => (h.title || '').toLowerCase().includes(q));
    }

    res.json({ highlights: results, total: results.length });
  } catch (error) {
    console.error('Error fetching highlights from DB:', error);
    res.status(500).json({ error: 'Failed to fetch highlights from database' });
  }
});

// GET /api/highlights/:id — Get single highlight from SQLite DB
router.get('/:id', async (req, res) => {
  try {
    await dbReady;
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid highlight ID' });

    const row = await get(
      `SELECT h.*, v.name AS video_name
       FROM highlights h
       LEFT JOIN videos v ON h.video_id = v.id
       WHERE h.id = ?`,
      [id]
    );
    if (!row) return res.status(404).json({ error: 'Highlight not found' });
    res.json(formatHighlightRow(row));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch highlight from database' });
  }
});

// POST /api/highlights — Create & store a highlight permanently (Manual or AI with match details)
router.post('/', async (req, res) => {
  try {
    await dbReady;
    const {
      title,
      sport = 'Cricket',
      videoId = null,
      events: rawEvents,
      duration = '0:16',
      date,
      mode = 'manual',
      matchDetails: rawMatchDetails = null,
      commentary: rawCommentary,
      voiceTranscript: rawVoiceTranscript = '',
      edits = null,
      videoUrl = null,
      isUserUploaded = true,
      isExported = false,
      eventsCount: rawEventsCount
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'title is required' });
    }

    const normalizedMode = mode === 'manual' ? 'manual' : 'ai';
    const matchDetails = safeParseJson(rawMatchDetails, null);
    let events = Array.isArray(rawEvents) ? rawEvents : safeParseJson(rawEvents, []);
    const voiceTranscript = typeof rawVoiceTranscript === 'string' ? rawVoiceTranscript.trim() : '';

    // If AI mode was requested without explicit events, generate match-aware AI highlights
    if (normalizedMode === 'ai' && events.length === 0) {
      events = buildMatchAwareAiEvents(sport, matchDetails || {});
    }

    const cleanTitle = String(title).trim();
    const sportDisplay = capitalizeSport(sport);
    const nowIso = new Date().toISOString();
    const highlightDate = date || (matchDetails?.matchDate) || nowIso.split('T')[0];

    const eventsCount = rawEventsCount || (
      normalizedMode === 'manual'
        ? `${events.length} Manual ${events.length === 1 ? 'Highlight' : 'Highlights'}`
        : `${events.length} Key Events`
    );

    const commentary = voiceTranscript || rawCommentary || buildGeneratedCommentary({
      title: cleanTitle,
      sport: sportDisplay,
      mode: normalizedMode,
      matchDetails: matchDetails || {},
      events
    });

    const resolvedVideoId = videoId ? parseInt(videoId, 10) : null;
    const resolvedVideoUrl = resolvedVideoId
      ? `/api/videos/${resolvedVideoId}/stream`
      : (videoUrl || null);

    const result = await run(
      `INSERT INTO highlights (
        video_id, title, sport, events_count, duration, date,
        is_user_uploaded, is_exported, commentary, events_json,
        mode, match_details_json, edits_json, video_url, voice_transcript, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        resolvedVideoId,
        cleanTitle,
        sportDisplay,
        eventsCount,
        duration,
        highlightDate,
        isUserUploaded ? 1 : 0,
        isExported ? 1 : 0,
        commentary,
        JSON.stringify(events),
        normalizedMode,
        matchDetails ? JSON.stringify(matchDetails) : null,
        edits ? JSON.stringify(edits) : null,
        resolvedVideoUrl,
        voiceTranscript,
        nowIso
      ]
    );

    const createdRow = await get(
      `SELECT h.*, v.name AS video_name
       FROM highlights h
       LEFT JOIN videos v ON h.video_id = v.id
       WHERE h.id = ?`,
      [result.lastID]
    );

    const formatted = formatHighlightRow(createdRow);
    console.log(`⭐ Saved ${normalizedMode.toUpperCase()} highlight to SQLite DB: ID ${result.lastID} ("${cleanTitle}")`);
    res.status(201).json(formatted);
  } catch (error) {
    console.error('Error creating highlight in DB:', error);
    res.status(500).json({ error: 'Failed to save highlight to database: ' + error.message });
  }
});

// PUT /api/highlights/:id — Update an existing highlight permanently in SQLite DB
router.put('/:id', async (req, res) => {
  try {
    await dbReady;
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid highlight ID' });

    const existing = await get('SELECT * FROM highlights WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Highlight not found' });

    const nextMode = req.body.mode ? (req.body.mode === 'manual' ? 'manual' : 'ai') : (existing.mode || 'ai');
    const nextTitle = req.body.title ? String(req.body.title).trim() : existing.title;
    const nextSport = req.body.sport ? capitalizeSport(req.body.sport) : existing.sport;
    const nextEvents = req.body.events !== undefined
      ? (Array.isArray(req.body.events) ? req.body.events : safeParseJson(req.body.events, []))
      : safeParseJson(existing.events_json, []);
    const nextMatchDetails = req.body.matchDetails !== undefined
      ? safeParseJson(req.body.matchDetails, null)
      : safeParseJson(existing.match_details_json, null);
    const nextEdits = req.body.edits !== undefined
      ? safeParseJson(req.body.edits, null)
      : safeParseJson(existing.edits_json, null);
    const nextDuration = req.body.duration || existing.duration;
    const nextDate = req.body.date || existing.date;
    const nextIsExported = req.body.isExported !== undefined ? (req.body.isExported ? 1 : 0) : existing.is_exported;
    const nextEventsCount = req.body.eventsCount || (
      nextMode === 'manual'
        ? `${nextEvents.length} Manual ${nextEvents.length === 1 ? 'Highlight' : 'Highlights'}`
        : `${nextEvents.length} Key Events`
    );
    const nextVoiceTranscript = req.body.voiceTranscript !== undefined
      ? String(req.body.voiceTranscript || '').trim()
      : (existing.voice_transcript || '');
    const nextCommentary = req.body.commentary !== undefined
      ? req.body.commentary
      : (nextVoiceTranscript || existing.commentary);

    await run(
      `UPDATE highlights SET
        title = ?, sport = ?, events_count = ?, duration = ?, date = ?,
        is_exported = ?, commentary = ?, events_json = ?, mode = ?,
        match_details_json = ?, edits_json = ?, voice_transcript = ?
       WHERE id = ?`,
      [
        nextTitle,
        nextSport,
        nextEventsCount,
        nextDuration,
        nextDate,
        nextIsExported,
        nextCommentary,
        JSON.stringify(nextEvents),
        nextMode,
        nextMatchDetails ? JSON.stringify(nextMatchDetails) : null,
        nextEdits ? JSON.stringify(nextEdits) : null,
        nextVoiceTranscript,
        id
      ]
    );

    const updatedRow = await get(
      `SELECT h.*, v.name AS video_name
       FROM highlights h
       LEFT JOIN videos v ON h.video_id = v.id
       WHERE h.id = ?`,
      [id]
    );

    res.json(formatHighlightRow(updatedRow));
  } catch (error) {
    console.error('Error updating highlight in DB:', error);
    res.status(500).json({ error: 'Failed to update highlight in database' });
  }
});

// DELETE /api/highlights/:id — Delete highlight permanently from SQLite DB
router.delete('/:id', async (req, res) => {
  try {
    await dbReady;
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid highlight ID' });

    const existing = await get('SELECT id, title FROM highlights WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Highlight not found' });

    await run('DELETE FROM highlights WHERE id = ?', [id]);
    console.log(`🗑️ Deleted highlight ID ${id} ("${existing.title}") from SQLite DB`);
    res.json({ success: true, message: 'Highlight deleted from database' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete highlight from database' });
  }
});

// POST /api/highlights/:id/export — Mark highlight as exported in SQLite DB
router.post('/:id/export', async (req, res) => {
  try {
    await dbReady;
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid highlight ID' });

    const existing = await get('SELECT id, title FROM highlights WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Highlight not found' });

    await run('UPDATE highlights SET is_exported = 1 WHERE id = ?', [id]);
    const { platform } = req.body || {};

    res.json({
      success: true,
      highlight: existing.title,
      platform: platform || 'instagram',
      exportedAt: new Date().toISOString(),
      message: `Highlight exported for ${platform || 'instagram'} successfully.`
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to export highlight' });
  }
});

module.exports = router;
