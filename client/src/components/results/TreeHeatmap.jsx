/**
 * TreeHeatmap — displays the full tree with click-frequency heat colouring.
 *
 * Blue intensity = proportion of total clicks on that node.
 * Green ring     = the correct answer node for the active task.
 */
export default function TreeHeatmap({ nodes, clickCounts, selectCounts, correctNodeId, totalParticipants, overrideColors = {} }) {
  const childMap = {};
  nodes.forEach(n => {
    if (n.parent_id) {
      (childMap[n.parent_id] ??= []).push(n);
    }
  });

  const roots     = nodes.filter(n => !n.parent_id).sort((a, b) => a.order_index - b.order_index);
  const maxClicks = Math.max(...Object.values(clickCounts).map(Number), 1);

  const renderNode = (node, depth = 0) => {
    const children    = (childMap[node.id] ?? []).sort((a, b) => a.order_index - b.order_index);
    const hasChildren = children.length > 0;
    const clicks      = Number(clickCounts[node.id]  ?? 0);
    const selects     = Number(selectCounts[node.id] ?? 0);
    const intensity   = clicks / maxClicks;            // 0–1
    const isCorrect   = node.id === correctNodeId;
    const selectPct   = totalParticipants > 0
      ? Math.round((selects / totalParticipants) * 100)
      : 0;

    // Map intensity to a blue-tinted background
    const overrideColor = overrideColors[node.id];
    let bg, textCol;
    if (overrideColor === 'correct') {
      bg = 'rgba(34,197,94,0.15)';
    } else if (overrideColor === 'incorrect') {
      bg = 'rgba(239,68,68,0.12)';
    } else {
      const bgAlpha = clicks > 0 ? 0.07 + intensity * 0.55 : 0;
      bg      = bgAlpha > 0 ? `rgba(37,99,235,${bgAlpha.toFixed(2)})` : undefined;
      textCol = intensity > 0.65 ? '#fff' : undefined;
    }

    return (
      <div key={node.id}>
        <div
          className={`
            flex items-center gap-2 px-3 py-1.5 rounded-lg mb-0.5
            ${isCorrect ? 'ring-2 ring-green-400 ring-offset-1' : ''}
          `}
          style={{
            marginLeft: `${depth * 1.25}rem`,
            backgroundColor: bg,
            color: textCol,
          }}
        >
          {/* Tree connector */}
          <span className="text-xs w-3.5 shrink-0 opacity-40">
            {hasChildren ? '▶' : '○'}
          </span>

          {/* Label */}
          <span className="text-sm flex-1">{node.label}</span>

          {/* Badges */}
          <div className="flex items-center gap-2 ml-2 shrink-0">
            {isCorrect && (
              <span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full font-medium">
                ✓ correct
              </span>
            )}
            {selects > 0 && (
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${isCorrect ? 'bg-green-200 text-green-800' : 'bg-blue-100 text-blue-700'}`}>
                {selects} selected ({selectPct}%)
              </span>
            )}
            {clicks > 0 && (
              <span className="text-xs text-gray-400 tabular-nums">
                {clicks} click{clicks !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>

        {/* Children always shown (no collapse in heatmap — researchers need full picture) */}
        {children.map(child => renderNode(child, depth + 1))}
      </div>
    );
  };

  if (nodes.length === 0) {
    return <p className="text-gray-400 text-sm">No tree data available.</p>;
  }

  return (
    <div className="space-y-0">
      {roots.map(n => renderNode(n))}
    </div>
  );
}
