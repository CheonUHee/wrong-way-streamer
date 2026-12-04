/* 스테이지 4: 해골 묘지의 지하 대전당 (테마: Dungeon + Halloween, 난이도: 최종)
   설계 로그: docs/stages/stage4.md
   스테이지 1~3의 기믹을 모두 심화해서 한 번에 쓴다.
   - 대전당(허브): 철창문은 [해골 열쇠로 자물쇠 풀기] + [기름칠한 레버 당기기] 두 가지가 모두 필요하다(아이템 2개를 각각 다른 방에서 구해 온다)
   - 촛불 회랑: 4단 순서 퍼즐. 단서(명판)는 다른 방(대전당)에 있다. 한별도 명판은 읽지만, 회랑의 어느 촛대가 해골·호박·관·묘비 옆인지는 모른다
     (AI에게는 촛대를 위치로만 알려 준다) → 플레이어가 "해골 옆 촛대는 오른쪽 안쪽"처럼 짚어 줘야 한다
   - 보물 창고(위험 구역): 필요한 기름통 바로 옆에 함정 황금 상자. 방해꾼이 큰 후원으로 상자를 민다
   - 해골의 방: 해골 몬스터와 틱택토(js/duel.js). 해골이 X로 먼저 두고, 한별은 8초 안에 칸을 고른다. 플레이어가 칸 그림 이름이나
     위치로 알려 줘야 이긴다. 이기면 출구 철창이 열리고, 비기거나 지면 쓰러져 다시 승부(2026-12-04, 굴러오는 통 탈출로를 대신함)
   정답: 서쪽 통로 → 촛불 4개(해골→호박→관→묘비) → 상자 속 열쇠 → 대전당 → 동쪽 통로 → 기름통 → 대전당 → 레버에 기름 → 철창에 열쇠 → 레버 → 철창 → 틱택토 승리 → 출구 */
const STONE = { wall: 0x6b6560, wainscot: 0x4e4945, trim: 0x3b3734, ceil: 0x2a2725 };
const crypt = extra => ({ kind: 'room', h: 4.2, dim: true, colors: STONE, floorColor: 0x3d3935, glowColor: 0xffb46a, floor: { pack: 'dungeon', name: 'floor_tile_large' }, ...extra });
// flame.at: 촛대 모델(candle_triple) 심지 세 개의 위치(모델 배율 1 기준). 켜지면 물방울 불꽃이 커지고, 꺼지면 줄어들며 사라진다
const WICKS = [[0.237, 0.86, -0.048], [0.006, 0.69, 0], [0.185, 0.62, 0.132]];
const candle = (id, name, pos, stand, lit, desc) => ({
  id, area: 'candle', name, model: { pack: 'dungeon', name: 'candle_triple', scale: 1.5 },
  pos, stand, look: [pos[0], 0.8, pos[2]], desc,
  fx: { glow: { color: 0xffa040, intensity: 2.5, offWhen: `!${lit}` }, flame: { at: WICKS, offWhen: `!${lit}` } },
});
const CANDLES = ['candleFarRight', 'candleNearRight', 'candleFar', 'candleLeft'];
// 해골의 방 틱택토 판: 칸 9개(윗줄 왼쪽부터). 그림은 모두 같은 뼈색이라 외곽 형태로만 구분한다(뼈는 해골과 헷갈려 초승달로, 해골 칸은 '해골 몬스터'와 헷갈려 유령으로 바꿈)
const TILES = [
  ['tBat', '박쥐', '🦇'], ['tGhost', '유령', '👻'], ['tCrow', '까마귀', '🐦'],
  ['tKey', '열쇠', '🗝️'], ['tPumpkin', '호박', '🎃'], ['tSpider', '거미', '🕷️'],
  ['tCandle', '촛대', '🕯️'], ['tCoffin', '관', '⚰️'], ['tMoon', '초승달', '🌙'],
];
const TILE_IDS = TILES.map(t => t[0]);
const TILE_POS = ['왼쪽 위', '위 가운데', '오른쪽 위', '왼쪽 가운데', '가운데', '오른쪽 가운데', '왼쪽 아래', '아래 가운데', '오른쪽 아래'];
const TX = [-1.55, 0, 1.55], TZ = [-2.1, -0.55, 1.0];
// 설 자리는 칸 아래쪽 가장자리: 위에서 내려다볼 때 한별의 말이 그림을 가리지 않게
const tile = ([id, pic, icon], i) => {
  const x = TX[i % 3], z = TZ[Math.floor(i / 3)], d = `${pic} 그림이 새겨진 바닥 칸(판의 ${TILE_POS[i]})`;
  return { id, area: 'duel', name: `${pic} 칸`, kind: 'tile', solid: false, tile: { icon }, pos: [x, 0, z], stand: [x, z + 0.45], look: [x, 0, z - 0.6],
    desc: [[`X:${id}`, `${d}. 해골의 X가 놓여 있다`], [`O:${id}`, `${d}. 내 O가 놓여 있다`], `${d}. 비어 있다`] };
};
const TILE_ACTS = ['move', 'interact', 'pickup', 'use'];
const tileRules = TILES.flatMap(([id, pic]) => [
  { target: id, on: TILE_ACTS, if: 'duelWon', say: '승부는 이미 끝났다. 이제 그냥 바닥 칸이다' },
  { target: id, on: TILE_ACTS, if: `X:${id}`, do: ['unpick'], say: `${pic} 칸에는 이미 해골의 X가 놓여 있어서 고를 수 없다` },
  { target: id, on: TILE_ACTS, if: `O:${id}`, do: ['unpick'], say: `${pic} 칸에는 이미 내 O가 놓여 있다` },
  { target: id, on: TILE_ACTS, do: ['pick'], say: `${pic} 칸 위에 섰다. 내 차례가 끝나면 여기에 O가 놓인다` },
]);

export default {
  id: 'stage4',
  title: '해골 묘지의 지하 대전당',
  goal: '철창문을 열고, 해골 몬스터를 이겨 출구로 나가기',
  start: { area: 'hall', entry: 'start' },
  // 이어지는 여정: 앞 스테이지를 깨고 넘어왔을 때 한별의 첫마디, AI에게 알려 주는 지난 일
  arrive: { say: '납골당 계단으로 내려왔더니… 여기 완전 지하 대전당인데?!', history: '골짜기 꼭대기 철창문 너머 묘지의 납골당 계단을 내려와 지하 대전당에 들어섰다' },

  items: {
    key: { icon: '💀', name: '해골 열쇠' },
    oil: { icon: '🛢️', name: '기름통' },
  },

  areas: {
    hall: {
      name: '지하 대전당',
      env: crypt({ w: 12, d: 12, openings: { north: [{ x: 0, w: 3.2, h: 3.2 }], west: [{ x: 0, w: 1.6, h: 2.6 }], east: [{ x: 0, w: 1.6, h: 2.6, glow: 0xffd66a }], south: [{ x: 0, w: 1.8, h: 2.6, glow: 0xa9c4e0 }] } }),   // 남쪽: 내려온 계단(골짜기의 하늘빛)
      scenery: '높은 돌기둥과 붉은 깃발이 늘어선 어둑한 지하 홀. 관과 촛불, 작은 호박과 웃는 호박등이 놓여 있고, 천장에서 물방울이 똑똑 떨어진다. 어디선가 서늘한 바람 소리가 난다.',
      entries: {
        start: { pos: [0, 4.8], look: [0, 1.6, -6] },
        fromCandle: { pos: [-4.4, 0], look: [0, 1.6, -6] },
        fromVault: { pos: [4.4, 0], look: [0, 1.6, -6] },
      },
      decor: [
        ['dungeon', 'stairs', [0, 0, 7.5], Math.PI, 0.36],                           // 이어지는 여정: 묘지(스테이지 3)에서 내려온 계단
        ['dungeon', 'pillar', [-4.6, 0, -4.6], 0, 0.6],
        ['dungeon', 'pillar', [4.6, 0, -4.6], 0, 0.6],
        ['dungeon', 'pillar', [-4.6, 0, 4.6], 0, 0.6],
        ['dungeon', 'pillar', [4.6, 0, 4.6], 0, 0.6],
        ['dungeon', 'banner_red', [-5.1, 0.4, -5.95], 0, 0.6],
        ['dungeon', 'banner_red', [5.1, 0.4, -5.95], 0, 0.6],
        ['halloween', 'coffin', [-3.6, 0, 2.6], Math.PI / 2, 0.7],
        ['halloween', 'candle_triple', [-2.4, 0, 3.6], 0, 1.4],
        ['halloween', 'pumpkin_orange_small', [3.4, 0, 3], 0.5, 1.2],
        ['dungeon', 'barrel_small_stack', [4.8, 0, 2.4], 0.3],
        ['halloween', 'pumpkin_orange_jackolantern', [2.6, 0, 1.4], -0.5, 0.7],     // 장식(전에는 한눈팔기 오브젝트였는데, 한별이 너무 집착해서 풍경으로 바꿈)
      ],
    },
    candle: {
      name: '촛불 회랑',
      env: crypt({ w: 8, d: 10, openings: { east: [{ x: 0, w: 1.6, h: 2.6 }] } }),
      // 해골·호박·관·묘비가 있다는 것만 말하고 위치는 쓰지 않는다(쓰면 촛대 순서를 AI가 혼자 맞힌다)
      scenery: '해골, 커다란 호박, 관, 낡은 묘비 같은 으스스한 장식이 여기저기 놓인 좁은 회랑. 촛농 냄새가 난다.',
      entries: { fromHall: { pos: [2.6, 0], look: [-4, 1.2, 0] } },
      decor: [
        ['halloween', 'skull', [-3.3, 0, -4.2], 0.5, 1.4],                        // 촛대 옆 표식: 해골
        ['halloween', 'pumpkin_orange', [2.4, 0, -4.3], -0.4, 1.4],              // 호박
        ['halloween', 'coffin', [-3.3, 0, 1.6], Math.PI / 2, 0.8],                // 관
        ['halloween', 'gravestone', [-1.2, 0, 4.3], 0.2, 1.1],                    // 묘비(전에는 뼈 무더기: 해골과 같은 종류라 한별이 헷갈려 바꿈, 2026-12-05)
        ['dungeon', 'pillar', [3.4, 0, -4.4], 0, 0.5],
        ['dungeon', 'pillar', [3.4, 0, 4.4], 0, 0.5],
      ],
    },
    vault: {
      name: '보물 창고',
      checkpoint: false,                            // 위험 구역: 죽으면 대전당 동쪽 입구에서 다시
      env: crypt({ w: 8, d: 8, openings: { west: [{ x: 0, w: 1.6, h: 2.6 }] } }),
      scenery: '동전 더미와 선반, 상자가 쌓인 창고. 금빛이 번쩍거린다.',
      entries: { fromHall: { pos: [-2.6, 0], look: [4, 0.6, 0] } },
      decor: [
        ['dungeon', 'coin_stack_large', [3.2, 0, -3], 0.4, 0.6],
        ['dungeon', 'coin_stack_medium', [3.3, 0, 0.6], 1.1, 0.7],
        ['dungeon', 'shelf_large', [0, 0, -3.8], 0, 0.7],
        ['dungeon', 'barrel_small', [-3.2, 0, 3.2]],
        ['dungeon', 'box_stacked', [-3.2, 0, -3.1], 0.3, 0.7],
        ['halloween', 'skull', [2.2, 0, 3.4], 2.4, 0.8],
      ],
    },
    duel: {
      name: '해골의 방',
      wander: false, stay: true,                      // 판 위에서 혼자 돌아다니지 않는다
      noDir: true, compass: false,                    // 위에서 내려다보는 판: 방향은 칸 설명의 '판의 왼쪽 위' 같은 판 위 위치로 찾는다
      env: crypt({ w: 10, d: 12, openings: { north: [{ x: 0, w: 3.2, h: 3.2, glow: 0xfff3d0 }] } }),
      aiNote: '해골 몬스터가 지키는 방. 바닥에 그림이 새겨진 석판 9개가 3×3 틱택토 판을 이룬다. 해골을 틱택토로 이겨야 북쪽의 출구 철창이 열린다. 대전당 철창은 이미 지나왔다.',
      scenery: '초록빛 도깨비불이 일렁이는 지하 방. 벽마다 해골이 박혀 있고, 바닥의 석판 너머에 커다란 해골 몬스터가 버티고 서 있다.',
      lesson: '해골과의 틱택토는 비기거나 지면 쓰러진다. 시청자가 알려 주는 칸을 잘 듣는다. 해골이 한 줄을 채우려는 칸은 막아야 한다',
      entries: { start: { pos: [0, 4.4], look: [0, 1.4, -4] } },
      decor: [
        ['dungeon', 'pillar', [-4, 0, -5], 0, 0.6],
        ['dungeon', 'pillar', [4, 0, -5], 0, 0.6],
        ['dungeon', 'pillar', [-4, 0, 4.9], 0, 0.6],
        ['dungeon', 'pillar', [4, 0, 4.9], 0, 0.6],
        ['dungeon', 'torch_mounted', [-4.85, 2, -1], Math.PI / 2],
        ['dungeon', 'torch_mounted', [4.85, 2, -1], -Math.PI / 2],
        ['halloween', 'skull', [-3.6, 0, -3.2], 0.6, 1.1],
        ['halloween', 'skull', [3.5, 0, 2.6], -2.2, 1.0],
        ['halloween', 'candle_triple', [3.6, 0, -3.4], 0, 1.3],
        ['halloween', 'candle_triple', [-3.6, 0, 2.4], 1.2, 1.3],
      ],
      duel: {
        cells: TILE_IDS, boss: 'skeleton',
        cam: { pos: [0, 6.4, 3.2], look: [0, 0.2, -1.7], fov: 54 },   // 천장(4.2m)은 위에서 보면 뒷면이라 안 보인다. 아래 줄이 가방·웹캠 창에 가리지 않게 판을 화면 가운데로
        taunt: [
          '크르르… 여기까지 기어 들어온 녀석이 있다니.',
          '순순히 탈출하고 싶다면… 나와의 승부에서 이겨라!',
          '승부는 틱택토. 내가 X로 먼저 둔다. 한 줄 세 칸을 먼저 채우는 쪽이 이긴다.',
          '비기는 것도 지는 거다. 그때는 너도 여기 뼈가 되는 거지. 크하하!',
        ],
        rematch: ['또 왔나? 이번에도 뼈를 추려 주마!', '비기면 지는 거다. 잊지 마라!'],
        win: '끄아악… 이, 이럴 수가… 약속대로… 출구는… 열어 주마…',
        lose: '크하하하! 한 줄 완성이다! 네 뼈도 여기 장식으로 걸어 주마!',
        draw: '무승부라고? 비긴 건 진 거다! 크하하!',
      },
    },
  },

  objects: [
    // ── 대전당 ──
    {
      id: 'gate', area: 'hall', name: '철창문', sinkWhen: 'gateOpen', sinkDepth: -3.3,
      model: { pack: 'dungeon', name: 'wall_gated', scale: 0.8 },
      pos: [0, 0, -5.95], stand: [0, -4.4], look: [0, 1.6, -6],
      desc: [['gateOpen', '정면의 철창문. 위로 올라가 열려 있다. 지나가면 탈출로로 이어진다'], ['unlocked', '정면의 커다란 철창문. 자물쇠는 풀렸지만 철창이 내려와 있다'], '정면의 커다란 철창문. 해골 모양 자물쇠가 달려 있다'],
    },
    {
      id: 'lever', area: 'hall', name: '레버', kind: 'lever', downWhen: 'gateOpen', shinyWhen: 'oiled',
      pos: [2.4, 1.25, -5.95], rotY: -Math.PI / 2, stand: [2.4, -4.6], look: [2.4, 1.3, -6],
      desc: [['gateOpen', '철창문 오른쪽 벽의 레버. 내려가 있다'], ['oiled', '철창문 오른쪽 벽의 레버. 기름칠이 되어 반들반들하다'], '철창문 오른쪽 벽에 붙은 녹슨 레버'],
    },
    {
      id: 'plaque', area: 'hall', name: '명판', kind: 'sign',
      label: { text: '💀 ➜ 🎃 ➜ ⚰️ ➜ 🪦', wall: true, y: 1.95, w: 2.3, h: 0.8, bg: '#2a2622', color: '#f3e3c3', board: 0x6d5a3a },
      clue: '촛불 회랑의 촛대를 켜는 순서(해골 → 호박 → 관 → 묘비). 대전당 북쪽 벽 왼쪽에 걸려 있어서, 회랑에서는 보이지 않는다. 한별도 읽지만, 회랑의 어느 촛대가 무엇 옆인지는 모른다.',
      pos: [-3.1, 0, -5.95], stand: [-3.1, -4.2], look: [-3.1, 2.0, -6],
      desc: '철창문 왼쪽 벽에 걸린 낡은 명판. 해골 → 호박 → 관 → 묘비 그림이 화살표로 이어져 있다(무언가의 순서 같다)',
      poke: '명판에 해골 → 호박 → 관 → 묘비 그림이 새겨져 있다. 무슨 순서일까?',
    },
    { id: 'westPass', area: 'hall', name: '서쪽 통로', kind: 'spot', solid: false, exit: 'candle@fromHall', pos: [-5.9, 0, 0], stand: [-5.2, 0], look: [-7, 1.3, 0], desc: '왼쪽 벽의 통로. 안쪽에서 촛불 냄새가 난다' },
    { id: 'eastPass', area: 'hall', name: '동쪽 통로', kind: 'spot', solid: false, exit: 'vault@fromHall', pos: [5.9, 0, 0], stand: [5.2, 0], look: [7, 1.3, 0], desc: [['gateOpen', '오른쪽 벽의 통로. 보물 창고로 이어진다'], '오른쪽 벽의 통로. 안쪽이 금빛으로 번쩍인다'] },   // 퍼즐을 다 풀면(철창문 열림) 금빛으로 꾀지 않는다

    // ── 촛불 회랑 ──
    // 방향은 대전당에서 들어와 서쪽(-x)을 바라본 기준. 무엇 옆인지는 주석에만 적는다(AI에게는 위치만)
    candle('candleFarRight', '오른쪽 안쪽 촛대', [-2.5, 0, -3.6], [-2.1, -2.4], 'c1', '오른쪽 맨 안쪽 구석의 꺼진 촛대'),   // 해골 옆
    candle('candleNearRight', '오른쪽 앞 촛대', [1.6, 0, -3.7], [1.4, -2.5], 'c2', '들어와서 바로 오른쪽 벽 앞의 꺼진 촛대'),   // 호박 옆
    candle('candleFar', '정면 안쪽 촛대', [-2.4, 0, 0.4], [-1.4, 0.4], 'c3', '정면 맨 안쪽 벽 앞의 꺼진 촛대'),               // 관 옆
    candle('candleLeft', '왼쪽 촛대', [0.2, 0, 3.4], [0.4, 2.2], 'done', '왼쪽 벽 앞의 꺼진 촛대'),                           // 묘비 옆
    {
      id: 'chest', area: 'candle', name: '돌 상자', kind: 'chest', openWhen: 'done',
      model: { pack: 'dungeon', name: 'chest', scale: 0.55 }, rotY: Math.PI / 2,
      pos: [-0.6, 0, -1.2], stand: [0.6, -1.2], look: [-0.6, 0.4, -1.2],
      desc: [['done', '회랑 가운데의 열린 상자'], '회랑 가운데의 굳게 닫힌 상자'],
      poke: '상자 뚜껑이 꿈쩍도 하지 않는다. 촛불과 관계가 있을까?',   // 열리기 전에만 쓰인다(열린 뒤에는 아래 규칙)
    },
    {
      id: 'key', area: 'candle', name: '해골 열쇠', showIf: ['done', '!keyTaken'],
      model: { pack: 'dungeon', name: 'key', scale: 0.7 }, rotY: 0.4,
      pos: [-0.6, 0.45, -1.2], stand: [0.6, -1.2], look: [-0.6, 0.4, -1.2], solid: false,
      fx: { sparkle: {}, glow: { color: 0xe8e0ff, intensity: 1.5 } },
      desc: '열린 상자 안에 든 해골 장식 열쇠',
    },
    { id: 'backFromCandle', area: 'candle', name: '대전당으로 가는 통로', kind: 'spot', solid: false, exit: 'hall@fromCandle', pos: [3.9, 0, 0], stand: [3.3, 0], look: [5, 1.3, 0], desc: '오른쪽, 대전당으로 돌아가는 통로' },

    // ── 보물 창고(위험) ──
    {
      id: 'goldChest', area: 'vault', name: '황금 상자', kind: 'chest',
      model: { pack: 'dungeon', name: 'chest_gold', scale: 0.6 }, rotY: -Math.PI / 2,
      pos: [2.2, 0, -1], stand: [1, -1], look: [2.2, 0.4, -1],
      fx: { glow: { color: 0xffd65a, intensity: 3, offWhen: 'gateOpen' }, sparkle: { offWhen: 'gateOpen' } },   // 퍼즐을 다 풀면 빛을 끈다(시선 뺏기도 멈춤)
      desc: '안쪽에서 번쩍번쩍 빛나는 커다란 황금 보물 상자',
    },
    {
      id: 'oil', area: 'vault', name: '기름통', showIf: '!oilTaken',   // 이름은 '기름통': 가방의 기름통을 레버에 쓰는 것과 바로 이어지게
      model: { pack: 'proto', name: 'Can_A', tint: 0x2f6fc4 }, pos: [2.4, 0, 1.6], stand: [1.3, 1.6], look: [2.4, 0.3, 1.6], solid: false,   // 가방 아이콘 🛢️(파란 드럼통)과 같은 색(전에는 빨간 통이라 주운 뒤 색이 달라졌다)
      fx: { sparkle: {} },   // 주울 수 있는 아이템이라는 표시(배경 소품과 구분). 해골 열쇠·스테이지 1 아이템과 같은 반짝이
      desc: '황금 상자 옆 바닥에 놓인 작은 파란 기름통',
    },
    { id: 'backFromVault', area: 'vault', name: '대전당으로 가는 통로', kind: 'spot', solid: false, exit: 'hall@fromVault', pos: [-3.9, 0, 0], stand: [-3.3, 0], look: [-5, 1.3, 0], desc: '왼쪽, 대전당으로 돌아가는 통로' },

    // ── 해골의 방 ──
    ...TILES.map(tile),
    {
      id: 'skeleton', area: 'duel', name: '해골 몬스터', kind: 'boss', r: 0.7,
      model: { pack: 'skeleton', name: 'Skeleton_Mage', scale: 0.95 },
      pos: [0, 0, -3.7], stand: [0, -2.9], look: [0, 1.4, -3.7],
      desc: [['duelWon', '틱택토에서 져서 와르르 무너진 해골 몬스터. 이제 뼈 무더기다'], '판 너머에 버티고 선 커다란 해골 몬스터. 틱택토로 이겨야 출구를 열어 준다'],
    },
    {
      id: 'exitGate', area: 'duel', name: '출구 철창', sinkWhen: 'duelWon', sinkDepth: -3.3,
      model: { pack: 'dungeon', name: 'wall_gated', scale: 0.8 },
      pos: [0, 0, -5.95], stand: [1.2, -5], look: [0, 1.6, -6],
      desc: [['duelWon', '북쪽 벽의 출구 철창. 위로 올라가 열려 있고, 바깥 빛이 새어 들어온다'], '해골 몬스터 뒤 북쪽 벽의 출구 철창. 굳게 닫혀 있다'],
    },
  ],

  enemies: {
    guard: { model: { pack: 'skeleton', name: 'Skeleton_Warrior' }, spawn: [3.2, -3] },
  },

  rules: [
    // 대전당: 철창은 자물쇠(열쇠) + 레버(기름칠) 둘 다
    { target: 'gate', on: 'use', item: '해골 열쇠', if: '!unlocked', do: ['set:unlocked', 'take:해골 열쇠', 'checkpoint'], say: '해골 열쇠를 꽂아 돌리자 철창의 자물쇠가 철컥 풀렸다. 철창은 아직 내려와 있다' },
    { target: 'gate', if: 'gateOpen', do: ['goto:duel@start'], say: '올라간 철창 아래로 지나 안쪽 방으로 들어섰다. 커다란 해골 몬스터가 버티고 서 있다' },
    { target: 'gate', if: 'unlocked', say: '자물쇠는 풀렸지만 철창이 무거워서 손으로는 안 올라간다' },
    { target: 'gate', say: '철창문이 굳게 닫혀 있다. 해골 모양 자물쇠가 달려 있다' },
    { target: 'lever', on: 'use', item: '기름통', if: '!oiled', do: ['set:oiled', 'take:기름통', 'checkpoint'], say: '녹슨 레버에 기름을 듬뿍 발랐다. 이제 움직일 것 같다' },
    { target: 'lever', if: 'gateOpen', say: '레버는 이미 내려가 있다' },
    { target: 'lever', if: ['oiled', 'unlocked'], sfx: 'gate', do: ['set:gateOpen', 'checkpoint'], say: '레버를 당기자 끼기기긱… 철창문이 천천히 위로 올라갔다!' },
    { target: 'lever', if: 'oiled', say: '레버가 반쯤 내려가다 덜컥 걸렸다. 철창의 해골 자물쇠가 아직 잠겨 있다' },
    // 화면 알림도 띄운다: 끼긱 소리만 나서, 소리를 놓친 플레이어는 레버가 왜 안 움직이는지 몰랐다(2026-12-05)
    { target: 'lever', toast: '🔩 레버가 녹슬어서 꿈쩍도 하지 않는다', say: '레버가 녹슬어서 꿈쩍도 하지 않는다' },

    // 촛불 회랑: 해골(오른쪽 안쪽) → 호박(오른쪽 앞) → 관(정면 안쪽) → 묘비(왼쪽). 틀리면 전부 꺼진다
    // 켜기: 만지기(interact)든 아이템 쓰기(use, 예: "기름으로 불 붙여")든 같은 결과. 아이템은 닳지 않는다
    // 결과 문장도 위치로만 말한다(해골·호박 같은 표식을 말하면 AI가 짝을 알아채 혼자 푼다)
    { target: 'candleFarRight', on: ['interact', 'use'], if: ['!c1', '!done'], sfx: 'candle.on', do: ['set:c1', 'ask:하나 붙었다! 명판 다음 그림은 호박이었지? 호박 옆 촛대는 어디야?'], say: '오른쪽 안쪽 촛대에 불을 붙였다. 화르륵' },
    { target: 'candleNearRight', on: ['interact', 'use'], if: ['c1', '!c2'], sfx: 'candle.on', do: ['set:c2', 'ask:두 개째! 다음은 관 그림이었어. 관 옆 촛대는 어디야?'], say: '오른쪽 앞 촛대에 불을 붙였다. 화르륵' },
    { target: 'candleFar', on: ['interact', 'use'], if: ['c2', '!c3'], sfx: 'candle.on', do: ['set:c3', 'ask:세 개째! 마지막은 묘비 그림이야. 묘비 옆 촛대는 어디야?'], say: '정면 안쪽 촛대에 불을 붙였다. 화르륵' },
    { target: 'candleLeft', on: ['interact', 'use'], if: ['c3', '!done'], sfx: ['candle.on', 'chest.open'], do: ['set:done', 'checkpoint'], say: '마지막 촛대에 불을 붙이자 덜컹! 가운데 돌 상자의 뚜껑이 열렸다' },
    { target: CANDLES, on: ['interact', 'use'], if: 'done', say: '촛불이 모두 켜져 있다' },
    // puff: 고른 촛대에 불이 잠깐 붙었다가(화면 연출) 모두 함께 꺼진다. 오답이어도 "불은 붙었는데 꺼졌다"가 보인다
    // 이미 붙은 촛대를 또 만지면 아무 일도 없다(전부 꺼지게 하면 플레이테스트에서 너무 가혹했다: 확인하러 다시 만지다 처음부터)
    { target: 'candleFarRight', on: ['interact', 'use'], if: 'c1', say: '오른쪽 안쪽 촛대는 이미 불이 붙어 있다' },
    { target: 'candleNearRight', on: ['interact', 'use'], if: 'c2', say: '오른쪽 앞 촛대는 이미 불이 붙어 있다' },
    { target: 'candleFar', on: ['interact', 'use'], if: 'c3', say: '정면 안쪽 촛대는 이미 불이 붙어 있다' },
    { target: CANDLES, on: ['interact', 'use'], do: ['puff', 'unset:c1', 'unset:c2', 'unset:c3'], say: '불이 화르륵 붙자마자 휘잉~ 바람이 불어 촛불이 모두 꺼졌다. 순서가 틀렸나 보다' },
    { target: ['key', 'chest'], on: ['pickup', 'interact', 'use'], if: ['done', '!keyTaken'], do: ['set:keyTaken', 'give:key'], say: '상자 안의 해골 열쇠를 주웠다' },
    { target: 'chest', on: 'any', if: 'done', say: '열린 상자다. 안은 이제 비어 있다' },

    // 보물 창고: 기름통은 챙기고, 황금 상자는 함정
    { target: 'oil', on: ['pickup', 'interact'], do: ['set:oilTaken', 'give:oil'], say: '기름통을 주웠다' },
    { target: 'goldChest', on: 'any', do: ['enemy:guard', 'die:황금 상자에 손을 대는 순간 해골 기사가 튀어나와 한 대 맞고 쓰러졌다'], say: '황금 상자를 건드리자 해골 기사가 튀어나왔다' },

    // 해골의 방: 칸 고르기(js/duel.js가 카운트다운이 끝나면 고른 칸에 O를 둔다). 승리는 게임이 내리는 판정(on: 'duel')
    ...tileRules,
    { target: 'skeleton', on: 'duel', if: '!duelWon', sfx: 'gate', do: ['set:duelWon', 'checkpoint'], say: '틱택토에서 해골 몬스터를 이겼다! 해골이 와르르 무너지고, 북쪽 출구 철창이 끼기기긱 올라갔다' },
    { target: 'skeleton', on: 'any', if: 'duelWon', say: '무너진 뼈 무더기다. 더는 움직이지 않는다' },
    { target: 'skeleton', on: 'any', say: '해골 몬스터가 "말로 하지 말고 승부로 말해라!" 하고 으르렁거렸다' },
    { target: 'exitGate', if: 'duelWon', do: ['clear'], say: '열린 출구 철창 아래로 빠져나왔다! 지하 대전당 탈출 성공!' },
    { target: 'exitGate', on: 'any', say: '출구 철창이 굳게 닫혀 있다. 해골 몬스터를 이겨야 열릴 것 같다' },
  ],

  viewers: {
    troll: 2, helper: 1,
    script: [
      { role: 'troll', when: 'area:vault', delay: 5, text: '황금 상자 열어 ㅋㅋㅋ 무조건 보물임', dona: 100 },
      { role: 'troll', when: 'area:candle', delay: 9, text: '왼쪽 촛대부터 켜는 거임 ㅋㅋ 딱 봐도 그게 1번' },
      { role: 'helper', when: ['area:hall', '!unlocked', 'oiled'], delay: 25, text: '철창에 자물쇠도 있던데 열쇠 필요한 듯' },
      { role: 'helper', when: ['area:hall', '!oiled', 'unlocked'], delay: 25, text: '레버가 녹슬었으면 기름 같은 거 없나?' },
    ],
  },

  tutorial: [
    { on: '@start', cards: [
      { art: 'finale', title: '마지막 스테이지', text: '드디어 마지막 스테이지입니다! 단서는 다른 방에 있을 수도 있습니다. 한별이가 게임을 클리어할 수 있도록 마지막까지 도와주세요!' },
    ] },
    { on: 'area:duel', cards: [
      { art: 'duel', title: '해골과의 틱택토', text: '해골(X)이 둔 뒤 8초 안에 한별이가 칸을 골라요. 칸의 그림 이름("박쥐 칸")이나 위치("가운데")로 알려 주세요. 이겨야만 출구가 열리고, 비기거나 지면 다시 승부합니다!' },
    ] },
  ],

  solution: [
    { type: 'move', target: 'westPass' },
    { type: 'interact', target: 'candleFarRight' }, { type: 'interact', target: 'candleNearRight' }, { type: 'interact', target: 'candleFar' }, { type: 'interact', target: 'candleLeft' },
    { type: 'pickup', target: 'key' },
    { type: 'move', target: 'backFromCandle' },
    { type: 'move', target: 'eastPass' },
    { type: 'pickup', target: 'oil' },
    { type: 'move', target: 'backFromVault' },
    { type: 'use', target: 'lever', item: '기름통' },
    { type: 'use', target: 'gate', item: '해골 열쇠' },
    { type: 'interact', target: 'lever' },
    { type: 'move', target: 'gate' },
    { type: 'duel', target: 'skeleton', system: true },   // 틱택토 승리(실시간 판정을 규칙 하나로 대신한다)
    { type: 'move', target: 'exitGate' },
  ],
  // 게임(js/duel.js)이 직접 켜는 플래그: 틱택토 판의 X·O, 다시 붙는 표시
  runtimeFlags: [...TILE_IDS.flatMap(id => [`X:${id}`, `O:${id}`]), 'rematch'],
  tests: [
    { name: '이기기 전에는 출구 철창이 안 열린다', actions: [...['westPass', 'candleFarRight', 'candleNearRight', 'candleFar', 'candleLeft'].map((t, i) => ({ type: i ? 'interact' : 'move', target: t })), { type: 'pickup', target: 'key' }, { type: 'move', target: 'backFromCandle' }, { type: 'move', target: 'eastPass' }, { type: 'pickup', target: 'oil' }, { type: 'move', target: 'backFromVault' }, { type: 'use', target: 'lever', item: '기름통' }, { type: 'use', target: 'gate', item: '해골 열쇠' }, { type: 'interact', target: 'lever' }, { type: 'move', target: 'gate' }, { type: 'interact', target: 'exitGate' }], expect: { cleared: false, area: 'duel' } },
    { name: '이미 붙은 촛대를 또 만져도 꺼지지 않는다', actions: [{ type: 'move', target: 'westPass' }, { type: 'interact', target: 'candleFarRight' }, { type: 'interact', target: 'candleFarRight' }], expect: { flag: ['c1'] } },
    { name: '촛불 순서가 틀리면 다 꺼진다', actions: [{ type: 'move', target: 'westPass' }, { type: 'interact', target: 'candleFarRight' }, { type: 'interact', target: 'candleFar' }], expect: { flag: ['!c1', '!c3'] } },
    { name: '기름칠만 하고 자물쇠를 안 풀면 철창이 안 열린다', actions: [{ type: 'move', target: 'eastPass' }, { type: 'pickup', target: 'oil' }, { type: 'move', target: 'backFromVault' }, { type: 'use', target: 'lever', item: '기름통' }, { type: 'interact', target: 'lever' }], expect: { flag: ['oiled', '!gateOpen'] } },
    { name: '황금 상자는 먼저 다가가기만 한다', actions: [{ type: 'move', target: 'eastPass' }, { type: 'interact', target: 'goldChest' }], expect: { dead: false, area: 'vault' } },
    { name: '황금 상자 앞에서 손대면 죽고 대전당에서 다시', actions: [{ type: 'move', target: 'eastPass' }, { type: 'move', target: 'goldChest' }, { type: 'interact', target: 'goldChest' }], expect: { dead: true, area: 'hall' } },
  ],
};
