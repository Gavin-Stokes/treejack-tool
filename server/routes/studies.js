const express          = require('express');
const router           = express.Router();
const { getDb, query, queryOne, run, save } = require('../database');
const { v4: uuidv4 }   = require('uuid');

// ── Helpers ──────────────────────────────────────────────────────────────────

function topoSort(nodes) {
  const visited = new Set();
  const result  = [];
  function visit(node) {
    if (visited.has(node.tempId)) return;
    visited.add(node.tempId);
    if (node.parentTempId) {
      const parent = nodes.find(n => n.tempId === node.parentTempId);
      if (parent) visit(parent);
    }
    result.push(node);
  }
  nodes.forEach(n => visit(n));
  return result;
}

function getAncestorIds(nodeMap, nodeId) {
  const ancestors = [];
  let current = nodeMap[nodeId];
  while (current && current.parent_id) {
    ancestors.push(current.parent_id);
    current = nodeMap[current.parent_id];
  }
  return ancestors;
}

function insertNodesAndTasks(db, studyId, nodes, tasks) {
  const nodeIdMap = {};
  const sorted    = topoSort(nodes);
  for (const node of sorted) {
    const parentId = node.parentTempId ? nodeIdMap[node.parentTempId] : null;
    const res = run(db,
      'INSERT INTO tree_nodes (study_id, label, parent_id, order_index) VALUES (?, ?, ?, ?)',
      [studyId, node.label, parentId, node.order_index ?? 0]
    );
    nodeIdMap[node.tempId] = res.lastInsertRowid;
  }
  for (const task of tasks) {
    const correctNodeId = task.correctNodeTempId ? nodeIdMap[task.correctNodeTempId] : null;
    const correctDests  = JSON.stringify(
      (task.correctDestinations ?? []).map(tid => nodeIdMap[tid]).filter(Boolean)
    );
    run(db,
      'INSERT INTO tasks (study_id, question, order_index, correct_node_id, correct_destinations) VALUES (?, ?, ?, ?, ?)',
      [studyId, task.question, task.order_index ?? 0, correctNodeId, correctDests]
    );
  }
  return nodeIdMap;
}

// ── Routes ────────────────────────────────────────────────────────────────────

router.get('/', async (req, res) => {
  try {
    const db      = await getDb();
    const studies = query(db, `
      SELECT s.id, s.name, s.description, s.share_token, s.created_at,
        (SELECT COUNT(*) FROM tasks        WHERE study_id = s.id) AS task_count,
        (SELECT COUNT(*) FROM participants WHERE study_id = s.id AND completed_at IS NOT NULL) AS participant_count
      FROM studies s
      ORDER BY s.created_at DESC
    `);
    res.json(studies);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/share/:token', async (req, res) => {
  try {
    const db    = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE share_token = ?', [req.params.token]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    const tasks    = query(db, 'SELECT * FROM tasks      WHERE study_id = ? ORDER BY order_index', [study.id]);
    const nodes    = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ? ORDER BY order_index', [study.id]);
    const flow     = queryOne(db, 'SELECT * FROM study_flow     WHERE study_id = ?', [study.id]);
    const metadata = queryOne(db, 'SELECT * FROM study_metadata WHERE study_id = ?', [study.id]);
    res.json({ study, tasks, nodes, flow, metadata });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const db    = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    const tasks = query(db, 'SELECT * FROM tasks      WHERE study_id = ? ORDER BY order_index', [study.id]);
    const nodes = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ? ORDER BY order_index', [study.id]);
    res.json({ study, tasks, nodes });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id/results', async (req, res) => {
  try {
    const db    = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });

    const tasks = query(db, 'SELECT * FROM tasks      WHERE study_id = ? ORDER BY order_index', [study.id]);
    const nodes = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ? ORDER BY order_index', [study.id]);

    const nodeMap = {};
    nodes.forEach(n => { nodeMap[n.id] = n; });

    const totalParticipants = queryOne(db,
      'SELECT COUNT(*) AS count FROM participants WHERE study_id = ? AND completed_at IS NOT NULL',
      [study.id]
    ).count;

    const taskResults = tasks.map(task => {
      const responses = query(db, `
        SELECT r.*, n.label AS selected_label
        FROM responses r
        LEFT JOIN tree_nodes n ON n.id = r.selected_node_id
        WHERE r.task_id = ?
      `, [task.id]);

      const total        = responses.length;
      const successCount = responses.filter(r => r.selected_node_id == task.correct_node_id).length;
      const successRate  = total > 0 ? Math.round((successCount / total) * 100) : 0;

      const ancestorIds  = getAncestorIds(nodeMap, task.correct_node_id);
      const validNodeIds = new Set([...ancestorIds, task.correct_node_id]);
      const directCount  = responses.filter(r => {
        const path = JSON.parse(r.path_taken || '[]');
        return path.length > 0 && path.every(id => validNodeIds.has(id));
      }).length;
      const directnessScore = total > 0 ? Math.round((directCount / total) * 100) : 0;

      const times   = responses.filter(r => r.time_taken_seconds != null).map(r => r.time_taken_seconds);
      const avgTime = times.length > 0 ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;

      const answerMap = {};
      responses.forEach(r => {
        if (!r.selected_node_id) return;
        if (!answerMap[r.selected_node_id]) {
          answerMap[r.selected_node_id] = {
            node_id:    r.selected_node_id,
            label:      r.selected_label || '(deleted node)',
            count:      0,
            is_correct: r.selected_node_id == task.correct_node_id,
            paths:      [],
          };
        }
        answerMap[r.selected_node_id].count++;
        // Store path as node labels for display
        const pathLabels = JSON.parse(r.path_taken || '[]')
          .map(id => nodeMap[id]?.label ?? '?')
          .filter(Boolean);
        if (pathLabels.length > 0) {
          answerMap[r.selected_node_id].paths.push(pathLabels);
        }
      });

      // For each wrong answer, find the most common path taken to it
      const commonAnswers = Object.values(answerMap)
        .sort((a, b) => b.count - a.count)
        .slice(0, 6)
        .map(ans => {
          // Pick the most frequently occurring path string
          const pathFreq = {};
          ans.paths.forEach(p => {
            const key = p.join(' → ');
            pathFreq[key] = (pathFreq[key] || 0) + 1;
          });
          const topPath = Object.entries(pathFreq).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
          return { ...ans, top_path: topPath, paths: undefined };
        });

      // Incorrect responses breakdown — wrong answers with their most common paths
      const incorrectResponses = commonAnswers
        .filter(a => !a.is_correct)
        .map(a => ({ ...a }));

      return { task, total_responses: total, success_count: successCount, success_rate: successRate,
               directness_score: directnessScore, avg_time_seconds: avgTime,
               common_answers: commonAnswers, incorrect_responses: incorrectResponses };
    });

    const allResponses = query(db, `
      SELECT r.path_taken, r.selected_node_id
      FROM responses r JOIN tasks t ON t.id = r.task_id
      WHERE t.study_id = ?
    `, [study.id]);

    const nodeClickCounts  = {};
    const nodeSelectCounts = {};
    allResponses.forEach(r => {
      JSON.parse(r.path_taken || '[]').forEach(nodeId => {
        nodeClickCounts[nodeId] = (nodeClickCounts[nodeId] || 0) + 1;
      });
      if (r.selected_node_id) {
        nodeSelectCounts[r.selected_node_id] = (nodeSelectCounts[r.selected_node_id] || 0) + 1;
      }
    });

    res.json({ study, tasks: taskResults, nodes, total_participants: totalParticipants,
               node_click_counts: nodeClickCounts, node_select_counts: nodeSelectCounts });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req, res) => {
  const { name, description = '', nodes = [], tasks = [] } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Study name is required' });
  try {
    const db    = await getDb();
    const token = uuidv4();
    const studyRes = run(db,
      'INSERT INTO studies (name, description, share_token) VALUES (?, ?, ?)',
      [name.trim(), description.trim(), token]
    );
    insertNodesAndTasks(db, studyRes.lastInsertRowid, nodes, tasks);
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [studyRes.lastInsertRowid]);
    res.status(201).json(study);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', async (req, res) => {
  const { name, description = '', nodes = [], tasks = [] } = req.body;
  try {
    const db    = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    run(db, 'UPDATE studies SET name = ?, description = ? WHERE id = ?',
        [name.trim(), description.trim(), req.params.id]);
    run(db, 'DELETE FROM tree_nodes WHERE study_id = ?', [req.params.id]);
    run(db, 'DELETE FROM tasks      WHERE study_id = ?', [req.params.id]);
    insertNodesAndTasks(db, req.params.id, nodes, tasks);
    const updated = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    const newTasks = query(db, 'SELECT * FROM tasks      WHERE study_id = ? ORDER BY order_index', [req.params.id]);
    const newNodes = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ? ORDER BY order_index', [req.params.id]);
    res.json({ study: updated, tasks: newTasks, nodes: newNodes });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    const db    = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    run(db, 'DELETE FROM responses    WHERE participant_id IN (SELECT id FROM participants WHERE study_id = ?)', [req.params.id]);
    run(db, 'DELETE FROM participants WHERE study_id = ?', [req.params.id]);
    run(db, 'DELETE FROM tasks        WHERE study_id = ?', [req.params.id]);
    run(db, 'DELETE FROM tree_nodes   WHERE study_id = ?', [req.params.id]);
    run(db, 'DELETE FROM studies      WHERE id = ?',       [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Phase Management ──────────────────────────────────────────────────────────

router.get('/:id/phase', async (req, res) => {
  try {
    const db = await getDb();
    let phase = queryOne(db, 'SELECT * FROM study_phases WHERE study_id = ?', [req.params.id]);
    
    // If no phase record exists, create one (first access)
    if (!phase) {
      run(db, 'INSERT INTO study_phases (study_id, phase) VALUES (?, ?)', [req.params.id, 'setup']);
      phase = queryOne(db, 'SELECT * FROM study_phases WHERE study_id = ?', [req.params.id]);
    }
    
    res.json(phase);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id/phase', async (req, res) => {
  const { phase } = req.body;
  if (!['setup', 'recruit', 'results'].includes(phase)) {
    return res.status(400).json({ error: 'Invalid phase. Must be setup, recruit, or results.' });
  }
  
  try {
    const db = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    
    const launchedAt = phase === 'recruit' ? new Date().toISOString() : null;
    run(db,
      'INSERT INTO study_phases (study_id, phase, launched_at) VALUES (?, ?, ?) ' +
      'ON CONFLICT(study_id) DO UPDATE SET phase = ?, launched_at = COALESCE(?, launched_at)',
      [req.params.id, phase, launchedAt, phase, launchedAt]
    );
    
    const updated = queryOne(db, 'SELECT * FROM study_phases WHERE study_id = ?', [req.params.id]);
    res.json(updated);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Study Metadata ────────────────────────────────────────────────────────────

router.get('/:id/metadata', async (req, res) => {
  try {
    const db = await getDb();
    let metadata = queryOne(db, 'SELECT * FROM study_metadata WHERE study_id = ?', [req.params.id]);
    
    // If no metadata record exists, create one with defaults
    if (!metadata) {
      run(db, 'INSERT INTO study_metadata (study_id) VALUES (?)', [req.params.id]);
      metadata = queryOne(db, 'SELECT * FROM study_metadata WHERE study_id = ?', [req.params.id]);
    }
    
    res.json(metadata);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id/metadata', async (req, res) => {
  const {
    project_name, folder_name, purpose, participant_requirements, files_attachments,
    allow_skip_tasks, randomize_tasks, randomize_tree, dont_randomize_first_task, custom_button_text
  } = req.body;
  
  try {
    const db = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    
    run(db, `
      INSERT INTO study_metadata (study_id, project_name, folder_name, purpose, participant_requirements,
        files_attachments, allow_skip_tasks, randomize_tasks, randomize_tree, dont_randomize_first_task, custom_button_text)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(study_id) DO UPDATE SET
        project_name = ?, folder_name = ?, purpose = ?, participant_requirements = ?,
        files_attachments = ?, allow_skip_tasks = ?, randomize_tasks = ?, randomize_tree = ?,
        dont_randomize_first_task = ?, custom_button_text = ?
    `, [
      req.params.id, project_name, folder_name, purpose, participant_requirements,
      files_attachments, allow_skip_tasks, randomize_tasks, randomize_tree, dont_randomize_first_task, custom_button_text,
      project_name, folder_name, purpose, participant_requirements,
      files_attachments, allow_skip_tasks, randomize_tasks, randomize_tree,
      dont_randomize_first_task, custom_button_text
    ]);
    
    const updated = queryOne(db, 'SELECT * FROM study_metadata WHERE study_id = ?', [req.params.id]);
    res.json(updated);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Study Flow ────────────────────────────────────────────────────────────────

router.get('/:id/flow', async (req, res) => {
  try {
    const db = await getDb();
    let flow = queryOne(db, 'SELECT * FROM study_flow WHERE study_id = ?', [req.params.id]);
    
    // If no flow record exists, create one with defaults
    if (!flow) {
      run(db, 'INSERT INTO study_flow (study_id) VALUES (?)', [req.params.id]);
      flow = queryOne(db, 'SELECT * FROM study_flow WHERE study_id = ?', [req.params.id]);
    }
    
    res.json(flow);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id/flow', async (req, res) => {
  const {
    welcome_enabled, welcome_title, welcome_message,
    before_start_enabled, before_start_title, before_start_message,
    screening_enabled, participant_id_type,
    pre_study_questions_enabled, post_study_questions_enabled,
    thanks_enabled, thanks_title, thanks_message
  } = req.body;
  
  try {
    const db = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });
    
    run(db, `
      INSERT INTO study_flow (study_id, welcome_enabled, welcome_title, welcome_message,
        before_start_enabled, before_start_title, before_start_message,
        screening_enabled, participant_id_type, pre_study_questions_enabled, post_study_questions_enabled,
        thanks_enabled, thanks_title, thanks_message)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(study_id) DO UPDATE SET
        welcome_enabled = ?, welcome_title = ?, welcome_message = ?,
        before_start_enabled = ?, before_start_title = ?, before_start_message = ?,
        screening_enabled = ?, participant_id_type = ?, pre_study_questions_enabled = ?, post_study_questions_enabled = ?,
        thanks_enabled = ?, thanks_title = ?, thanks_message = ?
    `, [
      req.params.id, welcome_enabled, welcome_title, welcome_message,
      before_start_enabled, before_start_title, before_start_message,
      screening_enabled, participant_id_type, pre_study_questions_enabled, post_study_questions_enabled,
      thanks_enabled, thanks_title, thanks_message,
      welcome_enabled, welcome_title, welcome_message,
      before_start_enabled, before_start_title, before_start_message,
      screening_enabled, participant_id_type, pre_study_questions_enabled, post_study_questions_enabled,
      thanks_enabled, thanks_title, thanks_message
    ]);
    
    const updated = queryOne(db, 'SELECT * FROM study_flow WHERE study_id = ?', [req.params.id]);
    res.json(updated);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Participants List ─────────────────────────────────────────────────────────

router.get('/:id/participants', async (req, res) => {
  try {
    const db    = await getDb();
    const study = queryOne(db, 'SELECT * FROM studies WHERE id = ?', [req.params.id]);
    if (!study) return res.status(404).json({ error: 'Study not found' });

    const participants = query(db, `
      SELECT * FROM participants WHERE study_id = ? ORDER BY started_at DESC
    `, [req.params.id]);

    const tasks = query(db, 'SELECT id FROM tasks WHERE study_id = ?', [req.params.id]);
    const taskCount = tasks.length;
    const taskIds   = tasks.map(t => t.id);

    const result = participants.map(p => {
      if (taskCount === 0) {
        return { ...p, tasks_completed: 0, tasks_skipped: 0, tasks_successful: 0, total_tasks: 0 };
      }

      const responses = query(db, `
        SELECT r.task_id, r.selected_node_id, re.is_direct_success, re.is_indirect_success, re.is_skipped
        FROM responses r
        LEFT JOIN responses_extended re ON re.response_id = r.id
        WHERE r.participant_id = ?
      `, [p.id]);

      const answered   = responses.filter(r => taskIds.includes(r.task_id));
      const completed  = answered.length;
      const skipped    = answered.filter(r => r.is_skipped).length;
      const successful = answered.filter(r => r.is_direct_success || r.is_indirect_success).length;

      let timeTaken = null;
      if (p.started_at && p.completed_at) {
        const ms = new Date(p.completed_at) - new Date(p.started_at);
        timeTaken = Math.round(ms / 1000);
      }

      return {
        ...p,
        time_taken_seconds: timeTaken,
        tasks_completed:  completed,
        tasks_skipped:    skipped,
        tasks_successful: successful,
        total_tasks:      taskCount
      };
    });

    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
