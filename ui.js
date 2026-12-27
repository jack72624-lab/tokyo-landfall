/* 介面：上面那行字、下面的按鈕、浮出來的數字，還有「每一件事怎麼演」。
   規則那邊發生一件事，就變成一個 { a:動作, d:內容, s:當下整桌的狀態 }，房主和朋友的畫面都是照這個演。
   開局後一律用「座位」認人（0 開始），怪獸是誰看 s.P[座位].mon。
   朋友傳來的名字只用 textContent 或畫布寫字，不會被當成程式。 */
import { icon } from './pieces.js'
export const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], { MON, CARD, FACES, RULE } = Game
export const svg = k => `<svg viewBox="0 0 100 100" class="i-${k}" aria-hidden="true"><path d="${icon[k]}"/></svg>`
const body = document.body, SAY = { 1: '一', 2: '二', 3: '三', energy: '能量', claw: '爪子', heart: '愛心' }

export function makeUI(T) {
  let S = null, me = -1, who = [], state = [], speed = 1, fast = false, gen = 0, peek = false
  const wait = ms => T.wait(ms), name = i => who[i] || MON[S.P[i].mon].name, nm = i => i === me ? '你' : name(i), mode = m => { body.dataset.mode = m }

  /* ---- 上面那行字 ---- */
  const line = $('#say'); let base = '', back = 0
  const write = t => { line.textContent = t; line.classList.toggle('on', !!t) }
  const say = t => { base = t; clearTimeout(back); write(t) }
  const flash = t => { clearTimeout(back); write(t); back = setTimeout(() => write(base), 1500) }

  /* ---- 首頁：每隻怪獸腳邊的名字 ---- */
  let owner = MON.map(() => '')
  const tags = MON.map((m, i) => { const e = Object.assign(document.createElement('button'), { className: 'tag', type: 'button' }); e.style.setProperty('--c', m.color); e.append(Object.assign(document.createElement('b'), { textContent: m.name }), document.createElement('em')); $('#tags').append(e); return { e, em: e.lastChild } })
  function setOwner(l) { owner = l; tags.forEach((t, i) => { t.em.textContent = l[i] || ''; t.e.setAttribute('aria-label', `選${MON[i].name}${l[i] ? `，${l[i]}` : ''}`) }) }
  // 玩的時候誰斷線、誰換成電腦：貼在他的板子上
  const notes = [...Array(RULE.seats[1])].map(() => { const e = Object.assign(document.createElement('span'), { className: 'gone' }); $('#tags').append(e); return e })
  function setSeats(w, st = []) { who = w; state = st; notes.forEach((e, i) => { e.textContent = body.dataset.mode === 'play' ? ['', '斷線中', '電腦代打'][st[i] || 0] : '' }); T.draw() }
  T.onFrame = () => {
    const at = (e, p) => { const v = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,0)`; if (e.at !== v) e.style.transform = e.at = v }
    if (T.mode === 'home') tags.forEach((t, i) => T.seat[i] && at(t.e, T.foot(i))); else notes.forEach((e, i) => e.textContent && T.seat[i] && at(e, T.screen(T.seat[i].board.position)))
  }

  /* ---- 浮出來的數字 ---- */
  function num(i, n, kind) {
    const p = T.head(i), e = document.createElement('b'); e.className = kind; e.innerHTML = svg({ star: 'star', heart: 'heart', hurt: 'heart', volt: 'bolt' }[kind]); e.prepend(typeof n === 'number' ? (n > 0 ? '+' : '') + n : n); $('#nums').append(e)
    const x = Math.max(6, Math.min(innerWidth - e.offsetWidth - 6, p.x - e.offsetWidth / 2)), y = Math.max(T.room.top, p.y - 18)
    e.animate([{ transform: `translate(${x}px,${y + 20}px) scale(.5)`, opacity: 0 }, { transform: `translate(${x}px,${y - 6}px) scale(1.18)`, opacity: 1, offset: .16 }, { transform: `translate(${x}px,${y}px)`, opacity: 1, offset: .26 }, { transform: `translate(${x}px,${y - 6}px)`, opacity: 1, offset: .7 }, { transform: `translate(${x}px,${y - 34}px)`, opacity: 0 }], { duration: 1500 / speed, easing: 'cubic-bezier(.2,.7,.2,1)' }).finished.then(() => e.remove(), () => e.remove())
  }

  /* ---- 問玩家 ---- */
  let reply = null, asking = '', keep = [], clock = null
  const buy = [0, 1, 2].map(k => { const e = Object.assign(document.createElement('button'), { className: 'btn buy', type: 'button' }); e.onclick = () => answer(k); $('#buy').append(e); return e })
  const btn = (id, on, html = '', off = false) => { const e = $(id); e.classList.toggle('on', !!on); if (html) e.innerHTML = html; e.disabled = off }
  function quiet() { asking = ''; readDice(); ['#main', '#skip', '#sweep'].forEach(b => btn(b, false)); buy.forEach(b => b.classList.remove('on')); T.light(''); T.hover(-1); clock?.cancel(); clock = null; $('#clock').classList.remove('on') }
  function answer(v) { if (!reply) return; const r = reply, was = asking; reply = null; quiet(); if (peek) drop(); else if (was === 'shop' && v === -1) T.closeUp(); r(v) }
  function flip(k) { if (asking !== 'keep' || k >= keep.length) return; keep[k] = !keep[k]; T.keepDice(keep); paintKeep() }
  function paintKeep() { readDice(); const all = keep.every(Boolean); btn('#main', true, all ? '全部留著' : `再丟一次<small>剩 ${S.left} 次</small>`, all) }
  // 三張能力卡舉到眼前，每張下面一顆「買」；點旁邊放回桌上，再按「看卡片」舉起來
  function openShop() {
    peek = false; const list = S.shop.map((c, k) => ({ c, k, m: T.shop[k] })).filter(x => x.c && x.m), p = S.P[me], up = T.raise(list.map(x => x.m), 58), g = T.up.g; T.up.list = list
    list.forEach(({ c, k }, n) => { const b = buy[k], why = Game.block(S, p, c); b.innerHTML = why ? why.replace(/(\d+) 能量/, (_, x) => `${x} ${svg('bolt')}`) : '買'; b.setAttribute('aria-label', `${CARD[c].name}，${CARD[c].text}，${Game.price(p, c)} 能量，${why || '買'}`); b.disabled = !!why; b.style.cssText = `left:${g[n].x}px;top:${g[n].y + g[n].h / 2 + 8}px;width:${Math.min(g[n].w, 200)}px`; b.classList.add('on') })
    btn('#main', false); btn('#sweep', true, `換三張<small>${RULE.sweep} ${svg('bolt')}</small>`, p.volt < RULE.sweep); btn('#skip', true, '不買'); return up
  }
  function lowerShop() { buy.forEach(b => b.classList.remove('on')); btn('#sweep', false); btn('#main', true, '看卡片'); return T.closeUp() }
  // kind：roll 丟骰／keep 留骰／yield 離開東京／enter 進東京／shop 買卡。limit：幾秒內要回（有朋友在時才給）
  function ask(kind, s, limit) {
    S = s; readTable(s); if (T.up) T.closeUp(); peek = false; quiet(); asking = kind; const p = s.P[me]
    if (kind === 'roll') { say('輪到你'); btn('#main', true, '丟骰子') }
    else if (kind === 'keep') { keep = s.dice.map(d => d.keep); say('點骰子留下來'); paintKeep(); btn('#skip', true, '就這樣') }
    else if (kind === 'yield') { say(`你剩 ${p.hp} 血，要離開東京嗎？`); btn('#main', true, '離開'); btn('#skip', true, '留下') }
    else if (kind === 'enter') { const spot = s.tokyo === null ? 'tokyo' : 'bay'; say(spot === 'bay' ? '東京灣空著' : '東京空著'); btn('#main', true, '跳進去'); T.light(spot) }
    else { say(`你有 ${p.volt} 能量`); openShop() }
    if (limit) { $('#clock').classList.add('on'); clock = $('#clock').animate([{ transform: 'none' }, { transform: 'scaleX(0)' }], { duration: limit * 1000 }) }
    return new Promise(r => reply = r)
  }
  $('#main').onclick = () => ({ roll: () => answer(true), enter: () => answer(true), yield: () => answer(true), keep: () => answer({ go: true, keep: [...keep] }), shop: openShop })[asking]?.()
  $('#skip').onclick = () => ({ keep: () => answer({ go: false, keep: [...keep] }), yield: () => answer(false), shop: () => answer(-1) })[asking]?.()
  $('#sweep').onclick = () => asking === 'shop' && answer(3)

  /* ---- 桌面是畫出來的，報讀軟體看不到：骰子和每隻的狀態另外放一份看不見的文字和按鈕 ---- */
  const dieBtn = [...Array(7)].map((_, k) => { const e = Object.assign(document.createElement('button'), { type: 'button', hidden: true }); e.onclick = () => flip(k); e.onfocus = () => T.hover(k); e.onblur = () => T.hover(-1); $('#srdice').append(e); return e })
  const readDice = () => dieBtn.forEach((e, k) => { e.hidden = asking !== 'keep' || k >= keep.length; if (!e.hidden) { e.textContent = `第 ${k + 1} 顆，${SAY[S.dice[k].face]}`; e.setAttribute('aria-pressed', !!keep[k]) } })
  const readTable = s => { $('#srtable').replaceChildren(...s.P.map((p, i) => { const e = document.createElement('li'); e.textContent = `${i === me ? '你，' : ''}${name(i)}，` + (p.dead ? '倒下了' : `${p.score} 分，${p.hp} 血，${p.volt} 能量${s.tokyo === i ? '，在東京' : s.bay === i ? '，在東京灣' : ''}`) + p.cards.map(c => `，${CARD[c].name}：${CARD[c].text}`).join(''); return e })) }

  /* ---- 手指點桌子 ---- */
  function lookAt(cards, title) { if (!cards.length) return; peek = true; flash(''); write(title); T.raise(cards) }
  function drop() { peek = false; write(base); return T.closeUp() }
  function tap(x, y) {
    if (body.dataset.mode !== 'play' || !S) return; const h = T.pick(x, y)
    if (T.up) { if (peek) return drop(); if (asking !== 'shop') return; if (h.k === 'away') return lowerShop(); const c = T.up.list[h.i]; if (Game.block(S, S.P[me], c.c)) { Sound.play('tock', { gain: .6 }); buy[c.k].animate([0, -6, 6, -4, 4, 0].map(d => ({ translate: d + 'px' })), 280) } else answer(c.k); return }
    if (h.k === 'die' && asking === 'keep') return flip(h.i)
    if (asking === 'roll' && (h.k === 'die' || h.k === 'tray')) return answer(true)
    if (asking === 'enter' && (h.k === 'map' || h.k === 'seat' && h.i === me)) return answer(true)
    if (h.k === 'shop') return asking === 'shop' ? openShop() : lookAt([T.shop[h.i]].filter(Boolean), '')
    if (h.k === 'seat') { const c = T.seat[h.i].cards; c.length ? lookAt(c, `${nm(h.i)}的卡片`) : flash(`${nm(h.i)}還沒有卡片`) }
  }
  function over(x, y) {   // 滑鼠移過：能按的變手指，骰子浮一點
    if (body.dataset.mode !== 'play' || !S) return false; const h = T.pick(x, y); T.hover(asking === 'keep' && h.k === 'die' ? h.i : -1)
    return h.k === 'up' ? !peek && asking === 'shop' : h.k === 'shop' || h.k === 'seat' || (h.k === 'die' && ['keep', 'roll'].includes(asking)) || (h.k === 'tray' && asking === 'roll') || (h.k === 'map' && asking === 'enter')
  }

  /* ---- 每一件事怎麼演 ---- */
  const with_ = f => S.dice.flatMap((d, k) => d.face === f ? [k] : []), P3 = i => T.seat[i].st.position.clone()
  const stars = (p, n, from) => T.fly('star', n, from, () => T.dialPos(p, 'star'))
  const put = (p, s) => { const q = s.P[p]; T.dial(p, 'star', q.score); T.dial(p, 'heart', q.hp); T.dial(p, 'volt', q.volt) }
  async function volts(p, n, s) { const v = s.P[p].volt - n; T.dial(p, 'volt', v); T.bolts(p, v); await T.fly('bolt', n, T.boxPos, k => T.boltPos(p, v + k), k => { T.bolts(p, v + k + 1); T.dial(p, 'volt', v + k + 1) }); num(p, n, 'volt') }
  const ACT = {
    async begin(d, s) { await table(s); Sound.play('fan'); await wait(700) },
    async turn({ p }, s) { say(p === me ? '輪到你' : `輪到${nm(p)}`); Sound.play('turn', { gain: p === me ? 1 : .5 }); await Promise.all([T.turnRing(p), T.keepDice(s.dice.map(() => false), 260)]); if (p !== me) await wait(160) },
    async stay({ p, n }, s) { say(`${nm(p)}守住東京`); T.wobble(p); await stars(p, n, () => P3(p)); put(p, s); num(p, n, 'star'); await wait(420) },
    async wait({ p, kind }) { if (p !== me) say(`等${nm(p)}${{ roll: '丟骰子', keep: '選骰子', yield: '決定', shop: '買卡片', enter: '進東京' }[kind]}`) },
    async roll({ p, go }, s) { if (p !== me) say(`${nm(p)}丟骰子`); else say(''); await T.roll(p, go, s.dice.map(d => d.face), p !== me); await wait(p === me ? 120 : 260) },
    async keep({ p }, s) { await T.keepDice(s.dice.map(d => !!d.keep)); if (p !== me) await wait(260) },
    async settle({ p }, s) { await T.keepDice(s.dice.map(() => false), 200); await wait(160) },
    async gain({ p, s: x }, s) { const k = with_(x.face); say(`${k.length} 個${SAY[x.face]}，${x.score} 分`); await T.hop(k); await stars(p, x.score, j => T.dieAt(k[j % k.length])); put(p, s); num(p, x.score, 'star'); await wait(380) },
    async bonus({ p, n }, s) { say(`${CARD.hunter.name}，多 ${n} 分`); await stars(p, n, () => P3(p)); put(p, s); num(p, n, 'star'); await wait(300) },
    async heal({ p, n }, s) { say(`${nm(p)}補 ${n} 血`); const k = with_('heart'); await T.hop(k); await T.fly('heart', n, j => T.dieAt(k[j % k.length]), () => T.dialPos(p, 'heart')); put(p, s); num(p, n, 'heart'); await wait(260) },
    async noisy() { say('在東京裡不能補血'); Sound.play('miss', { gain: .8 }); await T.hop(with_('heart')); await wait(620) },
    async power({ p, n }, s) { say(`${nm(p)}拿 ${n} 能量`); await T.hop(with_('energy')); await volts(p, n, s); await wait(200) },
    async miss() { say('沒有對手可以打'); Sound.play('miss', { gain: .8 }); await T.hop(with_('claw')); await wait(520) },
    async hit({ p, list }, s) {
      say(list.length > 1 ? `${nm(p)}打全部的人` : `${nm(p)}打${nm(list[0].q)}`); await T.hop(with_('claw'))
      await T.smack(p, list.map(x => x.q), () => list.forEach(({ q, n }) => { T.dial(q, 'heart', s.P[q].hp); num(q, n ? -n : '擋下', 'hurt') })); await wait(240)
    },
    async thorn({ p, n }, s) { say(CARD.spike.name); Sound.play('hit', { gain: .6 }); T.dial(p, 'heart', s.P[p].hp); num(p, -n, 'hurt'); await T.wobble(p); await wait(260) },
    async die({ q }, s) { say(`${nm(q)}倒下了`); await T.fall(q); if (q === me && api.solo) api.fast = true; await wait(500) },
    async hold({ q }) { say(`${nm(q)}留在東京`); await T.wobble(q); await wait(260) },
    async leave({ q }) { say(`${nm(q)}離開東京`); await T.jump(q, 'home'); Sound.play('place'); await wait(220) },
    async enter({ p, spot, n }, s) { say(p === me ? '' : `${nm(p)}進${spot === 'bay' ? '東京灣' : '東京'}`); const l = T.land(p, spot); await wait(780); num(p, n, 'star'); put(p, s); await l; await wait(260) },
    async idle({ p, n }, s) { say(p === me ? `沒買卡片，拿 ${n} 能量` : ''); await volts(p, n, s) },
    async sweep({ p }, s) { say(`${nm(p)}換三張卡片`); T.dial(p, 'volt', s.P[p].volt); T.bolts(p, s.P[p].volt); await T.sweep(s.shop); await wait(200) },
    async buy({ p, c, k, pay, hp, volt, score }, s) {
      say(`${nm(p)}買了${CARD[c].name}`); const q = s.P[p]; T.dial(p, 'volt', q.volt - volt); T.bolts(p, q.volt - volt)
      await T.buy(p, c, k, CARD[c].keep, s.shop[k], pay); Sound.play('buy', { gain: p === me ? .9 : .6 })
      if (volt > 0) await volts(p, volt, s); if (score) { await stars(p, score, () => P3(p)); num(p, score, 'star') } if (hp) { if (hp < 0) { Sound.play('hit', { gain: .7 }); T.wobble(p) } num(p, hp, hp < 0 ? 'hurt' : 'heart') } if (c === 'dark') Sound.play('miss'); put(p, s); await wait(260)
    },
    async win({ p, how }, s) {
      const id = gen; quiet(); say(''); if (T.up) await T.closeUp(); Sound.play('win'); T.look('map', 1400); for (const i of [s.tokyo, s.bay]) if (i !== null && i !== p) T.jump(i, 'home'); await wait(1900); if (id !== gen) return
      const at = await T.jump(p, 'tokyo', { high: 6.5, ms: 640, size: T.portrait ? 1.1 : 1.35 }); navigator.vibrate?.(60); T.jolt(at, 1.3); if (id !== gen) return
      $('#end h2').textContent = `${name(p)}${how === 'score' ? '拿下東京' : '撐到最後'}`; $('#end p').textContent = `${p === me ? '你贏了，' : ''}${s.P[p].score} 分，第 ${s.round} 輪`; mode('end'); window.DONE = { who: p, how, round: s.round }; setTimeout(() => $('#replay').offsetParent && $('#replay').focus({ preventScroll: true }), 900)
    },
  }

  /* ---- 擺桌子 ---- */
  const seats = s => ({ mode: 'play', me, state: { ...s, P: s.P.map((p, i) => ({ ...p, name: who[i] || '' })) } })
  // 上下留多少給字和按鈕：量真的高度
  function fit() { const h = body.dataset.mode === 'home', top = h ? $('#title').getBoundingClientRect().bottom + 6 : (T.portrait || innerWidth / innerHeight < .95 ? line : $('#bar')).getBoundingClientRect().bottom + 6, b = h ? innerHeight - $('#lobby').getBoundingClientRect().top + (innerWidth < innerHeight ? 46 : 30) : innerHeight - $('#act').getBoundingClientRect().top + 8; T.room = { top: Math.min(top, innerHeight * .3), bottom: Math.min(b, innerHeight * .42) } }
  async function cover(f) { const c = $('#stage'); c.style.opacity = 0; await new Promise(r => setTimeout(r, speed > 5 ? 0 : 200)); try { f() } finally { c.style.opacity = '' } }
  const table = s => cover(() => { mode('play'); say(''); fit(); T.build(seats(s)); setSeats(who, state) })
  async function restore(s) { S = s; gen++; quiet(); await table(s) }   // 中途接上：直接擺成現在的樣子
  // 視窗變大變小：同一種擺法只調鏡頭，直的橫的互換就整張重擺
  function resized() {
    if (!T.resized()) return; const turned = T.portrait !== innerWidth / innerHeight < .95, shop = asking === 'shop' && T.up; if (T.up) { peek = false; T.closeUp(true) } if (turned) T.portrait = !T.portrait; fit()
    if (turned && T.mode === 'play' && S) { T.build(seats(S)); if (asking === 'keep') T.keepDice(keep); if (asking === 'enter') T.light(S.tokyo === null ? 'tokyo' : 'bay') } else if (turned) { T.build({ mode: 'home', me: -1 }); api.onHome?.() } else T.fitCam()
    if (shop) openShop(); T.draw()
  }
  async function play(ev) {
    const g = gen; S = ev.s; if (ev.a !== 'wait') readTable(S); if (peek && ['buy', 'sweep', 'die', 'win', 'begin'].includes(ev.a)) await drop()
    await ACT[ev.a]?.(ev.d, ev.s); if (g === gen && !['wait', 'win'].includes(ev.a) && body.dataset.mode === 'play') T.sync(['turn', 'roll', 'keep'].includes(ev.a) ? ev.s : { ...ev.s, dice: null }, ev.a !== 'turn')   // 規則先扣完血才演，所以站哪裡、倒了沒，要等輪到下一位才對帳
  }

  const api = {
    play, ask, restore, setOwner, setSeats, say, flash, mode, tags, quiet, tap, over, flip, fit, resized, cover, T, solo: true,
    stop() { gen++; reply = null; quiet(); say('') },
    cancel() { const shop = asking === 'shop'; reply = null; quiet(); if (shop) T.closeUp() }, get asking() { return asking }, get state() { return S }, get owner() { return owner }, get buy() { return buy }, get peek() { return peek }, drop,
    set me(i) { me = i }, get me() { return me }, reset() { S = null; gen++; reply = null; quiet(); say(''); peek = false; window.DONE = null; who = []; state = []; notes.forEach(e => e.textContent = '') },
    set fast(v) { fast = v; speed = T.speed = v ? 2.4 : 1; $('#fast').setAttribute('aria-pressed', v) }, get fast() { return fast }, set speed(v) { speed = T.speed = v }, get speed() { return speed },
  }
  return api
}
