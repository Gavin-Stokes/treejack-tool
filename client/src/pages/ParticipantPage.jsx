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
  // loading | welcome | contact_details | instructions | task_intro | task | done
  const [taskIndex,     setTaskIndex]     = useState(0);
  const [submitting,    setSubmitting]    = useState(false);
  const [error,         setError]         = useState('');

  // Contact details (optional)
  const [participantName,  setParticipantName]  = useState('');
  const [participantEmail, setParticipantEmail] = useState('');

  const taskStartRef  = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [treeKey, setTreeKey] = useState(0);
  const pathRef = useRef([]);

  // Load study data but do NOT create participant yet — wait until after contact details
  useEffect(() => {
    api.getStudyByToken(token)
      .then(({ study: s, tasks: t, nodes: n, flow: f, metadata: m }) => {
        setStudy(s);
        setTasks(t);
        setNodes(n);
        setFlow(f);
        setMetadata(m);
        setPhase('welcome');
      })
      .catch(() => setError('This study link is invalid or no longer active.'));
  }, [token]);

  const allowSkip   = metadata?.allow_skip_tasks;
  const buttonLabel = metadata?.custom_button_text || "I'd find it here";

  // Create participant (with collected name/email) and advance to instructions
  const createParticipantAndContinue = async () => {
    try {
      const p = await api.createParticipant(study.id, participantName, participantEmail);
      setParticipantId(p.id);
      const showBefore = flow?.before_start_enabled;
      setPhase(showBefore ? 'instructions' : 'task_intro');
    } catch {
      setError('Failed to start the study. Please try refreshing the page.');
    }
  };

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
      <CentredScreen>
        {error
          ? <p className="text-center max-w-sm" style={{ color: '#dc2626' }}>{error}</p>
          : <p style={{ color: 'var(--color-text-secondary)' }}>Loading…</p>
        }
      </CentredScreen>
    );
  }

  // ── Welcome ──────────────────────────────────────────────────────────────
  if (phase === 'welcome') {
    const title      = flow?.welcome_title   || 'Welcome';
    const message    = flow?.welcome_message || null;
    const showWelcome = flow?.welcome_enabled !== 0;

    if (!showWelcome) {
      setTimeout(() => setPhase('contact_details'), 0);
      return null;
    }

    return (
      <CentredScreen>
        <InfoCard>
          <h1 className="font-bold mb-3" style={{ fontSize: 'var(--text-h1)', color: 'var(--color-text-heading)' }}>
            {title}
          </h1>
          {message
            ? <p className="mb-6 leading-relaxed" style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--text-body)' }}>{message}</p>
            : (
              <p className="mb-6 leading-relaxed" style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--text-body)' }}>
                You are about to take part in a tree test. This involves navigating a menu
                structure and selecting where you would expect to find certain things.
              </p>
            )
          }
          <PrimaryButton onClick={() => setPhase('contact_details')}>
            Next
          </PrimaryButton>
        </InfoCard>
      </CentredScreen>
    );
  }

  // ── Contact details ───────────────────────────────────────────────────────
  if (phase === 'contact_details') {
    return (
      <CentredScreen>
        <InfoCard>
          <h1 className="font-bold mb-1" style={{ fontSize: 'var(--text-h1)', color: 'var(--color-text-heading)' }}>
            Your details
          </h1>
          <p className="mb-6" style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--text-small)' }}>
            Both fields are optional. Leave blank to remain anonymous.
          </p>

          <div className="space-y-4 mb-6">
            <div>
              <label
                className="block text-sm font-medium mb-1"
                style={{ color: 'var(--color-text-primary)' }}
              >
                Name <span style={{ color: 'var(--color-text-secondary)', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                type="text"
                value={participantName}
                onChange={e => setParticipantName(e.target.value)}
                placeholder="e.g. Jane Smith"
                autoComplete="name"
                style={inputStyle}
                onFocus={e => { e.target.style.outline = '3px solid var(--color-focus)'; e.target.style.outlineOffset = '0px'; }}
                onBlur={e => { e.target.style.outline = 'none'; }}
              />
            </div>
            <div>
              <label
                className="block text-sm font-medium mb-1"
                style={{ color: 'var(--color-text-primary)' }}
              >
                Email <span style={{ color: 'var(--color-text-secondary)', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                type="email"
                value={participantEmail}
                onChange={e => setParticipantEmail(e.target.value)}
                placeholder="e.g. jane@example.com"
                autoComplete="email"
                style={inputStyle}
                onFocus={e => { e.target.style.outline = '3px solid var(--color-focus)'; e.target.style.outlineOffset = '0px'; }}
                onBlur={e => { e.target.style.outline = 'none'; }}
              />
            </div>
          </div>

          {error && (
            <p className="text-sm mb-4" style={{ color: '#dc2626' }}>{error}</p>
          )}

          <PrimaryButton onClick={createParticipantAndContinue}>
            Continue
          </PrimaryButton>
        </InfoCard>
      </CentredScreen>
    );
  }

  // ── Instructions ─────────────────────────────────────────────────────────
  if (phase === 'instructions') {
    const beforeTitle   = flow?.before_start_title   || 'Before you start';
    const beforeMessage = flow?.before_start_message || null;

    return (
      <CentredScreen>
        <InfoCard>
          <h1 className="font-bold mb-3" style={{ fontSize: 'var(--text-h1)', color: 'var(--color-text-heading)' }}>
            {beforeTitle}
          </h1>
          {beforeMessage
            ? <p className="mb-6 leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>{beforeMessage}</p>
            : (
              <div className="mb-6 space-y-2 leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>
                <p>You will be presented with a series of {tasks.length} task{tasks.length !== 1 ? 's' : ''}, one at a time.</p>
                <p>For each task, navigate the menu to find where you would expect to find it. There are no right or wrong answers — just go with your gut.</p>
              </div>
            )
          }
          <PrimaryButton onClick={() => { setTaskIndex(0); setPhase('task_intro'); }}>
            Begin
          </PrimaryButton>
        </InfoCard>
      </CentredScreen>
    );
  }

  // ── Task intro ───────────────────────────────────────────────────────────
  if (phase === 'task_intro') {
    const task = tasks[taskIndex];
    if (!task) {
      return (
        <CentredScreen>
          <InfoCard>
            <p className="font-bold mb-2" style={{ color: 'var(--color-text-heading)', fontSize: 'var(--text-h2)' }}>
              No tasks available
            </p>
            <p style={{ color: 'var(--color-text-secondary)' }}>
              This study has no tasks configured. Please contact the study administrator.
            </p>
          </InfoCard>
        </CentredScreen>
      );
    }
    return (
      <CentredScreen>
        <InfoCard>
          <p
            className="text-xs font-semibold uppercase tracking-wide mb-2"
            style={{ color: 'var(--color-green-800)' }}
          >
            Task {taskIndex + 1} of {tasks.length}
          </p>
          <h2
            className="font-bold mb-4 leading-snug"
            style={{ fontSize: 'var(--text-h2)', color: 'var(--color-text-heading)' }}
          >
            {task.question}
          </h2>
          <p className="mb-6" style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--text-small)' }}>
            Navigate the menu to find where you would expect to find this. Click{' '}
            <span className="font-medium" style={{ color: 'var(--color-text-primary)' }}>"{buttonLabel}"</span> when you are at the right place.
          </p>
          <PrimaryButton onClick={() => startTask(taskIndex)}>
            Start task
          </PrimaryButton>
        </InfoCard>
      </CentredScreen>
    );
  }

  // ── Done ─────────────────────────────────────────────────────────────────
  if (phase === 'done') {
    const title   = flow?.thanks_title   || 'Thanks';
    const message = flow?.thanks_message || 'Thank you for taking part. Your responses have been recorded.';
    return (
      <CentredScreen>
        <InfoCard center>
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-5"
            style={{ backgroundColor: 'var(--color-green-50)' }}
          >
            <svg
              className="w-7 h-7"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
              style={{ color: 'var(--color-green-800)' }}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1
            className="font-bold mb-2"
            style={{ fontSize: 'var(--text-h1)', color: 'var(--color-text-heading)' }}
          >
            {title}
          </h1>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--text-small)' }}>{message}</p>
        </InfoCard>
      </CentredScreen>
    );
  }

  // ── Task ─────────────────────────────────────────────────────────────────
  const task     = tasks[taskIndex];
  const progress = Math.round(((taskIndex + 1) / tasks.length) * 100);

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--color-bg-page)', fontFamily: 'var(--font-primary)' }}>
      {/* Progress bar */}
      <div
        className="sticky top-0 z-10"
        style={{ backgroundColor: '#fff', borderBottom: '1px solid var(--color-border-light)' }}
      >
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <span className="text-xs shrink-0" style={{ color: 'var(--color-text-secondary)' }}>
            Task {taskIndex + 1} / {tasks.length}
          </span>
          <div
            className="flex-1 rounded-full"
            style={{ backgroundColor: 'var(--color-neutral-200)', height: '6px' }}
          >
            <div
              className="rounded-full transition-all duration-500"
              style={{
                width: `${progress}%`,
                height: '6px',
                backgroundColor: 'var(--color-green-800)',
              }}
            />
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-5 flex flex-col gap-4">
        {/* Task question */}
        <div
          className="p-5"
          style={{
            backgroundColor: 'var(--color-bg-card)',
            borderRadius: 'var(--radius-card)',
            boxShadow: 'var(--shadow-ambient)',
          }}
        >
          <p
            className="text-xs font-semibold uppercase tracking-wide mb-1"
            style={{ color: 'var(--color-green-800)' }}
          >
            Your task
          </p>
          <p
            className="leading-relaxed font-medium"
            style={{ fontSize: 'var(--text-body)', color: 'var(--color-text-primary)' }}
          >
            {task.question}
          </p>
        </div>

        {/* Tree */}
        <div
          className="overflow-hidden flex flex-col"
          style={{
            backgroundColor: '#fff',
            borderRadius: 'var(--radius-card)',
            boxShadow: 'var(--shadow-ambient)',
            minHeight: 300,
          }}
        >
          <TreeNav
            key={treeKey}
            nodes={nodes}
            onSelect={handleSelect}
            onVisit={id => { pathRef.current = [...pathRef.current, id]; }}
            buttonLabel={buttonLabel}
            disabled={submitting}
          />
        </div>

        {/* Confirm bar */}
        <div
          className="p-4 flex items-center gap-3"
          style={{
            backgroundColor: '#fff',
            borderRadius: 'var(--radius-card)',
            boxShadow: 'var(--shadow-ambient)',
          }}
        >
          <div className="flex-1 min-w-0">
            {selectedNode
              ? (
                <>
                  <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>Selected location:</p>
                  <p className="text-sm font-semibold truncate" style={{ color: 'var(--color-text-heading)' }}>
                    {selectedNode.label}
                  </p>
                </>
              )
              : (
                <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                  Navigate above, then click "{buttonLabel}"
                </p>
              )
            }
          </div>
          <div className="flex gap-2 shrink-0">
            {allowSkip && (
              <button
                onClick={() => submitResponse(null)}
                disabled={submitting}
                className="px-4 py-2 text-sm transition-opacity hover:opacity-80 disabled:opacity-50"
                style={{
                  border: '1px solid var(--color-border-light)',
                  borderRadius: 'var(--radius-btn)',
                  color: 'var(--color-text-secondary)',
                  backgroundColor: '#fff',
                }}
              >
                Skip task
              </button>
            )}
            <button
              onClick={() => selectedNode && submitResponse(selectedNode.id)}
              disabled={!selectedNode || submitting}
              className="px-5 py-2 text-sm font-medium transition-opacity"
              style={{
                backgroundColor: selectedNode && !submitting ? 'var(--color-btn-primary-bg)' : 'var(--color-neutral-200)',
                color: selectedNode && !submitting ? '#fff' : 'var(--color-text-secondary)',
                borderRadius: 'var(--radius-btn)',
                cursor: selectedNode && !submitting ? 'pointer' : 'not-allowed',
              }}
            >
              {submitting ? 'Saving…' : taskIndex < tasks.length - 1 ? 'Confirm and next' : 'Confirm and finish'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

// ── Shared layout helpers ─────────────────────────────────────────────────────

const inputStyle = {
  width: '100%',
  border: '1px solid var(--color-border-default)',
  borderRadius: '0',
  padding: '10px 12px',
  fontSize: 'var(--text-body)',
  fontFamily: 'var(--font-primary)',
  color: 'var(--color-text-primary)',
  backgroundColor: '#fff',
  outline: 'none',
  minHeight: '48px',
};

function CentredScreen({ children }) {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4 py-12"
      style={{ backgroundColor: 'var(--color-bg-page)', fontFamily: 'var(--font-primary)' }}
    >
      {children}
    </div>
  );
}

function InfoCard({ children, center = false }) {
  return (
    <div
      className={`max-w-md w-full p-8 ${center ? 'text-center' : ''}`}
      style={{
        backgroundColor: 'var(--color-bg-card)',
        borderRadius: 'var(--radius-card)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      {children}
    </div>
  );
}

function PrimaryButton({ children, onClick, disabled = false }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
      style={{
        backgroundColor: 'var(--color-btn-primary-bg)',
        color: '#fff',
        padding: '14px var(--btn-pad-x)',
        borderRadius: 'var(--radius-btn)',
        fontSize: 'var(--text-body)',
      }}
    >
      {children}
    </button>
  );
}
