/**
 * seed-responses.js
 * Adds realistic participant + response data to the existing seeded study.
 * Safe to run multiple times — skips if response data already exists.
 */

const { getDb, query, queryOne, run } = require('./database');
const { calculateResponseMetrics } = require('./scoring');

async function seedResponses() {
  const db = await getDb();

  const study = queryOne(db, "SELECT * FROM studies WHERE name = 'E-Commerce Navigation Study'");
  if (!study) {
    console.error('Study not found. Run "npm run seed" first to create the study.');
    process.exit(1);
  }

  const existingParticipants = query(db, 'SELECT id FROM participants WHERE study_id = ?', [study.id]);
  if (existingParticipants.length > 0) {
    console.log(`Study already has ${existingParticipants.length} participants — skipping.`);
    console.log('Delete treejack.db and re-run "npm run seed && node seed-responses.js" to reset.');
    return;
  }

  const tasks = query(db, 'SELECT * FROM tasks WHERE study_id = ? ORDER BY order_index', [study.id]);
  const nodes = query(db, 'SELECT * FROM tree_nodes WHERE study_id = ?', [study.id]);

  const nodeMap = {};
  nodes.forEach(n => { nodeMap[n.id] = n; });

  const nodeByLabel = {};
  nodes.forEach(n => { nodeByLabel[n.label] = n; });

  // Helper: get node ID by label
  const n = (label) => {
    const node = nodeByLabel[label];
    if (!node) throw new Error(`Node not found: "${label}"`);
    return node.id;
  };

  // Helper: create participant + responses
  const addParticipant = (deviceType, completedAt, taskPaths) => {
    const pRes = run(db,
      `INSERT INTO participants (study_id, started_at, completed_at, device_type)
       VALUES (?, datetime('now', ?), ?, ?)`,
      [study.id,
       `-${Math.floor(Math.random() * 60)} minutes`,
       completedAt ? new Date(Date.now() - Math.random() * 3600000).toISOString() : null,
       deviceType]
    );
    const participantId = pRes.lastInsertRowid;

    taskPaths.forEach(({ taskId, path, selectedNodeId, timeTaken }) => {
      const rRes = run(db,
        'INSERT INTO responses (participant_id, task_id, selected_node_id, path_taken, time_taken_seconds) VALUES (?, ?, ?, ?, ?)',
        [participantId, taskId, selectedNodeId ?? null, JSON.stringify(path), timeTaken]
      );
      const responseId = rRes.lastInsertRowid;
      const response   = queryOne(db, 'SELECT * FROM responses WHERE id = ?', [responseId]);
      const task       = tasks.find(t => t.id === taskId);

      const metrics = calculateResponseMetrics(response, task, nodeMap);
      run(db, `
        INSERT INTO responses_extended
          (response_id, path_json, first_click_node_id, is_direct_success, is_indirect_success,
           is_failure, is_skipped, backtrack_count, time_to_first_click_seconds, score)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        responseId,
        JSON.stringify(path),
        metrics.first_click_node_id,
        metrics.is_direct_success ? 1 : 0,
        metrics.is_indirect_success ? 1 : 0,
        metrics.is_failure ? 1 : 0,
        metrics.is_skipped ? 1 : 0,
        metrics.backtrack_count,
        metrics.time_to_first_click_seconds,
        metrics.score
      ]);
    });

    return participantId;
  };

  const [task1, task2, task3] = tasks; // return, laptop, shipping

  // Paths for each task:
  // task1 correct answer: Returns & Exchanges (under My Account)
  // task2 correct answer: Laptops (under Products > Electronics)
  // task3 correct answer: Shipping Info (under Help & Support)

  const home        = n('Home');
  const account     = n('My Account');
  const returns     = n('Returns & Exchanges');
  const products    = n('Products');
  const electronics = n('Electronics');
  const laptops     = n('Laptops');
  const help        = n('Help & Support');
  const shipping    = n('Shipping Info');
  const deals       = n('Deals');
  const orders      = n('Orders');
  const phones      = n('Phones');
  const faqs        = n('FAQs');
  const contactUs   = n('Contact Us');
  const homeGarden  = n('Home & Garden');

  console.log('Adding 20 participants with varied response patterns…');

  // ── 8 participants who complete everything with varied success/failure ──────

  // P1: All direct success (perfect paths)
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 18 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 22 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 15 },
  ]);

  // P2: All direct success
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 25 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 30 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 20 },
  ]);

  // P3: All direct success
  addParticipant('mobile', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 35 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 45 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 28 },
  ]);

  // P4: Indirect success on task1, direct on others (visited help first then found account)
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [help, account, returns],            selectedNodeId: returns,  timeTaken: 42 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 27 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 18 },
  ]);

  // P5: Indirect success on task2 (went to deals first)
  addParticipant('tablet', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 20 },
    { taskId: task2.id, path: [deals, products, electronics, laptops], selectedNodeId: laptops, timeTaken: 55 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 22 },
  ]);

  // P6: Failure on task1 (selected Orders instead of Returns), success on others
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [account, orders],                   selectedNodeId: orders,   timeTaken: 30 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 25 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 19 },
  ]);

  // P7: Failure on task2 (selected Phones instead of Laptops), visited laptops though
  addParticipant('mobile', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 22 },
    { taskId: task2.id, path: [products, electronics, laptops, phones], selectedNodeId: phones, timeTaken: 48 },
    { taskId: task3.id, path: [help, faqs, shipping],              selectedNodeId: shipping, timeTaken: 38 },
  ]);

  // P8: Skipped task3, success on others
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 28 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 33 },
    { taskId: task3.id, path: [],                                  selectedNodeId: null,     timeTaken: 5 },
  ]);

  // ── More varied participants ──────────────────────────────────────────────

  // P9: Failure on task1 (went to help > returns policy instead)
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [help, n('Returns Policy')],         selectedNodeId: n('Returns Policy'), timeTaken: 28 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 21 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 17 },
  ]);

  // P10: Confusion on task3 (went to FAQs)
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 19 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 26 },
    { taskId: task3.id, path: [help, faqs],                        selectedNodeId: faqs,     timeTaken: 32 },
  ]);

  // P11: All failures (confused user)
  addParticipant('mobile', true, [
    { taskId: task1.id, path: [help, contactUs],                   selectedNodeId: contactUs, timeTaken: 45 },
    { taskId: task2.id, path: [deals, n('Daily Deals')],           selectedNodeId: n('Daily Deals'), timeTaken: 38 },
    { taskId: task3.id, path: [account, n('Profile Settings')],    selectedNodeId: n('Profile Settings'), timeTaken: 40 },
  ]);

  // P12: Indirect failure on task1 (visited returns then picked orders)
  addParticipant('tablet', true, [
    { taskId: task1.id, path: [account, returns, orders],          selectedNodeId: orders,   timeTaken: 52 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 29 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 21 },
  ]);

  // P13: Direct success all tasks
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 16 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 19 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 14 },
  ]);

  // P14: Went via homeGarden for task2, got lost, then found it
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 23 },
    { taskId: task2.id, path: [products, homeGarden, electronics, laptops], selectedNodeId: laptops, timeTaken: 62 },
    { taskId: task3.id, path: [help, contactUs, shipping],         selectedNodeId: shipping, timeTaken: 35 },
  ]);

  // P15: Task3 failure — picked Contact Us
  addParticipant('mobile', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 31 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 28 },
    { taskId: task3.id, path: [help, contactUs],                   selectedNodeId: contactUs, timeTaken: 27 },
  ]);

  // P16: Direct success all tasks
  addParticipant('desktop', true, [
    { taskId: task1.id, path: [account, returns],                  selectedNodeId: returns,  timeTaken: 21 },
    { taskId: task2.id, path: [products, electronics, laptops],    selectedNodeId: laptops,  timeTaken: 24 },
    { taskId: task3.id, path: [help, shipping],                    selectedNodeId: shipping, timeTaken: 18 },
  ]);

  // ── 4 abandoned participants (no completed_at, partial responses) ──────────

  // P17: Abandoned after task1
  const p17 = addParticipant('mobile', false, [
    { taskId: task1.id, path: [account, returns], selectedNodeId: returns, timeTaken: 25 },
  ]);

  // P18: Abandoned immediately (no responses)
  const pRes18 = run(db,
    `INSERT INTO participants (study_id, started_at, device_type) VALUES (?, datetime('now', '-5 minutes'), ?)`,
    [study.id, 'desktop']
  );

  // P19: Abandoned after 2 tasks
  addParticipant('tablet', false, [
    { taskId: task1.id, path: [help, account, returns], selectedNodeId: returns, timeTaken: 40 },
    { taskId: task2.id, path: [products, electronics, phones], selectedNodeId: phones, timeTaken: 35 },
  ]);

  // P20: Abandoned after task1
  addParticipant('mobile', false, [
    { taskId: task1.id, path: [deals, account, returns], selectedNodeId: returns, timeTaken: 55 },
  ]);

  // Summary
  const participantCount = query(db, 'SELECT id FROM participants WHERE study_id = ?', [study.id]).length;
  const responseCount    = query(db, 'SELECT r.id FROM responses r JOIN tasks t ON t.id = r.task_id WHERE t.study_id = ?', [study.id]).length;
  const extendedCount    = query(db, 'SELECT re.id FROM responses_extended re JOIN responses r ON r.id = re.response_id JOIN tasks t ON t.id = r.task_id WHERE t.study_id = ?', [study.id]).length;

  console.log('');
  console.log('✓ Seed complete');
  console.log(`  Participants  : ${participantCount}`);
  console.log(`  Responses     : ${responseCount}`);
  console.log(`  Extended rows : ${extendedCount}`);
  console.log(`  Share token   : ${study.share_token}`);
  console.log(`  Participant URL: http://localhost:5173/participate/${study.share_token}`);
  console.log(`  Results URL    : http://localhost:5173/results/${study.id}`);
}

seedResponses().catch(console.error);
