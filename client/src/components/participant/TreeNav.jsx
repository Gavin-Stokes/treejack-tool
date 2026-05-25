import { useState } from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * Drill-down tree navigation for participants.
 *
 * Starts at root level. Each click on a non-leaf drills into that branch.
 * Breadcrumb at top lets participants navigate back. "I'd find it here"
 * button at the bottom selects the current level node.
 */
export default function TreeNav({ nodes, onSelect, buttonLabel = "I'd find it here", disabled = false }) {
  const [drillPath, setDrillPath] = useState([]);

  const childrenOf = (parentId) =>
    nodes
      .filter(n => parentId === null
        ? (n.parent_id === null || n.parent_id === undefined || n.parent_id === 0)
        : Number(n.parent_id) === Number(parentId))
      .sort((a, b) => a.order_index - b.order_index);

  const currentParentId = drillPath.length > 0 ? drillPath[drillPath.length - 1] : null;
  const currentChildren = childrenOf(currentParentId);

  const drillInto = (node) => {
    const hasChildren = childrenOf(node.id).length > 0;
    if (hasChildren) setDrillPath([...drillPath, node.id]);
  };

  const navigateTo = (index) => {
    setDrillPath(drillPath.slice(0, index));
  };

  const breadcrumbNodes = drillPath.map(id => nodes.find(n => n.id === id)).filter(Boolean);
  const currentNode     = breadcrumbNodes[breadcrumbNodes.length - 1];

  return (
    <div className="flex flex-col h-full">
      {/* Breadcrumb */}
      <div className="flex items-center flex-wrap gap-1 px-4 py-3 bg-gray-50 border-b border-gray-200 text-sm min-h-[44px]">
        <button
          onClick={() => navigateTo(0)}
          className="text-blue-600 hover:underline font-medium"
          disabled={disabled}
        >
          Home
        </button>
        {breadcrumbNodes.map((n, i) => (
          <span key={n.id} className="flex items-center gap-1">
            <ChevronRight size={14} className="text-gray-400" />
            {i < breadcrumbNodes.length - 1 ? (
              <button
                onClick={() => navigateTo(i + 1)}
                className="text-blue-600 hover:underline"
                disabled={disabled}
              >
                {n.label}
              </button>
            ) : (
              <span className="text-gray-700 font-medium">{n.label}</span>
            )}
          </span>
        ))}
      </div>

      {/* Node list */}
      <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
        {currentChildren.length === 0 && (
          <p className="p-4 text-gray-400 text-sm italic">No items at this level.</p>
        )}
        {currentChildren.map(node => {
          const hasChildren = childrenOf(node.id).length > 0;
          return (
            <button
              key={node.id}
              onClick={() => drillInto(node)}
              disabled={disabled || !hasChildren}
              className={[
                'w-full flex items-center justify-between px-4 py-3 text-left text-sm transition-colors',
                hasChildren && !disabled
                  ? 'hover:bg-blue-50 cursor-pointer text-gray-800'
                  : 'text-gray-500 cursor-default',
              ].join(' ')}
            >
              <span>{node.label}</span>
              {hasChildren && <ChevronRight size={16} className="text-gray-400 flex-shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Select current level */}
      <div className="border-t border-gray-200 p-3 bg-white">
        <button
          onClick={() => !disabled && currentNode && onSelect(currentNode)}
          disabled={disabled || !currentNode}
          className={[
            'w-full py-2.5 px-4 rounded-md text-sm font-medium transition-colors',
            currentNode && !disabled
              ? 'bg-blue-600 hover:bg-blue-700 text-white'
              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
          ].join(' ')}
        >
          {buttonLabel}
        </button>
      </div>
    </div>
  );
}
