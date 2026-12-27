// 長相三行
// 1 這頁在講的東西本來長什麼樣：一張淺色木桌，中間東京地圖，怪獸是厚紙板立牌插底座，旁邊骰子、卡片、閃電能量
// 2 就畫它本身：每樣零件都有厚度、會有影子、會被震得彈起來
// 3 顏色字體照昭和怪獸海報和木版印刷：米紙、靛藍、朱紅、松綠；粗明體配厚重的數字
//
// 這支管三件事：每樣東西擺哪裡（橫的、直的各一套）、怎麼動、手指點到什麼。規則一律不管，照 ui.js 說的演
import * as T from './vendor/three.js'
import * as P from './pieces.js'

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0), ease = t => 1 - (1 - t) ** 3, inout = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t

export async function makeTable(cv, { MON, CARD, load = () => { } }) {
  const keys = Object.keys(CARD), COL = ['#c5402b', '#b9801a', '#2f7f7a', '#33477f', '#5f7a35', '#c7614a', '#75507f', '#3d7fa6']
  let n = 0; const one = async p => { const v = await p; load(++n / 13); return v }
  const text = '東京灣一二三一直有效用一次剩你電腦' + MON.map(m => m.name).join('') + keys.map(k => CARD[k].name + CARD[k].text).join('')
  const [wood, map, ims, sheets] = await Promise.all([one(P.img('media/t/table.webp')), one(P.img('media/t/map.webp')), Promise.all(MON.map((_, i) => one(P.img(`media/t/m${i}.webp`)))), Promise.all([0, 1, 2].map(i => one(P.img(`media/t/art${i}.webp`)))), one(document.fonts.load('900 40px "Table Serif"', text)), one(document.fonts.load('40px "Table Num"', '0123456789'))])

  const r = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.02
  P.setAniso(r.capabilities.getMaxAnisotropy())
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(27, 1, 1, 160), pm = new T.PMREMGenerator(r)
  scene.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; scene.environmentIntensity = .5; scene.background = new T.Color('#3a2a1d')
  // 只有一個主光：左邊的窗
  const small = Math.min(innerWidth, innerHeight) < 500, sun = new T.DirectionalLight('#fff0d8', 2.6); sun.position.set(-15, 17, 4); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03
  Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 2, far: 60 }); scene.add(sun)
  const wt = P.tex(wood); wt.wrapS = wt.wrapT = 1002 /* 鏡射重複，接縫才看不出來 */; wt.repeat.set(1.25, 1.6)
  const desk = new T.Mesh(new T.PlaneGeometry(100, 72), new T.MeshPhysicalMaterial({ map: wt, color: '#e9e6e6', roughness: .56, clearcoat: .12, clearcoatRoughness: .5 })); desk.rotation.x = -Math.PI / 2; desk.position.z = -6; desk.receiveShadow = true; scene.add(desk)
  const mapTex = P.share(P.tex(map)), faces = {}
  const faceTex = k => faces[k] ??= P.share(P.cardFace({ ...CARD[k], color: COL[keys.indexOf(k) % 8] }, crop(sheets[keys.indexOf(k) / 8 | 0], keys.indexOf(k) % 8)))
  const newCard = k => { const m = P.card(faceTex(k)); m.userData.card = k; return m }

  /* ================= 動 ================= */
  // 每個動作都是「幾毫秒、每一格怎麼擺」。分頁藏起來時瀏覽器不給畫格，改用計時器走完，房主切出去別人才不會卡住
  let speed = 1, dirty = 2, running = new Set(), tick = 0; const loops = new Set()
  function step() {
    tick = 0; const t = performance.now()
    for (const a of [...running]) { const k = clamp((t - a.t0) * a.sp / a.ms, 0, 1); a.f(k); if (k === 1) { running.delete(a); a.ok() } }
    loops.forEach(f => f(t)); if (running.size || loops.size) dirty = 2
    if (dirty > 0 && !document.hidden) { dirty--; r.render(scene, cam); api.onFrame?.() }
    if (running.size || loops.size || dirty > 0) wake()
  }
  function wake() { tick ||= document.hidden ? setTimeout(step, 60) : requestAnimationFrame(step) }
  document.addEventListener('visibilitychange', () => { if (tick) { cancelAnimationFrame(tick); clearTimeout(tick); tick = 0 } dirty = 2; wake() })
  const draw = () => { dirty = 2; wake() }
  const go = (ms, f) => new Promise(ok => { running.add({ t0: performance.now(), ms: Math.max(1, ms), sp: speed, f, ok }); wake() })
  const wait = ms => go(ms, () => { })
  const sound = (k, o) => Sound.play(k, o)

  // 搬一樣東西：位置、轉向、大小一起；arc 是中間拱多高
  // 同一樣東西又被叫去別處，前一個動作就作廢，不然兩個會搶著擺
  const grab = m => m.userData.mv = (m.userData.mv || 0) + 1
  function move(m, { p, q, s }, ms = 420, arc = 0, e = inout) {
    const id = grab(m), p0 = m.position.clone(), q0 = m.quaternion.clone(), s0 = m.scale.x
    return go(ms, k => { if (m.userData.mv !== id) return; const t = e(k); if (p) { m.position.lerpVectors(p0, p, t); m.position.y += arc * 4 * k * (1 - k) } if (q) m.quaternion.slerpQuaternions(q0, q, t); if (s) m.scale.setScalar(mix(s0, s, t)) })
  }
  const yaw = a => new T.Quaternion().setFromAxisAngle(UP, a)

  /* ================= 擺 ================= */
  let L, G, seat, spots, dice = [], shop = [null, null, null], pile, box, ring, glow, veil, up = null, mode = '', portrait = false, me = 0
  // 一套擺法：位置都是桌面座標，x 往右、z 往自己這邊
  function layout(n, tall) {
    const o = n - 1
    if (mode === 'home') {
      const base = { map: [0, tall ? -6.6 : -5.4, tall ? 9.8 : 11.4], tray: null, box: null, pile: null, shop: null, stand: tall ? [[-4.3, 2.2], [0, 2.2], [4.3, 2.2], [-4.3, 9.1], [0, 9.1], [4.3, 9.1]] : [[-11.2, 2.6], [-6.9, 4.3], [-2.4, 5.1], [2.4, 5.1], [6.9, 4.3], [11.2, 2.6]], tall: tall ? 1.05 : 1.42, pitch: tall ? 50 : 43 }
      return { ...base, fit: tall ? [[-6.4, -12], [6.4, -12], [-6.4, 10.2], [6.4, 10.2]] : [[-13, -9.8], [13, -9.8], [-13, 5.9], [13, 5.9]] }
    }
    if (tall) {
      const xs = { 1: [0], 2: [-3.2, 3.2], 3: [-4.4, 0, 4.4], 4: [-3.2, 3.2, -3.2, 3.2], 5: [-4.4, 0, 4.4, -3.2, 3.2] }[o], first = o > 3 ? o - (o === 5 ? 3 : 2) : 0
      const others = xs.map((x, i) => ({ mat: [x, o > 3 && i >= (o === 5 ? 3 : 2) ? -16.6 : -11, 4.1, 2.75], home: [x + 1, (o > 3 && i >= (o === 5 ? 3 : 2) ? -16.6 : -11) - 1.75], tall: .66, bolts: [x - 1.7, .4, 1.85], cards: [-1.5, -1.75, .3], from: [x * .5, -9] }))
      return { map: [0, -3.6, 10.6], seats: [{ mat: [-3.35, 4.1, 5.9, 3.5], home: [-5.2, .6], tall: .95, bolts: [-2.5, .46, 2.2], cards: [-.55, -2.45, .42, .2], from: [0, 16] }, ...others], tray: [-1.55, 9.1, 9, 4.7], die: 1.42, kept: 12.75, shop: [[.95, 4.1], [3.1, 4.1], [5.25, 4.1]], cardS: .95, pile: [5.1, 8.7], box: null, pitch: 53, fit: [[-6.5, first ? -20.4 : -14.8], [6.5, first ? -20.4 : -14.8], [-6.5, 13.6], [6.5, 13.6]] }
    }
    const ring = { 1: [[-10.7, -3.6]], 2: [[-10.7, -3.6], [10.7, -3.6]], 3: [[-10.7, -.7], [-10.7, -6.5], [10.7, -3.6]], 4: [[-10.7, -.7], [-10.7, -6.5], [10.7, -6.5], [10.7, -.7]], 5: [[-10.7, -.7], [-10.7, -6.5], [2.2, -10.5], [10.7, -6.5], [10.7, -.7]] }[o]
    return {
      map: [0, -2.7, 10.8], seats: [{ mat: [-9, 5.6, 6, 3.72], home: [-4.6, 5.1], tall: 1.12, bolts: [-2.5, .48, 2.3], cards: [-2.4, -2.4, .5], from: [-6, 13] }, ...ring.map(([x, z]) => { const d = x < 5 ? 1 : -1, top = x === 2.2; return { mat: [x, z, 4.7, 2.91], home: [x + d * (top ? -4 : 3.95), z + (top ? .3 : .75)], tall: 1.02, bolts: [-1.9, .44, 1.85], cards: [-1.9, -1.95, .36], from: [x * .8, z] } })],
      tray: [0, 5, 5.9, 3.7], die: .98, kept: 7.75, shop: [[4.75, 5.4], [7.01, 5.4], [9.27, 5.4]], cardS: 1, pile: [11.7, 5.4], box: [11.9, 2.35], pitch: 43, fit: [[-12.7, o === 5 ? -12.4 : -8.5], [12.7, o === 5 ? -12.4 : -8.5], [-12.7, 8.3], [12.7, 8.3]]
    }
  }

  const put = (m, x, z, y = 0, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; G.add(m); return m }
  const MAP_Y = .16, TILT = i => (i * 37 % 9 - 4) * .035
  // 能量排在自己板子下面；超過 10 個就不再加，看板子上的數字
  function boltAt(i, k) { const s = L.seats[pos(i)], [x, z] = s.mat, [a, b, d] = s.bolts; return V(x + (portrait && pos(i) ? 0 : 0) + (portrait && pos(i) ? -1.7 : a) + k * b, .02, z + d - (portrait && pos(i) ? 0 : 0)) }
  const pos = i => me < 0 ? i : (i - me + seat.length) % seat.length
  const cardRest = (i, k, all) => { const s = L.seats[pos(i)], [x, z, w] = s.mat, [a, b, c, y = .02] = s.cards, gap = Math.min(2.1 * c + .08, (w * .62) / Math.max(1, all - 1)); return { p: V(x + a + (portrait ? 0 : 0) + k * gap, y + k * .012, z + b), q: yaw(0), s: c } }

  // 卡片在桌上該躺哪：舉起來之後照這個放回去（不能記舉起來那一刻的位置，那時可能還在半空中）
  const rest = (c, r) => { c.userData.rest = r; return r }, lie = c => { const r = c.userData.rest; grab(c); c.position.copy(r.p); c.quaternion.copy(r.q); c.scale.setScalar(r.s) }
  // 收走就把顯示卡記憶體還回去；大家共用的（卡面、骰子、能量）留著
  const free = o => o.traverse(m => { if (!m.isMesh) return; if (!m.geometry.userData.shared) m.geometry.dispose(); for (const a of [m.material].flat()) if (!a.userData.shared) { if (a.map && !a.map.userData.shared) a.map.dispose(); a.dispose() } })
  const toss = m => { m.removeFromParent(); free(m) }

  /* 把整張桌子重新擺一次。players：[{mon, name, …狀態}]；mode 'home' 是還在挑怪獸 */
  function build(o) {
    const old = G; if (old) closeUp(true)
    running.forEach(a => { a.f(1); a.ok() }); running.clear(); if (old) toss(old); loops.clear(); up = null; glow = null
    G = new T.Group(); scene.add(G); mode = o.mode; me = o.me ?? 0; portrait = cv.clientWidth / cv.clientHeight < .95; api.portrait = portrait
    const st = o.state, n = o.mode === 'home' ? 6 : st.P.length; seat = []; L = layout(n, portrait)
    const [mx, mz, ms] = L.map; put(P.board(ms, ms, .16, .14, mapTex, '#b99c6c', .6), mx, mz).userData.hot = 'map'
    const f = ms / 11.4; spots = { tokyo: [mx - 1.1 * f, mz - .3 * f], bay: [mx + 3.1 * f, mz + 3.4 * f] }
    api.coins = { tokyo: put(P.coin('東京', P.RED, 1.75 * f), ...spots.tokyo, MAP_Y + .06) }; api.coins.tokyo.userData.hot = 'map'
    if (n > 4 && o.mode !== 'home') { api.coins.bay = put(P.coin('東京灣', '#2c5f86', 1.55 * f), ...spots.bay, MAP_Y + .06); api.coins.bay.userData.hot = 'map' }
    veil = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshBasicMaterial({ color: '#1a120b', transparent: true, opacity: 0, depthWrite: false })); veil.visible = false; veil.renderOrder = 5; G.add(veil)
    if (o.mode === 'home') {
      MON.forEach((m, i) => { const s = P.standee(ims[i], m.tall * L.tall, m.color), h = L.stand[i]; put(s, ...h, 0, TILT(i)); hot(s, 'mon', i); seat.push({ st: s, home: V(h[0], 0, h[1]), hs: 1, at: 'home' }) })
      sayTall = m => m.tall * L.tall
    } else {
      ring = new T.Mesh(new T.BoxGeometry(1, .05, 1), new T.MeshStandardMaterial({ color: P.RED, roughness: .6, emissive: P.RED, emissiveIntensity: .25 })); ring.receiveShadow = true; ring.visible = false; G.add(ring)
      st.P.forEach((p, i) => seat.push({ i })); st.P.forEach((p, i) => {
        const s = L.seats[pos(i)], m = MON[p.mon], b = put(P.mat({ ...m, name: p.name || m.name }, ims[p.mon], s.mat[2], s.mat[3]), s.mat[0], s.mat[1]); hot(b, 'seat', i)
        const st2 = P.standee(ims[p.mon], m.tall * 1.05, m.color); put(st2, ...s.home, 0, TILT(i)); st2.scale.setScalar(s.tall); hot(st2, 'seat', i)
        Object.assign(seat[i], { board: b, st: st2, d: b.userData.dials, home: V(s.home[0], 0, s.home[1]), hs: s.tall, at: 'home', bolts: [], cards: [] })
      })
      const [tx, tz, tw, td] = L.tray; const tr = put(P.tray(tw, td, P.INK), tx, tz); hot(tr, 'tray', 0)
      dice = []; api.nDice = 0
      const [px, pz] = L.pile; pile = []; for (let i = 0; i < 9; i++) { const c = P.card(P.cardBack()); put(c, px + Math.sin(i * 3) * .03, pz + Math.cos(i * 2) * .03, i * .036, Math.sin(i * 7) * .025); c.scale.set(L.cardS, 1, L.cardS); pile.push(c) }
      if (L.box) { box = V(L.box[0], .4, L.box[1]); put(P.tray(3.3, 1.9, '#e9dcc0', .42), ...L.box); for (let i = 0; i < 30; i++) put(P.token('bolt', .72), L.box[0] - 1.15 + (i % 6) * .46 + Math.sin(i * 9) * .1, L.box[1] - .5 + (i % 18 / 6 | 0) * .5 + Math.cos(i * 5) * .07, .1 + (i / 18 | 0) * .16, i * 2.4) }
      else box = V(L.pile[0], .6, L.pile[1] - 2.4)
      shop = [null, null, null]
    }
    fitCam(); if (o.mode !== 'home') sync(st); draw()
  }
  const hot = (m, k, i) => { m.userData.hot = k; m.userData.i = i }
  let sayTall = null

  // 直接擺成這個狀態的樣子（剛開局、重新整理、轉方向）；演完一段也會叫它對一次帳
  function sync(s, soft) {   // soft：只對數字、卡片、骰子，怪獸站哪裡先不動
    s.P.forEach((p, i) => {
      const t = seat[i], at = p.dead ? 'home' : s.tokyo === i ? 'tokyo' : s.bay === i ? 'bay' : 'home'
      t.d.star(p.score); t.d.heart(p.hp); t.d.volt(p.volt); bolts(i, p.volt)
      if (!soft && t.at !== at) { t.at = at; t.st.position.copy(standAt(i, at)); t.st.scale.setScalar(at === 'home' ? t.hs : onMap()) }
      if (!soft && p.dead !== !!t.dead) { t.dead = p.dead; fade(t, p.dead ? 1 : 0); if (p.dead) lay(t, 1) }
      if (t.cards.map(c => c.userData.card).join() !== p.cards.join()) { t.cards.forEach(toss); t.cards = p.cards.map(k => { const c = newCard(k); hot(c, 'seat', i); G.add(c); return c }); tidy(i) }
    })
    if (!soft && api.coins.bay) api.coins.bay.visible = s.P.filter(p => !p.dead).length > 4
    s.shop.forEach((k, j) => { if ((shop[j]?.userData.card ?? null) !== k) { if (shop[j]) toss(shop[j]); shop[j] = k ? setShop(newCard(k), j) : null } })
    if (s.dice) { needDice(s.dice.length || 6); s.dice.forEach((d, k) => { if (d.face) dice[k].face = d.face; dice[k].keep = !!d.keep; restDie(k) }) }
    if (!soft) turnRing(s.turn, 0); draw()
  }
  const onMap = () => portrait ? .84 : 1.02
  const standAt = (i, at) => { const c = at !== 'home' && spots[at]; return c ? V(c[0], MAP_Y + .12, c[1] - .55) : seat[i].home.clone() }
  function setShop(c, j) { const [x, z] = L.shop[j]; put(c, x, z, 0, [.02, -.015, .012][j]); c.scale.setScalar(L.cardS); rest(c, { p: c.position.clone(), q: c.quaternion.clone(), s: L.cardS }); hot(c, 'shop', j); return c }
  function tidy(i, ms = 0) { const t = seat[i]; t.cards.forEach((c, k) => { const q = rest(c, cardRest(i, k, t.cards.length)); if (up?.cards.includes(c)) return; if (ms) move(c, q, ms); else lie(c) }) }
  function bolts(i, v) { const t = seat[i], n = Math.min(v, 10); while (t.bolts.length > n) G.remove(t.bolts.pop()); while (t.bolts.length < n) { const k = t.bolts.length, m = P.token('bolt', portrait && pos(i) ? .5 : .62); m.position.copy(boltAt(i, k)); m.rotation.y = Math.sin(k * 7) * .3; G.add(m); t.bolts.push(m) } }
  function fade(t, v) { t.st.userData.card.material.forEach(m => m.color.setScalar(1).lerp(new T.Color('#77706a'), v)); t.board.material.forEach((m, j) => { if (!j) m.color.setScalar(1).lerp(new T.Color('#8b857c'), v) }) }
  function lay(t, k) { const c = t.st.userData.card; c.rotation.x = -k * 1.48; c.position.y = .06 + k * .12 }   // 倒下：往後躺平
  function turnRing(i, ms = 420) { const s = L.seats[pos(i)]; if (!s) return; const [x, z, w, d] = s.mat, to = V(x, .012, z); if (!ring.visible || !ms) { ring.visible = true; ring.position.copy(to); ring.scale.set(w + .36, 1, d + .36); return } const p = ring.position.clone(), a = ring.scale.clone(), b = V(w + .36, 1, d + .36); return go(ms, k => { const t = inout(k); ring.position.lerpVectors(p, to, t); ring.scale.lerpVectors(a, b, t) }) }

  /* ================= 鏡頭 ================= */
  // 找一個剛好裝得下的距離：上面留給按鈕列、下面留給動作鈕
  let shot = null, room = { top: 60, bottom: 84 }
  function fitCam() {
    const w = cv.clientWidth, h = cv.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.clearViewOffset(); cam.updateProjectionMatrix()
    const a = L.pitch * Math.PI / 180, dir = V(0, Math.sin(a), Math.cos(a)), t = V(0, 0, 0), pts = L.fit.flatMap(([x, z]) => [V(x, 0, z), ...(z < 0 ? [V(x * .8, 2, z)] : [])]); let d = 40
    const lo = -1 + 2 * room.bottom / h, hi = 1 - 2 * room.top / h
    for (let i = 0; i < 40; i++) {
      cam.position.copy(t).addScaledVector(dir, d); cam.lookAt(t); cam.updateMatrixWorld(); const q = pts.map(p => p.clone().project(cam)), xs = q.map(p => p.x), ys = q.map(p => p.y), y0 = Math.min(...ys), y1 = Math.max(...ys)
      d *= mix(1, Math.max((Math.max(...xs) - Math.min(...xs)) / 1.96, (y1 - y0) / (hi - lo)), .7); t.z -= ((y0 + y1) / 2 - (lo + hi) / 2) * d * .22; t.x += (Math.max(...xs) + Math.min(...xs)) / 2 * d * .2 * cam.aspect
    }
    shot = { t: t.clone(), d, dir }; aim = { t: t.clone(), d }; place()
  }
  let aim = { t: V(0, 0, 0), d: 40 }, shake = 0
  const place = () => { cam.position.copy(aim.t).addScaledVector(shot.dir, aim.d); cam.lookAt(aim.t); if (shake) cam.position.y += shake; cam.updateMatrixWorld() }
  // 靠近看某個地方；'all' 回到整張桌子
  function look(k, ms = 700) {
    const to = k === 'map' ? { t: shot.t.clone().lerp(V(L.map[0], 0, L.map[1]), .45), d: shot.d * .8 } : { t: shot.t.clone(), d: shot.d }
    if (calm || !ms) { aim = to; place(); draw(); return Promise.resolve() } const a = { t: aim.t.clone(), d: aim.d }; if (a.d === to.d && a.t.equals(to.t)) return Promise.resolve()
    return go(ms, x => { const e = inout(x); aim = { t: a.t.clone().lerp(to.t, e), d: mix(a.d, to.d, e) }; place() })
  }
  const screen = v => { const p = v.clone().project(cam); return { x: (p.x + 1) / 2 * cv.clientWidth, y: (1 - p.y) / 2 * cv.clientHeight } }

  /* ================= 震 ================= */
  // 咚：離落點越近越早彈、彈越高；每樣東西自己彈一下再小彈一下
  let still = Promise.resolve()
  function jolt(c, power = 1, skip) {
    if (calm) return Promise.resolve(); const list = []
    G.children.forEach((m, i) => { if (m === ring || m === veil || m === skip || m.userData.up || m.userData.hot === 'map' || !m.visible) return; const far = Math.hypot(m.position.x - c.x, m.position.z - c.z), light = m.userData.hot === 'seat' && m.userData.d === undefined ? .7 : 1; list.push({ m, y: m.position.y, q: m.quaternion.clone(), wait: far * 13, a: power * light * (.2 + (i * 53 % 17) / 40) * clamp(1.25 - far / 26, .35, 1.2), tilt: m.userData.tall ? .09 * power : .05 * power, ax: V(Math.sin(i * 5), 0, Math.cos(i * 3)).normalize() }) })
    const end = 620 + 260
    return still = go(end, k => { const ms = k * end; shake = k < 1 ? Math.sin(ms / 17) * .16 * power * Math.max(0, 1 - ms / 260) : 0; place()
      for (const o of list) { if (o.m.userData.up) continue; const t = ms - o.wait; let y = 0; if (t > 0 && t < 300) y = 4 * (t / 300) * (1 - t / 300); else if (t >= 300 && t < 470) y = .22 * 4 * ((t - 300) / 170) * (1 - (t - 300) / 170); o.m.position.y = o.y + o.a * y; o.m.quaternion.copy(o.q); if (y && k < 1) o.m.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(o.ax, Math.sin(t / 48) * o.tilt * y)) } })
  }

  /* ================= 怪獸 ================= */
  // 跳：先蹲一下、拱過去、落地壓扁一點
  async function jump(i, at, { high = 3.4, ms = 620, size } = {}) {
    await still; const t = seat[i], c = t.st, to = mode === 'home' ? (at === 'home' ? t.home.clone() : standAt(i, at)) : standAt(i, at), s0 = c.scale.x, s1 = size ?? (at === 'home' ? t.hs : mode === 'home' ? 1.12 : onMap()), p0 = c.position.clone(); t.at = at
    if (calm) { c.position.copy(to); c.scale.setScalar(s1); draw(); return to }
    await go(150, k => { const q = Math.sin(k * Math.PI / 2) * .14; c.scale.set(s0 * (1 + q * .5), s0 * (1 - q), s0) }); sound('whoosh', { gain: .5 })
    const lean = clamp((to.x - p0.x) * -.03, -.3, .3)
    await go(ms, k => { const e = k * k * (3 - 2 * k), s = mix(s0, s1, e); c.position.lerpVectors(p0, to, e); c.position.y = mix(p0.y, to.y, e) + high * 4 * k * (1 - k) * (k > .5 ? 1 : 1); c.scale.set(s, s * (1 + .08 * Math.sin(k * Math.PI)), s); c.rotation.z = Math.sin(k * Math.PI) * lean })
    c.rotation.z = 0; go(190, k => { const q = Math.sin(k * Math.PI) * .13; c.scale.set(s1 * (1 + q * .5), s1 * (1 - q), s1) }); return to
  }
  async function land(i, at) { const to = await jump(i, at, { high: 5.2, ms: 640 }); sound('boom', { gain: 1.1 }); navigator.vibrate?.(35); await jolt(to, 1.15) }
  // 打：衝過去撞一下，被撞的往後仰再彈回來
  async function smack(i, list, onHit) {
    await still
    const a = seat[i].st, p0 = a.position.clone(), c = list.reduce((s, q) => s.add(seat[q].st.position), V(0, 0, 0)).divideScalar(list.length), one = list.length === 1
    const hitAt = one ? c.clone().lerp(p0, Math.min(.5, 1.7 / Math.max(1, c.distanceTo(p0)))) : p0.clone()
    if (!calm) { await go(170, k => { a.position.copy(p0).lerp(hitAt, -.08 * ease(k)); a.rotation.z = (hitAt.x > p0.x ? 1 : -1) * .16 * ease(k) }); const b = a.position.clone(), z = a.rotation.z; sound('whoosh', { gain: .5 }); await go(one ? 210 : 260, k => { a.position.lerpVectors(b, hitAt, k * k); a.position.y = mix(b.y, hitAt.y, k) + (one ? .9 : 2.6) * 4 * k * (1 - k); a.rotation.z = mix(z, -z * 1.6, k) }) }
    sound('hit', { gain: 1 }); sound('claw'); navigator.vibrate?.(25); jolt(hitAt, one ? .45 : .8, a); onHit?.()
    list.forEach((q, n) => { const m = seat[q].st.userData.card, r0 = m.rotation.x; if (!calm) go(560, k => { m.rotation.x = r0 - Math.sin(k * Math.PI * 3) * .42 * (1 - k); m.rotation.z = Math.sin(k * Math.PI * 4 + n) * .16 * (1 - k) }) })
    if (!calm) { await wait(120); const b = a.position.clone(), z = a.rotation.z; await go(300, k => { a.position.lerpVectors(b, p0, inout(k)); a.position.y += Math.sin(k * Math.PI) * .5; a.rotation.z = z * (1 - k) }) } a.position.copy(p0); a.rotation.z = 0; await wait(150)
  }
  async function wobble(i) { const m = seat[i].st.userData.card; if (calm) return; await go(420, k => { m.rotation.z = Math.sin(k * Math.PI * 4) * .14 * (1 - k) }) }
  async function fall(i) { await still; const t = seat[i]; if (t.at !== 'home') await jump(i, 'home', { high: 2.4 }); await go(420, k => lay(t, k * k)); sound('fall', { gain: 1 }); t.dead = true; fade(t, 1); await jolt(t.home, .35) }

  /* ================= 小零件飛來飛去 ================= */
  async function fly(kind, n, from, to, end) {
    n = Math.min(n, 9); await Promise.all([...Array(n)].map(async (_, k) => {
      const m = P.token(kind, kind === 'bolt' ? .72 : 1), a = from(k), b = to(k); m.position.copy(a); m.visible = false; m.rotation.y = k; G.add(m); await wait(k * 70); m.visible = true
      const r0 = m.rotation.y; await go(460, t => { const e = inout(t); m.position.lerpVectors(a, b, e); m.position.y += 2.6 * 4 * t * (1 - t); m.rotation.set(t * 6.28, r0 * (1 - t), 0) }); G.remove(m); if (kind === 'bolt') sound('chip', { gain: .45 }); sound(kind === 'star' ? 'note' : 'pluck', { gain: .7, step: k }); end?.(k)
    }))
  }
  const dialPos = (i, k) => seat[i].d[k].mesh.getWorldPosition(V(0, 0, 0)).add(V(0, .3, 0))
  function pulse(i, k) { const m = seat[i].d[k].mesh; if (!calm) go(320, t => { m.scale.setScalar(1 + Math.sin(t * Math.PI) * .3); m.position.y = .108 + Math.sin(t * Math.PI) * .1 }) }
  function dial(i, k, v) { if (seat[i].d[k].v === v) return; seat[i].d[k](v); pulse(i, k); draw() }

  /* ================= 骰子 ================= */
  const slot = (k, n) => { const [x, z, w, d] = L.tray, s = L.die, a = n > 6 ? 4 : 3, row = k < a ? 0 : 1, c = row ? n - a : a, col = row ? k - a : k, gx = Math.min(s * 1.62, (w - .5 - s) / Math.max(1, a - 1)); return V(x + (col - (c - 1) / 2) * gx + Math.sin(k * 5) * s * .1, .07 + s / 2, z + (row ? 1 : -1) * d * .26 + Math.cos(k * 3) * s * .07) }
  const keptAt = (j, n) => V(L.tray[0] * .4 + (j - (n - 1) / 2) * L.die * 1.14, L.die / 2 + .005, L.kept)
  const flatQ = k => P.faceQuat(dice[k].face, dice[k].keep ? 0 : (k * 53 % 11 - 5) * .06)
  const dieHome = k => { const kept = dice.map((d, j) => d.keep ? j : -1).filter(j => j >= 0); return dice[k].keep ? keptAt(kept.indexOf(k), kept.length) : slot(k, dice.length) }
  function needDice(n) { while (dice.length > n) toss(dice.pop().m); while (dice.length < n) { const k = dice.length, m = P.die(L.die); hot(m, 'die', k); G.add(m); dice.push({ m, face: Game.FACES[k % 6], keep: false }); restDie(k) } }
  function restDie(k) { const d = dice[k]; d.m.material = P.dieSkin(d.face); d.m.position.copy(dieHome(k)); d.m.quaternion.copy(flatQ(k)) }
  // 留著的排到盤子前面，其他的回盤子裡
  async function keepDice(flags, ms = 240) { await still; hover(-1); let any = false; flags.forEach((v, k) => { if (dice[k] && dice[k].keep !== v) { dice[k].keep = v; any = true } }); if (any) sound('tick', { gain: .5 }); await Promise.all(dice.map((d, k) => { const p = dieHome(k); return p.distanceTo(d.m.position) > .02 ? move(d.m, { p, q: flatQ(k) }, ms, L.die * .5) : null })) }
  // 丟：先抓起來搖，再從那個人的方向丟進盤子，在盤裡彈幾下、滾到停
  async function roll(i, list, res, quick) {
    const s = L.seats[pos(i)].from, hand = V(mix(L.tray[0], s[0], .62), 3.6, mix(L.tray[1], s[1], .62)), D = L.die
    await still; list.forEach(k => { dice[k].face = res[k]; dice[k].keep = false; dice[k].m.material = P.dieSkin() })
    if (calm) { list.forEach(restDie); sound('throw'); draw(); return }
    await Promise.all(list.map((k, j) => move(dice[k].m, { p: hand.clone().add(V((j % 3 - 1) * D * .8, (j / 3 | 0) * D * .8, 0)), q: new T.Quaternion().setFromEuler(new T.Euler(k, k * 2, k * 3)) }, quick ? 220 : 300, .6)))
    if (!quick) { sound('shake', { gain: .8 }); const p = list.map(k => dice[k].m.position.clone()); await go(420, t => list.forEach((k, j) => { dice[k].m.position.copy(p[j]).add(V(Math.sin(t * 31 + j) * .28, Math.cos(t * 37 + j * 2) * .34, 0)); dice[k].m.rotation.x += .2 })) }
    sound('throw', { gain: 1 })
    await Promise.all(list.map(async (k, j) => {
      const m = dice[k].m, a = m.position.clone(), b = dieHome(k), q = flatQ(k), dir = V(b.x - a.x, 0, b.z - a.z), len = dir.length(), axis = V(dir.z, 0, -dir.x).normalize(), turn = 7 + (k * 7 % 5) + len * .25, T1 = [0, .3, .56, .76, .9, 1], H = [0, 1.5, .7, .26, .08], drop = a.y - b.y
      const spin = (k * 29 % 7 - 3) * .5; let hits = 0
      await wait(j * 45)
      await go((quick ? 820 : 1050) + j * 40, t => {
        const e = 1 - (1 - t) ** 2.1, left = (1 - e) * turn; m.position.lerpVectors(a, b, e)
        let h = 0; for (let n = 0; n < 5; n++) if (t >= T1[n] && t <= T1[n + 1]) { const u = (t - T1[n]) / (T1[n + 1] - T1[n]); h = n ? H[n] * D * 4 * u * (1 - u) : drop * (1 - u * u); if (n > hits) { hits = n; if (n < 4) sound('die', { gain: [0, .8, .45, .22][n] }) } }
        const c = Math.abs(Math.cos(left)) + Math.abs(Math.sin(left)) - 1; m.position.y = b.y + h + c * D * .42 * Math.min(1, left * 2)
        m.quaternion.copy(q).premultiply(yaw(spin * (1 - e))).premultiply(new T.Quaternion().setFromAxisAngle(axis, -left))
      }); m.position.copy(b); m.quaternion.copy(q); m.material = P.dieSkin(res[k])
    }))
  }
  let over = -1
  function hover(k) { if (k === over) return; const was = dice[over], now = dice[k]; if (was) was.m.position.y = dieHome(over).y; if (now) now.m.position.y = dieHome(k).y + L.die * .16; over = now ? k : -1; draw() }
  // 算分的骰子跳一下
  const hop = list => calm ? null : Promise.all(list.map((k, j) => { const m = dice[k].m, y = m.position.y; return go(360 + j * 50, t => { const u = clamp((t * (360 + j * 50) - j * 50) / 360, 0, 1); m.position.y = y + L.die * 1.1 * 4 * u * (1 - u) }) }))
  const dieAt = k => dice[k].m.position.clone().add(V(0, L.die * .8, 0))

  /* ================= 卡片舉到眼前 ================= */
  // cards：桌上的卡片們。排成最大、又放得下的格子，每張正對鏡頭；gap 是卡片下面要留給按鈕的高度
  function grid(n, gap) {
    const W = cv.clientWidth, H = cv.clientHeight, pad = 14, aw = W - 28, top = room.top + 6, ah = H - top - (room.bottom + 14); let best = { h: 0 }
    for (let c = 1; c <= n; c++) { const R = Math.ceil(n / c), h = Math.min((ah - R * gap - (R - 1) * pad) / R, (aw - (c - 1) * pad) / c * 1.424, 560); if (h > best.h) best = { h, c, R } }
    const { h, c, R } = best, w = h / 1.424, all = R * (h + gap) + (R - 1) * pad, y0 = top + (ah - all) / 2
    return [...Array(n)].map((_, i) => { const row = i / c | 0, inRow = Math.min(c, n - row * c), col = i % c; return { x: W / 2 + (col - (inRow - 1) / 2) * (w + pad), y: y0 + row * (h + gap + pad) + h / 2, w, h } })
  }
  function raise(cards, gap = 0, ms = 460) {
    closeUp(true); const D = 11, H = cv.clientHeight, u = 2 * D * Math.tan(cam.fov * Math.PI / 360) / H, g = grid(cards.length, gap), q = cam.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2))
    const mine = up = { cards, g }
    veil.visible = true; veil.quaternion.copy(cam.quaternion); veil.position.copy(cam.position).add(V(0, 0, -(D + 1.4)).applyQuaternion(cam.quaternion)); const o0 = veil.material.opacity; go(ms * .7, t => { veil.material.opacity = mix(o0, .58, t) })
    sound('fan', { gain: .5 })
    return Promise.all(cards.map((c, i) => { c.userData.up = true; c.castShadow = c.receiveShadow = false; const p = V((g[i].x - cv.clientWidth / 2) * u, (H / 2 - g[i].y) * u, -D).applyQuaternion(cam.quaternion).add(cam.position); return wait(i * 50).then(() => up === mine && move(c, { p, q, s: g[i].h * u / 2.99 }, calm ? 1 : ms, 0, ease)) }))
  }
  function closeUp(now, skip) {
    if (!up) return Promise.resolve(); const { cards } = up; up = null; const v0 = veil.material.opacity, vl = veil; go(now || calm ? 1 : 260, t => { vl.material.opacity = v0 * (1 - t); if (t === 1 && !up) vl.visible = false })
    return Promise.all(cards.map(async c => { if (c === skip) return; if (now || calm) lie(c); else await move(c, c.userData.rest, 340); if (up?.cards.includes(c)) return; c.userData.up = false; c.castShadow = c.receiveShadow = true })).then(draw)
  }
  // 從牌堆翻一張到第 j 格
  async function deal(j, k, late = 0) {
    if (!k) { shop[j] = null; return } const c = setShop(newCard(k), j), p = c.position.clone(), q = c.quaternion.clone(); shop[j] = c; if (calm) return draw(); c.visible = false; await wait(late); c.visible = true; if (c.userData.up) return; const id = grab(c)
    c.position.set(L.pile[0], .5, L.pile[1]); const a = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI); c.quaternion.copy(a); sound('slide', { gain: .6 })
    await go(520, t => { if (c.userData.mv !== id) return; const e = inout(t); c.position.lerpVectors(V(L.pile[0], .5, L.pile[1]), p, e); c.position.y += 1.7 * 4 * t * (1 - t); c.quaternion.copy(q).multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI * (1 - e))) }); sound('place', { gain: .5 })
  }
  // 買：付能量、卡片到自己面前（用一次的先舉起來給大家看，再收走）
  async function buy(i, k, j, keep, next, pay) {
    await still; const c = shop[j]; if (!c) return; shop[j] = null; const wasUp = c.userData.up; if (!wasUp) c.userData.up = true
    await Promise.all([wasUp ? closeUp(false, c) : null, pay ? fly('bolt', pay, () => dialPos(i, 'volt'), n => box.clone().add(V(n % 3 * .3 - .3, .2, 0))) : null]); c.castShadow = false
    if (!wasUp) { const D = 12, q = cam.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)), W = cv.clientWidth, H = cv.clientHeight, u = 2 * D * Math.tan(cam.fov * Math.PI / 360) / H, h = Math.min(H * .5, W * .62 * 1.424, 420); sound('fan', { gain: .5 }); await move(c, { p: V(0, 0, -D).applyQuaternion(cam.quaternion).add(cam.position), q, s: h * u / 2.99 }, calm ? 1 : 420, 0, ease); await wait(1500) } else await wait(200)
    if (keep) { const t = seat[i]; hot(c, 'seat', i); t.cards.push(c); const at = rest(c, cardRest(i, t.cards.length - 1, t.cards.length)); await move(c, at, 480, .6); tidy(i, 200); sound('place', { gain: .8 }) }
    else { await move(c, { p: V(L.pile[0] + (portrait ? 5 : 6), .4, L.pile[1] - 1), q: yaw(1), s: L.cardS }, 420, 1); toss(c) }
    c.userData.up = false; c.castShadow = c.receiveShadow = true; await deal(j, next)
  }
  async function sweep(list) { await still; await closeUp(); sound('fan', { gain: .7 }); await Promise.all(shop.map(async (c, j) => { if (!c) return; await wait(j * 60); await move(c, { p: V(L.pile[0] + 7, .4, L.pile[1] - 1), q: yaw(1) }, 380, .8); toss(c) })); shop = [null, null, null]; await Promise.all(list.map((k, j) => deal(j, k, j * 160))) }

  // 東京在發亮：可以跳進去
  function light(spot) { if (glow) { loops.delete(glow.f); toss(glow.m); glow = null } if (!spot) return draw(); const [x, z] = spots[spot], R = (spot === 'bay' ? 1.55 : 1.75) * L.map[2] / 11.4, m = new T.Mesh(new T.TorusGeometry(R + .2, .09, 10, 72), new T.MeshBasicMaterial({ color: '#ffd36b', transparent: true })); m.rotation.x = Math.PI / 2; m.position.set(x, MAP_Y + .2, z); G.add(m); const f = t => { const k = calm ? 0 : t / 900 % 1; m.scale.setScalar(1 + k * .3); m.material.opacity = 1 - k * .85 }; loops.add(f); glow = { m, f }; wake() }

  /* ================= 手指點到什麼 ================= */
  const ray = new T.Raycaster()
  function pick(x, y) {
    ray.setFromCamera(new T.Vector2(x / cv.clientWidth * 2 - 1, 1 - y / cv.clientHeight * 2), cam)
    if (up) { const h = ray.intersectObjects(up.cards, true)[0]; if (!h) return { k: 'away' }; let m = h.object; while (!up.cards.includes(m)) m = m.parent; return { k: 'up', i: up.cards.indexOf(m) } }
    // 骰子小，手指附近最近的那顆就算
    let near = null; dice.forEach((d, i) => { if (mode === 'home') return; const p = screen(d.m.position), q = screen(d.m.position.clone().add(V(L.die / 2, 0, 0))), e = Math.hypot(p.x - x, p.y - y), R = Math.max(26, (q.x - p.x) * 1.25); if (e < R && (!near || e < near.e)) near = { k: 'die', i, e } }); if (near) return near
    for (const h of ray.intersectObjects(G.children, true)) { let m = h.object; while (m && m.userData.hot === undefined) m = m.parent; if (m) return { k: m.userData.hot, i: m.userData.i } }
    return { k: '' }
  }

  let was = [0, 0]
  const api = {
    build, sync, look, jolt, land, jump, smack, wobble, fall, fly, dial, pulse, dialPos, keepDice, hover, roll, hop, dieAt, raise, closeUp, buy, sweep, light, pick, wait, turnRing, draw, bolts, go,
    fitCam, screen, get up() { return up }, get seat() { return seat }, get dice() { return dice }, get shop() { return shop }, get mode() { return mode }, set speed(v) { speed = v }, get speed() { return speed },
    skip() { running.forEach(a => { a.t0 = -1e9 }); wake() }, set room(v) { room = v }, get room() { return room }, head: i => { const c = seat[i].st; return screen(c.position.clone().add(V(0, c.userData.tall * c.scale.y, 0))) }, foot: i => screen(seat[i].st.position.clone().add(V(0, 0, .9))), boxPos: k => box.clone().add(V(k % 3 * .4 - .4, 0, 0)), boltPos: (i, k) => boltAt(i, Math.min(k, 9)).add(V(0, .2, 0)), info: () => r.info,
    resized() { const s = [cv.clientWidth, cv.clientHeight]; if (s.join() === was.join()) return false; was = s; return true },
  }
  return api
}
// 卡圖一張是 4×2 格緊貼著排，平均切就好
function crop(s, i) {
  const c = document.createElement('canvas'), w = s.width / 4, h = s.height / 2; c.width = w; c.height = h
  c.getContext('2d').drawImage(s, i % 4 * w, (i / 4 | 0) * h, w, h, 0, 0, w, h); return c
}
