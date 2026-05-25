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

  // Overview tab data
  const [overview,        setOverview]        = useState(null);
  const [taskOverview,    setTaskOverview]    = useState([]);
  const [destOverview,    setDestOverview]    = useState([]);
  const [nodes,           setNodes]           = useState([]);

  // Participants tab data
  const [participants, setParticipants] = useState([]);
  const [participantsLoaded, setParticipantsLoaded] = useState(false);

  // Analysis tab data
  const [activeTaskIdx,  setActiveTaskIdx]  = useState(0);
  const [taskAnalysis,   setTaskAnalysis]   = useState({});
  const [firstClicks,    setFirstClicks]    = useState({});
  const [paths,          setPaths]          = useState({});
  const [destinations,   setDestinations]   = useState({});
  const [analysisLoading, setAnalysisLoading] = useState(false);

  // Initial load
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

  // Load participants when tab opens
  useEffect(() => {
    if (activeTab !== 'Participants' || participantsLoaded) return;
    api.getParticipants(id).then(p => {
      setParticipants(p);
      setParticipantsLoaded(true);
    });
  }, [activeTab, id, participantsLoaded]);

  // Load per-task analysis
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

  if (loading) return <Centered><p className="text-gray-400">Loading results…</p></Centered>;
  if (error)   return <Centered><p className="text-red-500">{error}</p></Centered>;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="text-gray-400 hover:text-gray-600 text-sm shrink-0">← Back</Link>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-gray-900 truncate">{study?.name}</h1>
              <p className="text-xs text-gray-400">{overview?.participants_completed ?? 0} completed</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-1 border-t border-gray-100">
          {TABS.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={[
                'px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
                activeTab === tab
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              ].join(' ')}
            >
              {tab}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* ── Overview tab ────────────────────────────────────────────────── */}
        {activeTab === 'Overview' && (
          <div className="space-y-6">
            {/* Study summary stats */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <StatCard label="Completed"  value={overview?.participants_completed ?? '—'} />
              <StatCard label="Abandoned"  value={overview?.participants_abandoned  ?? '—'} />
              <StatCard label="Success"    value={pct(overview?.overall_success_percent)}    color="green"  threshold={70} />
              <StatCard label="Directness" value={pct(overview?.overall_directness_percent)} color="blue"   threshold={70} />
              <StatCard label="Avg time"   value={fmtTime(overview?.average_time_seconds)}  />
            </div>

            {/* Task overview table */}
            {taskOverview.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <h2 className="font-semibold text-gray-800">Task overview</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                      <tr>
                        <th className="text-left px-5 py-3 font-medium">#</th>
                        <th className="text-left px-5 py-3 font-medium">Question</th>
                        <th className="text-center px-4 py-3 font-medium">Success</th>
                        <th className="text-center px-4 py-3 font-medium">Directness</th>
                        <th className="text-center px-4 py-3 font-medium">Score</th>
                        <th className="text-center px-4 py-3 font-medium">Responses</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {taskOverview.map((t, i) => (
                        <tr key={t.task_id} className="hover:bg-gray-50">
                          <td className="px-5 py-3 text-gray-400 font-medium">{i + 1}</td>
                          <td className="px-5 py-3 text-gray-800 max-w-xs truncate">{t.question}</td>
                          <td className="px-4 py-3 text-center">
                            <PctBadge value={t.success_percent} />
                          </td>
                          <td className="px-4 py-3 text-center">
                            <PctBadge value={t.directness_percent} />
                          </td>
                          <td className="px-4 py-3 text-center text-gray-700 font-medium">{t.score}</td>
                          <td className="px-4 py-3 text-center text-gray-500">{t.total_responses}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Destinations heatmap */}
            {destOverview.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <h2 className="font-semibold text-gray-800 mb-1">Destinations overview</h2>
                <p className="text-xs text-gray-400 mb-4">Nodes selected across all tasks. Green = correct, red = incorrect.</p>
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

        {/* ── Participants tab ─────────────────────────────────────────────── */}
        {activeTab === 'Participants' && (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-800">Participants</h2>
                <p className="text-xs text-gray-400 mt-0.5">{participants.length} total</p>
              </div>
            </div>
            {!participantsLoaded ? (
              <p className="text-gray-400 text-sm p-6">Loading…</p>
            ) : participants.length === 0 ? (
              <p className="text-gray-400 text-sm p-6">No participants yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                    <tr>
                      <th className="text-left px-5 py-3 font-medium">#</th>
                      <th className="text-left px-5 py-3 font-medium">Started</th>
                      <th className="text-left px-5 py-3 font-medium">Time</th>
                      <th className="text-left px-5 py-3 font-medium">Status</th>
                      <th className="text-left px-5 py-3 font-medium">Device</th>
                      <th className="text-center px-4 py-3 font-medium">Tasks</th>
                      <th className="text-center px-4 py-3 font-medium">Successful</th>
                      <th className="text-center px-4 py-3 font-medium">Skipped</th>
                      <th className="px-4 py-3 font-medium sr-only">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {participants.map((p, i) => (
                      <tr key={p.id} className={p.excluded ? 'opacity-40' : 'hover:bg-gray-50'}>
                        <td className="px-5 py-3 text-gray-400">{i + 1}</td>
                        <td className="px-5 py-3 text-gray-600">{fmtDate(p.started_at)}</td>
                        <td className="px-5 py-3 text-gray-600">{fmtTime(p.time_taken_seconds)}</td>
                        <td className="px-5 py-3">
                          {p.completed_at
                            ? <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Completed</span>
                            : <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">Abandoned</span>
                          }
                        </td>
                        <td className="px-5 py-3 text-gray-500 capitalize">{p.device_type ?? '—'}</td>
                        <td className="px-4 py-3 text-center text-gray-600">{p.tasks_completed}/{p.total_tasks}</td>
                        <td className="px-4 py-3 text-center text-gray-600">{p.tasks_successful}</td>
                        <td className="px-4 py-3 text-center text-gray-500">{p.tasks_skipped}</td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => toggleExclude(p)}
                            className={`text-xs px-2 py-1 rounded border transition-colors ${
                              p.excluded
                                ? 'border-blue-200 text-blue-600 hover:bg-blue-50'
                                : 'border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-200'
                            }`}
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

        {/* ── Analysis tab ────────────────────────────────────────────────── */}
        {activeTab === 'Analysis' && (
          <div className="space-y-6">
            {tasks.length === 0 ? (
              <p className="text-gray-400">No tasks in this study.</p>
            ) : (
              <>
                {/* Task selector */}
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {tasks.map((t, i) => (
                    <button
                      key={t.id}
                      onClick={() => setActiveTaskIdx(i)}
                      className={[
                        'shrink-0 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                        activeTaskIdx === i
                          ? 'bg-blue-600 text-white'
                          : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                      ].join(' ')}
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
    return <p className="text-gray-400 text-sm py-8 text-center">Loading analysis…</p>;
  }

  const nodeMap = {};
  nodes.forEach(n => { nodeMap[n.id] = n; });

  const pieData = [
    { name: 'Direct success',   value: analysis.success.count - (analysis.total_responses - analysis.fail.count - analysis.skip.count - (analysis.success.count)), color: '#22c55e' },
    { name: 'Indirect success', value: 0, color: '#86efac' },
    { name: 'Failure',          value: analysis.fail.count,  color: '#ef4444' },
    { name: 'Skipped',          value: analysis.skip.count,  color: '#d1d5db' },
  ];

  // Build proper pie data from analysis percentages
  const directCount   = Math.round((analysis.directness_percent / 100) * analysis.total_responses);
  const indirectCount = analysis.success.count - directCount;
  const pieDataFixed  = [
    { name: 'Direct success',   value: Math.max(0, directCount),   color: '#22c55e' },
    { name: 'Indirect success', value: Math.max(0, indirectCount), color: '#86efac' },
    { name: 'Failure',          value: analysis.fail.count,         color: '#ef4444' },
    { name: 'Skipped',          value: analysis.skip.count,         color: '#d1d5db' },
  ].filter(d => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Task question */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Task question</p>
        <p className="text-gray-900 font-medium">{task?.question}</p>
      </div>

      {/* Pie + metrics row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Pie chart */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-4">Task results</h3>
          {pieDataFixed.length === 0
            ? <p className="text-gray-400 text-sm text-center py-6">No responses yet.</p>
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
                      <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: d.color }} />
                      <span className="text-xs text-gray-600">{d.name}</span>
                      <span className="text-xs text-gray-400 ml-auto pl-4">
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
          <StatCard label="Success"    value={pct(analysis.success.percent)}      color="green" threshold={70} />
          <StatCard label="Directness" value={pct(analysis.directness_percent)}   color="blue"  threshold={70} />
          <StatCard label="Score"      value={`${analysis.score_10}/10`} />
          <StatCard label="Avg time"   value={fmtTime(analysis.average_time_seconds)} />
        </div>
      </div>

      {/* First clicks */}
      {firstClicks && firstClicks.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-800">First click analysis</h3>
            <p className="text-xs text-gray-400 mt-0.5">First node each participant clicked</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">Node</th>
                  <th className="text-center px-4 py-3 font-medium">Correct first click</th>
                  <th className="text-center px-4 py-3 font-medium">Clicked first</th>
                  <th className="text-center px-4 py-3 font-medium">Clicked during task</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {firstClicks.sort((a, b) => b.clicked_first_count - a.clicked_first_count).map(fc => (
                  <tr key={fc.first_click_node_id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 text-gray-800">
                      {nodeMap[fc.first_click_node_id]?.label ?? `Node ${fc.first_click_node_id}`}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {fc.correct_first_click === 'Yes'
                        ? <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Yes</span>
                        : <span className="text-xs bg-red-50 text-red-500 px-2 py-0.5 rounded-full">No</span>
                      }
                    </td>
                    <td className="px-4 py-3 text-center text-gray-600">
                      {fc.clicked_first_count} ({fc.clicked_first_percent}%)
                    </td>
                    <td className="px-4 py-3 text-center text-gray-500">
                      {fc.clicked_during_task_percent}%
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
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-800">Participant paths</h3>
            <p className="text-xs text-gray-400 mt-0.5">Paths taken through the tree</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">Path</th>
                  <th className="text-center px-4 py-3 font-medium">Result</th>
                  <th className="text-center px-4 py-3 font-medium">Count</th>
                  <th className="text-center px-4 py-3 font-medium">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paths.sort((a, b) => b.participant_count - a.participant_count).map((p, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-5 py-3 text-gray-700 font-mono text-xs max-w-sm">
                      {p.path.join(' > ') || '(empty)'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <ResultBadge result={p.result} />
                    </td>
                    <td className="px-4 py-3 text-center text-gray-600">{p.participant_count}</td>
                    <td className="px-4 py-3 text-center text-gray-500">{p.participant_percent}%</td>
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
          <DestTable title="Correct destinations" items={destinations.correct_destinations} color="green" />
          <DestTable title="Incorrect destinations" items={destinations.incorrect_destinations} color="red" />
        </div>
      )}
    </div>
  );
}

// ── Destination table helper ──────────────────────────────────────────────────

function DestTable({ title, items = [], color }) {
  const bg   = color === 'green' ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200';
  const text = color === 'green' ? 'text-green-800' : 'text-red-800';
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100">
        <h3 className="font-semibold text-gray-800 text-sm">{title}</h3>
      </div>
      {items.length === 0
        ? <p className="text-gray-400 text-xs p-4">None</p>
        : (
          <div className="divide-y divide-gray-100">
            {items.sort((a, b) => b.participant_count - a.participant_count).map(d => (
              <div key={d.node_id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex-1 text-sm text-gray-700">{d.label}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${bg} ${text}`}>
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
  return <div className="min-h-screen bg-gray-50 flex items-center justify-center">{children}</div>;
}

function StatCard({ label, value, color, threshold }) {
  const isHigh = threshold != null && typeof value === 'string' && parseInt(value) >= threshold;
  const colorCls = isHigh && color === 'green' ? 'text-green-700 bg-green-50 border-green-200'
    : isHigh && color === 'blue'  ? 'text-blue-700 bg-blue-50 border-blue-200'
    : 'text-gray-900 bg-white border-gray-200';
  return (
    <div className={`rounded-xl border p-4 ${colorCls}`}>
      <p className="text-xs text-gray-400 mb-1">{label}</p>
      <p className="text-2xl font-bold">{value ?? '—'}</p>
    </div>
  );
}

function PctBadge({ value }) {
  const cls = value >= 70 ? 'text-green-700 bg-green-50' : value >= 40 ? 'text-yellow-700 bg-yellow-50' : 'text-red-600 bg-red-50';
  return <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${cls}`}>{value}%</span>;
}

function ResultBadge({ result }) {
  const map = {
    direct_success:   { label: 'Direct success',   cls: 'bg-green-100 text-green-700' },
    indirect_success: { label: 'Indirect success', cls: 'bg-teal-100 text-teal-700'  },
    failure:          { label: 'Failure',           cls: 'bg-red-100 text-red-600'    },
  };
  const { label, cls } = map[result] ?? { label: result, cls: 'bg-gray-100 text-gray-500' };
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cls}`}>{label}</span>;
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
