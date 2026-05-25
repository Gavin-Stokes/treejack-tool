import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../api';
import TreeBuilder from '../components/admin/TreeBuilder';
import CorrectDestinationsModal from '../components/admin/CorrectDestinationsModal';

let _counter = 0;
const uid = () => `tmp_${++_counter}`;

function flatOptions(nodes) {
  const childMap = {};
  const roots    = [];
  nodes.forEach(n => {
    if (n.parentTempId) (childMap[n.parentTempId] ??= []).push(n);
    else                roots.push(n);
  });
  const result = [];
  function walk(node, depth) {
    result.push({ ...node, depth });
    (childMap[node.tempId] ?? [])
      .sort((a, b) => a.order_index - b.order_index)
      .forEach(c => walk(c, depth + 1));
  }
  roots.sort((a, b) => a.order_index - b.order_index).forEach(r => walk(r, 0));
  return result;
}

const TABS = ['Details', 'Tree', 'Tasks', 'Study flow'];

export default function StudyEditorPage() {
  const { id }    = useParams();
  const navigate  = useNavigate();
  const isEditing = Boolean(id);

  const [activeTab,    setActiveTab]    = useState('Details');
  const [name,         setName]         = useState('');
  const [description,  setDescription]  = useState('');
  const [nodes,        setNodes]        = useState([]);
  const [tasks,        setTasks]        = useState([]);
  const [metadata,     setMetadata]     = useState({
    allow_skip_tasks: false,
    randomize_tasks: false,
    randomize_tree: false,
    dont_randomize_first_task: false,
    custom_button_text: "I'd find it here",
  });
  const [flow, setFlow] = useState({
    welcome_enabled: true,
    welcome_title: 'Welcome',
    welcome_message: '',
    before_start_enabled: false,
    before_start_title: 'Before you start',
    before_start_message: '',
    thanks_enabled: true,
    thanks_title: 'Thanks',
    thanks_message: 'Thank you for taking part. Your responses have been recorded.',
  });

  const [saving,   setSaving]   = useState(false);
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(isEditing);
  const [destTask, setDestTask] = useState(null);

  useEffect(() => {
    if (!isEditing) return;
    Promise.all([
      api.getStudy(id),
      api.getMetadata(id).catch(() => null),
      api.getStudyFlow(id).catch(() => null),
    ]).then(([{ study, tasks: t, nodes: n }, meta, fl]) => {
      setName(study.name);
      setDescription(study.description ?? '');
      const convertedNodes = n.map(node => ({
        tempId:       `node_${node.id}`,
        label:        node.label,
        parentTempId: node.parent_id ? `node_${node.parent_id}` : null,
        order_index:  node.order_index,
      }));
      const convertedTasks = t.map(task => ({
        tempId:            `task_${task.id}`,
        question:          task.question,
        order_index:       task.order_index,
        correctNodeTempId: task.correct_node_id ? `node_${task.correct_node_id}` : null,
        correctDestinations: (() => {
          try { return JSON.parse(task.correct_destinations || '[]').map(id => `node_${id}`); }
          catch { return []; }
        })(),
      }));
      setNodes(convertedNodes);
      setTasks(convertedTasks);
      if (meta) setMetadata(m => ({ ...m, ...meta }));
      if (fl)   setFlow(f   => ({ ...f, ...fl }));
    }).finally(() => setLoading(false));
  }, [id, isEditing]);

  const addTask = () =>
    setTasks(prev => [...prev, {
      tempId: uid(), question: '', order_index: prev.length,
      correctNodeTempId: null, correctDestinations: []
    }]);
  const updateTask  = (tempId, field, value) =>
    setTasks(prev => prev.map(t => t.tempId === tempId ? { ...t, [field]: value } : t));
  const removeTask  = (tempId) => setTasks(prev => prev.filter(t => t.tempId !== tempId));
  const moveTask    = (tempId, dir) => setTasks(prev => {
    const arr = [...prev];
    const i   = arr.findIndex(t => t.tempId === tempId);
    const j   = i + dir;
    if (j < 0 || j >= arr.length) return arr;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    return arr.map((t, idx) => ({ ...t, order_index: idx }));
  });

  const handleSave = async () => {
    if (!name.trim())  return setError('Study name is required.');
    if (!tasks.length) return setError('Add at least one task.');
    if (!nodes.length) return setError('Build at least one node in the tree.');
    const emptyTask = tasks.find(t => !t.question.trim());
    if (emptyTask) return setError('All tasks must have a question.');

    setSaving(true);
    setError('');
    try {
      const payload = {
        name:        name.trim(),
        description: description.trim(),
        nodes:       nodes.map((n, i) => ({ ...n, order_index: i })),
        tasks:       tasks.map((t, i) => ({ ...t, order_index: i })),
      };
      let studyId = id;
      if (isEditing) {
        await api.updateStudy(id, payload);
      } else {
        const s = await api.createStudy(payload);
        studyId = s.id;
      }
      await Promise.all([
        api.saveMetadata(studyId, metadata),
        api.saveStudyFlow(studyId, flow),
      ]);
      navigate('/');
    } catch (err) {
      setError(err.error ?? 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const destLabel = (task) => {
    const dests = task.correctDestinations ?? [];
    if (dests.length === 0) return '— none selected —';
    const labels = dests.map(tid => nodes.find(n => n.tempId === tid)?.label ?? '?');
    if (labels.length === 1) return labels[0];
    return `${labels[0]} +${labels.length - 1} more`;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--color-bg-page)' }}>
        <p style={{ color: 'var(--color-text-secondary)' }}>Loading study…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--color-bg-page)', fontFamily: 'var(--font-primary)' }}>
      {/* Header */}
      <header style={{ backgroundColor: 'var(--color-bg-header)' }} className="sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="text-sm hover:opacity-80 transition-opacity"
              style={{ color: 'rgba(255,255,255,0.8)' }}
            >
              Back
            </Link>
            <span style={{ color: 'rgba(255,255,255,0.4)' }}>/</span>
            <h1 className="text-base font-semibold" style={{ color: '#fff' }}>
              {isEditing ? (name || 'Edit study') : 'New study'}
            </h1>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--color-btn-primary-bg)',
              color: '#fff',
              padding: 'var(--btn-pad-y) var(--btn-pad-x)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>

        {/* Tabs */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex gap-1" style={{ borderTop: '1px solid rgba(255,255,255,0.15)' }}>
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

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {error && (
          <div
            className="px-4 py-3 text-sm mb-6"
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fca5a5',
              color: '#dc2626',
              borderRadius: 'var(--radius-card)',
            }}
          >
            {error}
          </div>
        )}
        {isEditing && activeTab === 'Tree' && (
          <div
            className="px-4 py-3 text-sm mb-6"
            style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fcd34d',
              color: '#92400e',
              borderRadius: 'var(--radius-card)',
            }}
          >
            Saving edits will replace the existing tree and all response data.
          </div>
        )}

        {/* Details tab */}
        {activeTab === 'Details' && (
          <div className="space-y-6">
            <Section title="Study details">
              <Field label="Study name *">
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. E-commerce navigation study"
                  style={inputStyle}
                />
              </Field>
              <Field label="Description" hint="Shown to participants on the welcome screen">
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Brief description of the study"
                  style={{ ...inputStyle, resize: 'none' }}
                />
              </Field>
            </Section>

            <Section title="Task settings">
              <Toggle
                label="Allow participants to skip tasks"
                checked={metadata.allow_skip_tasks}
                onChange={v => setMetadata(m => ({ ...m, allow_skip_tasks: v }))}
              />
              <Toggle
                label="Randomize task order"
                checked={metadata.randomize_tasks}
                onChange={v => setMetadata(m => ({ ...m, randomize_tasks: v }))}
              />
              {metadata.randomize_tasks && (
                <Toggle
                  label="Don't randomize the first task"
                  checked={metadata.dont_randomize_first_task}
                  onChange={v => setMetadata(m => ({ ...m, dont_randomize_first_task: v }))}
                  indent
                />
              )}
              <Toggle
                label="Randomize tree node order"
                checked={metadata.randomize_tree}
                onChange={v => setMetadata(m => ({ ...m, randomize_tree: v }))}
              />
              <Field label="Button label" hint="Text on the 'I'd find it here' button">
                <input
                  value={metadata.custom_button_text}
                  onChange={e => setMetadata(m => ({ ...m, custom_button_text: e.target.value }))}
                  style={inputStyle}
                  placeholder="I'd find it here"
                />
              </Field>
            </Section>
          </div>
        )}

        {/* Tree tab */}
        {activeTab === 'Tree' && (
          <Section title="Navigation tree" hint="Build the menu hierarchy participants will navigate.">
            <TreeBuilder nodes={nodes} onChange={setNodes} newId={uid} />
          </Section>
        )}

        {/* Tasks tab */}
        {activeTab === 'Tasks' && (
          <Section
            title="Tasks"
            hint="Each task shows a question and asks participants to navigate the tree."
            action={
              <button
                onClick={addTask}
                className="text-sm hover:opacity-80 transition-opacity"
                style={{ color: 'var(--color-green-900)', fontWeight: 600 }}
              >
                Add task
              </button>
            }
          >
            {tasks.length === 0
              ? <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>No tasks yet. Add one above.</p>
              : (
                <div className="space-y-4">
                  {tasks.map((task, i) => (
                    <div
                      key={task.tempId}
                      className="p-4 space-y-3"
                      style={{
                        border: '1px solid var(--color-border-light)',
                        borderRadius: 'var(--radius-card)',
                        backgroundColor: 'var(--color-neutral-100)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="text-xs font-semibold uppercase tracking-wider"
                          style={{ color: 'var(--color-text-secondary)' }}
                        >
                          Task {i + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => moveTask(task.tempId, -1)}
                            disabled={i === 0}
                            className="text-xs px-1 disabled:opacity-20 transition-opacity"
                            style={{ color: 'var(--color-text-secondary)' }}
                          >
                            Up
                          </button>
                          <button
                            onClick={() => moveTask(task.tempId, 1)}
                            disabled={i === tasks.length - 1}
                            className="text-xs px-1 disabled:opacity-20 transition-opacity"
                            style={{ color: 'var(--color-text-secondary)' }}
                          >
                            Down
                          </button>
                          <button
                            onClick={() => removeTask(task.tempId)}
                            className="text-xs ml-1"
                            style={{ color: '#dc2626' }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                      <Field label="Question">
                        <input
                          value={task.question}
                          onChange={e => updateTask(task.tempId, 'question', e.target.value)}
                          placeholder="e.g. Where would you go to return a product?"
                          style={{ ...inputStyle, backgroundColor: '#fff' }}
                        />
                      </Field>
                      <Field label="Correct destinations">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex-1 text-sm truncate px-3 py-2"
                            style={{
                              backgroundColor: '#fff',
                              border: '1px solid var(--color-border-light)',
                              borderRadius: 'var(--radius-btn)',
                              color: 'var(--color-text-primary)',
                            }}
                          >
                            {destLabel(task)}
                          </span>
                          <button
                            onClick={() => setDestTask(task)}
                            className="text-xs shrink-0 px-3 py-2 hover:opacity-80 transition-opacity"
                            style={{
                              border: '1px solid var(--color-green-900)',
                              borderRadius: 'var(--radius-btn)',
                              color: 'var(--color-green-900)',
                              backgroundColor: '#fff',
                            }}
                          >
                            {(task.correctDestinations?.length ?? 0) > 0 ? 'Edit' : 'Select'}
                          </button>
                        </div>
                      </Field>
                    </div>
                  ))}
                </div>
              )
            }
          </Section>
        )}

        {/* Study flow tab */}
        {activeTab === 'Study flow' && (
          <div className="space-y-6">
            <FlowSection
              title="Welcome screen"
              enabled={flow.welcome_enabled}
              onToggle={v => setFlow(f => ({ ...f, welcome_enabled: v }))}
            >
              <Field label="Title">
                <input value={flow.welcome_title} onChange={e => setFlow(f => ({ ...f, welcome_title: e.target.value }))} style={inputStyle} />
              </Field>
              <Field label="Message">
                <textarea value={flow.welcome_message} onChange={e => setFlow(f => ({ ...f, welcome_message: e.target.value }))} rows={3} style={{ ...inputStyle, resize: 'none' }} placeholder="Leave blank for default instructions" />
              </Field>
            </FlowSection>

            <FlowSection
              title="Before you start screen"
              enabled={flow.before_start_enabled}
              onToggle={v => setFlow(f => ({ ...f, before_start_enabled: v }))}
            >
              <Field label="Title">
                <input value={flow.before_start_title} onChange={e => setFlow(f => ({ ...f, before_start_title: e.target.value }))} style={inputStyle} />
              </Field>
              <Field label="Message">
                <textarea value={flow.before_start_message} onChange={e => setFlow(f => ({ ...f, before_start_message: e.target.value }))} rows={3} style={{ ...inputStyle, resize: 'none' }} placeholder="Instructions shown before tasks begin" />
              </Field>
            </FlowSection>

            <FlowSection
              title="Thank you screen"
              enabled={flow.thanks_enabled}
              onToggle={v => setFlow(f => ({ ...f, thanks_enabled: v }))}
            >
              <Field label="Title">
                <input value={flow.thanks_title} onChange={e => setFlow(f => ({ ...f, thanks_title: e.target.value }))} style={inputStyle} />
              </Field>
              <Field label="Message">
                <textarea value={flow.thanks_message} onChange={e => setFlow(f => ({ ...f, thanks_message: e.target.value }))} rows={3} style={{ ...inputStyle, resize: 'none' }} />
              </Field>
            </FlowSection>
          </div>
        )}
      </main>

      {destTask && (
        <CorrectDestinationsModal
          nodes={nodes}
          selected={destTask.correctDestinations ?? []}
          onSave={(dests) => {
            updateTask(destTask.tempId, 'correctDestinations', dests);
            updateTask(destTask.tempId, 'correctNodeTempId', dests[0] ?? null);
            setDestTask(null);
          }}
          onClose={() => setDestTask(null)}
        />
      )}
    </div>
  );
}

// ── Shared style object for all inputs ────────────────────────────────────────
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

function Section({ title, hint, action, children }) {
  return (
    <div
      className="p-6 space-y-4"
      style={{
        backgroundColor: 'var(--color-bg-card)',
        borderRadius: 'var(--radius-card)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="flex items-start justify-between">
        <div>
          <h2 className="font-semibold" style={{ color: 'var(--color-text-heading)' }}>{title}</h2>
          {hint && <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <div>
      <label className="block text-sm mb-1" style={{ color: 'var(--color-text-primary)', fontWeight: 500 }}>
        {label}
        {hint && <span className="ml-1 font-normal" style={{ color: 'var(--color-text-secondary)' }}>({hint})</span>}
      </label>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange, indent = false }) {
  return (
    <label className={`flex items-center gap-3 cursor-pointer ${indent ? 'ml-6' : ''}`}>
      <input
        type="checkbox"
        checked={!!checked}
        onChange={e => onChange(e.target.checked)}
        className="w-4 h-4"
        style={{ accentColor: 'var(--color-green-750)' }}
      />
      <span className="text-sm" style={{ color: 'var(--color-text-primary)' }}>{label}</span>
    </label>
  );
}

function FlowSection({ title, enabled, onToggle, children }) {
  return (
    <div
      className="p-6 space-y-4"
      style={{
        backgroundColor: 'var(--color-bg-card)',
        borderRadius: 'var(--radius-card)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="flex items-center justify-between">
        <h2 className="font-semibold" style={{ color: 'var(--color-text-heading)' }}>{title}</h2>
        <label className="flex items-center gap-2 cursor-pointer">
          <span className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
            {enabled ? 'Enabled' : 'Disabled'}
          </span>
          <div
            onClick={() => onToggle(!enabled)}
            className="relative cursor-pointer transition-colors"
            style={{
              width: '40px',
              height: '20px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: enabled ? 'var(--color-green-750)' : 'var(--color-neutral-300)',
            }}
          >
            <div
              className="absolute top-0.5 w-4 h-4 rounded-full shadow transition-transform"
              style={{
                backgroundColor: '#fff',
                transform: enabled ? 'translateX(22px)' : 'translateX(2px)',
              }}
            />
          </div>
        </label>
      </div>
      {enabled && children}
    </div>
  );
}
