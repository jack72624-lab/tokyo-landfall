// 桌上每一樣零件怎麼做出來：立牌、骰子、能力卡、玩家板、木圓片、閃電能量。只管長相，不管規則
import * as T from './vendor/three.js'

export const INK = '#1d2440', PAPER = '#f1e6cf', RED = '#c5402b'
const NUM = '"Table Num"', TXT = '"Table Serif"'
let aniso = 8
export const setAniso = n => { aniso = n }

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')] }
export const tex = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; return t }
export const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('讀不到 ' + src)); i.src = src })
// 舊手機（iOS 15 以前）沒有 roundRect，自己畫圓角
const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) return g.roundRect(x, y, w, h, r); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath() }
// 整場共用、換桌子時不能丟的東西
export const share = o => { o.userData.shared = true; return o }
const cover = (g, im, x, y, w, h, fx = .5, fy = .5) => { const s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s; g.drawImage(im, (im.width - sw) * fx, (im.height - sh) * fy, sw, sh, x, y, w, h) }

// 圖示一律畫在 100×100 的格子裡
export const icon = {
  bolt: 'M60 4 18 56h26l-9 40 47-56H54z',
  heart: 'M50 90C20 68 6 50 6 31 6 16 17 7 29 7c9 0 17 5 21 13C54 12 62 7 71 7c12 0 23 9 23 24 0 19-14 37-44 59z',
  claw: 'M20 6c9 26 9 52-6 84 21-23 29-54 20-84zM46 4c9 28 9 58-6 92 23-26 31-60 21-92zM74 6c8 25 7 49-7 78 21-20 29-50 21-78z',
  star: 'M50 4l13.500 30 32.500 3.500-24.300 22L78.500 92 50 75.500 21.500 92l6.800-32.500L4 37.500 36.500 34z',
}
export const draw = (g, k, x, y, s, fill) => { g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 100, s / 100); g.fillStyle = fill; g.fill(new Path2D(icon[k])); g.restore() }

/* 圓角薄板：上面貼圖、側面是紙板色。給卡片、玩家板、地圖用 */
export function board(w, d, h, r, map, edge = '#cdbb98', rough = .62) {
  const s = new T.Shape(), x = w / 2, y = d / 2
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2)
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5)
  const b = Math.min(.03, h * .3), g = new T.ExtrudeGeometry(s, { depth: h - b * 2, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 8 })
  const p = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / d + .5)
  g.translate(0, 0, b); g.rotateX(-Math.PI / 2)
  const m = new T.Mesh(g, [new T.MeshPhysicalMaterial({ map, roughness: rough, clearcoat: .25, clearcoatRoughness: .45 }), new T.MeshStandardMaterial({ color: edge, roughness: .9 })])
  m.castShadow = m.receiveShadow = true
  return m
}

/* 立牌：照去背圖描出外框、往外留一圈白邊、做成有厚度的紙板，插在底座上 */
export function standee(im, tall, color) {
  const W = 200, pad = 14, k = (W - pad * 2) / im.width, H = Math.round(im.height * k) + pad * 2
  const [c, g] = canvas(W, H)
  for (let a = 0; a < 24; a++) g.drawImage(im, pad + Math.cos(a / 12 * Math.PI) * 6, pad + Math.sin(a / 12 * Math.PI) * 6, W - pad * 2, H - pad * 2)
  g.fillRect(W * .3, H - pad - 26, W * .4, 26 + pad - 3)   // 插進底座的那一截
  const d = g.getImageData(0, 0, W, H).data, on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 110
  // 沿著最外圈走一圈（只取外框，中間的洞自動填滿，跟真的裁切立牌一樣）
  let sx = 0, sy = H - pad - 10; while (!on(sx, sy) && sx < W) sx++
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], pts = []
  let x = sx, y = sy, dir = 6
  for (let n = 0; n < 8000; n++) {
    pts.push([x, y]); let i = 0
    for (; i < 8; i++) { const q = (dir + 6 + i) % 8; if (on(x + D[q][0], y + D[q][1])) { x += D[q][0]; y += D[q][1]; dir = q; break } }
    if (i === 8 || (x === sx && y === sy && n > 8)) break
  }
  const N = pts.length, sm = pts.map((_, i) => { let a = 0, b = 0; for (let j = -4; j <= 4; j++) { const q = pts[(i + j + N) % N]; a += q[0]; b += q[1] } return [a / 9, b / 9] }).filter((_, i) => i % 3 === 0)
  const u = tall / H, s = new T.Shape(sm.map(([a, b]) => new T.Vector2((a - W / 2) * u, (H - b) * u)))
  const geo = new T.ExtrudeGeometry(s, { depth: .1, bevelSize: .018, bevelThickness: .018, bevelSegments: 2 }), p = geo.attributes.position, uv = geo.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (W * u) + .5, p.getY(i) / tall)
  const S = 5, [c2, g2] = canvas(W * S, H * S); g2.fillStyle = '#fbf7ec'; g2.fillRect(0, 0, W * S, H * S); g2.imageSmoothingQuality = 'high'; g2.drawImage(im, pad * S, pad * S, (W - pad * 2) * S, (H - pad * 2) * S)
  const m = new T.Mesh(geo, [new T.MeshPhysicalMaterial({ map: tex(c2), roughness: .55, clearcoat: .3, clearcoatRoughness: .4 }), new T.MeshStandardMaterial({ color: '#efe7d4', roughness: .85 })])
  m.castShadow = true; m.receiveShadow = true; m.position.set(0, .06, -.05)
  const root = new T.Group(), rx = Math.max(.75, W * u * .3)
  const base = new T.Mesh(new T.CylinderGeometry(1, 1.06, .2, 56), new T.MeshPhysicalMaterial({ color, roughness: .38, clearcoat: .6, clearcoatRoughness: .25 }))
  base.scale.set(rx, 1, rx * .62); base.position.y = .1; base.castShadow = base.receiveShadow = true
  root.add(m, base); root.userData = { card: m, tall }
  return root
}

/* 骰子：原木色、靛藍印刷。順序是 +x -x +y -y +z -z */
export const FACES = ['1', '2', '3', 'energy', 'claw', 'heart']
let dieMats
function dieFace(k, pale) {
  const [c, g] = canvas(256, 256); g.fillStyle = '#e2bd86'; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(${130 + i % 5 * 9},84,38,${.05 + (i * 7 % 10) / 90})`; g.lineWidth = 1 + i % 3; g.beginPath(); const y = i * 5.7; g.moveTo(0, y); g.bezierCurveTo(80, y + Math.sin(i) * 7, 170, y - Math.cos(i * 1.7) * 7, 256, y + Math.sin(i * 2) * 4); g.stroke() }
  if (pale) g.globalAlpha = .26; g.fillStyle = INK
  if (k === 'energy') draw(g, 'bolt', 128, 128, 158, INK); else if (k === 'claw' || k === 'heart') draw(g, k, 128, k === 'heart' ? 134 : 128, 150, INK)
  else { g.font = `900 176px ${TXT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText({ 1: '一', 2: '二', 3: '三' }[k], 128, 134) }
  return share(new T.MeshPhysicalMaterial({ map: tex(c), roughness: .5, clearcoat: .2, clearcoatRoughness: .5 }))
}
// 停下來之後只有朝上那面是深的，旁邊幾面變淡，一眼看得出丟到什麼；滾的時候六面都深
export const dieSkin = up => { dieMats ??= [false, true].map(p => FACES.map(f => dieFace(f, p))); return FACES.map((f, i) => dieMats[up && f !== up ? 1 : 0][i]) }
export function die(size = 1) { const m = new T.Mesh(new T.RoundedBoxGeometry(size, size, size, 5, size * .13), dieSkin()); m.castShadow = m.receiveShadow = true; return m }
// 讓某一面朝上、字正對玩家的轉法；yaw 是再歪幾度
export function faceQuat(k, yaw = 0) {
  const n = { 1: [1, 0, 0], 2: [-1, 0, 0], 3: [0, 1, 0], energy: [0, -1, 0], claw: [0, 0, 1], heart: [0, 0, -1] }[k], up = { 1: [0, 1, 0], 2: [0, 1, 0], 3: [0, 0, -1], energy: [0, 0, 1], claw: [0, 1, 0], heart: [0, 1, 0] }[k]
  const N = new T.Vector3(...n), U = new T.Vector3(...up), R = new T.Vector3().crossVectors(U, N)
  const from = new T.Matrix4().makeBasis(R, U, N), to = new T.Matrix4().makeBasis(new T.Vector3(1, 0, 0), new T.Vector3(0, 0, -1), new T.Vector3(0, 1, 0))
  return new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw).multiply(new T.Quaternion().setFromRotationMatrix(to.multiply(from.invert())))
}

/* 小零件：閃電（能量）、星星（分數）、愛心（血）。形狀和骰子上印的一樣，壓克力切片 */
const TOK = {}
export function token(k, size = .62) {
  const o = TOK[k] ??= (() => {
    let s
    if (k === 'bolt') s = new T.Shape([[60, 4], [18, 56], [44, 56], [35, 96], [82, 40], [54, 40]].map(([x, y]) => new T.Vector2((x - 50) / 100, (50 - y) / 100)))
    else if (k === 'star') s = new T.Shape([...Array(10)].map((_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .23 : .5; return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r) }))
    else { s = new T.Shape(); s.moveTo(0, -.42); s.bezierCurveTo(-.62, -.02, -.52, .46, -.22, .43); s.bezierCurveTo(-.09, .42, 0, .32, 0, .24); s.bezierCurveTo(0, .32, .09, .42, .22, .43); s.bezierCurveTo(.52, .46, .62, -.02, 0, -.42) }
    const g = new T.ExtrudeGeometry(s, { depth: .16, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, .03); g.rotateX(-Math.PI / 2)
    const c = { bolt: ['#1fa673', '#0b5a3f'], star: ['#eab23a', '#5a3c06'], heart: ['#cf4530', '#4e120a'] }[k]
    return [share(g), share(new T.MeshPhysicalMaterial({ color: c[0], emissive: c[1], emissiveIntensity: .55, roughness: .16, clearcoat: 1, clearcoatRoughness: .08 }))]
  })()
  const m = new T.Mesh(o[0], o[1]); m.scale.setScalar(size); m.castShadow = m.receiveShadow = true; return m
}

/* 能力卡 */
const CW = 660, CH = 940
// 一行放不下就分兩行：有逗號從逗號斷，沒有就斷在兩行最接近的地方；數字跟它的單位不拆開
const wrap = (g, s, w) => {
  const len = t => g.measureText(t.trim()).width, fits = k => len(s.slice(0, k)) <= w && len(s.slice(k)) <= w; if (len(s) <= w) return [s]
  const comma = s.indexOf('，') + 1; let best = comma && fits(comma) ? comma : 0
  if (!best) for (let k = 1, d = Infinity; k < s.length; k++) { const gap = Math.abs(len(s.slice(0, k)) - len(s.slice(k))) + (len(s.slice(0, k)) < len(s.slice(k)) ? 1 : 0); if (fits(k) && !/[\d ]$/.test(s.slice(0, k)) && !/^[ ，]/.test(s.slice(k)) && gap < d) { d = gap; best = k } }
  return best ? [s.slice(0, best).trim(), s.slice(best).trim()] : [s]
}
export function cardFace({ name, cost, text, keep, color }, art) {
  const [c, g] = canvas(CW, CH); g.fillStyle = PAPER; g.fillRect(0, 0, CW, CH)
  g.fillStyle = color; rr(g, 24, 24, CW - 48, CH - 48, 28); g.fill()
  g.save(); rr(g, 42, 142, CW - 84, 466, 8); g.clip(); if (art) cover(g, art, 42, 142, CW - 84, 466, .5, .3); g.restore()
  g.strokeStyle = INK; g.lineWidth = 5; rr(g, 42, 142, CW - 84, 466, 8); g.stroke()
  g.fillStyle = PAPER; g.font = `900 78px ${TXT}`; while (g.measureText(name).width > CW - 212) g.font = `900 ${parseInt(g.font.slice(4)) - 3}px ${TXT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(name, 50, 88)
  // 價錢畫在閃電上，跟桌上的能量同一個形狀
  g.beginPath(); g.arc(CW - 88, 88, 60, 0, 7); g.fillStyle = PAPER; g.fill(); g.beginPath(); g.arc(CW - 88, 88, 53, 0, 7); g.fillStyle = '#14724f'; g.fill(); draw(g, 'bolt', CW - 88, 88, 98, '#46c794')
  g.font = `62px ${NUM}`; g.textAlign = 'center'; g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#14724f'; g.strokeText(cost, CW - 88, 86); g.fillStyle = '#fff'; g.fillText(cost, CW - 88, 86)
  g.fillStyle = PAPER; rr(g, 42, 624, CW - 84, CH - 666, 8); g.fill()
  g.fillStyle = INK; g.textAlign = 'left'; g.font = `900 74px ${TXT}`; const L = wrap(g, text, CW - 124); L.forEach((l, i) => g.fillText(l, 62, 678 + i * 88))
  g.font = `900 34px ${TXT}`; const t = keep ? '一直有效' : '用一次', w = g.measureText(t).width + 36; g.fillStyle = color; rr(g, CW - 58 - w, CH - 106, w, 50, 6); g.fill(); g.fillStyle = PAPER; g.fillText(t, CW - 40 - w, CH - 80)
  return tex(c)
}
let backTex
export function cardBack() {
  if (backTex) return backTex
  const [c, g] = canvas(CW, CH); g.fillStyle = PAPER; g.fillRect(0, 0, CW, CH); g.save(); rr(g, 26, 26, CW - 52, CH - 52, 26); g.clip(); g.fillStyle = '#27406b'; g.fillRect(0, 0, CW, CH)
  for (let r = 0; r < 34; r++) for (let x = -60 + r % 2 * 66; x < CW + 80; x += 132) for (let q = 5; q > 0; q--) { g.beginPath(); g.arc(x, r * 33, q * 13, Math.PI, 0); g.fillStyle = q % 2 ? '#27406b' : '#dccfae'; g.fill() }   // 青海波：下排蓋住上排
  g.beginPath(); g.arc(CW / 2, CH / 2, 178, 0, 7); g.fillStyle = PAPER; g.fill(); g.beginPath(); g.arc(CW / 2, CH / 2, 160, 0, 7); g.fillStyle = RED; g.fill(); draw(g, 'bolt', CW / 2, CH / 2, 200, PAPER); g.restore()
  return backTex = share(tex(c))
}
export function card(map) {
  const m = board(2.1, 2.99, .035, .12, map, '#efe6d2', .5), b = new T.Mesh(backGeo ??= share(new T.PlaneGeometry(2.06, 2.95).rotateX(Math.PI / 2)), backMat ??= share(new T.MeshStandardMaterial({ map: cardBack(), roughness: .6 })))
  b.position.y = -.004; m.add(b); return m
}
let backGeo, backMat

/* 玩家板：左上分數、右上能量、右下血、左下名字；四個都能隨時改 */
export function mat({ name, color }, im, w = 5, d = 3.1) {
  const X = 1000, Y = X * d / w, [c, g] = canvas(X, Y)
  g.fillStyle = PAPER; g.fillRect(0, 0, X, Y); g.save(); rr(g, 22, 22, X - 44, Y - 44, 30); g.clip(); g.fillStyle = color; g.fillRect(0, 0, X, Y)
  g.translate(X * .56, Y * .62); g.fillStyle = 'rgba(255,240,205,.2)'; for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(0, 0); g.lineTo(1100, -108); g.lineTo(1100, 108); g.fill() } g.setTransform(1, 0, 0, 1, 0, 0)
  const s = Y * 1.32 / im.height; g.imageSmoothingQuality = 'high'; g.drawImage(im, X * .53 - im.width * s / 2, Y * .05, im.width * s, im.height * s); g.restore()
  const m = board(w, d, .1, .16, tex(c)), dials = {}, r = Math.min(.78, w * .155)
  const flat = (geo, x, z, cw, ch) => { const [c2, g2] = canvas(cw, ch), t = tex(c2), o = new T.Mesh(geo, new T.MeshPhysicalMaterial({ map: t, transparent: true, roughness: .5, clearcoat: .3 })); o.rotation.x = -Math.PI / 2; o.position.set(x, .108, z); o.receiveShadow = true; o.renderOrder = 2; m.add(o); return [o, g2, t] }
  for (const [k, ic, x, z, bg, fg] of [['star', 'star', -w / 2 + r + .13, -d / 2 + r + .12, '#e0a52c', PAPER], ['volt', 'bolt', w / 2 - r - .13, -d / 2 + r + .12, '#17805a', '#a8e8c9'], ['heart', 'heart', w / 2 - r - .13, d / 2 - r - .12, RED, PAPER]]) {
    const [o, g2, t] = flat(new T.CircleGeometry(r, 48), x, z, 256, 256)
    dials[k] = v => {
      if (dials[k].v === v) return; dials[k].v = v
      g2.clearRect(0, 0, 256, 256); g2.beginPath(); g2.arc(128, 128, 124, 0, 7); g2.fillStyle = PAPER; g2.fill(); g2.beginPath(); g2.arc(128, 128, 112, 0, 7); g2.fillStyle = bg; g2.fill()
      draw(g2, ic, 128, k === 'heart' ? 136 : 126, k === 'volt' ? 214 : 206, fg); g2.font = `${v > 9 ? 84 : 100}px ${NUM}`; g2.textAlign = 'center'; g2.textBaseline = 'middle'; const y = k === 'heart' ? 120 : 132
      if (k === 'volt') { g2.lineWidth = 16; g2.lineJoin = 'round'; g2.strokeStyle = fg; g2.strokeText(v, 128, y) } g2.fillStyle = INK; g2.fillText(v, 128, y); t.needsUpdate = true
    }
    dials[k].mesh = o; dials[k](k === 'heart' ? 10 : 0)
  }
  const nw = w * .72, [, g3, t3] = flat(new T.PlaneGeometry(nw, .92), -w / 2 + nw / 2 + .1, d / 2 - .58, 720, 920 * 720 / nw / 1000 | 0), H = g3.canvas.height
  dials.name = v => {
    if (dials.name.v === v) return; dials.name.v = v; g3.clearRect(0, 0, 720, H); let f = H * .74; do { g3.font = `900 ${f -= 2}px ${TXT},"PingFang TC",sans-serif` } while (g3.measureText(v).width > 640)
    g3.textBaseline = 'middle'; g3.lineJoin = 'round'; g3.lineWidth = f * .2; g3.strokeStyle = PAPER; g3.strokeText(v, 34, H / 2); g3.fillStyle = INK; g3.fillText(v, 34, H / 2); t3.needsUpdate = true
  }
  dials.name(name); m.userData.dials = dials
  return m
}

/* 木圓片：東京、東京灣 */
export function coin(text, color, r = 1.25) {
  const [c, g] = canvas(512, 512); g.fillStyle = color; g.fillRect(0, 0, 512, 512); g.strokeStyle = PAPER; g.lineWidth = 12; g.beginPath(); g.arc(256, 256, 222, 0, 7); g.stroke()
  g.fillStyle = PAPER; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${text.length > 2 ? 108 : 136}px ${TXT}`; g.fillText(text, 256, text.length > 2 ? 372 : 366)
  const side = new T.MeshStandardMaterial({ color, roughness: .6 }), m = new T.Mesh(new T.CylinderGeometry(r, r, .12, 72), [side, new T.MeshPhysicalMaterial({ map: tex(c), roughness: .5, clearcoat: .35, clearcoatRoughness: .4 }), side]); m.geometry.rotateY(Math.PI / 2); m.castShadow = m.receiveShadow = true
  return m
}

/* 淺盤：木框，底下鋪絨布。骰子盤和能量盒共用 */
export function tray(w, d, felt, h = .5) {
  const o = new T.Group(), rim = new T.Shape(), hole = new T.Path(), t = .2, r = .34
  const path = (s, a, b, q) => { s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.absarc(a - q, -b + q, q, -Math.PI / 2, 0); s.lineTo(a, b - q); s.absarc(a - q, b - q, q, 0, Math.PI / 2); s.lineTo(-a + q, b); s.absarc(-a + q, b - q, q, Math.PI / 2, Math.PI); s.lineTo(-a, -b + q); s.absarc(-a + q, -b + q, q, Math.PI, Math.PI * 1.5) }
  path(rim, w / 2, d / 2, r); path(hole, w / 2 - t, d / 2 - t, r - t * .5); rim.holes.push(hole)
  const g = new T.ExtrudeGeometry(rim, { depth: h - .08, bevelSize: .04, bevelThickness: .04, bevelOffset: -.04, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, .04); g.rotateX(-Math.PI / 2)
  const a = new T.Mesh(g, new T.MeshPhysicalMaterial({ color: '#7a4a29', roughness: .45, clearcoat: .4, clearcoatRoughness: .3 })), b = new T.Mesh(new T.BoxGeometry(w - t, .07, d - t), new T.MeshStandardMaterial({ color: felt, roughness: 1 }))
  b.position.y = .035; a.castShadow = a.receiveShadow = b.receiveShadow = true; o.add(a, b); return o
}
