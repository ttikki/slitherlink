import { buildGrid } from './grid.js';
import { mulberry32, randInt, shuffle } from './rng.js';
import { LINE, countSolutions, rateDifficulty } from './solver.js';

export const DIFFICULTIES = ['easy', 'medium', 'hard'];
// 유일해 검사 1회당 탐색 노드 상한. 넘으면 '지울 수 없음'으로 처리(안전한 쪽).
const NODE_BUDGET = 4000;
const unique = (g, clues) => {
  const r = countSolutions(g, clues, 2, NODE_BUDGET);
  return !r.aborted && r.count === 1;
};
const MIN_CLUE_RATIO = { easy: 0.55, medium: 0.4, hard: 0.3, any: 0.35 };

// 1) 안쪽 칸 집합을 키워서 단일 고리를 만든다. 반환: inside(Uint8Array R*C)
export function generateLoop(R, C, rng, targetRatio) {
  const W = C + 2, Hh = R + 2; // 바깥 테두리 1칸을 덧댄 판
  const ins = new Uint8Array(W * Hh);
  const idx = (r, c) => (r + 1) * W + (c + 1);

  const outsideConnected = () => {
    const seen = new Uint8Array(W * Hh);
    const stack = [0];
    seen[0] = 1;
    let reached = 1, outsideTotal = 0;
    for (let i = 0; i < ins.length; i++) if (!ins[i]) outsideTotal++;
    while (stack.length) {
      const p = stack.pop();
      const r = Math.floor(p / W), c = p % W;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= Hh || nc >= W) continue;
        const q = nr * W + nc;
        if (!seen[q] && !ins[q]) { seen[q] = 1; reached++; stack.push(q); }
      }
    }
    return reached === outsideTotal;
  };
  const noChecker = () => {
    for (let r = 0; r < Hh - 1; r++)
      for (let c = 0; c < W - 1; c++) {
        const a = ins[r * W + c], b = ins[r * W + c + 1], d = ins[(r + 1) * W + c], e = ins[(r + 1) * W + c + 1];
        if (a === e && b === d && a !== b) return false; // 대각선 접촉
      }
    return true;
  };

  ins[idx(randInt(rng, R), randInt(rng, C))] = 1;
  let size = 1;
  const target = Math.max(1, Math.floor(R * C * targetRatio));

  while (size < target) {
    const cand = [];
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++) {
        const p = idx(r, c);
        if (ins[p]) continue;
        if (ins[p - 1] || ins[p + 1] || ins[p - W] || ins[p + W]) cand.push(p);
      }
    shuffle(cand, rng);
    let added = false;
    for (const p of cand) {
      ins[p] = 1;
      if (outsideConnected() && noChecker()) { added = true; break; }
      ins[p] = 0;
    }
    if (!added) break;
    size++;
  }

  const inside = new Uint8Array(R * C);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) inside[r * C + c] = ins[idx(r, c)];
  return inside;
}

// 2) 안/밖 경계 = 정답 고리. 반환: { solution(Int8Array 0/1), clues(Int8Array) }
export function loopToPuzzle(g, inside) {
  const solution = new Int8Array(g.nE);
  for (let e = 0; e < g.nE; e++) {
    const cells = g.edgeCells[e];
    const a = inside[cells[0]];
    const b = cells.length === 2 ? inside[cells[1]] : 0;
    solution[e] = a !== b ? 1 : 0;
  }
  const clues = new Int8Array(g.nCells);
  for (let c = 0; c < g.nCells; c++) {
    let n = 0;
    for (const e of g.cellEdges[c]) n += solution[e];
    clues[c] = n;
  }
  return { solution, clues };
}

// 3) 숫자를 하나씩 지우되, 유일해(및 목표 난이도 이하)를 유지한다.
export function carveClues(g, fullClues, rng, difficulty) {
  const clues = fullClues.slice();
  const minCount = Math.ceil(g.nCells * MIN_CLUE_RATIO[difficulty]);
  const maxLevel = difficulty === 'easy' ? 0 : difficulty === 'medium' ? 1 : 2;
  const order = shuffle(Array.from({ length: g.nCells }, (_, i) => i), rng);
  let remaining = g.nCells;

  for (const c of order) {
    if (remaining <= minCount) break;
    const backup = clues[c];
    clues[c] = -1;
    let ok;
    if (difficulty === 'hard' || difficulty === 'any') ok = unique(g, clues);
    else ok = rateDifficulty(g, clues, maxLevel) <= maxLevel && unique(g, clues);
    if (ok) remaining--; else clues[c] = backup;
  }
  return clues;
}

// 진입점. 같은 (R, C, seed, difficulty)이면 항상 같은 퍼즐이 나온다.
export function generate(R, C, { seed = 1, difficulty = 'any', maxTries = 30 } = {}) {
  const g = buildGrid(R, C);
  const rng = mulberry32(seed);
  let best = null;

  for (let tries = 1; tries <= maxTries; tries++) {
    const ratio = 0.45 + rng() * 0.15;
    const inside = generateLoop(R, C, rng, ratio);
    const { solution, clues: full } = loopToPuzzle(g, inside);
    if (!unique(g, full)) continue; // 숫자를 전부 줘도 해가 여럿이면 폐기

    const clues = carveClues(g, full, rng, difficulty);
    const level = rateDifficulty(g, clues);
    const result = {
      R, C, seed, tries,
      clues: Array.from(clues),
      solution: Array.from(solution),
      difficulty: DIFFICULTIES[level],
      requested: difficulty,
      matched: difficulty === 'any' || DIFFICULTIES[level] === difficulty,
    };
    if (result.matched) return result;
    if (!best) best = result;
  }
  return best; // 목표 난이도를 못 맞췄으면 가장 가까운 결과(matched:false)
}
