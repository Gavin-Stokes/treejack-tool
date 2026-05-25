const initSqlJs = require('sql.js');
const fs        = require('fs');
const path      = require('path');

const DB_PATH = path.join(__dirname, 'treejack.db');

// sql.js is async — we expose a promise that resolves to the db instance
// and a `save()` helper that persists to disk after writes.

let _db = null;

async function getDb() {
  if (_db) return _db;
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    _db = new SQL.Database(fileBuffer);
  } else {
    _db = new SQL.Database();
  }

  _db.run(`PRAGMA foreign_keys = ON;`);

  _db.run(`
    CREATE TABLE IF NOT EXISTS studies (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT    NOT NULL,
      description TEXT    NOT NULL DEFAULT '',
      share_token TEXT    UNIQUE NOT NULL,
      created_at  DATETIME DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      study_id              INTEGER NOT NULL,
      question              TEXT    NOT NULL,
      order_index           INTEGER NOT NULL DEFAULT 0,
      correct_node_id       INTEGER,
      correct_destinations  TEXT DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS tree_nodes (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      study_id    INTEGER NOT NULL,
      label       TEXT    NOT NULL,
      parent_id   INTEGER,
      order_index INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS participants (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      study_id            INTEGER NOT NULL,
      started_at          DATETIME DEFAULT (datetime('now')),
      completed_at        DATETIME,
      question_responses  TEXT,
      location            TEXT,
      device_type         TEXT
    );

    CREATE TABLE IF NOT EXISTS responses (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      participant_id      INTEGER NOT NULL,
      task_id             INTEGER NOT NULL,
      selected_node_id    INTEGER,
      path_taken          TEXT    NOT NULL DEFAULT '[]',
      time_taken_seconds  REAL
    );

    CREATE TABLE IF NOT EXISTS study_metadata (
      id                       INTEGER PRIMARY KEY AUTOINCREMENT,
      study_id                 INTEGER NOT NULL UNIQUE,
      project_name             TEXT DEFAULT 'Default project',
      folder_name              TEXT DEFAULT 'Default folder',
      purpose                  TEXT,
      participant_requirements TEXT,
      files_attachments        TEXT,
      allow_skip_tasks         BOOLEAN DEFAULT 0,
      randomize_tasks          BOOLEAN DEFAULT 0,
      randomize_tree           BOOLEAN DEFAULT 0,
      dont_randomize_first_task BOOLEAN DEFAULT 0,
      custom_button_text       TEXT DEFAULT 'I''d find it here',
      FOREIGN KEY (study_id) REFERENCES studies(id)
    );

    CREATE TABLE IF NOT EXISTS study_phases (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      study_id           INTEGER NOT NULL UNIQUE,
      phase              TEXT DEFAULT 'setup',
      tree_completed     BOOLEAN DEFAULT 0,
      tasks_completed    BOOLEAN DEFAULT 0,
      study_flow_completed BOOLEAN DEFAULT 0,
      launched_at        DATETIME,
      FOREIGN KEY (study_id) REFERENCES studies(id)
    );

    CREATE TABLE IF NOT EXISTS study_flow (
      id                        INTEGER PRIMARY KEY AUTOINCREMENT,
      study_id                  INTEGER NOT NULL UNIQUE,
      welcome_enabled           BOOLEAN DEFAULT 1,
      welcome_title             TEXT DEFAULT 'Welcome',
      welcome_message           TEXT,
      before_start_enabled      BOOLEAN DEFAULT 0,
      before_start_title        TEXT DEFAULT 'Before you start',
      before_start_message      TEXT,
      screening_enabled         BOOLEAN DEFAULT 0,
      participant_id_type       TEXT DEFAULT 'anonymous',
      pre_study_questions_enabled BOOLEAN DEFAULT 0,
      post_study_questions_enabled BOOLEAN DEFAULT 0,
      thanks_enabled            BOOLEAN DEFAULT 1,
      thanks_title              TEXT DEFAULT 'Thanks',
      thanks_message            TEXT,
      FOREIGN KEY (study_id) REFERENCES studies(id)
    );

    CREATE TABLE IF NOT EXISTS task_attributes (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id             INTEGER NOT NULL UNIQUE,
      order_index         INTEGER DEFAULT 0,
      post_task_questions TEXT,
      max_score           INTEGER DEFAULT 10,
      FOREIGN KEY (task_id) REFERENCES tasks(id)
    );

    CREATE TABLE IF NOT EXISTS responses_extended (
      id                       INTEGER PRIMARY KEY AUTOINCREMENT,
      response_id              INTEGER NOT NULL UNIQUE,
      path_json                TEXT NOT NULL,
      first_click_node_id      INTEGER,
      is_direct_success        BOOLEAN,
      is_indirect_success      BOOLEAN,
      is_failure               BOOLEAN,
      is_skipped               BOOLEAN,
      backtrack_count          INTEGER DEFAULT 0,
      time_to_first_click_seconds REAL,
      score                    INTEGER DEFAULT 0,
      FOREIGN KEY (response_id) REFERENCES responses(id),
      FOREIGN KEY (first_click_node_id) REFERENCES tree_nodes(id)
    );

    CREATE INDEX IF NOT EXISTS idx_studies_id ON studies(id);
    CREATE INDEX IF NOT EXISTS idx_tasks_study_id ON tasks(study_id);
    CREATE INDEX IF NOT EXISTS idx_tree_nodes_study_id ON tree_nodes(study_id);
    CREATE INDEX IF NOT EXISTS idx_participants_study_id ON participants(study_id);
    CREATE INDEX IF NOT EXISTS idx_responses_participant_id ON responses(participant_id);
    CREATE INDEX IF NOT EXISTS idx_responses_extended_response_id ON responses_extended(response_id);
  `);

  // Migrations for columns added after initial schema
  const migrations = [
    // participants
    'ALTER TABLE participants ADD COLUMN excluded INTEGER DEFAULT 0',
    'ALTER TABLE participants ADD COLUMN device_type TEXT',
    'ALTER TABLE participants ADD COLUMN location TEXT',
    "ALTER TABLE participants ADD COLUMN name TEXT DEFAULT 'Not Provided'",
    "ALTER TABLE participants ADD COLUMN email TEXT DEFAULT 'Not Provided'",
    // tasks
    "ALTER TABLE tasks ADD COLUMN correct_destinations TEXT DEFAULT '[]'",
  ];
  for (const migration of migrations) {
    try { _db.run(migration); } catch (_) { /* column already exists */ }
  }

  save();
  return _db;
}

function save() {
  if (!_db) return;
  const data = _db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// Synchronous-style helpers that match the better-sqlite3 API used in routes,
// wrapping sql.js which uses a slightly different interface.

function query(db, sql, params = []) {
  const stmt   = db.prepare(sql);
  const rows   = [];
  stmt.bind(params);
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function queryOne(db, sql, params = []) {
  return query(db, sql, params)[0] ?? null;
}

function run(db, sql, params = []) {
  db.run(sql, params);
  const row = queryOne(db, 'SELECT last_insert_rowid() AS id');
  save();
  return { lastInsertRowid: row?.id ?? null };
}

module.exports = { getDb, query, queryOne, run, save };
