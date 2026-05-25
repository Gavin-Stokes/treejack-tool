# Treejack — Tree Testing Tool

A self-hosted tree testing (tree jack) tool for UX research. Create studies, share a link with participants, and analyse where people go in your navigation hierarchy.

## Stack

| Layer    | Tech                              |
|----------|-----------------------------------|
| Backend  | Node.js · Express · SQLite (better-sqlite3) |
| Frontend | React · Vite · Tailwind CSS       |
| Database | `server/treejack.db` (auto-created on first run) |

---

## Quick start

### 1 — Install dependencies

```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

### 2 — Seed the database (optional but recommended)

Adds a sample *E-Commerce Navigation Study* with a tree and 3 tasks so you can explore the tool immediately.

```bash
cd server
npm run seed
```

### 3 — Run in development (two terminals)

```bash
# Terminal A — backend (port 3001, auto-restarts on file change)
cd server
npm run dev

# Terminal B — frontend (port 5173, hot module reload)
cd client
npm run dev
```

Open **http://localhost:5173**

### 4 — Run in production (single server, one terminal)

```bash
# Build the React app
cd client
npm run build

# Start the server — serves API + built frontend on one port
cd ../server
npm start
```

Open **http://localhost:3001**

Set `PORT=8080` (or any value) in your environment to change the port.

---

## Usage

### Admin panel (`/`)
- Create and manage studies
- Copy the participant share link for each study

### Create / edit a study (`/studies/new`, `/studies/:id/edit`)
1. Enter a study name and optional description
2. **Build the tree** — add root nodes, then nest children under them using *+ child*
3. **Add tasks** — write a question for each task and select the correct node from a dropdown
4. Click **Save Study** — a shareable participant link is generated automatically

> ⚠️ Editing a study deletes all existing response data for that study.

### Participant flow (`/participate/:token`)
- Shown to participants via the share link — no login required
- One task at a time, collapsible tree, progress indicator
- Responses recorded silently in the background

### Results dashboard (`/studies/:id/results`)
- Per-task: success rate, directness score, average time, most common answers
- Full tree with click-frequency heatmap
- **Export CSV** button for raw summary data

---

## Data model

| Table          | Key columns                                                       |
|----------------|-------------------------------------------------------------------|
| `studies`      | `id`, `name`, `description`, `share_token`, `created_at`         |
| `tasks`        | `id`, `study_id`, `question`, `order_index`, `correct_node_id`   |
| `tree_nodes`   | `id`, `study_id`, `label`, `parent_id`, `order_index`            |
| `participants` | `id`, `study_id`, `started_at`, `completed_at`                   |
| `responses`    | `id`, `participant_id`, `task_id`, `selected_node_id`, `path_taken` (JSON), `time_taken_seconds` |

---

## Metrics explained

| Metric | Definition |
|--------|------------|
| **Success rate** | % of participants who selected the correct node |
| **Directness** | % of participants who navigated straight to the correct node without clicking any wrong branches |
| **Avg time** | Mean seconds taken to answer the task |

---

## Backup

All data lives in `server/treejack.db`. Copy this file to back up all studies and responses.
