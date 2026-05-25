import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from '../api';
import TreeHeatmap from '../components/results/TreeHeatmap';

const TABS = ['Overview', 'Participants', 'Analysis'];

export default function ResultsPage() {
  const { id } = useParams();

  const [activeTab,    setActiveTab]    = useState('Overview');
  const [study,        setStudy]        = useState(null);
  const [tasks,        setTasks]        = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');

  const [overview,        setOverview]        = useState(null);
  const [taskOverview,    setTaskOverview]    = useState([]);
  const [destOverview,    setDestOverview]    = useState([]);
  const [nodes,           setNodes]           = useState([]);

  const [participants,        setParticipants]        = useState([]);
  const [participantsLoaded,  setParticipantsLoaded]  = useState(false);

  const [activeTaskIdx,   setActiveTaskIdx]   = useState(0);
  const [taskAnalysis,    setTaskAnalysis]    = useState({});
  const [firstClicks,     setFirstClicks]     = useState({});
  const [paths,           setPaths]           = useState({});
  const [destinations,    setDestinations]    = useState({});
  const [analysisLoading, setAnalysisLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      api.getStudy(id),
      api.getResultsOverview(id),
      api.getResultsTaskOverview(id),
      api.getDestinationsOverview(id),
    ]).then(([{ study: s, tasks: t, nodes: n }, ov, tov, dov]) => {
      setStudy(s);
      setTasks(t);
      setNodes(n);
      setOverview(ov);
      setTaskOverview(tov);
      setDestOverview(dov);
    }).catch(() => setError('Failed to load results.')).finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (activeTab !== 'Participants' || participantsLoaded) return;
    api.getParticipants(id).then(p => {
      setParticipants(p);
      setParticipantsLoaded(true);
    });
  }, [activeTab, id, participantsLoaded]);

  const loadTaskAnalysis = useCallback(async (taskId) => {
    if (taskAnalysis[taskId]) return;
    setAnalysisLoading(true);
    const [analysis, clicks, pathData, dests] = await Promise.all([
      api.getTaskAnalysis(id, taskId),
      api.getTaskFirstClicks(id, taskId),
      api.getTaskPaths(id, taskId),
      api.getTaskDestinations(id, taskId),
    ]);
    setTaskAnalysis(prev => ({ ...prev, [taskId]: analysis }));
    setFirstClicks( prev => ({ ...prev, [taskId]: clicks }));
    setPaths(       prev => ({ ...prev, [taskId]: pathData }));
    setDestinations(prev => ({ ...prev, [taskId]: dests }));
    setAnalysisLoading(false);
  }, [id, taskAnalysis]);

  useEffect(() => {
    if (activeTab !== 'Analysis' || tasks.length === 0) return;
    const taskId = tasks[activeTaskIdx]?.id;
    if (taskId) loadTaskAnalysis(taskId);
  }, [activeTab, activeTaskIdx, tasks, loadTaskAnalysis]);

  const toggleExclude = async (p) => {
    const newVal = !p.excluded;
    await api.excludeParticipant(p.id, newVal);
    setParticipants(prev => prev.map(x => x.id === p.id ? { ...x, excluded: newVal ? 1 : 0 } : x));
  };

  if (loading) return (
    <Centered>
      <p style={{ color: 'var(--color-text-secondary)' }}>Loading results…</p>
    </Centered>
  );
  if (error) return (
    <Centered>
      <p style={{ color: '#dc2626' }}>{error}</p>
    </Centered>
  );

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--color-bg-page)', fontFamily: 'var(--font-primary)' }}>
      {/* Header */}
      <header style={{ backgroundColor: 'var(--color-bg-header)' }} className="sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-4">
          <Link
            to="/"
            className="text-sm hover:opacity-80 transition-opacity shrink-0"
            style={{ color: 'rgba(255,255,255,0.8)' }}
          >
            Back
          </Link>
          <span style={{ color: 'rgba(255,255,255,0.4)' }}>/</span>
          <div className="min-w-0">
            <h1 className="text-base font-semibold truncate" style={{ color: '#fff' }}>
              {study?.name}
            </h1>
            <p className="text-xs" style={{ color: 'rgba(255,255,255,0.65)' }}>
              {overview?.participants_completed ?? 0} completed
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div
          className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-1"
          style={{ borderTop: '1px solid rgba(255,255,255,0.15)' }}
        >
          {TABS.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className="px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors"
              style={activeTab === tab
                ? { borderBottomColor: '#fff', color: '#fff' }
                : { borderBottomColor: 'transparent', color: 'rgba(255,255,255,0.65)' }
              }
            >
              {tab}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* Overview tab */}
        {activeTab === 'Overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <StatCard label="Completed"  value={overview?.participants_completed ?? '—'} />
              <StatCard label="Abandoned"  value={overview?.participants_abandoned  ?? '—'} />
              <StatCard label="Success"    value={pct(overview?.overall_success_percent)}    accent="green"  threshold={70} />
              <StatCard label="Directness" value={pct(overview?.overall_directness_percent)} accent="teal"   threshold={70} />
              <StatCard label="Avg time"   value={fmtTime(overview?.average_time_seconds)}  />
            </div>

            {taskOverview.length > 0 && (
              <div
                className="overflow-hidden"
                style={{
                  backgroundColor: 'var(--color-bg-card)',
                  borderRadius: 'var(--radius-card)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div
                  className="px-5 py-4"
                  style={{ borderBottom: '1px solid var(--color-border-light)' }}
                >
                  <h2 className="font-semibold" style={{ color: 'var(--color-text-heading)' }}>Task overview</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead style={{ backgroundColor: 'var(--color-neutral-100)' }}>
                      <tr>
                        {['#', 'Question', 'Success', 'Directness', 'Score', 'Responses'].map((h, i) => (
                          <th
                            key={h}
                            className={`py-3 font-medium text-xs uppercase tracking-wide ${i < 2 ? 'text-left px-5' : 'text-center px-4'}`}
                            style={{ color: 'var(--color-text-secondary)' }}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {taskOverview.map((t, i) => (
                        <tr
                          key={t.task_id}
                          style={{ borderTop: i === 0 ? 'none' : '1px solid var(--color-border-light)' }}
                        >
                          <td className="px-5 py-3 font-medium" style={{ color: 'var(--color-text-secondary)' }}>{i + 1}</td>
                          <td className="px-5 py-3 max-w-xs truncate" style={{ color: 'var(--color-text-primary)' }}>{t.question}</td>
                          <td className="px-4 py-3 text-center"><PctBadge value={t.success_percent} /></td>
                          <td className="px-4 py-3 text-center"><PctBadge value={t.directness_percent} /></td>
                          <td className="px-4 py-3 text-center font-medium" style={{ color: 'var(--color-text-primary)' }}>{t.score}</td>
                          <td className="px-4 py-3 text-center" style={{ color: 'var(--color-text-secondary)' }}>{t.total_responses}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {destOverview.length > 0 && (
              <div
                className="p-5"
                style={{
                  backgroundColor: 'var(--color-bg-card)',
                  borderRadius: 'var(--radius-card)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <h2 className="font-semibold mb-1" style={{ color: 'var(--color-text-heading)' }}>Destinations overview</h2>
                <p className="text-xs mb-4" style={{ color: 'var(--color-text-secondary)' }}>
                  Nodes selected across all tasks. Green = correct, red = incorrect.
                </p>
                <TreeHeatmap
                  nodes={nodes}
                  clickCounts={Object.fromEntries(destOverview.map(d => [d.node_id, d.total_count]))}
                  selectCounts={Object.fromEntries(destOverview.map(d => [d.node_id, d.total_count]))}
                  correctNodeId={null}
                  totalParticipants={overview?.participants_completed ?? 1}
                  overrideColors={Object.fromEntries(
                    destOverview.flatMap(d => [
                      ...(d.correct_count > 0   ? [[d.node_id, 'correct']]   : []),
                      ...(d.incorrect_count > 0  ? [[d.node_id, 'incorrect']] : []),
                    ])
                  )}
                />
              </div>
            )}
          </div>
        )}

        {/* Participants tab */}
        {activeTab === 'Participants' && (
          <div
            className="overflow-hidden"
            style={{
              backgroundColor: 'var(--color-bg-card)',
              borderRadius: 'var(--radius-card)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div
              className="px-5 py-4 flex items-center justify-between"
              style={{ borderBottom: '1px solid var(--color-border-light)' }}
            >
              <div>
                <h2 className="font-semibold" style={{ color: 'var(--color-text-heading)' }}>Participants</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>{participants.length} total</p>
              </div>
            </div>
            {!participantsLoaded ? (
              <p className="text-sm p-6" style={{ color: 'var(--color-text-secondary)' }}>Loading…</p>
            ) : participants.length === 0 ? (
              <p className="text-sm p-6" style={{ color: 'var(--color-text-secondary)' }}>No participants yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead style={{ backgroundColor: 'var(--color-neutral-100)' }}>
                    <tr>
                      {['#', 'Name', 'Email', 'Started', 'Time', 'Status', 'Device', 'Tasks', 'Successful', 'Skipped', 'Actions'].map((h, i) => (
                        <th
                          key={h}
                          className={`py-3 font-medium text-xs uppercase tracking-wide ${i < 7 ? 'text-left px-5' : 'text-center px-4'} ${h === 'Actions' ? 'sr-only' : ''}`}
                          style={{ color: 'var(--color-text-secondary)' }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {participants.map((p, i) => (
                      <tr
                        key={p.id}
                        style={{
                          borderTop: i === 0 ? 'none' : '1px solid var(--color-border-light)',
                          opacity: p.excluded ? 0.4 : 1,
                        }}
                      >
                        <td className="px-5 py-3" style={{ color: 'var(--color-text-secondary)' }}>{i + 1}</td>
                        <td className="px-5 py-3" style={{ color: 'var(--color-text-primary)' }}>
                          {p.name && p.name !== 'Not Provided'
                            ? p.name
                            : <span style={{ color: 'var(--color-text-secondary)' }}>—</span>}
                        </td>
                        <td className="px-5 py-3" style={{ color: 'var(--color-text-primary)' }}>
                          {p.email && p.email !== 'Not Provided'
                            ? p.email
                            : <span style={{ color: 'var(--color-text-secondary)' }}>—</span>}
                        </td>
                        <td className="px-5 py-3" style={{ color: 'var(--color-text-primary)' }}>{fmtDate(p.started_at)}</td>
                        <td className="px-5 py-3" style={{ color: 'var(--color-text-primary)' }}>{fmtTime(p.time_taken_seconds)}</td>
                        <td className="px-5 py-3">
                          {p.completed_at
                            ? <StatusPill color="green">Completed</StatusPill>
                            : <StatusPill color="grey">Abandoned</StatusPill>
                          }
                        </td>
                        <td className="px-5 py-3 capitalize" style={{ color: 'var(--color-text-secondary)' }}>{p.device_type ?? '—'}</td>
                        <td className="px-4 py-3 text-center" style={{ color: 'var(--color-text-primary)' }}>{p.tasks_completed}/{p.total_tasks}</td>
                        <td className="px-4 py-3 text-center" style={{ color: 'var(--color-text-primary)' }}>{p.tasks_successful}</td>
                        <td className="px-4 py-3 text-center" style={{ color: 'var(--color-text-secondary)' }}>{p.tasks_skipped}</td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => toggleExclude(p)}
                            className="text-xs px-2 py-1 transition-opacity hover:opacity-80"
                            style={{
                              border: `1px solid ${p.excluded ? 'var(--color-green-800)' : 'var(--color-border-light)'}`,
                              borderRadius: 'var(--radius-btn)',
                              color: p.excluded ? 'var(--color-green-800)' : 'var(--color-text-secondary)',
                              backgroundColor: '#fff',
                            }}
                          >
                            {p.excluded ? 'Include' : 'Exclude'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Analysis tab */}
        {activeTab === 'Analysis' && (
          <div className="space-y-6">
            {tasks.length === 0 ? (
              <p style={{ color: 'var(--color-text-secondary)' }}>No tasks in this study.</p>
            ) : (
              <>
                {/* Task selector */}
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {tasks.map((t, i) => (
                    <button
                      key={t.id}
                      onClick={() => setActiveTaskIdx(i)}
                      className="shrink-0 px-4 py-2 text-sm font-medium transition-opacity hover:opacity-80"
                      style={activeTaskIdx === i
                        ? {
                            backgroundColor: 'var(--color-btn-primary-bg)',
                            color: '#fff',
                            borderRadius: 'var(--radius-btn)',
                          }
                        : {
                            backgroundColor: '#fff',
                            border: '1px solid var(--color-border-light)',
                            color: 'var(--color-text-primary)',
                            borderRadius: 'var(--radius-btn)',
                          }
                      }
                    >
                      Task {i + 1}
                    </button>
                  ))}
                </div>

                <TaskAnalysisPanel
                  task={tasks[activeTaskIdx]}
                  analysis={taskAnalysis[tasks[activeTaskIdx]?.id]}
                  firstClicks={firstClicks[tasks[activeTaskIdx]?.id]}
                  paths={paths[tasks[activeTaskIdx]?.id]}
                  destinations={destinations[tasks[activeTaskIdx]?.id]}
                  nodes={nodes}
                  loading={analysisLoading}
                />
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

// ── Task Analysis Panel ───────────────────────────────────────────────────────

function TaskAnalysisPanel({ task, analysis, firstClicks, paths, destinations, nodes, loading }) {
  if (loading || !analysis) {
    return (
      <p className="text-sm py-8 text-center" style={{ color: 'var(--color-text-secondary)' }}>
        Loading analysis…
      </p>
    );
  }

  const nodeMap = {};
  nodes.forEach(n => { nodeMap[n.id] = n; });

  const directCount   = Math.round((analysis.directness_percent / 100) * analysis.total_responses);
  const indirectCount = analysis.success.count - directCount;
  const pieDataFixed  = [
    { name: 'Direct success',   value: Math.max(0, directCount),   color: '#00875F' },
    { name: 'Indirect success', value: Math.max(0, indirectCount), color: '#95D1B0' },
    { name: 'Failure',          value: analysis.fail.count,         color: '#dc2626' },
    { name: 'Skipped',          value: analysis.skip.count,         color: '#CCCCCC' },
  ].filter(d => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Task question */}
      <div
        className="p-5"
        style={{
          backgroundColor: 'var(--color-bg-card)',
          borderRadius: 'var(--radius-card)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <p
          className="text-xs font-semibold uppercase tracking-wide mb-1"
          style={{ color: 'var(--color-text-secondary)' }}
        >
          Task question
        </p>
        <p className="font-medium" style={{ color: 'var(--color-text-primary)' }}>{task?.question}</p>
      </div>

      {/* Pie + metrics row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Pie chart */}
        <div
          className="p-5"
          style={{
            backgroundColor: 'var(--color-bg-card)',
            borderRadius: 'var(--radius-card)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <h3 className="font-semibold mb-4" style={{ color: 'var(--color-text-heading)' }}>Task results</h3>
          {pieDataFixed.length === 0
            ? <p className="text-sm text-center py-6" style={{ color: 'var(--color-text-secondary)' }}>No responses yet.</p>
            : (
              <div className="flex items-center gap-6">
                <div style={{ width: 160, height: 160 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={pieDataFixed}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {pieDataFixed.map((entry, index) => (
                          <Cell key={index} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v, n) => [`${v} (${Math.round(v / analysis.total_responses * 100)}%)`, n]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {pieDataFixed.map(d => (
                    <div key={d.name} className="flex items-center gap-2">
                      <span className="w-3 h-3 shrink-0" style={{ backgroundColor: d.color, borderRadius: '2px' }} />
                      <span className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>{d.name}</span>
                      <span className="text-xs ml-auto pl-4" style={{ color: 'var(--color-text-secondary)' }}>
                        {Math.round(d.value / analysis.total_responses * 100)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )
          }
        </div>

        {/* Metric cards */}
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Success"    value={pct(analysis.success.percent)}     accent="green" threshold={70} />
          <StatCard label="Directness" value={pct(analysis.directness_percent)}  accent="teal"  threshold={70} />
          <StatCard label="Score"      value={`${analysis.score_10}/10`} />
          <StatCard label="Avg time"   value={fmtTime(analysis.average_time_seconds)} />
        </div>
      </div>

      {/* First clicks */}
      {firstClicks && firstClicks.length > 0 && (
        <div
          className="overflow-hidden"
          style={{
            backgroundColor: 'var(--color-bg-card)',
            borderRadius: 'var(--radius-card)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--color-border-light)' }}>
            <h3 className="font-semibold" style={{ color: 'var(--color-text-heading)' }}>First click</h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
              Whether the first node each participant clicked was on the correct path to the answer
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead style={{ backgroundColor: 'var(--color-neutral-100)' }}>
                <tr>
                  {['Path', 'On correct path', 'Clicked first', 'Visited during task'].map((h, i) => (
                    <th
                      key={h}
                      className={`py-3 font-medium text-xs uppercase tracking-wide ${i === 0 ? 'text-left px-5' : 'text-center px-4'}`}
                      style={{ color: 'var(--color-text-secondary)' }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...firstClicks].sort((a, b) => b.clicked_first_count - a.clicked_first_count).map((fc, i) => (
                  <tr key={fc.first_click_node_id} style={{ borderTop: i === 0 ? 'none' : '1px solid var(--color-border-light)' }}>
                    <td className="px-5 py-3 font-mono text-xs" style={{ color: 'var(--color-text-primary)' }}>
                      {(fc.path ?? []).join(' › ')}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {fc.correct_first_click === 'Yes'
                        ? <StatusPill color="green">Yes</StatusPill>
                        : <StatusPill color="red">No</StatusPill>
                      }
                    </td>
                    <td className="px-4 py-3 text-center" style={{ color: 'var(--color-text-primary)' }}>
                      {fc.clicked_first_count} ({fc.clicked_first_percent}%)
                    </td>
                    <td className="px-4 py-3 text-center" style={{ color: 'var(--color-text-secondary)' }}>
                      {fc.clicked_during_task_count} ({fc.clicked_during_task_percent}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Paths */}
      {paths && paths.length > 0 && (
        <div
          className="overflow-hidden"
          style={{
            backgroundColor: 'var(--color-bg-card)',
            borderRadius: 'var(--radius-card)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--color-border-light)' }}>
            <h3 className="font-semibold" style={{ color: 'var(--color-text-heading)' }}>Participant paths</h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
              Green nodes are on the correct path; red nodes are wrong turns
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead style={{ backgroundColor: 'var(--color-neutral-100)' }}>
                <tr>
                  {['Path taken', 'Outcome', 'Count', '%'].map((h, i) => (
                    <th
                      key={h}
                      className={`py-3 font-medium text-xs uppercase tracking-wide ${i === 0 ? 'text-left px-5' : 'text-center px-4'}`}
                      style={{ color: 'var(--color-text-secondary)' }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...paths].sort((a, b) => b.participant_count - a.participant_count).map((p, i) => (
                  <tr key={i} style={{ borderTop: i === 0 ? 'none' : '1px solid var(--color-border-light)' }}>
                    <td className="px-5 py-3 max-w-lg">
                      {(!p.steps || p.steps.length === 0)
                        ? <span style={{ color: 'var(--color-text-secondary)', fontStyle: 'italic', fontSize: '0.75rem' }}>(empty)</span>
                        : (
                          <span className="font-mono text-xs flex flex-wrap items-center gap-y-1">
                            {p.steps.map((step, si) => (
                              <span key={si} className="flex items-center">
                                {si > 0 && (
                                  <span className="mx-1" style={{ color: 'var(--color-text-secondary)' }}>›</span>
                                )}
                                <span
                                  className="px-1.5 py-0.5 rounded"
                                  style={step.on_correct_path
                                    ? { backgroundColor: 'var(--color-green-50)', color: 'var(--color-green-900)', fontWeight: 500 }
                                    : { backgroundColor: '#fef2f2', color: '#991b1b' }
                                  }
                                >
                                  {step.label}
                                </span>
                              </span>
                            ))}
                          </span>
                        )
                      }
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ResultBadge result={p.result} />
                    </td>
                    <td className="px-4 py-3 text-center" style={{ color: 'var(--color-text-primary)' }}>{p.participant_count}</td>
                    <td className="px-4 py-3 text-center" style={{ color: 'var(--color-text-secondary)' }}>{p.participant_percent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Destinations */}
      {destinations && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DestTable title="Correct destinations"   items={destinations.correct_destinations}   color="green" />
          <DestTable title="Incorrect destinations" items={destinations.incorrect_destinations} color="red"   />
        </div>
      )}
    </div>
  );
}

// ── Destination table ─────────────────────────────────────────────────────────

function DestTable({ title, items = [], color }) {
  return (
    <div
      className="overflow-hidden"
      style={{
        backgroundColor: 'var(--color-bg-card)',
        borderRadius: 'var(--radius-card)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="px-5 py-3" style={{ borderBottom: '1px solid var(--color-border-light)' }}>
        <h3 className="font-semibold text-sm" style={{ color: 'var(--color-text-heading)' }}>{title}</h3>
      </div>
      {items.length === 0
        ? <p className="text-xs p-4" style={{ color: 'var(--color-text-secondary)' }}>None</p>
        : (
          <div>
            {items.sort((a, b) => b.participant_count - a.participant_count).map((d, i) => (
              <div
                key={d.node_id}
                className="flex items-center gap-3 px-5 py-3"
                style={{ borderTop: i === 0 ? 'none' : '1px solid var(--color-border-light)' }}
              >
                <span className="flex-1 text-sm" style={{ color: 'var(--color-text-primary)' }}>{d.label}</span>
                <span
                  className="text-xs px-2 py-0.5 font-medium"
                  style={{
                    backgroundColor: color === 'green' ? 'var(--color-green-50)' : '#fef2f2',
                    color: color === 'green' ? 'var(--color-green-900)' : '#991b1b',
                    border: `1px solid ${color === 'green' ? 'var(--color-green-150)' : '#fca5a5'}`,
                    borderRadius: 'var(--radius-pill)',
                  }}
                >
                  {d.participant_count} ({d.participant_percent}%)
                </span>
              </div>
            ))}
          </div>
        )
      }
    </div>
  );
}

// ── Small helpers ─────────────────────────────────────────────────────────────

function Centered({ children }) {
  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{ backgroundColor: 'var(--color-bg-page)', fontFamily: 'var(--font-primary)' }}
    >
      {children}
    </div>
  );
}

function StatCard({ label, value, accent, threshold }) {
  const isHigh = threshold != null && typeof value === 'string' && parseInt(value) >= threshold;
  const accentBg = isHigh && accent === 'green' ? 'var(--color-green-50)'
    : isHigh && accent === 'teal' ? 'var(--color-green-50)'
    : 'var(--color-bg-card)';
  const accentText = isHigh ? 'var(--color-green-900)' : 'var(--color-text-primary)';

  return (
    <div
      className="p-4"
      style={{
        backgroundColor: accentBg,
        borderRadius: 'var(--radius-card)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <p className="text-xs mb-1" style={{ color: 'var(--color-text-secondary)' }}>{label}</p>
      <p className="text-2xl font-bold" style={{ color: accentText }}>{value ?? '—'}</p>
    </div>
  );
}

function PctBadge({ value }) {
  const bg    = value >= 70 ? 'var(--color-green-50)'  : value >= 40 ? '#fffbeb' : '#fef2f2';
  const color = value >= 70 ? 'var(--color-green-900)' : value >= 40 ? '#92400e' : '#991b1b';
  return (
    <span
      className="text-xs font-medium px-2 py-0.5"
      style={{ backgroundColor: bg, color, borderRadius: 'var(--radius-pill)' }}
    >
      {value}%
    </span>
  );
}

function StatusPill({ color, children }) {
  const bg    = color === 'green' ? 'var(--color-green-50)'  : color === 'red' ? '#fef2f2' : 'var(--color-neutral-100)';
  const text  = color === 'green' ? 'var(--color-green-900)' : color === 'red' ? '#991b1b' : 'var(--color-text-secondary)';
  return (
    <span className="text-xs px-2 py-0.5" style={{ backgroundColor: bg, color: text, borderRadius: 'var(--radius-pill)' }}>
      {children}
    </span>
  );
}

function ResultBadge({ result }) {
  const map = {
    direct_success:   { label: 'Direct success',   bg: 'var(--color-green-50)',  color: 'var(--color-green-900)' },
    indirect_success: { label: 'Indirect success', bg: 'var(--color-green-150)', color: 'var(--color-green-900)' },
    failure:          { label: 'Failure',           bg: '#fef2f2',                color: '#991b1b'                },
  };
  const { label, bg, color } = map[result] ?? { label: result, bg: 'var(--color-neutral-100)', color: 'var(--color-text-secondary)' };
  return (
    <span className="text-xs px-2 py-0.5 font-medium" style={{ backgroundColor: bg, color, borderRadius: 'var(--radius-pill)' }}>
      {label}
    </span>
  );
}

function pct(v) {
  if (v == null) return '—';
  return `${v}%`;
}

function fmtTime(seconds) {
  if (!seconds) return '—';
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

function fmtDate(dt) {
  if (!dt) return '—';
  return new Date(dt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
