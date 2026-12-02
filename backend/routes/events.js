const express = require('express');
const router = express.Router();

// GET /api/events — Get all detected events (optionally filter by videoId or sport)
router.get('/', (req, res) => {
  const mockEvents = [
    { id: 1, videoId: 1, time: '00:45', type: 'Six', player: 'Rohit Sharma', confidence: 0.97, sport: 'Cricket' },
    { id: 2, videoId: 1, time: '02:10', type: 'Wicket', player: 'Jasprit Bumrah', confidence: 0.94, sport: 'Cricket' },
    { id: 3, videoId: 1, time: '03:55', type: 'Boundary', player: 'Virat Kohli', confidence: 0.91, sport: 'Cricket' },
    { id: 4, videoId: 2, time: '01:20', type: 'Goal', player: 'Gabriel Martinelli', confidence: 0.98, sport: 'Football' },
    { id: 5, videoId: 2, time: '04:35', type: 'Save', player: 'David Raya', confidence: 0.89, sport: 'Football' },
  ];

  let results = mockEvents;
  if (req.query.videoId) results = results.filter(e => e.videoId === parseInt(req.query.videoId));
  if (req.query.sport) results = results.filter(e => e.sport.toLowerCase() === req.query.sport.toLowerCase());

  res.json({ events: results, total: results.length });
});

// GET /api/events/types — Get list of detectable event types per sport
router.get('/types', (req, res) => {
  res.json({
    cricket: ['Six', 'Four', 'Wicket', 'Catch', 'Run Out', 'No Ball', 'Wide', 'Century', 'Hat-trick'],
    football: ['Goal', 'Save', 'Red Card', 'Yellow Card', 'Penalty', 'Header', 'Free Kick'],
    basketball: ['Dunk', 'Three-pointer', 'Block', 'Steal', 'Buzzer Beater', 'Alley-oop'],
    tennis: ['Ace', 'Double Fault', 'Winner', 'Break Point', 'Match Point'],
  });
});

module.exports = router;
