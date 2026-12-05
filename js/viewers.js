/* 다른 시청자들(API 호출 없음). 세 유형으로 나눈다.
   - 방해꾼(troll): 오답·함정·딴짓 쪽으로 유도한다. 플레이어가 훈수하면 반대로 받아치고, 레벨이 높으면 후원으로 끼어든다.
   - 조력자(helper): 정답 쪽 힌트를 주거나 플레이어 말에 맞장구친다. 가끔 틀린다.
   - 구경꾼(crowd): 반응만 한다. ui.js의 일반 채팅 + Gemini가 만드는 시청자 채팅(viewers).
   방해꾼·조력자의 말은 스트리머에게 실제로 전달되어(대기열) 플레이어의 훈수와 경쟁한다.

   스테이지 데이터:
   viewers: {
     troll: 0~3, helper: 0~3,                     // 즉흥 대사·후원의 빈도(난이도 손잡이). 기본 1
     script: [{ role, when, text, dona, delay }],  // 상황 대본. when 조건이 맞고 delay초 지나면 한 번 나온다
   } */
import { addLine, donate, esc, pick } from './ui.js';
import { all, objectsIn } from './core.js';
import { isPaused, isTest } from './pause.js';
import * as tutorial from './tutorial.js';
import { flag } from './env.js';

export const ROLES = {
  troll:  { nicks: ['훈수빌런', '방해꾼999', 'ㅋㅋ장인', '반대로가'], color: '#ff7ab8' },
  helper: { nicks: ['퍼즐장인', '길잡이', '정답요정'], color: '#9be36b' },
};
const TROLL_GAP = [0, 50, 30, 18], HELPER_GAP = [0, 60, 40, 25];   // 레벨별 즉흥 대사 간격(초)
const COUNTER = [0, 0.25, 0.45, 0.65];                             // 플레이어 훈수에 방해꾼이 받아칠 확률
// 다른 시청자의 후원 금액. 금액에 따른 후원 경쟁은 아직 없어서(가장 나중 후원을 따름) 모두 플레이어와 같은 100으로 둔다
const DONA_AMOUNT = 100;
const DONA_RATE = [0, 0.1, 0.3, 0.5];                              // 방해꾼이 채팅 대신 후원으로 말할 확률

let stage, getState, enqueue, fired = new Set(), armed = {}, nextTroll = 0, nextHelper = 0, lastCounter = -99;
let clockT = 0; setInterval(() => { if (!isPaused()) clockT += 0.25; }, 250);
const now = () => clockT;   // 일시정지를 뺀 시간(초)
const lv = role => stage?.viewers?.[role] ?? 1;

// main.js가 연결한다: 스트리머 대기열에 넣는 함수
export function connect(fn) { enqueue = fn; }
// 스테이지가 바뀌면 대본 진행을 처음부터
export function reset(st, stateFn) {
  stage = st; getState = stateFn; fired = new Set(); armed = {};
  nextTroll = now() + TROLL_GAP[lv('troll')] * (0.5 + Math.random() * 0.5);
  nextHelper = now() + HELPER_GAP[lv('helper')] * (0.6 + Math.random() * 0.6);
}

// 한 명의 시청자가 말한다(채팅 또는 후원). 스트리머에게도 전달된다.
// 개발용: 주소에 ?viewers=off 를 붙이면 방해꾼·조력자가 말하지 않는다(자동 테스트에서 행동이 끼어들지 않게)
const OFF = flag('viewers') === 'off';
// 방해꾼 후원 사이 최소 간격(초). 후원이 몰려 플레이어가 ⚡로 맞설 틈도 없이 밀리는 것을 막는다
const TROLL_DONA_GAP = 15;
let lastTrollDona = -99;
export function speak(role, text, amount = 0) {
  if (OFF || isTest()) return;
  if (role === 'troll' && amount) {
    if (now() - lastTrollDona < TROLL_DONA_GAP) amount = 0;      // 간격이 안 됐으면 채팅으로 낮춘다
    else lastTrollDona = now();
  }
  const nick = pick(ROLES[role].nicks);
  if (amount) { donate(nick, amount, text); setTimeout(() => tutorial.check('@dona'), 1800); }
  else addLine(`<span class="nick" style="color:${ROLES[role].color}">${esc(nick)}</span>${esc(text)}`);
  enqueue?.({ kind: amount ? 'dona' : 'chat', text, nick, role, amount });
}

/* ── 즉흥 대사 ── */
const ok = () => { const s = getState?.(); return s && !s.cleared && !s.dead; };
// 스트리머를 꾀어낼 대상: 함정(규칙에 die가 있는 것) > 눈길 끄는 것(빛·반짝임·움직임) > 아무거나
const hits = (o, test) => (stage.rules || []).some(r => [].concat(r.target).includes(o.id) && [].concat(r.do || []).some(test));
// 꾈 수 있는 물건: 틱택토 칸은 비어 있고 승부가 아직 안 끝났을 때만(찬 칸·끝난 판의 칸으로 꾀면 말이 안 된다)
const lurable = s => objectsIn(stage, s).filter(o => !(o.kind === 'tile' && (s.flags.duelWon || s.flags[`X:${o.id}`] || s.flags[`O:${o.id}`])));
function lure() {
  const s = getState(), objs = lurable(s);
  const trap = objs.filter(o => hits(o, d => d.startsWith('die') || d.startsWith('enemy'))
    || (o.exit && stage.areas[o.exit.split('@')[0]]?.checkpoint === false));
  const lit = fx => fx && !(fx.offWhen && all(s, fx.offWhen));   // offWhen으로 꺼진 빛은 치지 않는다
  const shiny = objs.filter(o => o.fx && (lit(o.fx.glow) || lit(o.fx.sparkle) || o.fx.anim));
  // 단서(석판·명판)를 "개꿀템"이라고 꾀는 건 어색하다(Gemini 플레이테스트). 단서와 안내판은 뺀다
  // lure: false 인 것(오솔길 사이 지름길·돌아가는 길 같은 길 안내용 오브젝트)도 뺀다. "~(공터를 지나서) 개꿀템"은 어색하다
  const plain = objs.filter(o => o.kind !== 'sign' && !o.clue && o.lure !== false);
  return pick(trap.length && Math.random() < 0.6 ? trap : shiny.length ? shiny : plain.length ? plain : objs);
}
// 물건 종류에 맞는 꾀는 말. 전에는 틀 네 개에 이름만 끼워 숨는 틈새도 "개꿀템"이라 불렀다(스테이지 3, 2026-12-05)
// hide: 숨는 곳 / path: 다른 곳으로 이어지는 길·통로 / press: 버튼 / pull: 레버 / open: 상자·문 / place: 틱택토 칸 / item: 주울 수 있는 것 / thing: 그 밖
// 쓰임이 분명한 것(버튼·레버·문·칸)을 먼저 본다: 틈새 안의 레버는 숨는 곳이 아니라 당기는 것이다(스테이지 3)
// kind가 없는 문·상자(철창문, 나무 상자)는 이름으로 알아본다. 아이템은 그 물건 자체를 가방에 넣을 때만이다(열쇠를 주는 책상은 아이템이 아니다)
export function lureKind(o) {
  if (o.kind === 'button') return 'press';
  if (o.kind === 'lever') return 'pull';
  if (o.kind === 'tile') return 'place';
  if (['chest', 'door', 'gate'].includes(o.kind) || /(상자|문|철창)$/.test(o.name)) return 'open';
  if (o.safe) return 'hide';
  if (o.exit) return 'path';
  if (hits(o, d => d === `give:${o.id}`)) return 'item';
  return 'thing';
}
export const LURE_KIND_TEXT = { hide: '숨는 곳', path: '다른 곳으로 이어지는 길', press: '누르는 버튼', pull: '당기는 레버', open: '여는 상자·문', place: '틱택토 칸(고르면 O를 둔다)', item: '주울 수 있는 물건', thing: '물건' };
const TROLL_LINES = {
  hide: [n => `${n} 쪽에 숨어야 안전함 ㄹㅇ`, n => `거기 말고 ${n} 쪽에 숨어 ㅋㅋ`, n => `${n} 쪽이 제일 안전해 보이는데 ㅋㅋ`],
  path: [n => `${n} 쪽으로 가봐 ㅋㅋ 지름길임`, n => `야 ${n} 쪽 안 가보면 후회함`, n => `정답 ${n} 쪽임 ㄹㅇ 믿어봐`],
  press: [n => `${n} 눌러봐 ㅋㅋ 뭔가 열릴 듯`, n => `${n}부터 눌러봐 제발`, n => `정답 ${n}임 ㄹㅇ 눌러`],
  pull: [n => `${n} 당겨봐 ㅋㅋ 뭔가 열릴 듯`, n => `${n}부터 당겨봐 제발`, n => `정답 ${n}임 ㄹㅇ 당겨`],
  open: [n => `${n} 열어 ㅋㅋ 안에 뭐 있음`, n => `${n} 한 번만 열어봐 제발 ㅋㅋㅋ`, n => `야 ${n} 안 열어보면 후회함`],
  place: [n => `${n}에 둬 ㅋㅋ 거기가 이기는 자리임`, n => `${n} 골라 ㄹㅇ 믿어봐`, n => `야 ${n} 비었잖아 거기 ㄱㄱ`],
  item: [n => `${n} 개꿀템 같은데 ㅋㅋ 먼저 ㄱㄱ`, n => `${n} 챙겨 ㄹㅇ 나중에 씀`, n => `${n}부터 주워 ㅋㅋ`],
  thing: [n => `${n} 한 번만 만져봐 제발 ㅋㅋㅋ`, n => `야 ${n} 안 보고 가면 후회함`, n => `${n} 수상함 ㅋㅋ 확인 ㄱㄱ`],
};
/* ── Gemini가 쓴 방해꾼 대사 ──
   꾈 대상은 게임이 미리 정해 두고(plan), 한별을 부르는 Gemini 호출에 "이 대상으로 꾀는 한 줄"을 같이 부탁한다(추가 호출 없음).
   받은 줄(setTrollLine)은 방해꾼 차례에 쓴다. 대상이 안 보이거나, 구역이 바뀌었거나, 오래됐거나, 이름이 빠졌으면 틀을 쓴다 */
let plan = null, planLine = null;
const LINE_TTL = 90;   // 초
export function trollPlan() {
  if (OFF || !lv('troll') || !ok()) return null;
  const s = getState();
  const vis = id => lurable(s).some(o => o.id === id);
  if (!plan || plan.area !== s.area || !vis(plan.id)) {
    const o = lure(); if (!o) return (plan = planLine = null);
    plan = { id: o.id, name: o.name, kind: lureKind(o), area: s.area }; planLine = null;
  }
  return plan;
}
// 이름 중 그 물건을 가리키는 낱말: 지금 보이는 다른 물건 이름에 없는 낱말(꾸밈말 제외). 온 이름도 친다
// 전에는 첫 낱말만 봐서 "작은 상자"를 "상자"라고 부른 줄을 버렸다. "틈새"처럼 여럿에 붙는 낱말로는 어느 것인지 모른다
const MODIFIERS = new Set(['작은', '큰', '왼쪽', '오른쪽', '정면', '안쪽', '앞', '뒤', '동쪽', '서쪽', '남쪽', '북쪽', '열린', '잠긴', '가는']);
export function nameMarks(name, others) {
  const words = name.split(/[ ()]+/).filter(w => w.length > 1 && !MODIFIERS.has(w) && !others.some(n => n.includes(w)));
  return [name, ...words];
}
export function setTrollLine(text) {
  const t = String(text || '').trim();
  if (!plan || !t || t.length > 45) return;
  // 다른 물건 이름이 들어간 말도 버린다: "레버 당기면 철창문 열림"처럼 퍼즐의 답을 흘린다(2026-12-05 Gemini 확인)
  const others = objectsIn(stage, getState()).filter(o => o.id !== plan.id).map(o => o.name).filter(n => n.length > 1 && !plan.name.includes(n));
  if (!nameMarks(plan.name, others).some(w => t.includes(w))) return;   // 이름이 빠진 말은 어느 물건인지 모른다
  if (others.some(n => t.includes(n))) return;
  // "~하면 …"으로 결과를 말하는 줄도 버린다: 프롬프트로 막아도 레버 대상 8줄 중 7줄이 "당기면 문 열림"이었다(정면·화면 같은 낱말은 뺀다)
  if (/[가-힣]면(?=[\s,.!?~ㅋ]|$)/.test(t.replace(/(정|측|표|앞|뒷|옆|화)면/g, ''))) return;
  if (/열림|열릴|열려|열리|여는|멈춤|멈출|멈추/.test(t)) return;   // "저게 문 여는 키임"처럼 조건 없이 결과를 말하는 줄("열어봐"는 남긴다)
  planLine = { id: plan.id, area: plan.area, text: t, at: now() };
}
function trollText(o) {
  const s = getState();
  if (planLine && planLine.id === o.id && planLine.area === s.area && now() - planLine.at < LINE_TTL) return planLine.text;
  return pick(TROLL_LINES[lureKind(o)])(o.name);
}
const TROLL_COUNTER = ['ㄴㄴ 그거 함정임 ㅋㅋ 반대로 가', '저 사람 말 듣지 마 ㅋㅋㅋ', '그쪽 아님 ㅋㅋ 딴 데 먼저 봐'];
const HELPER_AGREE = ['ㄹㅇ 윗분 말 맞음', '그 말대로 해봐', '오 그거 맞는 듯'];
function helperLine() {
  const s = getState();
  if (s.deaths.length && Math.random() < 0.5) return `아까 ${s.deaths.at(-1).obj} 쪽에서 죽었잖아 거기 가지 마`;
  return pick(['목표부터 다시 읽어봐', '주변에 쓸 만한 거 없나 잘 봐', '방해꾼들 말 듣지 마 ㅋㅋ', '아까 그거 써볼 데 없나?']);
}
function trollRandom(forceDona = false) {
  // 미리 정해 둔 대상이 아직 보이면 그걸로(Gemini가 그 대상에 맞춰 쓴 줄을 쓰려고), 아니면 새로 고른다
  const s = getState(), objs = lurable(s);
  const o = (plan && plan.area === s.area && objs.find(v => v.id === plan.id)) || lure(); if (!o) return;
  const dona = forceDona || Math.random() < DONA_RATE[lv('troll')];
  speak('troll', trollText(o), dona ? DONA_AMOUNT : 0);
  plan = planLine = null;                                        // 다음 방해는 대상을 새로 정한다
}
export const trollNow = () => ok() && trollRandom(true);   // 프로토타입 버튼용

// 플레이어가 훈수하면: 방해꾼이 받아치거나, 조력자가 맞장구친다
export function onPlayerMessage(m) {
  if (!ok()) return;
  const t = now();
  if (t - lastCounter > 20 && Math.random() < COUNTER[lv('troll')]) {
    lastCounter = t;
    // 플레이어 후원에는 후원으로 받아치되, 플레이어 지시가 먼저 실행된 뒤에 온다(가장 나중 후원이 이기므로 바로 오면 불공평)
    const dona = m.kind === 'dona' || Math.random() < DONA_RATE[lv('troll')];
    const delay = dona ? 6000 + Math.random() * 3000 : 1500 + Math.random() * 2500;
    setTimeout(() => ok() && speak('troll', pick(TROLL_COUNTER), dona ? DONA_AMOUNT : 0), delay);
  } else if (Math.random() < 0.2 * lv('helper')) {
    setTimeout(() => ok() && speak('helper', pick(HELPER_AGREE)), 1200 + Math.random() * 2000);
  }
}

setInterval(() => {
  if (!stage || !ok() || document.hidden || isPaused()) return;
  const s = getState(), t = now();
  // 상황 대본
  (stage.viewers?.script || []).forEach((v, i) => {
    if (fired.has(i)) return;
    if (!all(s, v.when)) { delete armed[i]; return; }
    armed[i] ??= t + (v.delay ?? 3);
    if (t >= armed[i]) { fired.add(i); speak(v.role, v.text, v.dona || 0); }
  });
  // 즉흥 대사
  if (lv('troll') && t > nextTroll) { trollRandom(); nextTroll = t + TROLL_GAP[lv('troll')] * (0.7 + Math.random() * 0.6); }
  if (lv('helper') && t > nextHelper) { speak('helper', helperLine()); nextHelper = t + HELPER_GAP[lv('helper')] * (0.7 + Math.random() * 0.6); }
}, 1000);
