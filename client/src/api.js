const BASE = '/api';

async function json(res) {
  if (res.ok) return res.json();
  const err = await res.json().catch(() => ({ error: res.statusText }));
  return Promise.reject(err);
}

const post  = (url, data) => fetch(url, { method: 'POST',   headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(json);
const put   = (url, data) => fetch(url, { method: 'PUT',    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(json);
const patch = (url, data) => fetch(url, { method: 'PATCH',  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(json);
const del   = (url)       => fetch(url, { method: 'DELETE' }).then(json);

export const api = {
  // Studies
  getStudies:      ()         => fetch(`${BASE}/studies`).then(json),
  getStudy:        (id)       => fetch(`${BASE}/studies/${id}`).then(json),
  getStudyByToken: (token)    => fetch(`${BASE}/studies/share/${token}`).then(json),
  createStudy:     (data)     => post(`${BASE}/studies`, data),
  updateStudy:     (id, data) => put(`${BASE}/studies/${id}`, data),
  deleteStudy:     (id)       => del(`${BASE}/studies/${id}`),

  // Phase
  getPhase:  (id)       => fetch(`${BASE}/studies/${id}/phase`).then(json),
  savePhase: (id, data) => put(`${BASE}/studies/${id}/phase`, data),

  // Metadata
  getMetadata:  (id)       => fetch(`${BASE}/studies/${id}/metadata`).then(json),
  saveMetadata: (id, data) => put(`${BASE}/studies/${id}/metadata`, data),

  // Study flow
  getStudyFlow:  (id)       => fetch(`${BASE}/studies/${id}/flow`).then(json),
  saveStudyFlow: (id, data) => put(`${BASE}/studies/${id}/flow`, data),

  // Participants
  createParticipant:   (study_id, name, email) => post(`${BASE}/participants`, { study_id, name, email }),
  completeParticipant: (id)       => patch(`${BASE}/participants/${id}/complete`, {}),
  excludeParticipant:  (id, excl) => patch(`${BASE}/participants/${id}/exclude`, { excluded: excl }),
  getParticipants:     (studyId)  => fetch(`${BASE}/studies/${studyId}/participants`).then(json),

  // Responses
  saveResponse: (data) => post(`${BASE}/responses`, data),

  // Results (overview / summary)
  getResults:             (id)             => fetch(`${BASE}/studies/${id}/results`).then(json),
  getResultsOverview:     (id)             => fetch(`${BASE}/studies/${id}/results/overview`).then(json),
  getResultsTaskOverview: (id)             => fetch(`${BASE}/studies/${id}/results/task-overview`).then(json),
  getDestinationsOverview:(id)             => fetch(`${BASE}/studies/${id}/results/destinations-overview`).then(json),

  // Per-task analysis
  getTaskAnalysis:    (studyId, taskId) => fetch(`${BASE}/studies/${studyId}/results/task/${taskId}/analysis`).then(json),
  getTaskFirstClicks: (studyId, taskId) => fetch(`${BASE}/studies/${studyId}/results/task/${taskId}/first-clicks`).then(json),
  getTaskPaths:       (studyId, taskId) => fetch(`${BASE}/studies/${studyId}/results/task/${taskId}/paths`).then(json),
  getTaskDestinations:(studyId, taskId) => fetch(`${BASE}/studies/${studyId}/results/task/${taskId}/destinations`).then(json),
};
