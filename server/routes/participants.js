const express              = require('express');
const router               = express.Router();
const { getDb, queryOne, run } = require('../database');

function detectDeviceType(userAgent) {
  if (!userAgent) return 'unknown';
  const ua = userAgent.toLowerCase();
  if (/mobile|android|iphone|ipod|blackberry|windows phone/.test(ua)) return 'mobile';
  if (/tablet|ipad/.test(ua)) return 'tablet';
  return 'desktop';
}

router.post('/', async (req, res) => {
  try {
    const { study_id, name, email } = req.body;
    if (!study_id) return res.status(400).json({ error: 'study_id is required' });
    const db    = await getDb();
    const study = queryOne(db, 'SELECT id FROM studies WHERE id = ?', [study_id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    const deviceType      = detectDeviceType(req.headers['user-agent']);
    const participantName  = (name  && String(name).trim())  ? String(name).trim()  : 'Not Provided';
    const participantEmail = (email && String(email).trim()) ? String(email).trim() : 'Not Provided';
    const result = run(db,
      'INSERT INTO participants (study_id, device_type, name, email) VALUES (?, ?, ?, ?)',
      [study_id, deviceType, participantName, participantEmail]
    );
    const participant = queryOne(db, 'SELECT * FROM participants WHERE id = ?', [result.lastInsertRowid]);
    res.status(201).json(participant);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch('/:id/complete', async (req, res) => {
  try {
    const db = await getDb();
    run(db, "UPDATE participants SET completed_at = datetime('now') WHERE id = ?", [req.params.id]);
    const participant = queryOne(db, 'SELECT * FROM participants WHERE id = ?', [req.params.id]);
    res.json(participant);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch('/:id/exclude', async (req, res) => {
  try {
    const { excluded } = req.body;
    const db = await getDb();
    const participant = queryOne(db, 'SELECT * FROM participants WHERE id = ?', [req.params.id]);
    if (!participant) return res.status(404).json({ error: 'Participant not found' });
    run(db, 'UPDATE participants SET excluded = ? WHERE id = ?', [excluded ? 1 : 0, req.params.id]);
    res.json({ ...participant, excluded: excluded ? 1 : 0 });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
