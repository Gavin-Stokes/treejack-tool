/**
 * Results & Analytics API Routes
 * Provides all endpoints for results dashboard visualization
 */

const express          = require('express');
const router           = express.Router();
const { getDb, queryOne, query } = require('../database');
const { getAncestorIds } = require('../scoring');

// ── Results Overview ──────────────────────────────────────────────────────────

/**
 * GET /api/studies/:id/results/overview
 * Study-level summary metrics
 */
router.get('/studies/:id/results/overview', async (req, res) => {
  try {
    const db = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    
    // Overall metrics
    const participantStats = queryOne(db, `
      SELECT
        COUNT(DISTINCT id) as total_participants,
        SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END) as completed_count,
        SUM(CASE WHEN completed_at IS NULL THEN 1 ELSE 0 END) as abandoned_count,
        AVG(julianday(completed_at) - julianday(started_at)) * 86400 as avg_time_seconds
      FROM participants
      WHERE study_id = ?
    `, [req.params.id]);
    
    const completedParticipants = query(db, `
      SELECT DISTINCT p.id FROM participants p
      WHERE p.study_id = ? AND p.completed_at IS NOT NULL
    `, [req.params.id]).map(p => p.id);
    
    // Success metrics (completed participants only)
    let successCount = 0;
    let directnessSum = 0;
    
    if (completedParticipants.length > 0) {
      const tasks = query(db, 'SELECT * FROM tasks WHERE study_id = ? ORDER BY order_index', [req.params.id]);
      
      tasks.forEach(task => {
        const responses = query(db, `
          SELECT re.is_direct_success, re.is_indirect_success
          FROM responses r
          JOIN responses_extended re ON re.response_id = r.id
          WHERE r.task_id = ? AND r.participant_id IN (${completedParticipants.map(() => '?').join(',')})
        `, [task.id, ...completedParticipants]);
        
        const taskSuccesses = responses.filter(r => r.is_direct_success || r.is_indirect_success).length;
        const directSuccesses = responses.filter(r => r.is_direct_success).length;
        
        successCount += taskSuccesses;
        directnessSum += directSuccesses;
      });
    }
    
    const totalTasksForCompleted = query(db, `
      SELECT COUNT(*) as count FROM tasks WHERE study_id = ?
    `, [req.params.id])[0]?.count || 0;
    
    const totalTaskResponses = completedParticipants.length * totalTasksForCompleted;
    
    const successRate = totalTaskResponses > 0 ? Math.round((successCount / totalTaskResponses) * 100) : 0;
    const directnessRate = totalTaskResponses > 0 ? Math.round((directnessSum / totalTaskResponses) * 100) : 0;
    const avgTime = participantStats?.avg_time_seconds ? Math.round(participantStats.avg_time_seconds) : 0;
    
    res.json({
      participants_completed: participantStats?.completed_count || 0,
      participants_abandoned: participantStats?.abandoned_count || 0,
      overall_success_percent: successRate,
      overall_directness_percent: directnessRate,
      average_time_seconds: avgTime
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

/**
 * GET /api/studies/:id/results/task-overview
 * Per-task summary metrics
 */
router.get('/studies/:id/results/task-overview', async (req, res) => {
  try {
    const db = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    
    const tasks = query(db, 'SELECT * FROM tasks WHERE study_id = ? ORDER BY order_index', [req.params.id]);
    
    const taskMetrics = tasks.map(task => {
      const responses = query(db, `
        SELECT re.* FROM responses_extended re
        JOIN responses r ON r.id = re.response_id
        WHERE r.task_id = ?
      `, [task.id]);
      
      const successCount = responses.filter(r => r.is_direct_success || r.is_indirect_success).length;
      const directCount = responses.filter(r => r.is_direct_success).length;
      const totalResponses = responses.length;
      
      const successRate = totalResponses > 0 ? Math.round((successCount / totalResponses) * 100) : 0;
      const directnessRate = totalResponses > 0 ? Math.round((directCount / totalResponses) * 100) : 0;
      const avgScore = totalResponses > 0 
        ? Math.round(responses.reduce((sum, r) => sum + (r.score || 0), 0) / totalResponses)
        : 0;
      
      return {
        task_id: task.id,
        question: task.question,
        success_percent: successRate,
        directness_percent: directnessRate,
        score: avgScore + '/10',
        total_responses: totalResponses
      };
    });
    
    res.json(taskMetrics);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

/**
 * GET /api/studies/:id/results/destinations-overview
 * Heatmap data: node frequency distribution
 */
router.get('/studies/:id/results/destinations-overview', async (req, res) => {
  try {
    const db = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    
    const nodes = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ? ORDER BY parent_id, order_index', [req.params.id]);
    const tasks = query(db, 'SELECT * FROM tasks WHERE study_id = ?', [req.params.id]);
    
    // Count responses per node (correct and incorrect)
    const nodeStats = {};
    
    nodes.forEach(node => {
      nodeStats[node.id] = {
        node_id: node.id,
        label: node.label,
        parent_id: node.parent_id,
        correct_count: 0,
        incorrect_count: 0,
        total_count: 0
      };
    });
    
    tasks.forEach(task => {
      const responses = query(db, `
        SELECT r.selected_node_id, r.participant_id, re.is_direct_success, re.is_indirect_success
        FROM responses r
        LEFT JOIN responses_extended re ON re.response_id = r.id
        WHERE r.task_id = ? AND r.selected_node_id IS NOT NULL
      `, [task.id]);
      
      responses.forEach(resp => {
        if (nodeStats[resp.selected_node_id]) {
          const isCorrect = resp.is_direct_success || resp.is_indirect_success;
          if (isCorrect) {
            nodeStats[resp.selected_node_id].correct_count++;
          } else {
            nodeStats[resp.selected_node_id].incorrect_count++;
          }
          nodeStats[resp.selected_node_id].total_count++;
        }
      });
    });
    
    res.json(Object.values(nodeStats));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

/**
 * GET /api/studies/:id/results/task/:taskId/analysis
 * Task-specific analysis (pie, bars, etc.)
 */
router.get('/studies/:id/results/task/:taskId/analysis', async (req, res) => {
  try {
    const db = await getDb();
    const task = queryOne(db, 'SELECT * FROM tasks WHERE id = ? AND study_id = ?', [req.params.taskId, req.params.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    
    const responses = query(db, `
      SELECT re.* FROM responses_extended re
      JOIN responses r ON r.id = re.response_id
      WHERE r.task_id = ?
    `, [req.params.taskId]);
    
    const directCount = responses.filter(r => r.is_direct_success).length;
    const indirectCount = responses.filter(r => r.is_indirect_success).length;
    const failCount = responses.filter(r => r.is_failure).length;
    const skipCount = responses.filter(r => r.is_skipped).length;
    const total = responses.length;
    
    const successPercent = total > 0 ? Math.round(((directCount + indirectCount) / total) * 100) : 0;
    const directnessPercent = total > 0 ? Math.round((directCount / total) * 100) : 0;
    const avgScore = total > 0 ? Math.round(responses.reduce((sum, r) => sum + (r.score || 0), 0) / total) : 0;
    
    const times = responses.filter(r => r.time_to_first_click_seconds).map(r => r.time_to_first_click_seconds);
    const avgTime = times.length > 0 ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
    
    res.json({
      task_id: task.id,
      question: task.question,
      total_responses: total,
      success: { count: directCount + indirectCount, percent: successPercent },
      fail: { count: failCount, percent: 100 - successPercent },
      skip: { count: skipCount, percent: total > 0 ? Math.round((skipCount / total) * 100) : 0 },
      directness_percent: directnessPercent,
      average_time_seconds: avgTime,
      score_10: avgScore,
      time_histogram: times.sort((a, b) => a - b)
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

/**
 * GET /api/studies/:id/results/task/:taskId/first-clicks
 * First click analysis — whether the first node clicked was on the correct path
 */
router.get('/studies/:id/results/task/:taskId/first-clicks', async (req, res) => {
  try {
    const db = await getDb();
    const task = queryOne(db, 'SELECT * FROM tasks WHERE id = ? AND study_id = ?', [req.params.taskId, req.params.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const nodes = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ?', [req.params.id]);
    const nodeMap = {};
    nodes.forEach(n => { nodeMap[n.id] = n; });

    // All ancestors of the correct node (including the correct node itself) = "correct path"
    const correctAncestorSet = new Set([
      ...getAncestorIds(nodeMap, task.correct_node_id).map(Number),
      Number(task.correct_node_id),
    ]);

    // Build breadcrumb labels from root down to a given node
    function nodePath(nodeId) {
      const steps = [];
      let cur = nodeMap[nodeId];
      while (cur) {
        steps.unshift(cur.label);
        cur = cur.parent_id ? nodeMap[cur.parent_id] : null;
      }
      return steps;
    }

    const responses = query(db, `
      SELECT re.first_click_node_id FROM responses_extended re
      JOIN responses r ON r.id = re.response_id
      WHERE r.task_id = ?
    `, [req.params.taskId]);

    // All path_taken arrays — used to count visits per node
    const allPaths = query(db, 'SELECT path_taken FROM responses WHERE task_id = ?', [req.params.taskId])
      .map(r => JSON.parse(r.path_taken || '[]').map(Number));

    // Group by first-click node
    const firstClickMap = {};
    responses.forEach(resp => {
      const nodeId = resp.first_click_node_id;
      if (!firstClickMap[nodeId]) firstClickMap[nodeId] = { node_id: nodeId, count: 0 };
      firstClickMap[nodeId].count++;
    });

    const results = Object.values(firstClickMap).map(item => {
      const visitedCount = allPaths.filter(p => p.includes(Number(item.node_id))).length;
      return {
        first_click_node_id: item.node_id,
        path: nodePath(item.node_id),
        correct_first_click: correctAncestorSet.has(Number(item.node_id)) ? 'Yes' : 'No',
        clicked_first_count: item.count,
        clicked_first_percent: responses.length > 0 ? Math.round((item.count / responses.length) * 100) : 0,
        clicked_during_task_count: visitedCount,
        clicked_during_task_percent: responses.length > 0 ? Math.round((visitedCount / responses.length) * 100) : 0,
      };
    });

    res.json(results);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

/**
 * GET /api/studies/:id/results/task/:taskId/paths
 * Participant paths — each step colour-coded correct/incorrect vs the correct path
 */
router.get('/studies/:id/results/task/:taskId/paths', async (req, res) => {
  try {
    const db = await getDb();
    const task = queryOne(db, 'SELECT * FROM tasks WHERE id = ? AND study_id = ?', [req.params.taskId, req.params.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const nodes = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ?', [req.params.id]);
    const nodeMap = {};
    nodes.forEach(n => { nodeMap[n.id] = n; });

    // Correct path = ancestors of correct node + the correct node itself
    const correctPathSet = new Set([
      ...getAncestorIds(nodeMap, task.correct_node_id).map(Number),
      Number(task.correct_node_id),
    ]);

    const responses = query(db, `
      SELECT re.is_direct_success, re.is_indirect_success, re.is_failure, r.path_taken
      FROM responses_extended re
      JOIN responses r ON r.id = re.response_id
      WHERE r.task_id = ?
    `, [req.params.taskId]);

    // Group by node-ID sequence + result (same IDs, different result = different row)
    const pathMap = {};
    responses.forEach(resp => {
      const path = JSON.parse(resp.path_taken || '[]').map(Number);
      let resultType = 'failure';
      if (resp.is_direct_success)   resultType = 'direct_success';
      else if (resp.is_indirect_success) resultType = 'indirect_success';

      const pathKey = path.join(',') + '|' + resultType;
      if (!pathMap[pathKey]) {
        pathMap[pathKey] = {
          steps: path.map(id => ({
            label: nodeMap[id]?.label || '?',
            on_correct_path: correctPathSet.has(id),
          })),
          result: resultType,
          count: 0,
        };
      }
      pathMap[pathKey].count++;
    });

    const results = Object.values(pathMap).map(item => ({
      steps: item.steps,
      result: item.result,
      participant_count: item.count,
      participant_percent: responses.length > 0 ? Math.round((item.count / responses.length) * 100) : 0,
    }));

    res.json(results);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

/**
 * GET /api/studies/:id/results/task/:taskId/destinations
 * Correct vs. Incorrect destinations breakdown
 */
router.get('/studies/:id/results/task/:taskId/destinations', async (req, res) => {
  try {
    const db = await getDb();
    const task = queryOne(db, 'SELECT * FROM tasks WHERE id = ? AND study_id = ?', [req.params.taskId, req.params.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    
    const nodes = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ?', [req.params.id]);
    const nodeMap = {};
    nodes.forEach(n => { nodeMap[n.id] = n; });
    
    const responses = query(db, `
      SELECT r.selected_node_id, re.is_direct_success, re.is_indirect_success
      FROM responses r
      LEFT JOIN responses_extended re ON re.response_id = r.id
      WHERE r.task_id = ? AND r.selected_node_id IS NOT NULL
    `, [req.params.taskId]);
    
    // Group by destination
    const destinationMap = {};
    responses.forEach(resp => {
      const nodeId = resp.selected_node_id;
      const isCorrect = resp.is_direct_success || resp.is_indirect_success;
      const destKey = `${nodeId}_${isCorrect}`;
      
      if (!destinationMap[destKey]) {
        destinationMap[destKey] = {
          node_id: nodeId,
          label: nodeMap[nodeId]?.label || '(deleted)',
          is_correct: isCorrect,
          count: 0
        };
      }
      destinationMap[destKey].count++;
    });
    
    const correctDests = Object.values(destinationMap).filter(d => d.is_correct);
    const incorrectDests = Object.values(destinationMap).filter(d => !d.is_correct);
    
    res.json({
      correct_destinations: correctDests.map(d => ({
        node_id: d.node_id,
        label: d.label,
        participant_count: d.count,
        participant_percent: responses.length > 0 ? Math.round((d.count / responses.length) * 100) : 0
      })),
      incorrect_destinations: incorrectDests.map(d => ({
        node_id: d.node_id,
        label: d.label,
        participant_count: d.count,
        participant_percent: responses.length > 0 ? Math.round((d.count / responses.length) * 100) : 0
      }))
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
