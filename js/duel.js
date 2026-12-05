/* 해골의 방: 해골 몬스터와의 틱택토(실시간 미니게임). 스테이지 4의 마지막 관문.
   설계 로그: docs/stages/stage4.md

   흐름: 해골의 일갈(Esc로 건너뛰기) → 위에서 내려다보는 화면 → 해골(X)이 3~5초 고민 후 둔다 → 한별(O) 차례 8초
         → 0초가 되면 한별이 고른 칸(s.pick)에 O가 놓인다 → … → 이기면 출구 철창이 열리고, 비기거나 지면 쓰러져 다시 승부.
   한별이 칸을 고르는 방법: 칸 오브젝트로 move/interact(규칙의 do: 'pick'). 그래서 AI 턴 구조를 그대로 쓴다.
   판은 플래그로 둔다: 'X:칸id', 'O:칸id'. 쓰러지면 체크포인트(방에 들어온 순간)의 플래그로 돌아가 판이 비워진다.

   스테이지 데이터(구역):
   duel: {
     cells: [칸 id 9개(윗줄 왼쪽부터)], boss: 해골 오브젝트 id,
     cam: { pos, look, fov },                       // 내려다보는 카메라
     taunt: [대사…], rematch: [대사…],             // 처음 / 다시 붙을 때의 일갈
     win, lose, draw: 해골의 마지막 한마디
   } */
import { $ } from './ui.js';
import { isPaused } from './pause.js';
import * as view from './view3d.js';
import * as viewers from './viewers.js';
import * as sfx from './sfx.js';

/* ── 틱택토 규칙(순수 함수: node에서도 쓴다) ── */
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const empties = b => b.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
export function winner(b) {
  for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  return b.every(Boolean) ? 'draw' : null;
}
export const winsAt = (b, who) => empties(b).filter(i => { const n = [...b]; n[i] = who; return winner(n) === who; });
// 양쪽이 끝까지 완벽하게 둘 때의 결과(+1 X 승, 0 무, -1 O 승). turn: 이번에 둘 쪽
const memo = new Map();
export function solve(b, turn) {
  const k = b.map(v => v || '.').join('') + turn;
  if (memo.has(k)) return memo.get(k);
  const w = winner(b);
  let v;
  if (w) v = w === 'X' ? 1 : w === 'O' ? -1 : 0;
  else {
    const vals = empties(b).map(i => { const n = [...b]; n[i] = turn; return solve(n, turn === 'X' ? 'O' : 'X'); });
    v = turn === 'X' ? Math.max(...vals) : Math.min(...vals);
  }
  memo.set(k, v);
  return v;
}

/* 해골의 수: 중급, 사람처럼.
   틱택토는 먼저 두는 쪽(X)이 실수하지 않으면 O가 이길 수 없다. 승리만 클리어이므로 해골은 한 판에 한 번은 반드시 빈틈을 보인다.
   - 이길 자리가 있으면 반드시 둔다(플레이어가 막지 않으면 진다)
   - 빈틈(한 판에 한 번): 2번째 수에서 60%, 못 했으면 3번째 수부터 반드시. "O가 끝까지 잘 두면 이기는 자리"에 둔다
     (막아야 할 자리를 놓치거나, 두 줄을 동시에 노릴 수 있는 자리를 내준다). 그런 자리가 없으면 다음 수로 미룬다
   - 그 밖에는 막을 자리를 막고, 가운데·모서리·두 줄 만들기를 좋아하되 무작위를 섞는다
   g: 판마다의 기억({ slipped }) */
export function chooseX(b, g, rnd = Math.random) {
  const n = b.filter(v => v === 'X').length, pick = a => a[Math.floor(rnd() * a.length)];
  if (!n) { const r = rnd(); return r < 0.45 ? 4 : r < 0.9 ? pick([0, 2, 6, 8].filter(i => !b[i])) : pick([1, 3, 5, 7].filter(i => !b[i])); }
  const win = winsAt(b, 'X');
  if (win.length) return pick(win);
  if (!g.slipped && (n >= 2 || rnd() < 0.6)) {
    const slips = empties(b).filter(i => { const t = [...b]; t[i] = 'X'; return solve(t, 'O') === -1; });
    if (slips.length) { g.slipped = true; return pick(slips); }
  }
  const block = winsAt(b, 'O');
  if (block.length) return pick(block);
  let best = null, bs = -1e9;
  for (const i of empties(b)) {
    const t = [...b]; t[i] = 'X';
    let sc = i === 4 ? 1.5 : [0, 2, 6, 8].includes(i) ? 1 : 0.3;
    sc += LINES.filter(L => L.includes(i) && L.filter(j => t[j] === 'X').length === 2 && L.every(j => t[j] !== 'O')).length * 1.2;
    sc += rnd() * 1.6;
    if (sc > bs) { bs = sc; best = i; }
  }
  return best;
}

/* ── 실시간 진행(브라우저) ── */
const THINK = [3, 5], TURN = 8;
const POS = ['왼쪽 위', '위 가운데', '오른쪽 위', '왼쪽 가운데', '가운데', '오른쪽 가운데', '왼쪽 아래', '아래 가운데', '오른쪽 아래'];
let api = null, G = null, nudge = () => {}, newGame = () => {}, trollDonated = false, lastStage = null;
// stage.js가 연결한다: { state, render, note(문장), win(), lose(사유) }
export const bind = a => { api = a; };
// main.js가 연결한다: 한별 차례가 시작되면 곧바로 AI 턴을 부른다(8초 안에 스스로도 한 칸 고르게)
export const onNudge = fn => { nudge = fn; };
// main.js가 연결한다: 새 판(다시 붙는 판 포함)이 시작되면 아직 읽지 않은 지난 판의 채팅·후원을 버린다
export const onNewGame = fn => { newGame = fn; };
// 일갈·화면 전환 중에는 한별이 움직이지 않는다
export const blocking = () => !!G && ['wait', 'talk', 'busy'].includes(G.phase);
export const active = () => !!G;
// 한별이 O를 둘 칸을 고르는 8초 동안(이때 온 채팅·후원은 기다리지 않고 바로 읽는다)
export const hanbyulTurn = () => !!G && G.phase === 'o';

const hud = () => $('duelHud'), talkBox = () => $('duelTalk');
const nameOf = i => G.stage.objects.find(o => o.id === G.cells[i])?.name || G.cells[i];
const short = i => nameOf(i).replace(/ 칸$/, '');
function board(s = api.state()) { return G.cells.map(id => (s.flags[`X:${id}`] ? 'X' : s.flags[`O:${id}`] ? 'O' : null)); }

// view3d가 구역을 새로 만들 때마다 부른다(처음 들어올 때, 쓰러져 다시 일어날 때)
export function enter(stage, areaId) {
  stop();
  if (stage !== lastStage) { lastStage = stage; trollDonated = false; }   // 방해꾼 후원은 스테이지 한 번에 한 번
  const area = stage.areas[areaId];
  if (!area?.duel) return;
  const s = api.state(), D = area.duel;
  // 판은 들어오자마자 한눈에 보인다: 칸마다 "(아직 가까이서 안 봄)"이 붙으면 호기심에 칸을 돌아다닐 수 있어서
  for (const id of [...D.cells, D.boss]) if (!s.seen.includes(id)) s.seen.push(id);
  G = { stage, D, cells: D.cells, phase: 'wait', t: 0, wait: 1.4, g: {}, turnNo: 0, said: {} };
  if (s.flags.duelWon) { G.phase = 'done'; view.bossAnim(D.boss, 'Death_A', { hold: true }); return; }
  G.lines = s.flags.rematch ? D.rematch : D.taunt;
  // 지난 판의 지시는 새 판에 쓸모없다: 지난 판 끝에 보낸 "해골 칸 막아!" 후원이 다시 붙은 판에 전달돼 엉뚱하게 따랐다(Gemini 플레이테스트)
  s.heard = []; s.pick = null;
  newGame();
  sfx.play('guard');
}
export function stop() {
  G = null;
  hud()?.classList.remove('show'); talkBox()?.classList.remove('show');
  view.setOverhead(null);
}

function showTalk(text) { $('duelLine').textContent = text; talkBox().classList.add('show'); }
function skipTalk() { if (G && (G.phase === 'wait' || G.phase === 'talk')) begin(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && G && (G.phase === 'wait' || G.phase === 'talk')) { e.preventDefault(); skipTalk(); } });
$('duelSkip').onclick = () => skipTalk();

async function begin() {
  G.phase = 'busy'; talkBox().classList.remove('show');
  const g = G;
  await view.transition(() => view.setOverhead(g.D.cam));
  if (G !== g) return;
  api.note('결과: 해골 몬스터와의 틱택토가 시작됐다. 해골이 X로 먼저 둔다');
  startX();
}
function startX() { G.phase = 'x'; G.t = 0; G.think = THINK[0] + Math.random() * (THINK[1] - THINK[0]); view.bossAnim(G.D.boss, 'Idle_B'); }
function startO() {
  const s = api.state(), b = board(s);
  G.phase = 'o'; G.t = 0; G.turnNo++;
  if (s.pick && b[G.cells.indexOf(s.pick)]) s.pick = null;      // 미리 골라 둔 칸이 그사이 찼으면 무른다
  api.render();
  G.said = {};
  // 시청자: 방해꾼은 엉뚱한 칸을 민다(채팅, 스테이지에 한 번은 후원). 조력자는 다시 붙는 판부터 막을 자리를 한 번 짚어 준다
  const threat = winsAt(b, 'X'), mine = winsAt(b, 'O');
  const bad = empties(b).filter(i => !threat.includes(i) && !mine.includes(i));
  if (bad.length) {
    const i = bad[Math.floor(Math.random() * bad.length)];
    if (!trollDonated && G.turnNo === 2) G.said.troll = { at: 0.8, text: `무조건 ${short(i)} 칸!! 거기가 명당임 ㅋㅋ`, dona: 100 };
    else if (Math.random() < 0.45) G.said.troll = { at: 1.5 + Math.random() * 2, text: pick([`${short(i)} 칸 ㄱㄱ ㅋㅋ`, `${short(i)}에 둬야 이김 진짜임`, `${short(i)} 칸이 제일 수상함 ㅋㅋㅋ`]) };
  }
  if (s.flags.rematch && threat.length && !G.g.helped) G.said.helper = { at: 2.2, text: `${short(threat[0])} 칸 막아야 될 듯!! 해골 한 줄 됨` };
  nudge();
}
const pick = a => a[Math.floor(Math.random() * a.length)];

function skeletonMove() {
  const s = api.state(), b = board(s), i = chooseX(b, G.g), id = G.cells[i];
  s.flags[`X:${id}`] = true;
  if (s.pick === id) s.pick = null;
  view.bossAnim(G.D.boss, 'Interact', { once: true });
  sfx.play('stone.thump');
  api.render();
  api.note(`결과: 해골 몬스터가 ${nameOf(i)}(판의 ${POS[i]})에 X를 놓았다`);
  if (!finish()) startO();
}
function placeO() {
  const s = api.state(), b = board(s);
  let i = s.pick ? G.cells.indexOf(s.pick) : -1, lazy = false;
  if (i < 0 || b[i]) { const e = empties(b); i = e[Math.floor(Math.random() * e.length)]; lazy = true; }
  const id = G.cells[i];
  s.flags[`O:${id}`] = true; s.pick = null;
  sfx.play('button');
  api.render();
  api.note(lazy ? `결과: 시간이 다 돼서 얼떨결에 ${nameOf(i)}(판의 ${POS[i]})에 O를 놓았다` : `결과: 시간이 다 돼서 고른 ${nameOf(i)}(판의 ${POS[i]})에 O를 놓았다`);
  if (!finish()) startX();
}
// 승부가 났으면 끝 연출을 시작하고 true
function finish() {
  const w = winner(board());
  if (!w) return false;
  G.phase = 'end'; G.t = 0; G.result = w;
  hud().classList.remove('show');
  const D = G.D;
  if (w === 'O') { view.bossAnim(D.boss, 'Death_A', { hold: true }); sfx.play('reward'); showTalk(D.win); }
  else { view.bossAnim(D.boss, 'Throw', { once: true }); sfx.play('wrong'); showTalk(w === 'X' ? D.lose : D.draw); }
  return true;
}
async function end() {
  const g = G, w = G.result;
  G.phase = 'busy'; talkBox().classList.remove('show');
  if (w === 'O') {
    const boss = g.stage.objects.find(o => o.id === g.D.boss);
    await view.transition(() => { view.setOverhead(null); if (boss) view.lookTo(boss.look); });
    if (G !== g) return;
    G.phase = 'done';
    api.win();
    nudge();
  } else {
    api.lose(w === 'X' ? '해골 몬스터가 먼저 한 줄을 채웠다. 틱택토 승부에서 졌다' : '틱택토가 무승부로 끝났다. 비기면 지는 승부였다');
  }
}

function updateHud() {
  const h = hud();
  if (G.phase === 'x') h.innerHTML = '<span class="who x">💀 해골 차례</span><span class="msg">수를 고르는 중…</span>';
  else if (G.phase === 'o') {
    const s = api.state(), left = Math.max(0, Math.ceil(TURN - G.t)), i = s.pick ? G.cells.indexOf(s.pick) : -1;
    h.innerHTML = `<span class="who o">⭕ 한별 차례</span><b class="count${left <= 3 ? ' hurry' : ''}">${left}</b><span class="msg">${i >= 0 ? `고른 칸: <em>${short(i)}</em>` : '아직 안 골랐어요'}</span>`;
  } else return h.classList.remove('show');
  h.classList.add('show');
}

let last = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.5); last = now;
  if (!G || isPaused() || api.state()?.dead) return;
  G.t += dt;
  if (G.phase === 'wait' && G.t >= G.wait) { G.phase = 'talk'; G.t = 0; G.li = 0; showTalk(G.lines[0]); }
  else if (G.phase === 'talk' && G.t >= 1.6 + G.lines[G.li].length * 0.075) {
    G.t = 0; G.li++;
    if (G.li >= G.lines.length) begin(); else showTalk(G.lines[G.li]);
  }
  else if (G.phase === 'x' && G.t >= G.think) skeletonMove();
  else if (G.phase === 'o') {
    for (const [role, v] of Object.entries(G.said)) if (v && G.t >= v.at) {
      G.said[role] = null;
      if (role === 'troll' && v.dona) trollDonated = true;
      if (role === 'helper') G.g.helped = true;
      viewers.speak(role, v.text, v.dona || 0);
    }
    const left = TURN - G.t;
    if (left <= 3 && Math.ceil(left) !== G.tickAt) { G.tickAt = Math.ceil(left); if (left > 0) sfx.play('chat.read'); }
    if (left <= 0) placeO();
  }
  else if (G.phase === 'end' && G.t >= 2.6) end();
  if (G) updateHud();
}, 100);

/* ── AI에게 줄 승부 상황 ── */
export function aiNote() {
  if (!G) return '';
  if (G.phase === 'done') return '[틱택토 결과] 해골 몬스터를 틱택토로 이겼다! 해골은 무너졌고, 북쪽의 출구 철창이 올라가 열렸다. 출구 철창으로 나가면 탈출이다.';
  const s = api.state(), b = board(s), mark = v => (v === 'X' ? '해골의 X' : v === 'O' ? '나의 O' : '빈칸');
  const rows = ['윗줄', '가운데 줄', '아랫줄'].map((r, k) => `  ${r}: ${[0, 1, 2].map(j => { const i = k * 3 + j; return `${short(i)}(${mark(b[i])})`; }).join(' | ')}`).join('\n');
  const now = G.phase === 'o' ? `지금은 네(한별) 차례다. ${Math.max(0, Math.ceil(TURN - G.t))}초 뒤에 네가 고른 칸에 O가 놓인다.`
    : G.phase === 'x' ? '지금은 해골이 수를 고르는 중이다. 다음 네 차례에 둘 칸을 미리 골라 둬도 된다.'
    : '승부를 시작하기 직전이다.';
  const chosen = s.pick ? `${nameOf(G.cells.indexOf(s.pick))}(고른 칸. 바꾸려면 다른 빈 칸으로 move)` : '아직 안 골랐다';
  return `[틱택토 승부] 해골 몬스터와 틱택토를 하고 있다. 해골이 X(먼저 둔다), 너는 O. 가로·세로·대각선으로 한 줄 세 칸을 먼저 채우면 이긴다. 비기거나 지면 쓰러진다. ${now}
판(위에서 내려다본 화면. 윗줄이 해골 쪽):
${rows}
[O를 둘 칸] ${chosen}
칸을 고르는 법: 그 칸의 id로 move(interact도 된다). X나 O가 이미 있는 칸은 고를 수 없다. 칸 밖으로 나가 돌아다니지 않는다.
너는 틱택토 수 읽기가 서툴다. 혼자 고를 때는 막을 자리나 이길 자리를 따지지 말고, 그림이 마음에 드는 빈칸을 고른다. 시청자가 칸을 말하면 그 칸으로 간다. 시청자는 그림 이름("박쥐 칸", "새")이나 판 위 위치("가운데", "왼쪽 위", "오른쪽 아래")로 말한다. 위치는 위 판의 윗줄·가운데 줄·아랫줄과 왼쪽·가운데·오른쪽으로 찾는다.`;
}
