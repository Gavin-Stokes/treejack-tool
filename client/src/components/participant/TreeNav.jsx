import { useState } from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * Drill-down tree navigation for participants.
 *
 * - Non-leaf nodes: clicking drills into them (shows children).
 * - Leaf nodes: clicking selects them directly (calls onSelect).
 * - "I'd find it here" button: selects the current level node (for non-leaf answers).
 * - onVisit(nodeId): fired whenever the participant visits a node (used for path tracking).
 */
export default function TreeNav({ nodes, onSelect, onVisit, buttonLabel = "I'd find it here", disabled = false }) {
  const [drillPath, setDrillPath] = useState([]);

  const childrenOf = (parentId) =>
    nodes
      .filter(n => parentId === null
        ? (n.parent_id === null || n.parent_id === undefined || n.parent_id === 0)
        : Number(n.parent_id) === Number(parentId))
      .sort((a, b) => a.order_index - b.order_index);

  const currentParentId = drillPath.length > 0 ? drillPath[drillPath.length - 1] : null;
  const currentChildren = childrenOf(currentParentId);

  const handleNodeClick = (node) => {
    if (disabled) return;
    onVisit?.(node.id);
    const hasChildren = childrenOf(node.id).length > 0;
    if (hasChildren) {
      setDrillPath([...drillPath, node.id]);
    } else {
      // Leaf node — select immediately
      onSelect(node);
    }
  };

  const navigateTo = (index) => {
    setDrillPath(drillPath.slice(0, index));
  };

  const breadcrumbNodes = drillPath.map(id => nodes.find(n => n.id === id)).filter(Boolean);
  const currentNode     = breadcrumbNodes[breadcrumbNodes.length - 1];

  return (
    <div className="flex flex-col h-full" style={{ fontFamily: 'var(--font-primary)' }}>
      {/* Breadcrumb */}
      <div
        className="flex items-center flex-wrap gap-1 px-4 py-3 text-sm"
        style={{
          backgroundColor: 'var(--color-neutral-100)',
          borderBottom: '1px solid var(--color-border-light)',
          minHeight: '44px',
        }}
      >
        <button
          onClick={() => navigateTo(0)}
          className="font-medium hover:underline transition-colors"
          style={{ color: 'var(--color-green-900)' }}
          disabled={disabled}
        >
          Home
        </button>
        {breadcrumbNodes.map((n, i) => (
          <span key={n.id} className="flex items-center gap-1">
            <ChevronRight size={14} style={{ color: 'var(--color-text-secondary)' }} />
            {i < breadcrumbNodes.length - 1 ? (
              <button
                onClick={() => navigateTo(i + 1)}
                className="hover:underline"
                style={{ color: 'var(--color-green-900)' }}
                disabled={disabled}
              >
                {n.label}
              </button>
            ) : (
              <span className="font-medium" style={{ color: 'var(--color-text-primary)' }}>
                {n.label}
              </span>
            )}
          </span>
        ))}
      </div>

      {/* Node list */}
      <div className="flex-1 overflow-y-auto" style={{ borderBottom: '1px solid var(--color-border-light)' }}>
        {currentChildren.length === 0 && (
          <p className="p-4 text-sm italic" style={{ color: 'var(--color-text-secondary)' }}>
            No items at this level.
          </p>
        )}
        {currentChildren.map((node, i) => {
          const hasChildren = childrenOf(node.id).length > 0;
          return (
            <button
              key={node.id}
              onClick={() => handleNodeClick(node)}
              disabled={disabled}
              className="w-full flex items-center justify-between px-4 py-3 text-left text-sm transition-colors"
              style={{
                borderTop: i === 0 ? 'none' : '1px solid var(--color-border-light)',
                color: 'var(--color-text-primary)',
                cursor: disabled ? 'default' : 'pointer',
                backgroundColor: 'transparent',
              }}
              onMouseEnter={e => {
                if (!disabled) e.currentTarget.style.backgroundColor = 'var(--color-green-50)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <span>{node.label}</span>
              {hasChildren
                ? <ChevronRight size={16} style={{ color: 'var(--color-text-secondary)', flexShrink: 0 }} />
                : <span className="text-xs shrink-0" style={{ color: 'var(--color-text-secondary)' }}>Select</span>
              }
            </button>
          );
        })}
      </div>

      {/* Select current folder level (for non-leaf answers) */}
      <div className="p-3" style={{ backgroundColor: '#fff' }}>
        <button
          onClick={() => !disabled && currentNode && onSelect(currentNode)}
          disabled={disabled || !currentNode}
          className="w-full py-2.5 px-4 text-sm font-medium transition-opacity"
          style={{
            backgroundColor: currentNode && !disabled ? 'var(--color-btn-primary-bg)' : 'var(--color-neutral-200)',
            color: currentNode && !disabled ? '#fff' : 'var(--color-text-secondary)',
            borderRadius: 'var(--radius-btn)',
            cursor: currentNode && !disabled ? 'pointer' : 'not-allowed',
          }}
        >
          {buttonLabel}
        </button>
      </div>
    </div>
  );
}
