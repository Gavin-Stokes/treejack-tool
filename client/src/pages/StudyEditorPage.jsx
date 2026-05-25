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
  const [destTask, setDestTask] = useState(null); // task whose destinations modal is open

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

  // ── Task helpers ────────────────────────────────────────────────────────────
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

  // ── Save ────────────────────────────────────────────────────────────────────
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

  const nodeOptions = flatOptions(nodes);

  // Label for a correct destinations selection
  const destLabel = (task) => {
    const dests = task.correctDestinations ?? [];
    if (dests.length === 0) return '— none selected —';
    const labels = dests.map(tid => nodes.find(n => n.tempId === tid)?.label ?? '?');
    if (labels.length === 1) return labels[0];
    return `${labels[0]} +${labels.length - 1} more`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-400">Loading study…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/" className="text-gray-400 hover:text-gray-600 text-sm">← Back</Link>
            <h1 className="text-lg font-semibold text-gray-900">
              {isEditing ? (name || 'Edit Study') : 'New Study'}
            </h1>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>

        {/* Tabs */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex gap-1 border-t border-gray-100">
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

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm mb-6">
            {error}
          </div>
        )}
        {isEditing && activeTab === 'Tree' && (
          <div className="bg-amber-50 border border-amber-200 text-amber-700 px-4 py-3 rounded-lg text-sm mb-6">
            Saving edits will replace the existing tree and all response data.
          </div>
        )}

        {/* ── Details tab ─────────────────────────────────────────────────── */}
        {activeTab === 'Details' && (
          <div className="space-y-6">
            <Section title="Study details">
              <Field label="Study name *">
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. E-Commerce Navigation Study"
                  className={inputCls}
                />
              </Field>
              <Field label="Description" hint="Shown to participants on the welcome screen">
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Brief description of the study"
                  className={`${inputCls} resize-none`}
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
                  className={inputCls}
                  placeholder="I'd find it here"
                />
              </Field>
            </Section>
          </div>
        )}

        {/* ── Tree tab ────────────────────────────────────────────────────── */}
        {activeTab === 'Tree' && (
          <Section title="Navigation tree" hint="Build the menu hierarchy participants will navigate.">
            <TreeBuilder nodes={nodes} onChange={setNodes} newId={uid} />
          </Section>
        )}

        {/* ── Tasks tab ───────────────────────────────────────────────────── */}
        {activeTab === 'Tasks' && (
          <Section
            title="Tasks"
            hint="Each task shows a question and asks participants to navigate the tree."
            action={<button onClick={addTask} className="text-sm text-blue-600 hover:underline">+ Add task</button>}
          >
            {tasks.length === 0
              ? <p className="text-sm text-gray-400">No tasks yet. Add one above.</p>
              : (
                <div className="space-y-4">
                  {tasks.map((task, i) => (
                    <div key={task.tempId} className="border border-gray-200 rounded-xl p-4 space-y-3 bg-gray-50">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Task {i + 1}</span>
                        <div className="flex items-center gap-2">
                          <button onClick={() => moveTask(task.tempId, -1)} disabled={i === 0} className="text-gray-400 hover:text-gray-600 disabled:opacity-20 text-xs px-1">↑</button>
                          <button onClick={() => moveTask(task.tempId, 1)} disabled={i === tasks.length - 1} className="text-gray-400 hover:text-gray-600 disabled:opacity-20 text-xs px-1">↓</button>
                          <button onClick={() => removeTask(task.tempId)} className="text-xs text-red-400 hover:text-red-600 ml-1">Remove</button>
                        </div>
                      </div>
                      <Field label="Question">
                        <input
                          value={task.question}
                          onChange={e => updateTask(task.tempId, 'question', e.target.value)}
                          placeholder="e.g. Where would you go to return a product?"
                          className={`${inputCls} bg-white`}
                        />
                      </Field>
                      <Field label="Correct destinations">
                        <div className="flex items-center gap-2">
                          <span className="flex-1 text-sm text-gray-700 truncate bg-white border border-gray-200 rounded-lg px-3 py-2">
                            {destLabel(task)}
                          </span>
                          <button
                            onClick={() => setDestTask(task)}
                            className="text-xs text-blue-600 hover:underline shrink-0 border border-blue-200 rounded-lg px-3 py-2 bg-white"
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

        {/* ── Study flow tab ──────────────────────────────────────────────── */}
        {activeTab === 'Study flow' && (
          <div className="space-y-6">
            <FlowSection
              title="Welcome screen"
              enabled={flow.welcome_enabled}
              onToggle={v => setFlow(f => ({ ...f, welcome_enabled: v }))}
            >
              <Field label="Title">
                <input value={flow.welcome_title} onChange={e => setFlow(f => ({ ...f, welcome_title: e.target.value }))} className={inputCls} />
              </Field>
              <Field label="Message">
                <textarea value={flow.welcome_message} onChange={e => setFlow(f => ({ ...f, welcome_message: e.target.value }))} rows={3} className={`${inputCls} resize-none`} placeholder="Leave blank for default instructions" />
              </Field>
            </FlowSection>

            <FlowSection
              title="Before you start screen"
              enabled={flow.before_start_enabled}
              onToggle={v => setFlow(f => ({ ...f, before_start_enabled: v }))}
            >
              <Field label="Title">
                <input value={flow.before_start_title} onChange={e => setFlow(f => ({ ...f, before_start_title: e.target.value }))} className={inputCls} />
              </Field>
              <Field label="Message">
                <textarea value={flow.before_start_message} onChange={e => setFlow(f => ({ ...f, before_start_message: e.target.value }))} rows={3} className={`${inputCls} resize-none`} placeholder="Instructions shown before tasks begin" />
              </Field>
            </FlowSection>

            <FlowSection
              title="Thank you screen"
              enabled={flow.thanks_enabled}
              onToggle={v => setFlow(f => ({ ...f, thanks_enabled: v }))}
            >
              <Field label="Title">
                <input value={flow.thanks_title} onChange={e => setFlow(f => ({ ...f, thanks_title: e.target.value }))} className={inputCls} />
              </Field>
              <Field label="Message">
                <textarea value={flow.thanks_message} onChange={e => setFlow(f => ({ ...f, thanks_message: e.target.value }))} rows={3} className={`${inputCls} resize-none`} />
              </Field>
            </FlowSection>
          </div>
        )}
      </main>

      {/* Correct destinations modal */}
      {destTask && (
        <CorrectDestinationsModal
          nodes={nodes}
          selected={destTask.correctDestinations ?? []}
          onSave={(dests) => {
            updateTask(destTask.tempId, 'correctDestinations', dests);
            // Also set correctNodeTempId to the first destination for backwards compat
            updateTask(destTask.tempId, 'correctNodeTempId', dests[0] ?? null);
            setDestTask(null);
          }}
          onClose={() => setDestTask(null)}
        />
      )}
    </div>
  );
}

// ── Small layout helpers ──────────────────────────────────────────────────────

const inputCls = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

function Section({ title, hint, action, children }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="font-semibold text-gray-800">{title}</h2>
          {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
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
      <label className="block text-sm text-gray-600 mb-1">
        {label}
        {hint && <span className="ml-1 text-gray-400 font-normal">({hint})</span>}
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
        className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
      />
      <span className="text-sm text-gray-700">{label}</span>
    </label>
  );
}

function FlowSection({ title, enabled, onToggle, children }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-gray-800">{title}</h2>
        <label className="flex items-center gap-2 cursor-pointer">
          <span className="text-xs text-gray-500">{enabled ? 'Enabled' : 'Disabled'}</span>
          <div
            onClick={() => onToggle(!enabled)}
            className={[
              'w-10 h-5 rounded-full transition-colors cursor-pointer relative',
              enabled ? 'bg-blue-600' : 'bg-gray-200'
            ].join(' ')}
          >
            <div className={[
              'absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform',
              enabled ? 'translate-x-5' : 'translate-x-0.5'
            ].join(' ')} />
          </div>
        </label>
      </div>
      {enabled && children}
    </div>
  );
}
