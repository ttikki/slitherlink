# Slitherlink (슬리더링크) – 생성기 + 솔버

회사에서 몰래 즐기는 슬리더링크 웹게임의 **핵심 로직 검증용 최소 버전**입니다.
`play.html`이 플레이 가능한 게임 화면이고, 생성기/솔버는 "유일해가 보장되는 퍼즐을 시드 기반으로 만들 수 있는가"를 검증합니다.

## 실행

```bash
node test/verify.mjs        # 전체 검증 (Node 18+, 의존성 없음, 약 30초)
node test/verify.mjs 5      # 빠른 검증 (시드 5개)
```

브라우저 확인용 뷰어(`index.html`)는 ES 모듈을 쓰기 때문에 `file://`로는 열리지 않습니다.

```bash
npx serve .                 # 또는: python3 -m http.server
```

GitHub Pages(Settings → Pages → Branch: main / root)를 켜면 그대로 공유할 수 있습니다.

## 플레이 (`play.html`)

- 클릭: 선 ↔ 빈칸 / 우클릭: X (모바일은 **X 모드** 버튼) / `Ctrl+Z`, `Ctrl+Y`
- **힌트 버튼**(판당 2회): 틀린 표시 → 기본 규칙으로 확정되는 선 → (그래도 없으면) 정답 선 하나 순으로 알려줘요. 힌트는 가리킨 곳을 처리할 때까지 유지돼요
- **Esc: 보스 키** (가짜 엑셀 화면, 탭 제목·아이콘도 위장)
- 오류 표시(숫자 초과·막다른 점), 클리어 자동 판정(힌트 사용 횟수에 따라 😎/😅/😵)
- 자동 저장(localStorage): 창을 닫아도 이어서 진행
- 오늘의 퍼즐: 날짜를 시드로 사용해서 같은 날엔 모두 같은 퍼즐

## 검증 항목 (`test/verify.mjs`)

| 항목 | 내용 |
|---|---|
| 유일해 | 생성된 모든 퍼즐에서 해가 정확히 1개 |
| 정답 일치 | 솔버가 찾은 해 == 생성 시 만든 정답 고리 |
| 시드 재현 | 같은 (크기, 시드, 난이도)는 항상 같은 퍼즐 |

## 구조

```
src/core/rng.js        mulberry32 시드 난수, shuffle
src/core/grid.js       변/점/칸 인덱싱, 인접 테이블
src/core/solver.js     제약 전파 + 백트래킹(해 개수 세기) + 난이도 판정
src/core/generator.js  랜덤 고리 생성 → 숫자 계산 → 숫자 제거(유일해 유지)
src/index.js           외부 진입점
test/verify.mjs        검증 스크립트
index.html             확인용 뷰어 (SVG)
```

## 사용 예

```js
import { generate } from './src/index.js';

const p = generate(7, 7, { seed: 20261209, difficulty: 'medium' });
// { R, C, seed, tries, clues[R*C](-1=숫자 없음), solution[nEdges](0/1),
//   difficulty: 'easy'|'medium'|'hard', matched: boolean }
```

변 인덱스는 `buildGrid(R, C)`의 `H(r,c)`(가로변), `V(r,c)`(세로변)로 구합니다.

## 난이도 기준

- **easy**: 칸/점 기본 규칙 전파만으로 풀림
- **medium**: 조기 폐곡선 규칙 + 깊이 1 가정(한 변을 가정해 모순이면 반대로 확정)으로 풀림
- **hard**: 그 이상의 분기가 필요
- 5×5처럼 작은 격자는 hard를 못 맞출 수 있어 `matched: false`로 가장 가까운 결과를 돌려줍니다.

## 알려진 한계 / 다음 단계

- 유일해 검사에 탐색 노드 상한(`NODE_BUDGET`)이 있어, 너무 오래 걸리는 숫자 제거는 포기합니다(유일해는 그대로 보장).
- 15×15 이상은 느립니다 → Web Worker로 분리 예정.
- TODO: 생성 Web Worker 분리, 힌트 기능, 모바일 UX 다듬기.
