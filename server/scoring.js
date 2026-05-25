/**
 * Response Scoring Logic
 * Calculates success/failure/directness metrics for tree test responses
 */

function getAncestorIds(nodeMap, nodeId) {
  const ancestors = [];
  let current = nodeMap[nodeId];
  while (current && current.parent_id) {
    ancestors.push(current.parent_id);
    current = nodeMap[current.parent_id];
  }
  return ancestors;
}

function isDirectSuccess(pathTaken, correctNodeId, nodeMap) {
  if (!Array.isArray(pathTaken) || pathTaken.length === 0) return false;
  const ancestorIds = getAncestorIds(nodeMap, correctNodeId);
  const validNodeIds = new Set([...ancestorIds, correctNodeId]);
  return pathTaken.every(id => validNodeIds.has(Number(id)));
}

function isIndirectSuccess(pathTaken, selectedNodeId, correctNodeId, nodeMap) {
  if (Number(selectedNodeId) !== Number(correctNodeId)) return false;
  return !isDirectSuccess(pathTaken, correctNodeId, nodeMap);
}

/**
 * Count backtracks using nodeMap parent-chain detection.
 * A backtrack occurs when the current node is not a child of the previous node
 * (i.e., the participant navigated up or sideways in the tree).
 */
function countBacktracks(pathTaken, nodeMap) {
  if (!Array.isArray(pathTaken) || pathTaken.length < 2) return 0;
  let backtracks = 0;
  for (let i = 1; i < pathTaken.length; i++) {
    const currNode = nodeMap[Number(pathTaken[i])];
    if (!currNode) continue;
    if (Number(currNode.parent_id) !== Number(pathTaken[i - 1])) backtracks++;
  }
  return backtracks;
}

function getFirstClickNodeId(pathTaken) {
  return Array.isArray(pathTaken) && pathTaken.length > 0 ? pathTaken[0] : null;
}

function estimateTimeToFirstClick(totalSeconds) {
  if (!totalSeconds) return 0;
  return Math.round(totalSeconds * 0.3);
}

/**
 * Score a single response (0-10 scale)
 * 10   = direct success (correct, straight path)
 * 7-9  = indirect success (correct, with detours)
 * 3    = indirect failure (visited correct node but ended wrong)
 * 0    = direct failure (never visited correct node) or skipped
 */
function scoreResponse(selectedNodeId, correctNodeId, pathTaken, isSkipped, nodeMap) {
  if (isSkipped || !selectedNodeId) return 0;

  if (Number(selectedNodeId) === Number(correctNodeId)) {
    if (isDirectSuccess(pathTaken, correctNodeId, nodeMap)) {
      return 10;
    }
    const pathLength = Array.isArray(pathTaken) ? pathTaken.length : 0;
    const ancestorCount = getAncestorIds(nodeMap, correctNodeId).length + 1;
    const complexity = pathLength - ancestorCount;
    if (complexity <= 1) return 9;
    if (complexity <= 3) return 8;
    return 7;
  }

  // Failure — check if participant visited the correct node at some point
  const visitedCorrect = Array.isArray(pathTaken) &&
    pathTaken.some(id => Number(id) === Number(correctNodeId));
  return visitedCorrect ? 3 : 0;
}

function calculateResponseMetrics(response, task, nodeMap) {
  const pathTaken = Array.isArray(response.path_taken)
    ? response.path_taken
    : JSON.parse(response.path_taken || '[]');
  const selectedNodeId = response.selected_node_id;
  const correctNodeId = task.correct_node_id;
  const isSkipped = selectedNodeId === null || selectedNodeId === undefined;

  const direct = !isSkipped && isDirectSuccess(pathTaken, correctNodeId, nodeMap);
  const indirect = !isSkipped && !direct && isIndirectSuccess(pathTaken, selectedNodeId, correctNodeId, nodeMap);
  const failed = !isSkipped && !direct && !indirect;

  return {
    first_click_node_id: getFirstClickNodeId(pathTaken),
    is_direct_success: direct,
    is_indirect_success: indirect,
    is_failure: failed,
    is_skipped: isSkipped,
    backtrack_count: countBacktracks(pathTaken, nodeMap),
    time_to_first_click_seconds: estimateTimeToFirstClick(response.time_taken_seconds),
    score: scoreResponse(selectedNodeId, correctNodeId, pathTaken, isSkipped, nodeMap)
  };
}

module.exports = {
  getAncestorIds,
  isDirectSuccess,
  isIndirectSuccess,
  countBacktracks,
  getFirstClickNodeId,
  estimateTimeToFirstClick,
  scoreResponse,
  calculateResponseMetrics
};
