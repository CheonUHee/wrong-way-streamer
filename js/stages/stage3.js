/* 스테이지 3: 바위 굴러오는 골짜기 (테마: Forest Nature → Dungeon, 난이도: 중급)
   설계 로그: docs/stages/stage3.md
   외길 오르막에 주기적으로 골짜기를 꽉 채우는 둥근 바위가 굴러 내려온다. 길(lane) 위에 있다가 바위가 지나가면 쓰러지고, 절벽의 틈새(spot)는 안전하다.
   퍼즐 대신 "타이밍 훈수"가 핵심: 바위가 지나간 직후 "지금 가!" → 다음 틈새, 쿠르르릉 소리가 나면 "멈춰/숨어!".
   한 구역(2026-11-30): 전에는 '골짜기 아랫길'과 '폐허 오르막' 두 구역이었다. 이어 붙여 92m 한 길로 만들었다(아래 66m는 숲 골짜기, 위 26m는 폐허).
   바위는 맨 위 철창문 앞에서 출발해 맨 아래까지 한 번에 굴러 내려온다. 틈새 7개(약 11m 간격), 그중 2·5·7번은 세이브 포인트.
   정답: 틈새 1 → 2 → 3 → 4 → 5 → 6 → 7(폐허 틈새) → 레버가 있는 틈새(레버 당기기) → 열린 철창문 */
const valley = extra => ({ kind: 'outdoor', w: 8, border: 'cliff', path: 3.2, day: true, ...extra });
// 코드로 만드는 둥근 바위(지름 6m: 골짜기 폭 8m를 거의 채운다). 틈새 안(x ±4.5)과 레버 앞(3.4)은 바위 가장자리(±3) 밖이라 안전하다
const R = 3;
const BOULDER = { sphere: true, color: 0x8f877b };
const LESSON = '쿠르르릉 소리가 날 때 길 위에 있으면 바위에 맞는다. 소리가 나면 틈새에서 기다리고, 바위가 지나간 직후에 바로 위 틈새로 한 칸만 간다';
const NOTE = '커다란 바위가 주기적으로 굴러 내려오는 좁은 오르막 외길이다. 길 위에 서 있다가 바위가 지나가면 맞고 쓰러진다. 절벽의 바위 틈새 안은 안전하다. '
  + '너는 겁이 나서, 시청자가 "지금 가"처럼 출발 신호를 주면 바로 위의 틈새로 한 칸씩 움직이는 편이다. 쿠르르릉 소리가 날 때 길로 나가는 건 위험하다. 틈새를 건너뛰면 길 위에 오래 있게 된다.'
  + ' "숨어", "왼쪽으로 숨어"처럼 어느 틈새인지 짚지 않은 숨으라는 말은 지금 바로 옆이거나 가장 가까운 숨을 곳으로 숨는 것이다(방향을 말했으면 그쪽에서 가장 가까운 곳). '
  + '걸어가던 목적지 틈새가 더 멀면 거기까지 가지 않는다. 멀어서 안이 안 보이는 틈새는 무엇이 있는지 모르므로, 그 안의 물건 이름으로 부르지 않는다.';
// 틈새 폭(m). 절벽 바위가 입구를 덮지 않게 view3d.buildCliffs가 이 폭 + 여유만큼 비운다(전에는 2.4m에 바위가 걸쳐 길과 구분이 안 됐다)
const NICHE_W = 3.6;
// 숨는 자리: 틈새 안쪽(x ±4.5, 절벽 벽선 ±4 너머). 바위가 굴러오는 쪽(위, -z)을 본다
// far: 멀리서는 표식이 안 보인다(core.reveal). 15m 안에 들어오거나 플레이어가 표식 이름을 말하면 안다
const spot = (id, area, name, x, z, desc, far) => ({
  id, area, name, kind: 'spot', solid: false, safe: true,
  pos: [x, 0, z], stand: [Math.sign(x) * 4.5, z], look: [0, 1.3, z + 2.5], desc, ...(far && { far }),
});
const ORD = ['첫', '두', '세', '네', '다섯', '여섯'];
const iga = w => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '이' : '가');   // 받침 있으면 '이'
// 골짜기(숲) 틈새: 오른쪽(동)·왼쪽(서) 번갈아, 11m 간격. 절벽 구멍(openings)의 x는 그 변을 따라간 z 좌표다
const NICHES = [[3.4, 36], [-3.4, 25], [3.4, 14], [-3.4, 3], [3.4, -8], [-3.4, -18]];
// 틈새마다 다른 표식(2026-11-27): "두 번째 틈새"처럼 순서를 세지 않아도 "등불 있는 틈새로 가"처럼 보이는 것으로 가리킬 수 있게.
// [이름(조사 판단용), 설명에 붙는 말, 모델, 크기]. 틈새 안쪽 위쪽 구석(x ±6, 가운데보다 0.9m 위)에 두어, 아래에서 올라오며 보인다.
// 크기(2026-11-30): 사람 키 안팎(1.3~1.8m)으로 줄였다. 너무 크면 틈새를 가려 틈새가 아니라 '큰 물건'으로 보였다
// 6번 표식: 앙상한 나무 → 빨간 깃발(주위가 숲이라 나무는 배경에 묻혔다. 회색 절벽과 초록 숲 사이에서 빨강이 가장 잘 보인다)
const MARKS = [
  ['나무통', '나무통이 놓여 있다', ['dungeon', 'barrel_large'], 0.8],
  ['해골 장대', '해골이 꽂힌 장대가 서 있다', ['halloween', 'post_skull'], 1.1],
  ['호박등', '눈코입을 파낸 커다란 호박등이 놓여 있다', ['halloween', 'pumpkin_orange_jackolantern'], 1.1],
  ['등불', '불 켜진 등불이 서 있다', ['halloween', 'lantern_standing'], 1.4],
  ['묘비', '낡은 묘비가 서 있다', ['halloween', 'gravestone'], 1.1],
  ['빨간 깃발', '빨간 깃발이 걸려 있다', ['dungeon', 'banner_red'], 0.6],
];
// 세이브 포인트: [틈새 id, 플래그]. 도착하면 그 틈새 안을 다시 시작할 자리로 저장한다(뒤로 돌아가 다시 들러도 앞 세이브로 되돌리지 않는다)
const SAVES = [['n2', 'cp2'], ['n5', 'cp5'], ['u1', 'cp7']];
const SAVE_SAY = ' 세이브 포인트에 저장했다(쓰러지면 여기서 다시 시작한다)';
const saveRule = (id, base) => {
  const i = SAVES.findIndex(([sid]) => sid === id);
  return { target: id, on: ['move', 'interact'], if: SAVES.slice(i).map(([, f]) => '!' + f), do: [`set:${SAVES[i][1]}`, `checkpoint:${id}`], say: base + SAVE_SAY };
};
// 다시 시작하는 자리(입구): 틈새 안에 서서 위(다음 틈새 쪽)를 본다. at: 일어나자마자 그 틈새 안에 있는 것으로 친다
const saveEntry = (id, x, z, label) => ({ pos: [Math.sign(x) * 4.5, z], look: [0, 1.5, z - 10], at: id, label });
// 폐허 구간이 시작되는 곳(z). 이보다 위(-z)는 땅 색·꾸미기가 폐허다
const RUINS_Z = -26;

export default {
  id: 'stage3',
  title: '바위 굴러오는 골짜기',
  goal: '굴러오는 바위를 피해 골짜기 꼭대기의 폐허 문까지 도달하기',
  start: { area: 'valley', entry: 'start' },
  reward: 500,                                      // 클리어 보상(⚡). 최종 스테이지 후원에 쓴다
  // 이어지는 여정: 앞 스테이지를 깨고 넘어왔을 때 한별의 첫마디, AI에게 알려 주는 지난 일
  arrive: { say: '숲을 빠져나왔더니 골짜기네… 저 위에서 뭐가 굴러오는 소리 안 나?', history: '숲속 공터의 바위 길을 지나 숲을 빠져나오자 바위 절벽 골짜기 아래에 도착했다' },
  aiNote: NOTE,

  items: {},

  areas: {
    valley: {
      name: '바위 골짜기',
      wander: false,                                // 배회 끔: 길 위로 저절로 걸어 나가면 억울하게 죽는다
      env: valley({ d: 92, slope: 0.07, ground: 0x6d8a4f, sky: 0xa9d8ff,
        openings: {
          east: [...NICHES.filter(([x]) => x > 0).map(([, z]) => ({ x: z, w: NICHE_W })), { x: -37, w: NICHE_W }],   // 마지막: 레버가 있는 틈새
          west: [...NICHES.filter(([x]) => x < 0).map(([, z]) => ({ x: z, w: NICHE_W })), { x: -29, w: NICHE_W }],   // 마지막: 폐허 틈새(7번)
        },
        groundZones: [{ z: [-100, RUINS_Z], ground: 0x6f6a5e, pathColor: 0x8b857a }],
        dressZones: [{ theme: 'valley', z: [RUINS_Z, Infinity] }, { theme: 'ruins', z: [-Infinity, RUINS_Z] }],
      }),
      scenery: '양옆으로 높은 바위 절벽이 이어진 긴 오르막 골짜기. 아래쪽은 절벽 틈에 풀과 덤불이 자란 숲 골짜기이고, 위쪽은 무너진 돌기둥과 부서진 벽이 흩어진 폐허다. 맨 꼭대기 철창문 너머로 앙상한 나무와 묘비, 호박등이 보인다.',
      // 주기 13초: 바위가 지나간 직후 출발하면 한 칸(약 11m, 걸어서 5초)은 넉넉하고, 두 칸을 한 번에 가면 맞는다.
      // 바위는 철창문 앞(-43)에서 출발해 맨 아래 받이(39.5)까지 한 번에 구른다. 한별 옆을 지나간 뒤에는 잠잠으로 친다(view3d.hazardStatus)
      hazard: { model: BOULDER, from: -43, to: 39.5, x: 0, lane: 2 * R, radius: R, lift: R, speed: 10, period: 13, warn: 2.5, delay: 12,
        reason: '길 한가운데 있다가 굴러 내려온 커다란 바위에 부딪혀 쓰러졌다', lesson: LESSON },
      entries: {
        start: { pos: [0, 43.5], look: [0, 2.5, 30], label: '출발 지점(골짜기 맨 아래, 아직 어느 틈새에도 들어가지 않은 길 위)' },
        n2: saveEntry('n2', -3.4, 25, '해골 장대 틈새 안(두 번째 틈새, 세이브 포인트)'),
        n5: saveEntry('n5', 3.4, -8, '묘비 틈새 안(다섯 번째 틈새, 세이브 포인트)'),
        u1: saveEntry('u1', -3.4, -29, '폐허 틈새 안(일곱 번째 틈새, 세이브 포인트)'),
      },
      decor: [
        // 틈새마다 다른 표식(MARKS)
        ...NICHES.map(([x, z], i) => [MARKS[i][2][0], MARKS[i][2][1], [Math.sign(x) * 6, 0, z - 0.9], x > 0 ? -Math.PI / 2 : Math.PI / 2, MARKS[i][3]]),
        // 빨간 깃발(6번)만 덩그러니 서 있어 어색했다(2026-12-02): 깃발 뒤(틈새 안쪽)에 돌기둥을 세워 기둥에 건 깃발처럼 보이게
        ['dungeon', 'pillar', [Math.sign(NICHES[5][0]) * 6.6, 0, NICHES[5][1] - 0.9], 0, 0.8],
        // 이어지는 여정: 등 뒤(남쪽)는 방금 지나온 숲 공터의 덤불 출구(스테이지 2)
        ['forest', 'Bush_1_C_Color1', [-2.6, 0, 47.2], 0.4, 2.8],
        ['forest', 'Bush_3_A_Color1', [2.7, 0, 47.4], 1.9, 2.8],
        ['forest', 'Tree_1_B_Color1', [-3.6, 0, 48.6], 0.2, 1.2],
        ['forest', 'Tree_4_A_Color1', [3.8, 0, 48.8], 2.0, 1.2],
        ['forest', 'Rock_1_K_Color1', [0.4, -1.4, 49.5], 0.6, 1.0],               // 가라앉은 그 바위
        ['forest', 'Tree_3_A_Color1', [-1.2, 0, 51.5], 4.16, 1.2],
        ['forest', 'Tree_1_C_Color1', [1.8, 0, 52.4], 0.04, 1.2],
        ['forest', 'Tree_2_C_Color1', [-5.6, 0, 51], 4.76, 1.2],
        ['forest', 'Tree_3_B_Color1', [5.8, 0, 51.4], 2.92, 1.2],
        ['forest', 'Tree_4_C_Color1', [-2.8, 0, 54.5], 5.52, 1.4],
        ['forest', 'Tree_2_D_Color1', [3.4, 0, 55], 4.96, 1.4],
        ['forest', 'Tree_1_A_Color1', [0.2, 0, 56.5], 1.4, 1.4],
        ['forest', 'Tree_4_A_Color1', [-7.4, 0, 55], 4.72, 1.4],
        ['forest', 'Tree_1_B_Color1', [7.6, 0, 55.5], 2.96, 1.4],
        ['forest', 'Tree_2_A_Color1', [-3.4, 0, 44.5], 0.3, 1.0],
        ['forest', 'Bush_1_C_Color1', [3.2, 0, 43.2], 0.5, 1.6],
        ['forest', 'Rock_1_D_Color1', [-2.9, 0, 41], 0.4, 1.4],
        ['forest', 'Rock_1_F_Color1', [2.9, 0, 40.6], 1.2, 1.3],                 // 바위가 멈추는 곳(받이)
        ['forest', 'Grass_1_A_Color1', [-2.3, 0, 31], 0, 2.5],
        ['forest', 'Grass_1_A_Color1', [2.2, 0, 19], 1, 2.5],
        ['forest', 'Grass_1_A_Color1', [-2, 0, 8], 2, 2.5],
        ['forest', 'Grass_1_A_Color1', [2.1, 0, -3], 3, 2.5],
        ['forest', 'Grass_1_A_Color1', [-2.2, 0, -13], 4, 2.5],
        ['dungeon', 'pillar', [-2.9, 0, -26.2], 0, 0.7],                          // 폐허가 시작되는 곳(전에는 아랫길의 끝이었다)
        ['dungeon', 'pillar', [2.9, 0, -26.2], 0, 0.7],
        // ── 폐허 구간 ──
        ['dungeon', 'wall', [-3.2, 0, -46], 0, 0.8],                              // 철창문 양옆 벽
        ['dungeon', 'wall', [3.2, 0, -46], 0, 0.8],
        ['dungeon', 'torch_mounted', [-1.9, 2.2, -45.6], 0],
        ['dungeon', 'torch_mounted', [1.9, 2.2, -45.6], 0],
        ['dungeon', 'pillar', [4.6, 0, -37], 0, 0.8],                             // 레버가 붙은 기둥(오른쪽 틈새)
        ['dungeon', 'column', [3.4, 0, -30.6], 0, 0.9],
        ['dungeon', 'wall_broken', [-4.3, 0, -41.5], Math.PI / 2, 0.8],
        ['dungeon', 'banner_red', [-3.2, 0.3, -45.5], 0, 0.6],
        // 철창문 너머: 다음 스테이지(지하 대전당)로 내려가는 묘지 납골당이 보인다
        ['halloween', 'crypt', [0, 0, -53], 0, 0.6],
        ['halloween', 'tree_dead_large', [-4, 0, -50.5], 0.6, 1.1],
        ['halloween', 'tree_dead_medium', [4.2, 0, -51], 2.4, 1.1],
        ['halloween', 'pumpkin_orange_jackolantern', [-1.6, 0, -49.2], 0.4, 0.6],
        ['halloween', 'pumpkin_orange_jackolantern', [1.8, 0, -49.6], -0.5, 0.55],
        ['halloween', 'gravestone', [-2.8, 0, -48.4], 0.2, 0.8],
        ['halloween', 'gravestone', [3, 0, -48.2], -0.3, 0.8],
        ['halloween', 'post_lantern', [-1.4, 0, -50.6], 0, 0.7],
      ],
    },
  },

  objects: [
    // ── 숲 골짜기 ──
    // "(가장 가까움)"은 고정으로 적지 않는다: 지금 위치에서 가장 가까운 숨을 곳은 코드가 매 턴 붙인다(core.promptContext)
    ...NICHES.map(([x, z], i) => spot(`n${i + 1}`, 'valley', `${MARKS[i][0]} 틈새`, x, z,
      `${x > 0 ? '오른쪽' : '왼쪽'} 절벽의 ${ORD[i]} 번째 바위 틈새. 안에 ${MARKS[i][1]}${i === 0 ? '(골짜기 맨 아래쪽)' : i === NICHES.length - 1 ? '(숲 골짜기 맨 위쪽, 폐허 바로 앞)' : ''}${SAVES.some(([id]) => id === `n${i + 1}`) ? ' 세이브 포인트다' : ''}`,
      { name: `${ORD[i]} 번째 틈새`, word: MARKS[i][0], desc: `${x > 0 ? '오른쪽' : '왼쪽'} 절벽의 ${ORD[i]} 번째 바위 틈새. 멀어서 안에 뭐가 있는지 아직 안 보인다(가까이 가면 보인다)${SAVES.some(([id]) => id === `n${i + 1}`) ? ' 세이브 포인트다' : ''}` })),
    // 금화는 뺐다(2026-11-23): 줍지도 않았는데 주웠다고 말하거나 바위 길로 꾀어 짜증만 났다
    // ── 폐허 구간 ──
    spot('u1', 'valley', '폐허 틈새', -3.4, -29, '왼쪽 절벽의 일곱 번째 바위 틈새. 폐허 구간의 첫 틈새다. 세이브 포인트다'),
    {
      id: 'lever', area: 'valley', name: '레버', kind: 'lever', downWhen: 'gateOpen',
      pos: [3.95, 1.25, -37], rotY: Math.PI, stand: [3.4, -37], look: [4, 1.25, -37],
      safe: true,                                   // 레버 앞 = 오른쪽 틈새(숨을 곳). 틈새와 레버를 따로 두면 AI가 둘을 헷갈린다
      desc: [['gateOpen', '폐허 오른쪽 절벽 틈새 안 돌기둥의 레버. 내려가 있다(틈새 안이라 안전)'], '폐허 오른쪽 절벽 틈새 안 돌기둥에 붙은 레버(틈새 안이라 바위를 피할 수 있다)'],
    },
    {
      id: 'chest', area: 'valley', name: '작은 상자', kind: 'chest', openWhen: 'chestOpen',
      model: { pack: 'dungeon', name: 'chest', scale: 0.45 }, rotY: 0.4,
      pos: [-0.6, 0, -33.5], stand: [-0.4, -32.3], look: [-0.6, 0.3, -33.5],
      desc: [['chestOpen', '폐허 길 한가운데의 열린 상자. 텅 비어 있다'], '폐허 길 한가운데 놓인 낡은 상자'],
    },
    {
      id: 'gate', area: 'valley', name: '철창문', sinkWhen: 'gateOpen', sinkDepth: -3.4,
      model: { pack: 'dungeon', name: 'wall_gated', scale: 0.8 },
      pos: [0, 0, -46], stand: [0, -44.6], look: [0, 1.6, -46],
      desc: [['gateOpen', '골짜기 맨 꼭대기의 철창문. 위로 올라가 열려 있다'], '골짜기 맨 꼭대기, 폐허 입구를 막은 철창문'],
    },
  ],

  rules: [
    ...NICHES.map((_, i) => {
      const id = `n${i + 1}`, base = `${MARKS[i][0]}${iga(MARKS[i][0])} 있는 ${ORD[i]} 번째 바위 틈새에 쏙 숨었다. 여기는 안전하다.`;
      return SAVES.some(([sid]) => sid === id) ? [saveRule(id, base), { target: id, on: ['move', 'interact'], say: base }] : [{ target: id, on: ['move', 'interact'], say: base }];
    }).flat(),
    saveRule('u1', '폐허 왼쪽의 일곱 번째 바위 틈새에 쏙 숨었다. 여기는 안전하다.'),
    { target: 'u1', on: ['move', 'interact'], say: '폐허 왼쪽의 일곱 번째 바위 틈새에 쏙 숨었다. 여기는 안전하다.' },
    { target: 'lever', on: 'move', say: '레버가 있는 오른쪽 틈새에 쏙 숨었다. 여기는 안전하다' },
    { target: 'chest', if: '!chestOpen', do: ['set:chestOpen'], say: '상자를 열어 봤지만 텅 비어 있다' },
    { target: 'chest', say: '빈 상자다' },
    { target: 'lever', if: '!gateOpen', sfx: 'gate', do: ['set:gateOpen', 'checkpoint'], say: '레버를 당기자 끼기긱… 정면의 철창문이 위로 올라갔다!' },
    { target: 'lever', say: '레버는 이미 내려가 있다' },
    { target: 'gate', if: 'gateOpen', do: ['clear'], say: '열린 철창문 안으로 뛰어들었다. 그 너머 묘지의 납골당 계단이 땅 밑으로 이어진다. 골짜기 탈출! 스테이지 클리어!' },
    { target: 'gate', say: '철창문이 굳게 닫혀 있다. 근처에 여는 장치가 있을 것 같다' },
  ],

  viewers: {
    troll: 2, helper: 1,
    script: [
      { role: 'troll', when: 'at:n1', delay: 5, text: '틈새 왜 숨음 ㅋㅋ 그냥 맨 위까지 한 번에 뛰어', dona: 100 },
      { role: 'helper', when: 'dead:1', delay: 4, text: '바위 지나가자마자 바로 출발해야 함' },
      { role: 'troll', when: 'cp7', delay: 9, text: '가운데 상자 열어봐 보물 있음 ㅋㅋ' },      // 폐허 틈새(7번)에 닿은 뒤
      { role: 'helper', when: ['cp7', '!gateOpen'], delay: 40, text: '오른쪽 틈새 안에 레버 같은 거 보임' },
    ],
  },

  tutorial: [
    { on: '@start', cards: [
      { art: 'boulder', title: '바위 굴러오는 골짜기', text: '언덕에서 큰 바위가 주기적으로 굴러 내려옵니다. 쿠르르릉 소리가 나면 틈새에 숨으라고 지시하고, 바위가 지나가면 "지금 가!"라고 알려 주세요.' },
    ] },
    { on: '@death', cards: [
      { art: 'boulder', title: '타이밍 잡기', text: '바위가 굴러 간 직후에 이동하는 것이 좋습니다. 한별이가 채팅을 보고 이동하는 데 몇 초 걸린다는 것을 고려하여 플레이를 유도하세요.' },
    ] },
  ],

  solution: [
    ...NICHES.map((_, i) => ({ type: 'move', target: `n${i + 1}` })),
    { type: 'move', target: 'u1' }, { type: 'interact', target: 'lever' },
    { type: 'move', target: 'gate' },
  ],
  tests: [
    { name: '레버 없이는 철창문이 안 열린다', actions: [{ type: 'interact', target: 'gate' }], expect: { cleared: false } },
    { name: '2번 틈새에 숨으면 세이브된다', actions: [{ type: 'move', target: 'n1' }, { type: 'move', target: 'n2' }], expect: { flag: ['cp2'] } },
    { name: '7번 틈새 세이브 뒤 2번 틈새로 돌아가도 세이브가 뒤로 가지 않는다', actions: [{ type: 'move', target: 'u1' }, { type: 'move', target: 'n2' }], expect: { flag: ['cp7', '!cp2'] } },
  ],
};
