const express          = require('express');
const router           = express.Router();
const { getDb, queryOne, query, run } = require('../database');
const { calculateResponseMetrics } = require('../scoring');

router.post('/', async (req, res) => {
  try {
    const { participant_id, task_id, selected_node_id, path_taken = [], time_taken_seconds } = req.body;
    if (!participant_id || !task_id) return res.status(400).json({ error: 'participant_id and task_id are required' });
    
    const db = await getDb();
    
    // Insert the response
    const result = run(db,
      'INSERT INTO responses (participant_id, task_id, selected_node_id, path_taken, time_taken_seconds) VALUES (?, ?, ?, ?, ?)',
      [participant_id, task_id, selected_node_id ?? null, JSON.stringify(path_taken), time_taken_seconds ?? null]
    );
    
    const response = queryOne(db, 'SELECT * FROM responses WHERE id = ?', [result.lastInsertRowid]);
    
    // Calculate extended metrics and insert into responses_extended table
    try {
      const task = queryOne(db, 'SELECT * FROM tasks WHERE id = ?', [task_id]);
      const participant = queryOne(db, 'SELECT * FROM participants WHERE id = ?', [participant_id]);
      
      if (task && participant) {
        const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [participant.study_id]);
        const nodes = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ?', [participant.study_id]);
        
        const nodeMap = {};
        nodes.forEach(n => { nodeMap[n.id] = n; });
        
        const metrics = calculateResponseMetrics(response, task, nodeMap);
        
        run(db, `
          INSERT INTO responses_extended (response_id, path_json, first_click_node_id, is_direct_success, is_indirect_success, is_failure, is_skipped, backtrack_count, time_to_first_click_seconds, score)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          response.id,
          JSON.stringify(path_taken),
          metrics.first_click_node_id,
          metrics.is_direct_success ? 1 : 0,
          metrics.is_indirect_success ? 1 : 0,
          metrics.is_failure ? 1 : 0,
          metrics.is_skipped ? 1 : 0,
          metrics.backtrack_count,
          metrics.time_to_first_click_seconds,
          metrics.score
        ]);
      }
    } catch (scoringErr) {
      console.warn('Warning: Failed to calculate extended response metrics:', scoringErr.message);
      // Don't fail the request if scoring fails - extended data is enhancement only
    }
    
    res.status(201).json(response);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;

