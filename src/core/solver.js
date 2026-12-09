// 제약 전파 + 백트래킹 솔버.
// edges: Int8Array (UNKNOWN / LINE / CROSS), clues: Int8Array (-1 = 숫자 없음)
export const UNKNOWN = 0, LINE = 1, CROSS = 2;

function cluesOk(g, edges, clues, extra) {
  for (let c = 0; c < g.nCells; c++) {
    const k = clues[c];
    if (k < 0) continue;
    let n = 0;
    for (const e of g.cellEdges[c]) if (edges[e] === LINE || e === extra) n++;
    if (n !== k) return false;
  }
  return true;
}

// 선 변들의 연결 성분을 계산한다.
function components(g, edges) {
  const parent = Int32Array.from({ length: g.nVtx }, (_, i) => i);
  const find = (x) => {
    while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
    return x;
  };
  const deg = new Int8Array(g.nVtx);
  let total = 0;
  for (let e = 0; e < g.nE; e++) {
    if (edges[e] !== LINE) continue;
    const [a, b] = g.edgeVertices[e];
    deg[a]++; deg[b]++; total++;
    parent[find(a)] = find(b);
  }
  return { find, deg, total };
}

// 조기 폐곡선 규칙. 반환: -1 = 모순, 1 = 변경 있음, 0 = 변경 없음
const CONTRADICTION = -1;
function loopCheck(g, edges, clues) {
  const { find, deg, total } = components(g, edges);
  if (total === 0) return 0;

  const compEdges = new Map();
  const hasEnd = new Set();
  for (let e = 0; e < g.nE; e++) {
    if (edges[e] !== LINE) continue;
    const root = find(g.edgeVertices[e][0]);
    compEdges.set(root, (compEdges.get(root) || 0) + 1);
  }
  for (let v = 0; v < g.nVtx; v++) if (deg[v] === 1) hasEnd.add(find(v));

  let changed = false;
  for (const [root, n] of compEdges) {
    if (hasEnd.has(root)) continue; // 열린 경로
    // 닫힌 고리: 이게 유일한 선이고 모든 숫자가 맞아야 유효
    if (n !== total || !cluesOk(g, edges, clues, -1)) return CONTRADICTION;
    for (let e = 0; e < g.nE; e++)
      if (edges[e] === UNKNOWN) { edges[e] = CROSS; changed = true; }
    return changed ? 1 : 0;
  }
  // 열린 경로의 두 끝을 직접 잇는 미정 변: 마지막 한 획일 때만 허용
  for (let e = 0; e < g.nE; e++) {
    if (edges[e] !== UNKNOWN) continue;
    const [a, b] = g.edgeVertices[e];
    if (deg[a] > 0 && deg[b] > 0 && find(a) === find(b)) {
      const n = compEdges.get(find(a));
      if (n !== total || !cluesOk(g, edges, clues, e)) { edges[e] = CROSS; changed = true; }
    }
  }
  return changed ? 1 : 0;
}

// 규칙 전파. 모순이면 false.
export function propagate(g, edges, clues, loopRule = true) {
  let changed = true;
  while (changed) {
    changed = false;

    for (let c = 0; c < g.nCells; c++) {
      const k = clues[c];
      if (k < 0) continue;
      const ce = g.cellEdges[c];
      let line = 0, unk = 0;
      for (const e of ce) { if (edges[e] === LINE) line++; else if (edges[e] === UNKNOWN) unk++; }
      if (line > k || line + unk < k) return false;
      if (unk > 0 && (line === k || line + unk === k)) {
        const v = line === k ? CROSS : LINE;
        for (const e of ce) if (edges[e] === UNKNOWN) edges[e] = v;
        changed = true;
      }
    }

    for (let v = 0; v < g.nVtx; v++) {
      const ve = g.vertexEdges[v];
      let line = 0, unk = 0;
      for (const e of ve) { if (edges[e] === LINE) line++; else if (edges[e] === UNKNOWN) unk++; }
      if (line > 2 || (line === 1 && unk === 0)) return false;
      if (unk === 0) continue;
      if (line === 2) {
        for (const e of ve) if (edges[e] === UNKNOWN) edges[e] = CROSS;
        changed = true;
      } else if (line === 1 && unk === 1) {
        for (const e of ve) if (edges[e] === UNKNOWN) edges[e] = LINE;
        changed = true;
      } else if (line === 0 && unk === 1) {
        for (const e of ve) if (edges[e] === UNKNOWN) edges[e] = CROSS;
        changed = true;
      }
    }

    if (loopRule) {
      const r = loopCheck(g, edges, clues);
      if (r === CONTRADICTION) return false;
      if (r === 1) changed = true;
    }
  }
  return true;
}

// 모든 변이 확정된 상태가 유효한 단일 고리인가
export function isValid(g, edges, clues) {
  const { find, deg, total } = components(g, edges);
  if (total === 0) return false;
  const roots = new Set();
  for (let v = 0; v < g.nVtx; v++) {
    if (deg[v] !== 0 && deg[v] !== 2) return false;
    if (deg[v] === 2) roots.add(find(v));
  }
  return roots.size === 1 && cluesOk(g, edges, clues, -1);
}

function pickBranch(g, edges) {
  let first = -1;
  for (let e = 0; e < g.nE; e++) {
    if (edges[e] !== UNKNOWN) continue;
    if (first < 0) first = e;
    for (const v of g.edgeVertices[e]) {
      let line = 0;
      for (const x of g.vertexEdges[v]) if (edges[x] === LINE) line++;
      if (line === 1) return e; // 진행 중인 경로를 이어가는 변 우선
    }
  }
  return first;
}

// 해의 개수를 limit까지 센다. maxNodes를 넘으면 aborted=true (count는 신뢰 불가).
// 반환: { count, solution(첫 해의 edges), aborted }
export function countSolutions(g, clues, limit = 2, maxNodes = Infinity) {
  let count = 0, first = null, nodes = 0, aborted = false;
  const rec = (edges) => {
    if (aborted) return;
    if (++nodes > maxNodes) { aborted = true; return; }
    if (!propagate(g, edges, clues, true)) return;
    const e = pickBranch(g, edges);
    if (e < 0) {
      if (isValid(g, edges, clues)) { count++; if (!first) first = edges.slice(); }
      return;
    }
    for (const v of [LINE, CROSS]) {
      if (count >= limit || aborted) return;
      const next = edges.slice();
      next[e] = v;
      rec(next);
    }
  };
  rec(new Int8Array(g.nE));
  return { count, solution: first, aborted };
}

const isSolved = (g, edges, clues) => !edges.includes(UNKNOWN) && isValid(g, edges, clues);

// 난이도 판정: 0 = 쉬움(기본 전파), 1 = 보통(폐곡선 규칙 + 깊이 1 가정), 2 = 어려움
export function rateDifficulty(g, clues, maxLevel = 2) {
  const e0 = new Int8Array(g.nE);
  if (propagate(g, e0, clues, false) && isSolved(g, e0, clues)) return 0;
  if (maxLevel < 1) return 1;

  const edges = new Int8Array(g.nE);
  if (!propagate(g, edges, clues, true)) return 2;
  let progress = true;
  while (progress) {
    progress = false;
    for (let e = 0; e < g.nE; e++) {
      if (edges[e] !== UNKNOWN) continue;
      for (const v of [LINE, CROSS]) {
        const t = edges.slice();
        t[e] = v;
        if (!propagate(g, t, clues, true)) {
          edges[e] = v === LINE ? CROSS : LINE;
          if (!propagate(g, edges, clues, true)) return 2;
          progress = true;
          break;
        }
      }
    }
  }
  return isSolved(g, edges, clues) ? 1 : 2;
}
