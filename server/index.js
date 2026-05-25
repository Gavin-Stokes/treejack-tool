const express = require('express');
const cors    = require('cors');
const path    = require('path');

const studiesRouter      = require('./routes/studies');
const participantsRouter = require('./routes/participants');
const responsesRouter    = require('./routes/responses');
const resultsRouter      = require('./routes/results');

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// ── API routes ────────────────────────────────────────────────────────────────
app.use('/api/studies',      studiesRouter);
app.use('/api/participants', participantsRouter);
app.use('/api/responses',    responsesRouter);
app.use('/api',              resultsRouter);

// ── Serve built React app (production only) ───────────────────────────────────
const fs         = require('fs');
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.get('*', (_req, res) => {
    res.status(200).send('API running. Start the client dev server on port 5173.');
  });
}

app.listen(PORT, () => {
  console.log(`Treejack running on http://localhost:${PORT}`);
});
