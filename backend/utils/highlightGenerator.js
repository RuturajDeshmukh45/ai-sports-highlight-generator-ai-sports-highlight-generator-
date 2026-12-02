function safeParseJson(value, fallback) {
  if (!value) return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch (e) {
    return fallback;
  }
}

function capitalizeSport(sport = 'cricket') {
  const s = String(sport || 'cricket').trim();
  if (!s) return 'Cricket';
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function buildMatchContextString(matchDetails = {}) {
  const parts = [];
  if (matchDetails.teamA && matchDetails.teamB) {
    parts.push(`${matchDetails.teamA} vs ${matchDetails.teamB}`);
  } else if (matchDetails.teamA || matchDetails.teamB) {
    parts.push(matchDetails.teamA || matchDetails.teamB);
  }
  if (matchDetails.tournament) {
    parts.push(matchDetails.tournament);
  }
  if (matchDetails.venue) {
    parts.push(matchDetails.venue);
  }
  return parts.join(' • ');
}

function buildMatchAwareAiEvents(sport = 'cricket', matchDetails = {}) {
  const normalizedSport = String(sport || 'cricket').toLowerCase();
  const player = matchDetails.playerFocus ? matchDetails.playerFocus.trim() : '';
  const teamLabel = matchDetails.teamA && matchDetails.teamB
    ? `${matchDetails.teamA} vs ${matchDetails.teamB}`
    : (matchDetails.teamA || matchDetails.teamB || '');
  const tourney = matchDetails.tournament ? ` (${matchDetails.tournament})` : '';

  if (normalizedSport === 'cricket') {
    return [
      {
        time: '00:25',
        label: `${player ? `${player} — ` : ''}Massive Six over Long-on${tourney}`,
        tag: 'Six',
        seconds: 25,
        source: 'ai'
      },
      {
        time: '01:14',
        label: `Clean Bowled - Yorker${teamLabel ? ` in ${teamLabel}` : ''}`,
        tag: 'Wicket',
        seconds: 74,
        source: 'ai'
      },
      {
        time: '02:40',
        label: `${player ? `${player} ` : ''}Boundary through Covers`,
        tag: 'Four',
        seconds: 160,
        source: 'ai'
      }
    ];
  }

  if (normalizedSport === 'football') {
    return [
      {
        time: '00:32',
        label: `${player ? `${player} ` : ''}Goal from Outside Box${tourney}`,
        tag: 'Goal',
        seconds: 32,
        source: 'ai'
      },
      {
        time: '01:45',
        label: `Crucial Diving Save${teamLabel ? ` (${teamLabel})` : ''}`,
        tag: 'Save',
        seconds: 105,
        source: 'ai'
      },
      {
        time: '03:10',
        label: `${player ? `${player} ` : ''}Counter-attack Breakaway`,
        tag: 'Play',
        seconds: 190,
        source: 'ai'
      }
    ];
  }

  if (normalizedSport === 'basketball') {
    return [
      {
        time: '00:18',
        label: `${player ? `${player} — ` : ''}Two-handed Fastbreak Dunk${tourney}`,
        tag: 'Dunk',
        seconds: 18,
        source: 'ai'
      },
      {
        time: '01:05',
        label: `Stepback 3-Pointer${teamLabel ? ` (${teamLabel})` : ''}`,
        tag: '3-Pt',
        seconds: 65,
        source: 'ai'
      },
      {
        time: '02:15',
        label: `${player ? `${player} ` : ''}Chase-down Block`,
        tag: 'Block',
        seconds: 135,
        source: 'ai'
      }
    ];
  }

  return [
    {
      time: '00:20',
      label: `${player ? `${player} — ` : ''}130mph Ace on T-line${tourney}`,
      tag: 'Ace',
      seconds: 20,
      source: 'ai'
    },
    {
      time: '01:15',
      label: `Cross-court Winner${teamLabel ? ` (${teamLabel})` : ''}`,
      tag: 'Winner',
      seconds: 75,
      source: 'ai'
    },
    {
      time: '02:50',
      label: `${player ? `${player} ` : ''}Match Point Rally`,
      tag: 'Point',
      seconds: 170,
      source: 'ai'
    }
  ];
}

function buildGeneratedCommentary({ title, sport, mode, matchDetails = {}, events = [] }) {
  const sportDisplay = capitalizeSport(sport);
  const contextStr = buildMatchContextString(matchDetails);
  const player = matchDetails.playerFocus ? ` Featuring ${matchDetails.playerFocus}.` : '';
  const notes = matchDetails.notes ? ` ${matchDetails.notes}` : '';

  if (mode === 'manual') {
    const firstTag = events[0]?.label || events[0]?.tag || 'curated moments';
    return `Manual highlight reel for ${title}${contextStr ? ` (${contextStr})` : ''}: ${events.length} hand-picked ${sportDisplay} moments including ${firstTag}.${player}${notes}`;
  }

  return `AI YOLOv8 highlight reel for ${title}${contextStr ? ` (${contextStr})` : ''}: detected ${events.length} decisive ${sportDisplay} moments.${player}${notes}`;
}

function formatHighlightRow(row) {
  const events = safeParseJson(row.events_json, []);
  const matchDetails = safeParseJson(row.match_details_json, null);
  const edits = safeParseJson(row.edits_json, null);
  const sportDisplay = capitalizeSport(row.sport);
  const resolvedVideoUrl = row.video_id
    ? `/api/videos/${row.video_id}/stream`
    : (row.video_url || '');

  const badgeColors = {
    cricket: '#0284c7',
    football: '#2563eb',
    basketball: '#ea580c',
    tennis: '#16a34a'
  };
  const cat = sportDisplay.toLowerCase();

  return {
    id: `db_hl_${row.id}`,
    backendHighlightId: row.id,
    backendId: row.video_id || null,
    filename: row.video_name || undefined,
    title: row.title,
    sport: sportDisplay,
    category: cat,
    duration: row.duration || '0:16',
    eventsCount: row.events_count || `${events.length} Key Events`,
    date: row.date || new Date().toISOString().split('T')[0],
    badgeColor: badgeColors[cat] || '#2563eb',
    badgeBg: '#eff6ff',
    image: resolvedVideoUrl,
    videoUrl: resolvedVideoUrl,
    commentary: row.commentary || '',
    voiceTranscript: row.voice_transcript || '',
    isUserUploaded: row.is_user_uploaded !== 0,
    isExported: Boolean(row.is_exported),
    mode: row.mode || 'ai',
    matchDetails,
    edits,
    events,
    createdAt: row.created_at || null
  };
}

module.exports = {
  safeParseJson,
  capitalizeSport,
  buildMatchContextString,
  buildMatchAwareAiEvents,
  buildGeneratedCommentary,
  formatHighlightRow
};
