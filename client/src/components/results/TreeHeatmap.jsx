/**
 * TreeHeatmap — displays the full tree with click-frequency heat colouring.
 *
 * Green intensity = proportion of total clicks on that node.
 * Green ring      = the correct answer node for the active task.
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
    const intensity   = clicks / maxClicks;
    const isCorrect   = node.id === correctNodeId;
    const selectPct   = totalParticipants > 0
      ? Math.round((selects / totalParticipants) * 100)
      : 0;

    const overrideColor = overrideColors[node.id];
    let bg, textCol;
    if (overrideColor === 'correct') {
      bg = 'rgba(0,134,96,0.12)';
    } else if (overrideColor === 'incorrect') {
      bg = 'rgba(220,38,38,0.09)';
    } else {
      const bgAlpha = clicks > 0 ? 0.06 + intensity * 0.5 : 0;
      bg      = bgAlpha > 0 ? `rgba(0,134,96,${bgAlpha.toFixed(2)})` : undefined;
      textCol = intensity > 0.65 ? '#fff' : undefined;
    }

    return (
      <div key={node.id}>
        <div
          className="flex items-center gap-2 px-3 py-1.5 mb-0.5"
          style={{
            marginLeft: `${depth * 1.25}rem`,
            backgroundColor: bg,
            color: textCol,
            borderRadius: 'var(--radius-btn)',
            outline: isCorrect ? '2px solid var(--color-green-800)' : 'none',
            outlineOffset: isCorrect ? '1px' : undefined,
          }}
        >
          <span className="text-xs w-3.5 shrink-0 opacity-40">
            {hasChildren ? '▶' : '○'}
          </span>

          <span className="text-sm flex-1" style={{ fontFamily: 'var(--font-primary)', color: textCol ?? 'var(--color-text-primary)' }}>
            {node.label}
          </span>

          <div className="flex items-center gap-2 ml-2 shrink-0">
            {isCorrect && (
              <span
                className="text-xs px-1.5 py-0.5 font-medium"
                style={{
                  backgroundColor: 'var(--color-green-50)',
                  color: 'var(--color-green-900)',
                  borderRadius: 'var(--radius-pill)',
                }}
              >
                correct
              </span>
            )}
            {selects > 0 && (
              <span
                className="text-xs px-1.5 py-0.5"
                style={{
                  backgroundColor: isCorrect ? 'var(--color-green-150)' : 'var(--color-green-50)',
                  color: isCorrect ? 'var(--color-green-900)' : 'var(--color-green-800)',
                  borderRadius: 'var(--radius-pill)',
                }}
              >
                {selects} selected ({selectPct}%)
              </span>
            )}
            {clicks > 0 && (
              <span
                className="text-xs tabular-nums"
                style={{ color: textCol ?? 'var(--color-text-secondary)' }}
              >
                {clicks} click{clicks !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>

        {children.map(child => renderNode(child, depth + 1))}
      </div>
    );
  };

  if (nodes.length === 0) {
    return <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>No tree data available.</p>;
  }

  return (
    <div className="space-y-0" style={{ fontFamily: 'var(--font-primary)' }}>
      {roots.map(n => renderNode(n))}
    </div>
  );
}
