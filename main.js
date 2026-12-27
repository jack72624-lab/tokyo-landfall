/* 把東西接起來：開場、選怪獸、開一局、角落的按鈕、鍵盤。
   自己玩：規則在這台跑，view 把每件事交給 UI 演。開房間：net.js 換掉 emit 和 ask，其他一樣。
   App 和 UI 掛在 window 上，因為 net.js 是舊式的 script，看不到這裡面的名字。 */
import { makeTable, calm } from './table.js'
import { makeUI, svg, $, $$ } from './ui.js'

const { MON, CARD, RULE } = Game, q = new URLSearchParams(location.search), auto = q.has('auto'), body = document.body
const never = new Promise(() => { }), store = (k, v) => { try { return v === undefined ? localStorage.getItem('tokyo-landfall-' + k) : localStorage.setItem('tokyo-landfall-' + k, v) } catch { return null } }
const clampSize = n => Math.max(RULE.seats[0], Math.min(RULE.seats[1], n || 4))
let UI, T, me = -1, run = 0, cur = Promise.resolve(), table = null, quick = false, size = clampSize(+(q.get('n') || store('size')))
const show = ev => cur = UI.play(ev).catch(e => console.error(e))

/* ---- 一局 ---- */
// 規則那邊的狀態會一直改，要演的時候先抄一份
const cut = G => ({ P: G.P.map(({ i, mon, hp, score, volt, cards, dead }) => ({ i, mon, hp, score, volt, cards: [...cards], dead })), tokyo: G.tokyo, bay: G.bay, turn: G.turn, round: G.round, dice: G.dice.map(d => ({ ...d })), left: G.left, shop: [...G.shop] })
function view(emit, ask) {
  let G; const say = (a, d = {}) => emit({ a, d, s: cut(G) }), one = a => p => say(a, { p: p.i }), many = a => (p, n) => say(a, { p: p.i, n }), them = a => x => say(a, { q: x.i }), none = a => () => say(a)
  const put = async (p, kind) => { const v = await ask(p.i, kind, cut(G)); if (v === null) p.ai = true; return v }   // null＝沒回應或斷線，規則改由電腦決定
  return {
    begin(g) { table = G = g; return say('begin') },
    turn: one('turn'), stay: many('stay'), roll: (p, go) => say('roll', { p: p.i, go }), keep: one('keep'), settle: one('settle'), gain: (p, x) => say('gain', { p: p.i, s: { face: x.face, score: x.score } }), bonus: many('bonus'),
    heal: many('heal'), noisy: none('noisy'), power: many('power'), miss: none('miss'), hit: (p, to, n) => say('hit', { p: p.i, list: to.map(t => ({ q: t.q.i, n: t.n })), n }), thorn: many('thorn'),
    die: them('die'), leave: them('leave'), hold: them('hold'), enter: (p, spot, n) => say('enter', { p: p.i, spot, n }), idle: many('idle'), sweep: one('sweep'), win: (p, how) => say('win', { p: p.i, how }),
    // 實際付的錢：這張要是「殺價高手」自己，還享受不到折扣
    buy: (p, c, k, x) => say('buy', { p: p.i, c, k, pay: Math.max(0, CARD[c].cost - (c !== 'haggle' && p.cards.includes('haggle') ? 1 : 0)), ...x }),
    askRoll: p => put(p, 'roll'), askYield: x => put(x, 'yield'), askEnter: p => put(p, 'enter'), askShop: async p => await put(p, 'shop') ?? -1,
    async askKeep(p) { const v = await put(p, 'keep'); if (!v) return true; v.keep.forEach((k, i) => G.dice[i].keep = k); await say('keep', { p: p.i }); return v.go },
  }
}
// 每一局有編號；離開之後舊的那局永遠等不到回音，就不會再動畫面
function start({ seats, human, mine, who, emit = show, ask = (i, kind, s) => UI.ask(kind, s) }) {
  const id = ++run, live = f => async (...a) => { if (id !== run) return never; const v = await f(...a); return id === run ? v : never }
  shut(); UI.reset(); pace(); UI.me = mine; UI.setSeats(who); awake()
  Game.run(view(live(emit), live(ask)), { seats, human }).catch(e => { console.error(e); banner('這局出錯了', '回首頁', home) })
}
// 缺的位子從剩下的怪獸裡隨便抓
const fill = (have, n) => { const rest = MON.map((_, i) => i).filter(i => !have.includes(i)); while (have.length < n) have.push(...rest.splice(Math.random() * rest.length | 0, 1)); return have }
const solo = () => { const seats = fill([me < 0 ? 0 : me], size); start({ seats, human: auto ? [] : [0], mine: auto ? -1 : 0, who: seats.map(() => '') }) }
// 收掉正在演的：快速演完，才不會跟下一個畫面打架
async function clear() { run++; table = null; UI.stop(); UI.speed = 30; T.skip(); await cur; UI.reset(); pace() }
const pace = () => { UI.solo = !Room.role; UI.fast = !Room.role && quick }   // 和朋友玩沒有快轉

/* ---- 首頁 ---- */
let shown = -1, hopping = false
async function home() {
  await clear(); shut(); banner(''); UI.setOwner(MON.map(() => '')); shown = -1
  await UI.cover(() => { UI.mode('home'); paint(); UI.fit(); T.build({ mode: 'home', me: -1 }) }); stand()
}
// 挑中的那隻跳進東京，原本那隻跳回去；連點好幾隻就一隻一隻來，最後停在最後點的那隻
async function stand(quiet) {
  if (hopping) return; hopping = true
  while (shown !== me && T.mode === 'home') { const old = shown, now = shown = me; await Promise.all([old >= 0 && T.jump(old, 'home'), now >= 0 && (quiet ? T.jump(now, 'tokyo') : T.land(now, 'tokyo'))]) }
  hopping = false
}
function pick(i, loud = true) { if (me === i) return; me = i; if (T.mode === 'home') stand(!loud); paint() }
let tall = 0
function paint() {
  const r = Room.role, st = Room.status, go = $('#go'), fr = $('#friends'), note = $('#note'), n = Room.size || size, low = Math.max(RULE.seats[0], Room.people || 1)
  const lostIt = r === 'guest' && !!st.bad   // 進不去：房號那格留著，改了再按加入
  body.dataset.room = r ? 'on' : ''; $('#room').hidden = !Room.ready; $('#copy b').textContent = Room.code; $('#join').hidden = !!r && !lostIt; if (lostIt && !codeBox.value) { codeBox.value = Room.code; codeOk() } UI.tags.forEach((t, i) => { t.e.classList.toggle('now', i === me); t.e.setAttribute('aria-pressed', i === me) })
  note.classList.toggle('bad', !!st.bad); note.textContent = st.text ?? (me < 0 ? '挑一隻怪獸' : `你是${MON[me].name}，對 ${n - 1} 隻電腦`)
  const [less, out, more] = $('#size').children; out.textContent = `${n} 隻怪獸`; less.disabled = n <= low; more.disabled = n >= RULE.seats[1]; $('#size').hidden = r === 'guest' || !!st.bad || !!st.busy
  go.textContent = st.bad ? '再試一次' : r === 'guest' ? '等房主開始' : '開始'; go.disabled = !st.bad && (r === 'guest' || !!st.busy || me < 0); go.setAttribute('aria-busy', !!st.busy); go.hidden = lostIt
  fr.textContent = st.bad ? '自己玩' : '開房間'; fr.hidden = !!r && !st.bad; $('#replay').hidden = $('#swap').hidden = !($('#hold').hidden = r !== 'guest')
  const h = $('#lobby').offsetHeight; if (h !== tall && T?.mode === 'home') { tall = h; UI.fit(); T.fitCam(); T.draw() }
}
function setSize(n) { size = clampSize(n); store('size', size); Room.role === 'host' ? Room.resize() : paint() }
$$('#size button').forEach((b, k) => b.onclick = () => { Sound.play('tock', { gain: .6 }); setSize((Room.size || size) + (k ? 1 : -1)) })

/* ---- 浮起來的泡泡：滑過出現、點了留著、點別處或 Esc 關 ---- */
let open = null, timer = 0
function pop(btn, tip, hold) { clearTimeout(timer); if (open?.btn === btn) { open.hold ||= hold; return } shut(); open = { btn, tip, hold }; tip.classList.add('on'); btn.setAttribute('aria-expanded', true) }
function shut() { if (!open) return; open.tip.classList.remove('on'); open.btn.setAttribute('aria-expanded', false); open = null }
const later = () => { clearTimeout(timer); timer = setTimeout(() => open && !open.hold && shut(), 220) }
function bubble(btn, tip) {
  btn.addEventListener('pointerenter', e => e.pointerType === 'mouse' && pop(btn, tip, false)); btn.addEventListener('pointerleave', e => e.pointerType === 'mouse' && open?.btn === btn && later())
  btn.addEventListener('click', () => open?.btn === btn && open.hold ? shut() : pop(btn, tip, true))
  tip.addEventListener('pointerenter', () => clearTimeout(timer)); tip.addEventListener('pointerleave', e => e.pointerType === 'mouse' && later())
}
addEventListener('pointerdown', e => { if (open && !open.tip.contains(e.target) && !open.btn.contains(e.target)) shut() })
const line = (f, t) => `<li><span>${f.map(x => `<i>${x}</i>`).join('')}</span><span>${t}</span></li>`
$('#rule').innerHTML = `<h3>怎麼贏</h3><ul><li>先拿到 ${RULE.goal} 分，或活到最後一隻</li><li>每隻 ${RULE.hp} 滴血，扣完就出局</li></ul>
  <h3>六顆骰子，最多丟三次，要的先留著</h3><ul class="f">${line(['一', '二', '三'], '三個一樣，拿那個數字的分，每多一個加 1 分')}${line([svg('claw')], '在東京，打外面全部<br>在外面，只打東京裡的')}${line([svg('heart')], '補 1 血，在東京不能補')}${line([svg('bolt')], '拿 1 能量，用來買卡片')}</ul>
  <h3>東京</h3><ul><li>空著的話，你那回合就跳進去，得 ${RULE.enter} 分</li><li>下次輪到你還在，再得 ${RULE.stay} 分</li><li>在東京被打，可以離開，換打你的那隻進來</li><li>${RULE.bay} 隻以上會多開東京灣，跟東京一樣；剩 ${RULE.bay - 1} 隻就關</li></ul>
  <h3>卡片</h3><ul><li>三張攤開，能量夠就能買</li><li>花 ${RULE.sweep} 能量，換三張新的</li><li>整回合沒買，拿 ${RULE.idle} 能量</li><li>點桌上任何一張都能放大看，點板子看他買了哪些</li></ul>
  <h3 class="key">鍵盤</h3><ul class="key"><li><kbd>1</kbd>到<kbd>7</kbd>留骰子、買卡片</li><li><kbd>空白鍵</kbd>丟骰子</li><li><kbd>Enter</kbd>就這樣</li></ul>`
bubble($('#info'), $('#rule')); bubble($('#snd'), $('#audio'))
// 音樂、音效各一條音量加一個開關。關著的時候拉音量＝想聽，順手打開
function mixer(bar, sw, vol, on, done) {
  const show = () => { bar.style.setProperty('--v', bar.value + '%'); bar.classList.toggle('off', !sw.checked) }; bar.value = Sound.save[vol]; sw.checked = Sound.save[on]; show()
  bar.oninput = () => { Sound[vol] = +bar.value; if (!sw.checked) { sw.checked = true; Sound[on] = true } show() }; sw.onchange = () => { Sound[on] = sw.checked; show(); done?.() }; if (done) bar.onchange = done
}
mixer($('#tune'), $('#music'), 'tune', 'music'); mixer($('#vol'), $('#sfx'), 'vol', 'on', () => Sound.play('chip'))

/* ---- 桌子：手指和滑鼠 ---- */
const choose = i => { if (body.dataset.mode !== 'home' || Room.status.busy || Room.status.bad) return; Room.role ? Room.pick(i) : pick(i) }, stage = $('#stage')
stage.addEventListener('click', e => { if (!T) return; if (body.dataset.mode === 'home') { const h = T.pick(e.clientX, e.clientY); if (h.k === 'mon') choose(h.i) } else UI.tap(e.clientX, e.clientY) })
let mouse = 0; stage.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || mouse || !T) return; mouse = requestAnimationFrame(() => { mouse = 0; stage.style.cursor = (body.dataset.mode === 'home' ? T.pick(e.clientX, e.clientY).k === 'mon' : UI.over(e.clientX, e.clientY)) ? 'pointer' : '' }) })

/* ---- 按鈕 ---- */
function banner(text, label, fn) { const a = $('#away'), b = a.querySelector('button'); a.classList.toggle('on', !!text); if (!text) return; a.querySelector('span').textContent = text; b.hidden = !label; b.textContent = label || ''; b.onclick = () => { banner(''); fn() } }
let back = null
function sure(text, yes) { back = document.activeElement; $('#askt').textContent = text; $('#ask').classList.add('on'); const [a, b] = $$('#ask button'); a.onclick = () => { calmDown(); yes() }; b.onclick = calmDown; b.focus({ preventScroll: true }) }
function calmDown() { $('#ask').classList.remove('on'); back?.focus?.({ preventScroll: true }) }
const leave = async () => { Room.leave(); await home() }
$('#go').onclick = () => Room.status.bad ? Room.retry() : Room.role === 'host' ? Room.start() : solo()
$('#friends').onclick = () => Room.status.bad ? leave() : Room.open()
$('#replay').onclick = async () => { await clear(); Room.role ? Room.start() : solo() }
$('#swap').onclick = () => Room.role ? Room.lobby() : home()
$('#home').onclick = () => { if (body.dataset.mode === 'end' && !Room.role || Room.status.bad || body.dataset.mode === 'home' && Room.people < 2) return leave(); sure(Room.role === 'host' ? '離開的話，房間會關掉' : Room.role ? '離開這個房間？' : '離開的話，這局不會留著', leave) }
$('#fast').onclick = () => { quick = !UI.fast; UI.fast = quick }
$('#copy').onclick = async e => { const t = e.currentTarget.querySelector('span'); let ok = true; try { await navigator.clipboard.writeText(Room.code) } catch { ok = false } if (!ok) { const i = Object.assign(document.createElement('input'), { value: Room.code }); body.append(i); i.select(); ok = document.execCommand('copy'); i.remove() } t.textContent = ok ? '已複製' : '沒複製到'; clearTimeout(t.t); t.t = setTimeout(() => t.textContent = '房號', 1800) }
// 房號：小寫、全形、整句貼上（「房號 K7M3」）都收成四碼。注音還在選字時先不動它
const codeBox = $('#code'), codeOk = () => { $('#join button').disabled = codeBox.value.length < 4 }
const tidy = e => { if (e?.isComposing) return; const v = codeBox.value.normalize('NFKC').toUpperCase().replace(/[^2-9A-Z]/g, '').slice(0, 4); if (v !== codeBox.value) codeBox.value = v; codeOk() }
codeBox.oninput = tidy; codeBox.addEventListener('compositionend', () => tidy())
$('#join').onsubmit = e => { e.preventDefault(); tidy(); if (codeBox.value.length < 4) return; codeBox.blur(); Room.enter(codeBox.value) }
const nameBox = $('#name'); nameBox.value = store('name') || ''; nameBox.oninput = () => { store('name', nameBox.value); Room.rename(nameBox.value) }

// 滑鼠點完把焦點放掉，空白鍵才會是「丟骰子」；用 Tab 走過來的不動它
addEventListener('click', e => { if (e.detail && document.activeElement?.matches('button,#music,#sfx') && !$('#ask').classList.contains('on')) document.activeElement.blur() })
addEventListener('keydown', e => {
  const box = $('#ask').classList.contains('on')
  if (e.key === 'Escape') return box ? calmDown() : UI?.peek ? UI.drop() : shut()
  if (box) { if (e.key === 'Tab') { e.preventDefault(); const [a, b] = $$('#ask button'); (document.activeElement === a ? b : a).focus() } return }
  if (!UI || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === 'INPUT') return; const free = document.activeElement === body, press = id => { const b = $(id); if (b.classList.contains('on')) b.click() }
  if (/^[1-7]$/.test(e.key)) { const k = e.key - 1; UI.asking === 'keep' ? UI.flip(k) : UI.asking === 'shop' && UI.buy[k]?.classList.contains('on') && UI.buy[k].click() }
  else if (free && e.key === ' ') { e.preventDefault(); if (['roll', 'keep', 'enter'].includes(UI.asking)) press('#main') }
  else if (free && e.key === 'Enter') press(['keep', 'shop'].includes(UI.asking) ? '#skip' : ['roll', 'enter'].includes(UI.asking) ? '#main' : '#none')
})

// 玩的時候螢幕別自己暗掉
let lock = null; async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen') } catch { } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && body.dataset.mode === 'play') awake() })
addEventListener('pointerdown', () => Sound.wake(), true); addEventListener('click', () => Sound.wake(), true); addEventListener('keydown', () => Sound.wake(), true)   // 按過任何東西就能出聲

window.App = { show, awake, start, clear, home, pick, paint, banner, leave, store, fill, get size() { return size }, get me() { return me }, set me(i) { me = i }, get table() { return table } }

/* ---- 開場 ---- */
try {
  Sound.load(); T = await makeTable(stage, { MON, CARD, load: p => $('#load').style.setProperty('--p', p) }); UI = window.UI = makeUI(T); UI.tags.forEach((t, i) => t.e.onclick = () => choose(i))
  UI.onHome = () => { shown = -1; stand(true) }; new ResizeObserver(() => UI.resized()).observe(stage); T.resized()
  if (q.has('fast')) $('#fast').click()
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)   // 舊的邀請連結：尾巴拿掉，當一般首頁開
  if (auto) { me = +q.get('you') || 0; UI.fit(); solo() } else { if (q.has('you')) me = Math.min(MON.length - 1, +q.get('you') || 0); await home(); Room.resume() }
} catch (e) { console.error(e); $('#title').textContent = '打不開'; banner(/WebGL/i.test(e.message) ? '這個瀏覽器畫不出 3D 桌子，換 Chrome 或 Safari 打開' : '圖沒載到，檢查網路再試', '再試一次', () => location.reload()) }
