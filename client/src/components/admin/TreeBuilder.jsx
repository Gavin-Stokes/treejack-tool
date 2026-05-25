import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export default function TreeBuilder({ nodes, onChange, newId }) {
  const [collapsed, setCollapsed] = useState(new Set());

  const childMap = {};
  const roots    = [];
  nodes.forEach(n => {
    if (n.parentTempId) (childMap[n.parentTempId] ??= []).push(n);
    else                roots.push(n);
  });

  const addRoot  = () =>
    onChange(prev => [...prev, { tempId: newId(), label: '', parentTempId: null, order_index: roots.length }]);

  const addChild = (parentTempId) => {
    const siblings = nodes.filter(n => n.parentTempId === parentTempId);
    onChange(prev => [...prev, { tempId: newId(), label: '', parentTempId, order_index: siblings.length }]);
    setCollapsed(prev => { const next = new Set(prev); next.delete(parentTempId); return next; });
  };

  const rename = (tempId, label) =>
    onChange(prev => prev.map(n => n.tempId === tempId ? { ...n, label } : n));

  const remove = (tempId) => {
    const toDelete = new Set();
    const collect  = (tid) => {
      toDelete.add(tid);
      nodes.filter(n => n.parentTempId === tid).forEach(c => collect(c.tempId));
    };
    collect(tempId);
    onChange(prev => prev.filter(n => !toDelete.has(n.tempId)));
  };

  const move = (tempId, dir) => {
    const node     = nodes.find(n => n.tempId === tempId);
    const siblings = nodes.filter(n => n.parentTempId === node.parentTempId).sort((a, b) => a.order_index - b.order_index);
    const idx      = siblings.findIndex(n => n.tempId === tempId);
    const swap     = siblings[idx + dir];
    if (!swap) return;
    onChange(prev => prev.map(n => {
      if (n.tempId === tempId)      return { ...n, order_index: swap.order_index };
      if (n.tempId === swap.tempId) return { ...n, order_index: node.order_index };
      return n;
    }));
  };

  const expandAll   = () => setCollapsed(new Set());
  const collapseAll = () => {
    const nonLeaves = new Set(nodes.filter(n => nodes.some(c => c.parentTempId === n.tempId)).map(n => n.tempId));
    setCollapsed(nonLeaves);
  };
  const clearTree = () => onChange([]);

  const toggleCollapse = (tempId) =>
    setCollapsed(prev => { const next = new Set(prev); next.has(tempId) ? next.delete(tempId) : next.add(tempId); return next; });

  const renderNode = (node, depth = 0) => {
    const children    = (childMap[node.tempId] ?? []).sort((a, b) => a.order_index - b.order_index);
    const hasChildren = children.length > 0;
    const isCollapsed = collapsed.has(node.tempId);
    const siblings    = nodes.filter(n => n.parentTempId === node.parentTempId).sort((a, b) => a.order_index - b.order_index);
    const idx         = siblings.findIndex(n => n.tempId === node.tempId);

    return (
      <div key={node.tempId} style={{ marginLeft: depth > 0 ? '1.25rem' : 0 }}>
        <div className="flex items-center gap-1 py-1 group">
          {/* Collapse toggle */}
          <button
            onClick={() => hasChildren && toggleCollapse(node.tempId)}
            className="shrink-0 w-5 h-5 flex items-center justify-center transition-colors"
            style={{
              color: hasChildren ? 'var(--color-text-secondary)' : 'transparent',
              visibility: hasChildren ? 'visible' : 'hidden',
            }}
          >
            {isCollapsed
              ? <ChevronRight size={13} />
              : <ChevronDown size={13} />
            }
          </button>

          {/* Label */}
          <input
            value={node.label}
            onChange={e => rename(node.tempId, e.target.value)}
            placeholder="Node label…"
            className="flex-1 px-2 py-1 text-sm min-w-0"
            style={{
              border: '1px solid var(--color-border-default)',
              borderRadius: '0',
              color: 'var(--color-text-primary)',
              backgroundColor: '#fff',
              fontFamily: 'var(--font-primary)',
              outline: 'none',
              minHeight: '36px',
            }}
            onFocus={e => { e.target.style.outline = '3px solid var(--color-focus)'; e.target.style.outlineOffset = '0px'; }}
            onBlur={e => { e.target.style.outline = 'none'; }}
          />

          {/* Actions — shown on hover/focus */}
          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
            <IconBtn title="Move up"   disabled={idx === 0}                   onClick={() => move(node.tempId, -1)}>Up</IconBtn>
            <IconBtn title="Move down" disabled={idx === siblings.length - 1} onClick={() => move(node.tempId,  1)}>Down</IconBtn>
            <button
              title="Add child node"
              onClick={() => addChild(node.tempId)}
              className="text-xs px-1.5 py-1 transition-colors"
              style={{ color: 'var(--color-green-900)', borderRadius: 'var(--radius-btn)' }}
              onMouseEnter={e => { e.target.style.backgroundColor = 'var(--color-green-50)'; }}
              onMouseLeave={e => { e.target.style.backgroundColor = 'transparent'; }}
            >
              + child
            </button>
            <button
              title="Delete node and children"
              onClick={() => remove(node.tempId)}
              className="text-xs px-1.5 py-1 transition-colors"
              style={{ color: '#dc2626', borderRadius: 'var(--radius-btn)' }}
              onMouseEnter={e => { e.target.style.backgroundColor = '#fef2f2'; }}
              onMouseLeave={e => { e.target.style.backgroundColor = 'transparent'; }}
            >
              Remove
            </button>
          </div>
        </div>

        {hasChildren && !isCollapsed && (
          <div>{children.map(c => renderNode(c, depth + 1))}</div>
        )}
      </div>
    );
  };

  const sortedRoots = roots.sort((a, b) => a.order_index - b.order_index);

  return (
    <div style={{ fontFamily: 'var(--font-primary)' }}>
      {/* Toolbar */}
      <div className="flex items-center gap-3 mb-3">
        <button
          onClick={addRoot}
          className="text-sm font-medium hover:opacity-80 transition-opacity"
          style={{ color: 'var(--color-green-900)' }}
        >
          Add root node
        </button>
        {nodes.length > 0 && (
          <>
            <span style={{ color: 'var(--color-border-light)' }}>|</span>
            <button
              onClick={expandAll}
              className="text-xs hover:opacity-80 transition-opacity"
              style={{ color: 'var(--color-text-secondary)' }}
            >
              Expand all
            </button>
            <button
              onClick={collapseAll}
              className="text-xs hover:opacity-80 transition-opacity"
              style={{ color: 'var(--color-text-secondary)' }}
            >
              Collapse all
            </button>
            <span style={{ color: 'var(--color-border-light)' }}>|</span>
            <button
              onClick={clearTree}
              className="text-xs hover:opacity-80 transition-opacity"
              style={{ color: '#dc2626' }}
            >
              Delete tree
            </button>
          </>
        )}
        {nodes.length > 0 && (
          <span className="ml-auto text-xs" style={{ color: 'var(--color-text-secondary)' }}>
            {nodes.length} node{nodes.length !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {nodes.length === 0 ? (
        <p className="text-sm py-2" style={{ color: 'var(--color-text-secondary)' }}>
          No nodes yet. Click "Add root node" to start.
        </p>
      ) : (
        <div
          className="p-4 space-y-0.5"
          style={{
            backgroundColor: 'var(--color-neutral-100)',
            border: '1px solid var(--color-border-light)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          {sortedRoots.map(n => renderNode(n))}
        </div>
      )}
    </div>
  );
}

function IconBtn({ children, disabled, onClick, title }) {
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={onClick}
      className="text-xs px-1 py-1 disabled:opacity-20 transition-colors"
      style={{ color: 'var(--color-text-secondary)', borderRadius: 'var(--radius-btn)' }}
      onMouseEnter={e => { if (!disabled) e.target.style.backgroundColor = 'var(--color-neutral-200)'; }}
      onMouseLeave={e => { e.target.style.backgroundColor = 'transparent'; }}
    >
      {children}
    </button>
  );
}
