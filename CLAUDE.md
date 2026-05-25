# Treejack — Project Reference

Self-hosted UX tree testing tool. Researchers build studies with a navigation tree and tasks; participants navigate the tree and select where they'd find each item; results are analyzed via a three-tab dashboard.

---

## Stack

| Layer    | Tech                          |
|----------|-------------------------------|
| Frontend | React 18, Vite, Tailwind CSS  |
| Backend  | Node.js, Express              |
| Database | sql.js (SQLite in-memory, persisted to `server/treejack.db`) |
| Charts   | recharts                      |

---

## Project structure

```
Treejack/
├── server/
│   ├── index.js           Express entry point (port 3001)
│   ├── database.js        sql.js wrapper, schema, migrations
│   ├── scoring.js         Response scoring logic (direct/indirect/failure)
│   └── routes/
│       ├── studies.js     Study CRUD, phase, metadata, flow, participants list
│       ├── participants.js Create, complete, exclude participants
│       ├── responses.js   Record task responses (triggers scoring)
│       └── results.js     Analytics endpoints (overview, task analysis, paths, etc.)
└── client/
    └── src/
        ├── api.js          All API calls (thin fetch wrappers)
        ├── pages/
        │   ├── HomePage.jsx         Study list + launch
        │   ├── StudyEditorPage.jsx  4-tab editor: Details | Tree | Tasks | Study flow
        │   ├── ParticipantPage.jsx  Participant flow: welcome → instructions → tasks → thanks
        │   └── ResultsPage.jsx      3-tab results: Overview | Participants | Analysis
        └── components/
            ├── admin/
            │   ├── TreeBuilder.jsx              Drag-free tree builder with expand/collapse
            │   └── CorrectDestinationsModal.jsx Tree checkbox picker for correct answers
            ├── participant/
            │   └── TreeNav.jsx                  Drill-down navigation (breadcrumb model)
            └── results/
                └── TreeHeatmap.jsx              Click-frequency tree heatmap
```

---

## Dev commands

```bash
# Server (from server/)
npm run dev          # node --watch index.js on port 3001

# Client (from client/)
npm run dev          # Vite dev server on port 5173 (proxies /api to 3001)
```

---

## Database schema

Key tables and columns:

- **studies** — `id, name, description, share_token, created_at`
- **tasks** — `id, study_id, question, order_index, correct_node_id, correct_destinations (JSON array of node IDs)`
- **tree_nodes** — `id, study_id, label, parent_id, order_index`
- **participants** — `id, study_id, started_at, completed_at, location, device_type, excluded`
- **responses** — `id, participant_id, task_id, selected_node_id, path_taken (JSON), time_taken_seconds`
- **responses_extended** — computed metrics per response: `is_direct_success, is_indirect_success, is_failure, is_skipped, backtrack_count, first_click_node_id, score`
- **study_metadata** — per-study settings: `allow_skip_tasks, randomize_tasks, randomize_tree, custom_button_text, etc.`
- **study_flow** — participant-facing copy: `welcome_enabled/title/message, before_start_*, thanks_*`
- **study_phases** — study lifecycle: `phase (setup|recruit|results), launched_at`

Migrations for new columns are in `database.js` inside the `migrations` array (try/catch each `ALTER TABLE` so existing DBs are safe).

---

## Scoring logic (`server/scoring.js`)

- **Direct success** (score 10): path_taken contains only nodes on the correct ancestor chain, ending at correct_node_id
- **Indirect success** (score 7–9): selected_node_id === correct_node_id but path included detours
- **Indirect failure** (score 3): selected the wrong node but visited the correct node during navigation
- **Direct failure** (score 0): wrong node selected, never visited correct node
- **Skipped** (score 0): no node selected

Task-level score displayed in results = `Math.round(success% × directness% / 1000)`

---

## API routes

### Studies
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/studies` | List all studies |
| GET | `/api/studies/:id` | Study + tasks + nodes |
| GET | `/api/studies/share/:token` | Public share endpoint (includes flow + metadata) |
| POST | `/api/studies` | Create study |
| PUT | `/api/studies/:id` | Update study (replaces tree + tasks) |
| DELETE | `/api/studies/:id` | Delete study and all data |
| GET/PUT | `/api/studies/:id/phase` | Study phase management |
| GET/PUT | `/api/studies/:id/metadata` | Study settings |
| GET/PUT | `/api/studies/:id/flow` | Participant-facing copy |
| GET | `/api/studies/:id/participants` | Participants list with stats |

### Participants
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/participants` | Create participant (captures device_type from UA) |
| PATCH | `/api/participants/:id/complete` | Mark completed |
| PATCH | `/api/participants/:id/exclude` | Include/exclude from results |

### Results
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/studies/:id/results/overview` | Study-level summary metrics |
| GET | `/api/studies/:id/results/task-overview` | Per-task summary table |
| GET | `/api/studies/:id/results/destinations-overview` | Node frequency heatmap |
| GET | `/api/studies/:id/results/task/:taskId/analysis` | Task pie + metrics |
| GET | `/api/studies/:id/results/task/:taskId/first-clicks` | First click analysis |
| GET | `/api/studies/:id/results/task/:taskId/paths` | Path analysis |
| GET | `/api/studies/:id/results/task/:taskId/destinations` | Correct vs incorrect destinations |

---

## Participant flow

1. **Welcome** — welcome_title/message from study_flow (skipped if welcome_enabled=false)
2. **Instructions** — before_start screen (skipped if before_start_enabled=false)
3. **Task intro** — task question + "Start task" button (one per task)
4. **Task** — drill-down TreeNav; participant navigates breadcrumb-style; clicks "I'd find it here" (or custom label) to select current level; optional "Skip task" if allow_skip_tasks=true
5. **Thanks** — thanks_title/message from study_flow

Path is recorded as an array of node IDs visited in order. Timer starts when task begins.

---

## Results dashboard tabs

- **Overview**: Study summary stats (completed, abandoned, success%, directness%, avg time) + task overview table + destinations heatmap
- **Participants**: Table with status, time, device, tasks completed/skipped/successful + exclude toggle
- **Analysis**: Per-task selector → pie chart (direct/indirect success, failure, skipped) + metric cards + first click table + paths table + destinations (correct/incorrect)
