// R×C 칸 격자의 변/점/칸 인덱싱과 인접 테이블.
// 점: (R+1)×(C+1), 가로변 H(r,c): 점(r,c)-(r,c+1), 세로변 V(r,c): 점(r,c)-(r+1,c)
const cache = new Map();

export function buildGrid(R, C) {
  const key = R + 'x' + C;
  if (cache.has(key)) return cache.get(key);

  const nH = (R + 1) * C;
  const nV = R * (C + 1);
  const nE = nH + nV;
  const nVtx = (R + 1) * (C + 1);

  const H = (r, c) => r * C + c;
  const V = (r, c) => nH + r * (C + 1) + c;
  const P = (r, c) => r * (C + 1) + c;

  const edgeVertices = new Array(nE);
  const edgeCells = Array.from({ length: nE }, () => []);
  const vertexEdges = Array.from({ length: nVtx }, () => []);
  const cellEdges = new Array(R * C);

  for (let r = 0; r <= R; r++)
    for (let c = 0; c < C; c++) edgeVertices[H(r, c)] = [P(r, c), P(r, c + 1)];
  for (let r = 0; r < R; r++)
    for (let c = 0; c <= C; c++) edgeVertices[V(r, c)] = [P(r, c), P(r + 1, c)];

  for (let e = 0; e < nE; e++)
    for (const v of edgeVertices[e]) vertexEdges[v].push(e);

  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      const cell = r * C + c;
      cellEdges[cell] = [H(r, c), H(r + 1, c), V(r, c), V(r, c + 1)]; // 상,하,좌,우
      for (const e of cellEdges[cell]) edgeCells[e].push(cell);
    }

  const g = { R, C, nE, nH, nVtx, nCells: R * C, edgeVertices, edgeCells, vertexEdges, cellEdges, H, V, P };
  cache.set(key, g);
  return g;
}
