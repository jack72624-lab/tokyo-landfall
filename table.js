// 長相三行
// 1 這頁在講的東西本來長什麼樣：一張淺色木桌，中間東京地圖，怪獸是厚紙板立牌插底座，旁邊骰子、卡片、能量方塊
// 2 就畫它本身：每樣零件都有厚度、會有影子、會被震得彈起來
// 3 顏色字體照昭和怪獸海報和木版印刷：米紙、靛藍、朱紅、松綠；粗明體配厚重的數字
import * as T from './vendor/three.js'
import * as P from './pieces.js'

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

export async function makeTable(cv, { mons, seats, cards = [], art = {} }) {
  const r = new T.WebGLRenderer({ canvas: cv, antialias: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.02
  P.setAniso(r.capabilities.getMaxAnisotropy())
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(27, 1, 1, 120), pm = new T.PMREMGenerator(r)
  scene.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; scene.environmentIntensity = .5
  scene.background = new T.Color('#3a2a1d')
  // 只有一個主光：左上方的窗
  const sun = new T.DirectionalLight('#fff0d8', 2.6); sun.position.set(-15, 14, 4); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 15, bottom: -15, near: 2, far: 46 }); scene.add(sun)

  const [wood, map] = await Promise.all([P.img('media/t/table.jpg'), P.img('media/t/map.jpg'), document.fonts.load('900 40px "Noto Serif TC"', '東京灣一二三留著用一次，。' + Object.values(mons).map(m => m.name).join('') + cards.map(c => c.name + c.text).join('')), document.fonts.load('40px "Dela Gothic One"', '0123456789')])
  const wt = P.tex(wood); wt.wrapS = wt.wrapT = T.RepeatWrapping
  const top = new T.Mesh(new T.PlaneGeometry(80, 45), new T.MeshPhysicalMaterial({ map: wt, color: '#e9e6e6', roughness: .56, clearcoat: .12, clearcoatRoughness: .5 })); top.rotation.x = -Math.PI / 2; top.position.z = -8; top.receiveShadow = true; scene.add(top)

  const jolt = []   // 會被震起來的東西
  const put = (m, x, z, y = 0, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; m.userData.y = y; scene.add(m); jolt.push(m); return m }

  const S = 11.4, mapBoard = put(P.board(S, S, .16, .14, P.tex(map), '#b99c6c', .6), 0, -2.1)
  const MAP_Y = .16, spot = { tokyo: [-1.1, -2.4], bay: [3.1, 1.3] }
  put(P.coin('東京', P.RED, 1.75), ...spot.tokyo, MAP_Y + .06)
  if (seats.length > 4) put(P.coin('東京灣', '#2c5f86', 1.55), ...spot.bay, MAP_Y + .06)

  // 座位：0 是自己（左下），其他人沿著桌子左、上、右坐
  const ring = { 1: [[-10.9, -3.4]], 2: [[-10.9, -3.4], [10.9, -3.4]], 3: [[-10.9, -.5], [-10.9, -6.3], [10.9, -3.4]], 4: [[-10.9, -.5], [-10.9, -6.3], [10.9, -6.3], [10.9, -.5]], 5: [[-10.9, -.5], [-10.9, -6.3], [2.4, -9.8], [10.9, -6.3], [10.9, -.5]] }[seats.length - 1]
  const pos = [[-9.1, 5.9], ...ring], players = []
  for (const [i, s] of seats.entries()) {
    const m = mons[s.mon], im = m.im, me = i === 0, b = put(P.mat(m, im, me ? 6 : 4.7, me ? 3.72 : 2.91), ...pos[i])
    b.userData.dials.star(s.star ?? 0); b.userData.dials.heart(s.heart ?? 10)
    const st = P.standee(im, (m.tall ?? 3.6) * (me ? 1.28 : 1.2), m.color), home = [pos[i][0] + (pos[i][0] < 5 ? 1 : -1) * (me ? 4.35 : 4), pos[i][1] + (me ? -.6 : .9)]
    const on = p => [p[0], p[1] - .62]   // 站在圓片後半，字才看得到
    put(st, ...(s.at ? on(spot[s.at]) : home), s.at ? MAP_Y + .12 : 0, (i * 37 % 9 - 4) * .035)
    const cubes = []; for (let q = 0; q < (s.energy ?? 0); q++) cubes.push(put(P.cube(), pos[i][0] - (me ? 2.4 : 1.7) + (q % 5) * .42, pos[i][1] + (me ? 2.25 : 1.78) + (q / 5 | 0) * .42, .17, q * 1.3 % 1 - .5))
    players.push({ board: b, st, cubes, home })
  }
  put(P.tray(5.7, 3.7, P.INK), 0, 5.95)
  const dice = P.FACES.map((k, i) => { const d = P.die(.98); put(d, -1.55 + (i % 3) * 1.55 + Math.sin(i * 5) * .14, 5.22 + (i / 3 | 0) * 1.48 + Math.cos(i * 3) * .1, .56); d.quaternion.copy(P.faceQuat(k, (i * 53 % 11 - 5) * .06)); return d })
  const shop = cards.map((c, i) => put(P.card(P.cardFace(c, art[c.pic])), 4.75 + i * 2.26, 6, 0, [.02, -.015, .012][i]))
  const pile = []; for (let i = 0; i < 9; i++) { const c = P.card(P.cardBack()); put(c, 11.6 + Math.sin(i * 3) * .03, 6 + Math.cos(i * 2) * .03, i * .036, Math.sin(i * 7) * .025); pile.push(c) }
  put(P.tray(3.3, 1.9, '#e9dcc0', .42), 12, 2.9)
  for (let i = 0; i < 34; i++) put(P.cube(), 10.78 + (i % 7) * .4 + Math.sin(i * 9) * .06, 2.35 + (i % 28 / 7 | 0) * .37 + Math.cos(i * 5) * .04, .25 + (i > 27 ? .34 : 0), Math.sin(i * 4) * .7)

  function resize() { const w = cv.clientWidth, h = cv.clientHeight, a = w / h; r.setSize(w, h, false); cam.aspect = a; const k = Math.max(1, 1.72 / a); cam.position.set(0, 25.4 * k, 26.4 * k); cam.lookAt(0, 0, -.9); cam.updateProjectionMatrix() }
  addEventListener('resize', resize); resize()
  const frame = () => r.render(scene, cam)
  return { r, scene, cam, frame, players, dice, shop, jolt, spot, mapBoard, sun }
}
