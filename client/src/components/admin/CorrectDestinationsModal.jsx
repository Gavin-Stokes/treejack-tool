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
  const [checked, setChecked] = useState(new Set(selected));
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
          className={[
            'flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer select-none',
            isChecked ? 'bg-blue-50' : 'hover:bg-gray-50'
          ].join(' ')}
          style={{ paddingLeft: `${0.75 + depth * 1.25}rem` }}
        >
          {/* Expand toggle */}
          <button
            onClick={() => hasChildren && toggleExpand(node.tempId)}
            className={`shrink-0 w-4 h-4 flex items-center justify-center text-gray-400 ${!hasChildren ? 'invisible' : ''}`}
          >
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>

          {/* Checkbox */}
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => toggle(node.tempId)}
            className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 shrink-0"
          />

          {/* Label */}
          <span
            className={`text-sm flex-1 ${isChecked ? 'text-blue-800 font-medium' : 'text-gray-700'}`}
            onClick={() => toggle(node.tempId)}
          >
            {node.label || <span className="italic text-gray-400">(unnamed)</span>}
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg flex flex-col max-h-[80vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div>
            <h2 className="font-semibold text-gray-900">Select correct destinations</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Check all nodes that count as a correct answer for this task.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>
        </div>

        {/* Tree */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {nodes.length === 0
            ? <p className="text-sm text-gray-400 text-center py-8">Build the tree first on the Tree tab.</p>
            : <div className="space-y-0.5">{roots.map(n => renderNode(n))}</div>
          }
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200">
          <span className="text-sm text-gray-500">
            {selectedCount === 0 ? 'None selected' : `${selectedCount} destination${selectedCount !== 1 ? 's' : ''} selected`}
          </span>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              onClick={() => onSave([...checked])}
              className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
