const { getDb, query, queryOne, run } = require('./database');
const { v4: uuidv4 } = require('uuid');

async function seed() {
  const db = await getDb();

  const existing = queryOne(db, "SELECT COUNT(*) AS count FROM studies WHERE name = 'E-Commerce Navigation Study'");
  if (existing.count > 0) {
    console.log('Database already seeded — skipping.');
    return;
  }

  const token    = uuidv4();
  const studyRes = run(db,
    'INSERT INTO studies (name, description, share_token) VALUES (?, ?, ?)',
    [
      'E-Commerce Navigation Study',
      'A usability study to test how easily users can find key areas of an online shop.',
      token,
    ]
  );
  const studyId = studyRes.lastInsertRowid;

  // Create study metadata
  run(db, `
    INSERT INTO study_metadata (study_id, project_name, folder_name, purpose, participant_requirements, custom_button_text, allow_skip_tasks, randomize_tasks)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    studyId,
    'E-Commerce Research',
    'Navigation Studies',
    'Testing the navigation structure of our online shop',
    'Looking for participants aged 18-65 who shop online regularly',
    'I\'d find it here',
    1,
    0
  ]);

  // Create study phases (default to setup)
  run(db, 'INSERT INTO study_phases (study_id, phase) VALUES (?, ?)', [studyId, 'setup']);

  // Create study flow
  run(db, `
    INSERT INTO study_flow (study_id, welcome_title, welcome_message, thanks_message)
    VALUES (?, ?, ?, ?)
  `, [
    studyId,
    'Welcome',
    'Welcome to our navigation study. We appreciate your participation!',
    'Thanks for participating! Your feedback is invaluable in helping us improve our site.'
  ]);

  const node = (label, parentId, order) =>
    run(db, 'INSERT INTO tree_nodes (study_id, label, parent_id, order_index) VALUES (?, ?, ?, ?)',
      [studyId, label, parentId, order]).lastInsertRowid;

  // Roots
  const home     = node('Home',           null, 0);
  const products = node('Products',       home, 0);
  const account  = node('My Account',     home, 1);
  const help     = node('Help & Support', home, 2);
  const deals    = node('Deals',          home, 3);

  // Products
  const electronics = node('Electronics',   products, 0);
  const clothing    = node('Clothing',       products, 1);
  const homeGarden  = node('Home & Garden', products, 2);

  node('Laptops',  electronics, 0);
  node('Phones',   electronics, 1);
  node('Tablets',  electronics, 2);
  node("Men's",    clothing, 0);
  node("Women's",  clothing, 1);
  node("Kids'",    clothing, 2);
  node('Furniture', homeGarden, 0);
  node('Kitchen',   homeGarden, 1);

  // Account
  const orders  = node('Orders',              account, 0);
  const returns = node('Returns & Exchanges', account, 1);
  node('Profile Settings', account, 2);
  node('Payment Methods',  account, 3);

  // Help
  node('FAQs',           help, 0);
  node('Contact Us',     help, 1);
  const shipping = node('Shipping Info',  help, 2);
  node('Returns Policy', help, 3);

  // Deals
  node('Daily Deals', deals, 0);
  node('Clearance',   deals, 1);

  const laptopsId = queryOne(db, "SELECT id FROM tree_nodes WHERE label = 'Laptops' AND study_id = ?", [studyId]).id;

  // Create tasks with attributes
  const task1 = run(db, 'INSERT INTO tasks (study_id, question, order_index, correct_node_id) VALUES (?, ?, ?, ?)',
    [studyId, 'Where would you go to return a product you recently bought?', 0, returns]).lastInsertRowid;
  const task2 = run(db, 'INSERT INTO tasks (study_id, question, order_index, correct_node_id) VALUES (?, ?, ?, ?)',
    [studyId, 'You want to buy a new laptop. Where would you start looking?', 1, laptopsId]).lastInsertRowid;
  const task3 = run(db, 'INSERT INTO tasks (study_id, question, order_index, correct_node_id) VALUES (?, ?, ?, ?)',
    [studyId, 'You need to find out how long delivery takes. Where would you look?', 2, shipping]).lastInsertRowid;

  // Create task attributes
  run(db, 'INSERT INTO task_attributes (task_id, order_index, max_score) VALUES (?, ?, ?)', [task1, 0, 10]);
  run(db, 'INSERT INTO task_attributes (task_id, order_index, max_score) VALUES (?, ?, ?)', [task2, 1, 10]);
  run(db, 'INSERT INTO task_attributes (task_id, order_index, max_score) VALUES (?, ?, ?)', [task3, 2, 10]);

  console.log('✓ Seeded "E-Commerce Navigation Study"');
  console.log(`  Share token : ${token}`);
  console.log(`  Participant : http://localhost:3001/participate/${token}`);
}

seed().catch(console.error);
