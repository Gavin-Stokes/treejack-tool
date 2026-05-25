import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import TreeNav from '../components/participant/TreeNav';

export default function ParticipantPage() {
  const { token } = useParams();

  const [study,         setStudy]         = useState(null);
  const [tasks,         setTasks]         = useState([]);
  const [nodes,         setNodes]         = useState([]);
  const [flow,          setFlow]          = useState(null);
  const [metadata,      setMetadata]      = useState(null);
  const [participantId, setParticipantId] = useState(null);
  const [phase,         setPhase]         = useState('loading');
  // loading | welcome | instructions | task_intro | task | done
  const [taskIndex,     setTaskIndex]     = useState(0);
  const [submitting,    setSubmitting]    = useState(false);
  const [error,         setError]         = useState('');

  const taskStartRef  = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);
  // Reset key forces TreeNav to remount on each new task
  const [treeKey, setTreeKey] = useState(0);
  // path_taken: array of node IDs the participant visited
  const pathRef = useRef([]);

  useEffect(() => {
    api.getStudyByToken(token)
      .then(({ study: s, tasks: t, nodes: n, flow: f, metadata: m }) => {
        setStudy(s);
        setTasks(t);
        setNodes(n);
        setFlow(f);
        setMetadata(m);
        return api.createParticipant(s.id);
      })
      .then(p => {
        setParticipantId(p.id);
        setPhase('welcome');
      })
      .catch(() => setError('This study link is invalid or no longer active.'));
  }, [token]);

  const allowSkip = metadata?.allow_skip_tasks;
  const buttonLabel = metadata?.custom_button_text || "I'd find it here";

  const startTask = (index) => {
    setTaskIndex(index);
    setSelectedNode(null);
    pathRef.current = [];
    setTreeKey(k => k + 1);
    taskStartRef.current = Date.now();
    setPhase('task');
  };

  const handleSelect = (node) => {
    setSelectedNode(node);
  };

  const handleNodeVisit = (nodeId) => {
    pathRef.current = [...pathRef.current, nodeId];
  };

  const submitResponse = async (selectedNodeId) => {
    setSubmitting(true);
    const elapsed = (Date.now() - taskStartRef.current) / 1000;
    await api.saveResponse({
      participant_id:     participantId,
      task_id:            tasks[taskIndex].id,
      selected_node_id:   selectedNodeId ?? null,
      path_taken:         pathRef.current,
      time_taken_seconds: elapsed,
    });

    const next = taskIndex + 1;
    if (next >= tasks.length) {
      await api.completeParticipant(participantId);
      setPhase('done');
    } else {
      startTask(next);
    }
    setSubmitting(false);
  };

  // ── Loading / error ──────────────────────────────────────────────────────
  if (phase === 'loading') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        {error
          ? <p className="text-red-500 text-center max-w-sm">{error}</p>
          : <p className="text-gray-400">Loading…</p>
        }
      </div>
    );
  }

  // ── Welcome ──────────────────────────────────────────────────────────────
  if (phase === 'welcome') {
    const title   = flow?.welcome_title   || 'Welcome';
    const message = flow?.welcome_message || null;
    const showWelcome = flow?.welcome_enabled !== 0;

    if (!showWelcome) {
      // Skip straight to instructions
      setTimeout(() => setPhase('instructions'), 0);
      return null;
    }

    return (
      <Screen>
        <Card>
          <h1 className="text-2xl font-bold text-gray-900 mb-3">{title}</h1>
          {message
            ? <p className="text-gray-600 text-sm mb-6 leading-relaxed">{message}</p>
            : (
              <p className="text-gray-600 text-sm mb-6 leading-relaxed">
                You are about to take part in a tree test. This involves navigating a menu
                structure and selecting where you would expect to find certain things.
              </p>
            )
          }
          <PrimaryButton onClick={() => setPhase('instructions')}>
            Next →
          </PrimaryButton>
        </Card>
      </Screen>
    );
  }

  // ── Instructions ─────────────────────────────────────────────────────────
  if (phase === 'instructions') {
    const beforeTitle   = flow?.before_start_title   || 'Before you start';
    const beforeMessage = flow?.before_start_message || null;
    const showBefore    = flow?.before_start_enabled;

    if (!showBefore) {
      setTimeout(() => setPhase('task_intro'), 0);
      return null;
    }

    return (
      <Screen>
        <Card>
          <h1 className="text-2xl font-bold text-gray-900 mb-3">{beforeTitle}</h1>
          {beforeMessage
            ? <p className="text-gray-600 text-sm mb-6 leading-relaxed">{beforeMessage}</p>
            : (
              <div className="text-gray-600 text-sm mb-6 space-y-2 leading-relaxed">
                <p>You will be presented with a series of {tasks.length} task{tasks.length !== 1 ? 's' : ''}, one at a time.</p>
                <p>For each task, navigate the menu to find where you would expect to find it. There are no right or wrong answers — just go with your gut.</p>
              </div>
            )
          }
          <PrimaryButton onClick={() => { setTaskIndex(0); setPhase('task_intro'); }}>
            Begin →
          </PrimaryButton>
        </Card>
      </Screen>
    );
  }

  // ── Task intro ───────────────────────────────────────────────────────────
  if (phase === 'task_intro') {
    const task = tasks[taskIndex];
    return (
      <Screen>
        <Card>
          <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide mb-2">
            Task {taskIndex + 1} of {tasks.length}
          </p>
          <h2 className="text-xl font-bold text-gray-900 mb-4 leading-snug">{task.question}</h2>
          <p className="text-gray-500 text-sm mb-6">
            Navigate the menu to find where you would expect to find this. Click{' '}
            <span className="font-medium text-gray-700">"{buttonLabel}"</span> when you are at the right place.
          </p>
          <PrimaryButton onClick={() => startTask(taskIndex)}>
            Start task →
          </PrimaryButton>
        </Card>
      </Screen>
    );
  }

  // ── Done ─────────────────────────────────────────────────────────────────
  if (phase === 'done') {
    const title   = flow?.thanks_title   || 'Thanks';
    const message = flow?.thanks_message || 'Thank you for taking part. Your responses have been recorded.';
    return (
      <Screen>
        <Card center>
          <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5">
            <svg className="w-7 h-7 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">{title}</h1>
          <p className="text-gray-500 text-sm">{message}</p>
        </Card>
      </Screen>
    );
  }

  // ── Task ─────────────────────────────────────────────────────────────────
  const task     = tasks[taskIndex];
  const progress = Math.round(((taskIndex + 1) / tasks.length) * 100);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Progress bar */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <span className="text-xs text-gray-400 shrink-0">
            Task {taskIndex + 1} / {tasks.length}
          </span>
          <div className="flex-1 bg-gray-100 rounded-full h-1.5">
            <div
              className="bg-blue-500 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-5 flex flex-col gap-4">
        {/* Task question */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide mb-1">Your task</p>
          <p className="text-base text-gray-900 leading-relaxed font-medium">{task.question}</p>
        </div>

        {/* Tree */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col" style={{ minHeight: 300 }}>
          <TreeNav
            key={treeKey}
            nodes={nodes}
            onSelect={handleSelect}
            buttonLabel={buttonLabel}
            disabled={submitting}
          />
        </div>

        {/* Confirm bar */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            {selectedNode
              ? (
                <>
                  <p className="text-xs text-gray-400">Selected location:</p>
                  <p className="text-sm font-semibold text-gray-900 truncate">{selectedNode.label}</p>
                </>
              )
              : <p className="text-xs text-gray-400">Navigate above, then click "{buttonLabel}"</p>
            }
          </div>
          <div className="flex gap-2 shrink-0">
            {allowSkip && (
              <button
                onClick={() => submitResponse(null)}
                disabled={submitting}
                className="px-4 py-2 text-sm text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Skip task
              </button>
            )}
            <button
              onClick={() => selectedNode && submitResponse(selectedNode.id)}
              disabled={!selectedNode || submitting}
              className={[
                'px-5 py-2 rounded-lg text-sm font-medium transition-colors',
                selectedNode && !submitting
                  ? 'bg-blue-600 hover:bg-blue-700 text-white'
                  : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              ].join(' ')}
            >
              {submitting ? 'Saving…' : taskIndex < tasks.length - 1 ? 'Confirm & next →' : 'Confirm & finish →'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

// ── Shared layout helpers ─────────────────────────────────────────────────────

function Screen({ children }) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-12">
      {children}
    </div>
  );
}

function Card({ children, center = false }) {
  return (
    <div className={`max-w-md w-full bg-white rounded-2xl border border-gray-200 shadow-sm p-8 ${center ? 'text-center' : ''}`}>
      {children}
    </div>
  );
}

function PrimaryButton({ children, onClick, disabled = false }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full bg-blue-600 text-white py-3 rounded-xl font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
    >
      {children}
    </button>
  );
}
