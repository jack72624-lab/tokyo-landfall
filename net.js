/* 開房間。沒有自己的伺服器：房主那台瀏覽器跑規則，朋友的瀏覽器直接連過來，只負責演和回答。
   PeerJS 的免費伺服器只幫忙牽線（用房號找到房主），牽好之後兩邊直接講。
   外面傳來的東西一律先檢查再用；名字只當文字放。 */
const Room = (() => {
  const { MON, CARD, FACES, LAND } = Game, PRE = 'tokyo-landfall-', ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', SEATS = MON.length;
  const LIMIT = 60, GONE = 8000, BEAT = 3000, DEAD = 12000, GIVEUP = 90000;   // 秒：多久沒回換電腦；毫秒：斷線多久換電腦、多久報一次平安、多久沒消息算斷、多久接不回來就放棄
  let role = '', code = '', ready = false, status = {}, gen = 0, peer = null, beat = 0, beatAt = 0, phase = 'lobby';
  const now = () => performance.now(), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, clean = s => typeof s === 'string' ? [...s.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim()].slice(0, 8).join('') : '';
  const ss = (k, v) => { try { return v === undefined ? sessionStorage.getItem(PRE + k) : sessionStorage.setItem(PRE + k, v); } catch { return null; } };
  const random = n => [...crypto.getRandomValues(new Uint32Array(n))].map(x => ABC[x % ABC.length]).join('');
  const send = (c, m) => { try { if (c?.open) c.send(m); } catch { } };
  const say = (text, more = {}) => { status = { text, ...more }; App.paint(); };
  const OLD = '這個瀏覽器不能連線，換 Chrome 或 Safari 打開', DOWN = '連不上，檢查網路再試一次';

  function make(id, on) {
    const g = ++gen; peer?.destroy(); const own = { token: random(32) }, p = peer = id ? new Peer(id, own) : new Peer(own), mine = f => (...a) => { if (g === gen) f(...a); };
    p.on('open', mine(on.open)); p.on('connection', mine(on.connection || (c => c.close()))); p.on('error', mine(e => on.error(e.type)));
    p.on('disconnected', mine(() => setTimeout(mine(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }), 1500)));   // 跟牽線伺服器斷了：已經連上的朋友不受影響
    clearInterval(beat); beatAt = now(); beat = setInterval(mine(() => { const slept = now() - beatAt > BEAT * 2; beatAt = now(); on.beat(slept); }), BEAT);
  }

  /* ================= 房主 ================= */
  let P = [], last = null, final = null, wait = null, asked = 0;   // P[0] 是房主自己。wait＝正在等誰回答；final＝分出勝負那件事，晚回來的人要補看
  const label = (p, k) => p.name || (k ? `玩家${k + 1}` : '房主'), owner = () => MON.map((_, i) => { const k = P.findIndex(p => p.mon === i); return k < 0 || P[k].dropped ? (phase === 'lobby' ? '' : '電腦') : P[k].on ? label(P[k], k) : '斷線'; });
  const cast = m => P.forEach(p => p.c && send(p.c, m)), at = i => P.find(p => p.mon === i);
  function tell() {
    const o = owner(), left = P.filter(p => p.mon < 0).length; if (phase !== 'lobby') cast({ t: 'owner', owner: o }); else P.forEach(p => p.c && send(p.c, { t: 'room', owner: o, me: p.mon, n: P.length, left }));
    UI.setOwner(o); if (phase === 'lobby') lobbyText(P.length, left, P[0].mon);
  }
  function lobbyText(n, left, me) { say(me < 0 ? '挑一隻怪獸' : n < 2 ? '把連結傳給朋友，空位由電腦補' : left ? `${n} 個人，還有 ${left} 個沒挑怪獸` : `${n} 個人都好了`); }
  function open(old) {
    role = 'host'; ready = false; phase = 'lobby'; let tries = 0; if (!P.length) P = [{ token: '', name: clean(App.store('name') || ''), mon: App.me, on: true, c: null }]; if (!window.Peer) return say(OLD, { bad: true });
    const go = () => { code = old || random(6); make(PRE + code, {
      open() { ready = true; ss('host', code); history.replaceState(null, '', '#' + code); tell(); },
      connection: greet,
      error(t) { if (t === 'unavailable-id' && !ready) { if (++tries > 3) old = ''; setTimeout(() => role === 'host' && !ready && go(), old ? 2000 : 50); } else if (t === 'browser-incompatible') say(OLD, { bad: true }); else if (!ready && t !== 'peer-unavailable') { gen++; say(DOWN, { bad: true }); } },
      beat(slept) { P.forEach(p => { if (!p.c) return; if (slept) p.seen = now(); if (now() - p.seen > DEAD) { const c = p.c; lost(p); c.close(); } else send(p.c, { t: 'ping' }); }); },
    }); };
    say('開房間中', { busy: true }); go();
  }
  function greet(c) {
    let p = null, n = 0, t = now(); const shy = setTimeout(() => !p && c.close(), 10000);
    c.on('data', d => {
      if (now() - t > 1000) { t = now(); n = 0; } if (++n > 40) return c.close(); if (!d || typeof d !== 'object') return;
      if (p) { if (p.c !== c) return; p.seen = now(); return hear(p, d); }
      if (d.t !== 'hi' || typeof d.token !== 'string' || !/^[2-9A-Z]{16}$/.test(d.token)) return c.close(); clearTimeout(shy); p = seat(d, c); if (!p) { send(c, { t: 'full' }); setTimeout(() => c.close(), 800); }
    });
    c.on('close', () => p && p.c === c && lost(p)); c.on('error', () => p && p.c === c && lost(p));
  }
  function seat(d, c) {
    let p = P.find(x => x.token === d.token);
    if (p) { const was = p.c; p.c = null; clearTimeout(p.gone); if (was) { send(was, { t: 'moved' }); setTimeout(() => was.close(), 500); } } else { if (P.length >= SEATS) return null; p = { token: d.token, name: '', mon: -1 }; P.push(p); }
    Object.assign(p, { c, on: true, seen: now(), name: clean(d.name) });
    if (phase !== 'lobby') { p.dropped = false; send(c, { t: 'snap', s: last, owner: owner(), me: p.mon }); const x = App.table?.P[p.mon]; if (x) x.ai = false; if (final) send(c, { t: 'ev', ev: final }); else if (wait?.p === p) put(wait); }
    tell(); return p;
  }
  function hear(p, d) {
    if (d.t === 'name') { p.name = clean(d.name); tell(); }
    else if (d.t === 'pick' && phase === 'lobby' && int(d.i, 0, 3) && !at(d.i)) { p.mon = d.i; tell(); }
    else if (d.t === 'ans' && wait?.p === p && d.n === wait.n && fits(wait.kind, d.v)) wait.done(d.v);
    else if (d.t === 'back') { const x = App.table?.P[p.mon]; if (x) x.ai = false; }
    else if (d.t === 'bye') lost(p, true);
  }
  const fits = (kind, v) => kind === 'roll' ? v === true : kind === 'yield' ? typeof v === 'boolean' : kind === 'shop' ? int(v, -1, 2) : !!v && typeof v.go === 'boolean' && Array.isArray(v.keep) && v.keep.length === 6 && v.keep.every(k => typeof k === 'boolean');
  // 斷線先等 8 秒，接回來就當沒事；說了再見的馬上換電腦
  function lost(p, bye) {
    if (role !== 'host' || !P.includes(p)) return;   // 房間已經關了，或這個人早就離開了
    p.on = false; p.c = null; clearTimeout(p.gone); const out = () => { if (!P.includes(p)) return; if (phase !== 'lobby' && p.mon >= 0) { p.dropped = true; const x = App.table?.P[p.mon]; if (x) x.ai = true; if (wait?.p === p) wait.done(null); } else { P = P.filter(x => x !== p); } tell(); };
    if (bye) out(); else { p.gone = setTimeout(out, GONE); tell(); }
  }
  const put = w => send(w.p.c, { t: 'ask', n: w.n, kind: w.kind, s: w.s, limit: Math.max(5, Math.round(LIMIT - (now() - w.at) / 1000)) });
  function ask(i, kind, s) {
    const p = at(i); emit({ a: 'wait', d: { p: i, kind }, s }); if (!p) return Promise.resolve(null);
    return new Promise(r => {
      const w = wait = { n: ++asked, p, kind, s, at: now(), done(v) { if (wait !== w) return; wait = null; clearTimeout(w.t); if (v === null) { if (p === P[0]) UI.cancel(); else send(p.c, { t: 'calm' }); } r(v); } };
      w.t = setTimeout(() => { w.done(null); p === P[0] ? away(() => { const x = App.table?.P[p.mon]; if (x) x.ai = false; }) : send(p.c, { t: 'away' }); }, LIMIT * 1000 + (p.c ? 6000 : 0));
      if (p === P[0]) UI.ask(kind, s, LIMIT).then(v => w.done(v)); else put(w);
    });
  }
  const away = fn => App.banner('電腦先幫你玩', '換我玩', fn);
  function emit(ev) { last = ev.s; if (ev.a === 'win') final = ev; cast({ t: 'ev', ev }); return App.show(ev).then(() => { if (ev.a === 'win') phase = 'end'; }); }
  const only = () => { P = P.filter(p => p.on || clearTimeout(p.gone)); };   // 不在線上的請出去，連同他的倒數
  function start() {
    only(); P.forEach(p => { if (p.mon < 0) { const free = MON.map((_, i) => i).filter(i => !at(i)); p.mon = free[Math.random() * free.length | 0]; } p.dropped = false; });
    phase = 'play'; last = final = null; wait = null; App.me = P[0].mon; App.films(); const o = owner(); P.forEach(p => p.c && send(p.c, { t: 'start', owner: o, me: p.mon }));
    App.start({ human: P.map(p => p.mon), mine: P[0].mon, owner: o, emit, ask });
  }
  async function lobby() { phase = 'lobby'; wait = final = null; only(); await App.home(); tell(); }

  /* ================= 朋友 ================= */
  let link = null, joined = false, since = 0, seen = 0, dialing = 0, line = [], busy = false, limbo = false;
  const token = () => { const k = 'token-' + code; let t = ss(k); if (!/^[2-9A-Z]{16}$/.test(t || '')) { t = random(16); ss(k, t); } return t; };   // 每個房間一把，別的房主拿到也沒用
  function enter(c) {
    if (ss('host') === c) return open(c);   // 房主自己重新整理：用同一個房號再開
    role = 'guest'; code = c; ready = joined = false; line = []; limbo = false; if (!window.Peer) return say(OLD, { bad: true }); say('進房間中', { busy: true });
    make('', { open() { if (!link?.open) dial(); }, error(t) { if (t === 'browser-incompatible') return fail(OLD); if (link?.open) return;   // 只是牽線的伺服器斷了，跟房主還連著
      if (t === 'peer-unavailable') return joined ? redial() : fail('這個房間不在了，請房主再開一個'); if (!joined) fail(DOWN); else redial(); },
      beat(slept) { if (slept) seen = now(); if (!joined) return; send(link, { t: 'ping' }); if (link?.open && now() - seen > DEAD) { const l = link; link = null; l.close(); redial(); } } });
  }
  function fail(text) { gen++; peer?.destroy(); peer = null; clearInterval(beat); clearTimeout(dialing); ready = false; say(text, { bad: true }); }
  function dial() {
    if (peer.disconnected) return redial(); const g = gen, l = link = peer.connect(PRE + code, { reliable: true, serialization: 'json' }), mine = f => (...a) => { if (g === gen && link === l) f(...a); };
    clearTimeout(dialing); dialing = setTimeout(mine(() => { if (l.open) return; l.close(); joined ? redial() : fail('連不到房主，兩邊換個網路再試'); }), 14000);
    l.on('open', mine(() => { clearTimeout(dialing); seen = now(); send(l, { t: 'hi', token: token(), name: clean(App.store('name') || '') }); })); l.on('data', mine(d => { seen = now(); since = 0; if (limbo) { limbo = false; App.banner(''); } hearHost(d); })); l.on('close', mine(redial)); l.on('error', mine(redial));
  }
  // 斷了就一直試著接回來，試太久才放棄
  function redial() {
    if (!joined) return fail('連不到房主，兩邊換個網路再試'); const g = gen; link = null; since ||= now();
    if (now() - since > GIVEUP) { over('接不回去，房主可能離開了'); return; } if (!limbo) { limbo = true; App.banner('斷線了，正在接回來', '不等了', App.leave); }
    clearTimeout(dialing); dialing = setTimeout(() => g === gen && dial(), 2000);
  }
  function over(text) { gen++; peer?.destroy(); peer = null; clearInterval(beat); clearTimeout(dialing); limbo = false; line = []; App.banner(text, '回首頁', App.leave); }

  const names = o => Array.isArray(o) && o.length === 4 ? o.map(clean) : ['', '', '', ''];
  const okState = s => !!s && Array.isArray(s.P) && s.P.length === 4 && s.P.every((p, i) => p && p.i === i && int(p.hp, 0, 8) && int(p.score, 0, 99) && int(p.volt, 0, 999) && typeof p.dead === 'boolean' && Array.isArray(p.cards) && p.cards.length < 20 && p.cards.every(c => Object.hasOwn(CARD, c)))
    && (s.tokyo === null || int(s.tokyo, 0, 3)) && int(s.turn, 0, 3) && int(s.round, 1, 9999) && int(s.left, 0, 9) && Array.isArray(s.dice) && [0, 6].includes(s.dice.length) && s.dice.every(d => d && (d.face === null || FACES.includes(d.face)) && typeof d.keep === 'boolean') && Array.isArray(s.shop) && s.shop.length === 3 && s.shop.every(c => c === null || Object.hasOwn(CARD, c));
  const num = v => int(v, 0, 99), who = v => int(v, 0, 3);
  const okData = { begin: () => 1, turn: d => who(d.p), stay: d => who(d.p) && num(d.n), wait: d => who(d.p) && ['roll', 'keep', 'yield', 'shop'].includes(d.kind), roll: d => who(d.p) && Array.isArray(d.go) && d.go.length < 7 && d.go.every(k => int(k, 0, 5)), keep: d => who(d.p), settle: d => who(d.p) && sets(d.w?.sets), gain: d => who(d.p) && sets([d.s]), heal: d => who(d.p) && num(d.n), noisy: () => 1, power: d => who(d.p) && num(d.n), miss: () => 1,
    hit: d => who(d.p) && num(d.n) && Array.isArray(d.list) && d.list.length > 0 && d.list.length < 4 && d.list.every(x => x && who(x.q) && x.q !== d.p && num(x.n)), thorn: d => who(d.p) && num(d.n), die: d => who(d.q), hold: d => who(d.q), leave: d => who(d.q), enter: d => who(d.p) && num(d.n), buy: d => who(d.p) && Object.hasOwn(CARD, d.c) && int(d.k, 0, 2) && num(d.h), win: d => who(d.p) && ['score', 'last'].includes(d.how) };
  const sets = l => Array.isArray(l) && l.length < 5 && l.every(x => x && Array.isArray(x.faces) && x.faces.length && x.faces.length < 4 && x.faces.every(f => LAND.includes(f)) && num(x.n) && num(x.score));

  function hearHost(d) {
    if (!d || typeof d !== 'object') return; const me = int(d.me, 0, 3) ? d.me : -1;
    if (d.t === 'full') return joined ? over('位子被別人坐走了') : fail('房間滿了，等有人離開再試'); if (d.t === 'moved') { over('你在另一個分頁打開了這個房間'); return; } if (d.t === 'end') { over('房主把房間關了'); return; }
    if (d.t === 'room') { const n = int(d.n, 1, 4) ? d.n : 1, left = int(d.left, 0, 4) ? d.left : 0, o = names(d.owner); joined = ready = true; phase = 'lobby'; line = []; line.push(async () => { if (document.body.dataset.mode !== 'home') await App.home(); App.banner(''); App.pick(me, me !== App.me); UI.setOwner(o); me < 0 ? say('挑一隻怪獸') : lobbyText(n, left, me); }); }
    else if (d.t === 'start') { joined = ready = true; phase = 'play'; line = [async () => { await App.clear(); App.awake(); App.me = me; UI.me = me; UI.setOwner(names(d.owner)); App.films(); }]; }
    else if (d.t === 'snap') { joined = ready = true; phase = 'play'; if (d.s !== null && !okState(d.s)) return; line = [async () => { await App.clear(); App.awake(); App.me = me; UI.me = me; UI.setOwner(names(d.owner)); App.films(); App.banner(me < 0 ? '這局先看，下一局一起玩' : '', '知道了', () => { }); App.paint(); if (d.s) UI.restore(d.s); }]; }
    else if (d.t === 'owner') { const o = names(d.owner); line.push(() => UI.setOwner(o)); }
    else if (d.t === 'ev') { const e = d.ev; if (phase !== 'play' || !e || typeof e !== 'object' || !Object.hasOwn(okData, e.a) || !e.d || !okData[e.a](e.d) || !okState(e.s)) return; if (e.a === 'win') App.paint(); line.push(() => { if (UI.asking) UI.cancel(); return App.show(e); }); }
    else if (d.t === 'ask') { if (!okState(d.s) || !['roll', 'keep', 'yield', 'shop'].includes(d.kind) || App.me < 0 && !line.length) return; const n = d.n, l = int(d.limit, 1, LIMIT) ? d.limit : LIMIT; line.push(() => { UI.ask(d.kind, d.s, l).then(v => send(link, { t: 'ans', n, v })); }); }
    else if (d.t === 'calm') line.push(() => UI.cancel());
    else if (d.t === 'away') line.push(() => away(() => send(link, { t: 'back' })));
    pump();
  }
  // 房主傳來的事一件一件演；落後太多就快轉追上
  async function pump() { if (busy) return; busy = true; while (line.length) { const late = line.length > 7; if (UI.fast !== late) UI.fast = late; const f = line.shift(); try { await f(); } catch (e) { console.error(e); } } busy = false; if (UI.fast) UI.fast = false; }

  function leave() {
    if (role === 'host') cast({ t: 'end' }); else send(link, { t: 'bye' }); const old = peer; gen++; peer = null; setTimeout(() => old?.destroy(), 400);
    clearInterval(beat); clearTimeout(dialing); if (wait) { clearTimeout(wait.t); wait = null; } P.forEach(p => clearTimeout(p.gone)); if (role === 'host') ss('host', ''); role = code = ''; ready = joined = limbo = false; status = {}; P = []; line = []; since = 0; phase = 'lobby'; history.replaceState(null, '', location.pathname + location.search);
  }
  addEventListener('beforeunload', e => { if (role === 'host' && P.length > 1) e.preventDefault(); });
  addEventListener('pagehide', e => { if (!e.persisted && role === 'guest') send(link, { t: 'ping' }); });

  return {
    open: () => open(), enter, start, lobby, leave, retry() { role === 'host' ? open() : enter(code); },
    pick(i) { if (role === 'host') { if (at(i)) return; P[0].mon = i; App.pick(i); tell(); } else if (!UI.owner[i]) send(link, { t: 'pick', i }); },
    rename(n) { if (role === 'host') { P[0].name = clean(n); tell(); } else send(link, { t: 'name', name: clean(n) }); },
    get role() { return role; }, get ready() { return ready; }, get status() { return status; }, get link() { return location.origin + location.pathname + '#' + code; }, get code() { return code; },
  };
})();
