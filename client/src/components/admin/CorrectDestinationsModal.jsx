import { useState } from 'react';
import { X, ChevronRight, ChevronDown } from 'lucide-react';

/**
 * Modal for selecting one or more correct destination nodes from the tree.
 * nodes: flat array of editor nodes with tempId, parentTempId, label, order_index
 * selected: array of tempIds currently selected
 * onSave(selected): called with updated selection array
 * onClose(): called when modal is dismissed
 */
export default function CorrectDestinationsModal({ nodes, selected, onSave, onClose }) {
  const [checked,  setChecked]  = useState(new Set(selected));
  const [expanded, setExpanded] = useState(new Set());

  const childMap = {};
  nodes.forEach(n => {
    if (n.parentTempId) (childMap[n.parentTempId] ??= []).push(n);
  });
  const roots = nodes
    .filter(n => !n.parentTempId)
    .sort((a, b) => a.order_index - b.order_index);

  const toggle = (tempId) => {
    setChecked(prev => {
      const next = new Set(prev);
      next.has(tempId) ? next.delete(tempId) : next.add(tempId);
      return next;
    });
  };

  const toggleExpand = (tempId) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(tempId) ? next.delete(tempId) : next.add(tempId);
      return next;
    });
  };

  const renderNode = (node, depth = 0) => {
    const children    = (childMap[node.tempId] ?? []).sort((a, b) => a.order_index - b.order_index);
    const hasChildren = children.length > 0;
    const isExpanded  = expanded.has(node.tempId);
    const isChecked   = checked.has(node.tempId);

    return (
      <div key={node.tempId}>
        <div
          className="flex items-center gap-2 py-2 cursor-pointer select-none transition-colors"
          style={{
            paddingLeft: `${0.75 + depth * 1.25}rem`,
            paddingRight: '0.75rem',
            backgroundColor: isChecked ? 'var(--color-green-50)' : 'transparent',
            borderRadius: 'var(--radius-btn)',
          }}
          onMouseEnter={e => { if (!isChecked) e.currentTarget.style.backgroundColor = 'var(--color-neutral-100)'; }}
          onMouseLeave={e => { if (!isChecked) e.currentTarget.style.backgroundColor = 'transparent'; }}
        >
          {/* Expand toggle */}
          <button
            onClick={() => hasChildren && toggleExpand(node.tempId)}
            className="shrink-0 w-4 h-4 flex items-center justify-center"
            style={{
              color: 'var(--color-text-secondary)',
              visibility: hasChildren ? 'visible' : 'hidden',
            }}
          >
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>

          {/* Checkbox */}
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => toggle(node.tempId)}
            className="w-4 h-4 shrink-0"
            style={{ accentColor: 'var(--color-green-750)' }}
          />

          {/* Label */}
          <span
            className="text-sm flex-1"
            onClick={() => toggle(node.tempId)}
            style={{
              color: isChecked ? 'var(--color-green-900)' : 'var(--color-text-primary)',
              fontWeight: isChecked ? 500 : 400,
              fontFamily: 'var(--font-primary)',
            }}
          >
            {node.label || <span className="italic" style={{ color: 'var(--color-text-secondary)' }}>(unnamed)</span>}
          </span>
        </div>

        {hasChildren && isExpanded && (
          <div>{children.map(c => renderNode(c, depth + 1))}</div>
        )}
      </div>
    );
  };

  const selectedCount = checked.size;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
    >
      <div
        className="w-full max-w-lg flex flex-col"
        style={{
          backgroundColor: '#fff',
          borderRadius: 'var(--radius-card-lg)',
          boxShadow: 'var(--shadow-chat)',
          maxHeight: '80vh',
          fontFamily: 'var(--font-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4"
          style={{ borderBottom: '1px solid var(--color-border-light)' }}
        >
          <div>
            <h2 className="font-semibold" style={{ color: 'var(--color-text-heading)' }}>
              Select correct destinations
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
              Check all nodes that count as a correct answer for this task.
            </p>
          </div>
          <button
            onClick={onClose}
            className="transition-opacity hover:opacity-70"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Tree */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {nodes.length === 0
            ? (
              <p className="text-sm text-center py-8" style={{ color: 'var(--color-text-secondary)' }}>
                Build the tree first on the Tree tab.
              </p>
            )
            : <div className="space-y-0.5">{roots.map(n => renderNode(n))}</div>
          }
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between px-6 py-4"
          style={{ borderTop: '1px solid var(--color-border-light)' }}
        >
          <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            {selectedCount === 0 ? 'None selected' : `${selectedCount} destination${selectedCount !== 1 ? 's' : ''} selected`}
          </span>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm transition-opacity hover:opacity-80"
              style={{
                border: '1px solid var(--color-border-light)',
                borderRadius: 'var(--radius-btn)',
                color: 'var(--color-text-primary)',
                backgroundColor: '#fff',
              }}
            >
              Cancel
            </button>
            <button
              onClick={() => onSave([...checked])}
              className="px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--color-btn-primary-bg)',
                color: '#fff',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
