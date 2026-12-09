// 사용법: node test/verify.mjs [퍼즐 수(기본 20)]  (10x10은 시간 절약을 위해 4개만)
import { generate, buildGrid, countSolutions } from '../src/index.js';

const N = Number(process.argv.find((a) => /^\d+$/.test(a))) || 20;

export function toAscii(R, C, clues, solution) {
  const g = buildGrid(R, C);
  let out = '';
  for (let r = 0; r <= R; r++) {
    for (let c = 0; c < C; c++) out += '+' + (solution?.[g.H(r, c)] ? '---' : '   ');
    out += '+\n';
    if (r === R) break;
    for (let c = 0; c <= C; c++) {
      out += solution?.[g.V(r, c)] ? '|' : ' ';
      if (c < C) out += ' ' + (clues[r * C + c] >= 0 ? clues[r * C + c] : '.') + ' ';
    }
    out += '\n';
  }
  return out;
}

let failed = 0;
const fail = (msg) => { failed++; console.log('  FAIL: ' + msg); };

const configs = [[5, 5], [7, 7], [10, 10]];
for (const [R, C] of configs) {
  const g = buildGrid(R, C);
  const stat = { easy: 0, medium: 0, hard: 0, unmatched: 0 };
  let ms = 0, maxMs = 0, clueRatio = 0;
  console.log(`\n== ${R}x${C} (시드 ${R === 10 ? Math.min(N, 4) : N}개 × 난이도 3종) ==`);

  for (let seed = 1; seed <= N; seed++) {
    for (const want of ['easy', 'medium', 'hard']) {
      if (R === 10 && seed > 4) continue; // 10x10은 시간 절약 (4개만)
      const t0 = performance.now();
      const p = generate(R, C, { seed, difficulty: want });
      const dt = performance.now() - t0;
      ms += dt; maxMs = Math.max(maxMs, dt);
      if (!p) { fail(`seed ${seed} ${want}: 생성 실패`); continue; }
      stat[p.difficulty]++;
      if (!p.matched) stat.unmatched++;
      clueRatio += p.clues.filter((x) => x >= 0).length / (R * C);

      // 1) 유일해
      const clues = Int8Array.from(p.clues);
      const res = countSolutions(g, clues, 2);
      if (res.count !== 1) fail(`seed ${seed} ${want}: 해 개수 ${res.count}`);
      // 2) 솔버 해 == 생성 시 정답
      else {
        const same = res.solution.every((v, i) => (v === 1 ? 1 : 0) === p.solution[i]);
        if (!same) fail(`seed ${seed} ${want}: 솔버 해와 정답 불일치`);
      }
      // 3) 같은 시드 재생성 결과 동일
      if (seed <= 3) {
        const q = generate(R, C, { seed, difficulty: want });
        if (JSON.stringify(q) !== JSON.stringify(p)) fail(`seed ${seed} ${want}: 시드 재현 실패`);
      }
    }
  }
  const total = stat.easy + stat.medium + stat.hard;
  console.log(`  난이도 분포: easy ${stat.easy} / medium ${stat.medium} / hard ${stat.hard}  (목표 미달 ${stat.unmatched})`);
  console.log(`  평균 숫자 비율 ${(clueRatio / total * 100).toFixed(0)}%, 평균 ${(ms / total).toFixed(0)}ms, 최대 ${maxMs.toFixed(0)}ms`);
}

console.log('\n== 샘플 (5x5, seed 7, medium) ==');
const s = generate(5, 5, { seed: 7, difficulty: 'medium' });
console.log(`난이도: ${s.difficulty}\n`);
console.log(toAscii(5, 5, s.clues, null));
console.log('정답:\n' + toAscii(5, 5, s.clues, s.solution));

console.log(failed ? `\n❌ 실패 ${failed}건` : '\n✅ 모든 검증 통과 (유일해 / 솔버=정답 / 시드 재현)');
process.exit(failed ? 1 : 0);
