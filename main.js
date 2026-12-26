/* 把東西接起來：開場、選怪獸、開一局、右上角的按鈕、鍵盤。
   自己玩：規則在這台跑，view 把每件事交給 UI 演。開房間：net.js 換掉 emit 和 ask，其他一樣。 */
const App = (() => {
  const { MON, CARD } = Game, q = new URLSearchParams(location.search), auto = q.has('auto'), body = document.body, calm = matchMedia('(prefers-reduced-motion:reduce)');
  const never = new Promise(() => { }), store = (k, v) => { try { return v === undefined ? localStorage.getItem('tokyo-landfall-' + k) : localStorage.setItem('tokyo-landfall-' + k, v); } catch { return null; } };
  let me = -1, run = 0, cur = Promise.resolve(), table = null, loaded = false;
  const show = ev => cur = UI.play(ev).catch(e => console.error(e));

  /* ---- 一局 ---- */
  // 規則那邊的狀態會一直改，要演的時候先抄一份；怪獸的固定資料（m）不用帶
  const cut = G => ({ P: G.P.map(({ i, hp, score, volt, cards, dead }) => ({ i, hp, score, volt, cards: [...cards], dead })), tokyo: G.tokyo, turn: G.turn, round: G.round, dice: G.dice.map(d => ({ ...d })), left: G.left, shop: [...G.shop] });
  function view(emit, ask) {
    let G; const say = (a, d = {}) => emit({ a, d, s: cut(G) });
    const put = async (p, kind) => { const v = await ask(p.i, kind, cut(G)); if (v === null) p.ai = true; return v; };   // null＝沒回應或斷線，規則改由電腦決定
    return {
      begin(g) { table = G = g; return say('begin'); },
      turn: p => say('turn', { p: p.i }), stay: (p, n) => say('stay', { p: p.i, n }), roll: (p, go) => say('roll', { p: p.i, go }), keep: p => say('keep', { p: p.i }),
      settle: (p, w) => say('settle', { p: p.i, w: { sets: w.sets } }), gain: (p, x) => say('gain', { p: p.i, s: x }), heal: (p, n) => say('heal', { p: p.i, n }), noisy: () => say('noisy'), power: (p, n) => say('power', { p: p.i, n }), miss: () => say('miss'),
      hit: (p, to, n) => say('hit', { p: p.i, list: to.map(t => ({ q: t.q.i, n: t.n })), n }), thorn: (p, n) => say('thorn', { p: p.i, n }), die: x => say('die', { q: x.i }), leave: x => say('leave', { q: x.i }), hold: x => say('hold', { q: x.i }),
      enter: (p, n) => say('enter', { p: p.i, n }), buy: (p, c, k, h) => say('buy', { p: p.i, c, k, h }), win: (p, how) => say('win', { p: p.i, how }),
      askRoll: p => put(p, 'roll'), askYield: x => put(x, 'yield'), askShop: async p => await put(p, 'shop') ?? -1,
      async askKeep(p) { const v = await put(p, 'keep'); if (!v) return true; v.keep.forEach((k, i) => G.dice[i].keep = k); await say('keep', { p: p.i }); return v.go; },
    };
  }
  // 每一局有編號；離開之後舊的那局永遠等不到回音，就不會再動畫面
  function start({ human, mine, owner, emit = show, ask = (i, kind, s) => UI.ask(kind, s) }) {
    const id = ++run, live = f => async (...a) => { if (id !== run) return never; const v = await f(...a); return id === run ? v : never; };
    shut(); UI.reset(); pace(); UI.me = mine; UI.setOwner(owner); awake();
    Game.run(view(live(emit), live(ask)), { human }).catch(e => { console.error(e); banner('這局出錯了', '回首頁', home); });
  }
  const solo = () => start({ human: auto ? [] : [me], mine: me, owner: MON.map((_, i) => i === me ? '你' : '電腦') });
  // 收掉正在演的：快速演完，才不會跟下一個畫面打架
  async function clear() { run++; table = null; UI.cancel(); Film.skip(); UI.speed = 30; await cur; UI.reset(); pace(); }
  const pace = () => { UI.fast = !Room.role && $('#fast').getAttribute('aria-pressed') === 'true'; };   // 和朋友玩沒有快轉

  /* ---- 首頁 ---- */
  async function home() {
    await clear(); shut(); banner(''); Stage.active = -1; UI.setOwner(['', '', '', '']); UI.mode('home'); stand(); paint();
  }
  function stand() { MON.forEach((_, i) => { const m = Stage.M[i]; Object.assign(m, { gray: 0, flash: 0 }); Stage.pose(i, 'stand'); Stage.to(m, { alpha: 1, lean: 0, jump: 0 }, 600); Stage.move(i, i === me ? 'tokyo' : 'home', 600); }); Stage.weather(me < 0 ? null : MON[me].key); }
  function pick(i, loud = true) {
    if (me === i) return; me = i; stand(); if (loud && i >= 0) { Stage.shake(5); Sound.play(MON[i].key, { gain: .8 }); } if (i >= 0) films(); paint();
  }
  // 先抓會用到的：四支進場，再來自己打人、別人打自己
  function films() {
    if (loaded) return; loaded = true; Stage.rest(); Sound.preload(); const k = MON.map(m => m.key), hits = k.flatMap(a => k.filter(b => b !== a).map(b => `hit-${a}-${b}`)), mine = MON[me]?.key;
    if (!calm.matches && !navigator.connection?.saveData) Film.preload([...k.map(x => 'enter-' + x), ...hits.sort((a, b) => b.includes(mine) - a.includes(mine))]);
  }
  function paint() {
    const r = Room.role, st = Room.status, go = $('#go'), fr = $('#friends'), note = $('#note');
    body.dataset.room = r ? 'on' : ''; $('#room').hidden = !Room.ready; UI.tags.forEach((t, i) => { t.e.classList.toggle('now', i === me); if (body.dataset.mode === 'home') t.e.setAttribute('aria-label', `選${MON[i].name}${UI.owner[i] ? `，${UI.owner[i]}` : ''}`); });
    note.classList.toggle('bad', !!st.bad); note.textContent = st.text ?? (me < 0 ? '挑一隻怪獸' : `你是${MON[me].name}，對三隻電腦`);
    go.textContent = st.bad ? '再試一次' : r === 'guest' ? '等房主開始' : '開始'; go.disabled = !st.bad && (r === 'guest' || !!st.busy || me < 0); go.setAttribute('aria-busy', !!st.busy);
    fr.textContent = st.bad ? '自己玩' : '和朋友玩'; fr.hidden = !!r && !st.bad; $('#replay').hidden = $('#swap').hidden = !($('#hold').hidden = r !== 'guest');
  }

  /* ---- 浮起來的泡泡：滑過出現、點了留著、點別處或 Esc 關 ---- */
  let open = null, timer = 0;
  function pop(btn, tip, hold, at) {
    clearTimeout(timer); if (open && open.tip === tip && open.btn === btn) { open.hold ||= hold; return; } shut(); open = { btn, tip, hold }; at?.(); tip.classList.add('on'); btn.setAttribute('aria-expanded', true);
  }
  function shut() { if (!open) return; open.tip.classList.remove('on'); open.btn.setAttribute('aria-expanded', false); open = null; }
  const later = () => { clearTimeout(timer); timer = setTimeout(() => open && !open.hold && shut(), 220); };
  function bubble(btn, tip, at, ok = () => true) {
    btn.addEventListener('pointerenter', e => e.pointerType === 'mouse' && ok() && pop(btn, tip, false, at)); btn.addEventListener('pointerleave', e => e.pointerType === 'mouse' && open?.btn === btn && later());
    btn.addEventListener('click', () => { if (!ok()) return; open?.btn === btn && open.hold ? shut() : pop(btn, tip, true, at); });
  }
  $$('.tip').forEach(t => { t.addEventListener('pointerenter', () => clearTimeout(timer)); t.addEventListener('pointerleave', e => e.pointerType === 'mouse' && later()); });
  addEventListener('pointerdown', e => { if (open && !open.tip.contains(e.target) && !open.btn.contains(e.target)) shut(); });

  const line = (f, t) => `<li><span>${f.map(icon).join('')}</span><span>${t}</span></li>`;
  $('#rule').innerHTML = `<h3>怎麼贏</h3><ul><li>先拿到 15 分，或活到最後一隻</li><li>每隻體力 8 格，扣完就出局</li></ul>
    <h3>六顆骰子，最多擲三次，要的先留著</h3><ul class="f">${line(['tower', 'shrine', 'bridge'], '三個一樣得 2 分，多一個加 1 分<br>三種各一個得 1 分')}${line(['claw'], '站在東京，打外面全部<br>站在外面，只打東京那隻')}${line(['heart'], '補 1 格體力，在東京不能補')}${line(['volt'], '存起來買能力')}</ul>
    <h3>東京</h3><ul><li>東京空著，你那回合結束就踏進去，得 1 分</li><li>下次輪到你還在，再得 2 分</li><li>在東京被打，可以讓位給打你的那隻</li></ul>
    <h3 class="key">鍵盤</h3><ul class="key"><li><kbd>1</kbd>到<kbd>6</kbd>留骰子</li><li><kbd>空白鍵</kbd>擲骰</li><li><kbd>Enter</kbd>就這樣</li></ul>`;
  bubble($('#info'), $('#rule')); bubble($('#snd'), $('#audio'));

  const card = $('#card'), playing = () => body.dataset.mode === 'play';
  UI.tags.forEach((t, i) => {
    bubble(t.e, card, () => {
      const p = UI.state?.P[i]; card.replaceChildren(Object.assign(document.createElement('b'), { textContent: MON[i].name })); card.style.setProperty('--c', MON[i].color);
      if (p?.cards.length) { const u = document.createElement('ul'); p.cards.forEach(c => { const l = document.createElement('li'); l.append(CARD[c].name, Object.assign(document.createElement('span'), { textContent: CARD[c].text })); u.append(l); }); card.append(u); }
      else card.append(Object.assign(document.createElement('p'), { textContent: '還沒有能力' }));
      const r = t.e.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight; card.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left)) + 'px'; card.style.top = (r.bottom + h + 14 < innerHeight ? r.bottom + 6 : Math.max(12, r.top - h - 6)) + 'px';
    }, playing);
    t.e.addEventListener('click', () => choose(i));
  });
  const choose = i => { if (body.dataset.mode !== 'home' || Room.status.busy || Room.status.bad) return; Sound.wake(); Room.role ? Room.pick(i) : pick(i); };
  // 點怪獸本人也算
  $('#stage').addEventListener('click', e => { if (body.dataset.mode !== 'home') return; const on = MON.map((_, i) => ({ i, b: Stage.box(i), f: Stage.M[i].front })).filter(({ b }) => Math.abs(e.clientX - b.cx) < b.w * .36 && e.clientY > b.y && e.clientY < b.y + b.h).sort((a, b) => b.f - a.f)[0]; if (on) choose(on.i); });

  /* ---- 聲音和畫面 ---- */
  const vol = $('#vol'), sw = (k, on) => $(`[data-set=${k}]`).setAttribute('aria-pressed', on), slide = () => vol.style.setProperty('--v', vol.value + '%');
  vol.value = Sound.save.vol; slide(); vol.oninput = () => { Sound.wake(); Sound.vol = +vol.value; slide(); }; sw('music', Sound.save.music); sw('rain', Sound.save.rain);
  Stage.live = store('live') ? store('live') === '1' : !calm.matches; sw('live', Stage.live);
  $$('#audio .sw').forEach(b => b.onclick = () => { const k = b.dataset.set, on = b.getAttribute('aria-pressed') !== 'true'; sw(k, on); Sound.wake(); if (k === 'live') { Stage.live = on; store('live', on ? 1 : 0); } else Sound.setBed(k, on); });

  /* ---- 按鈕 ---- */
  function banner(text, label, fn) { const a = $('#away'), b = a.querySelector('button'); a.classList.toggle('on', !!text); if (!text) return; a.querySelector('span').textContent = text; b.hidden = !label; b.textContent = label || ''; b.onclick = () => { banner(''); fn(); }; }
  let back = null;
  function sure(text, yes) { back = document.activeElement; $('#askt').textContent = text; $('#ask').classList.add('on'); const [a, b] = $$('#ask button'); a.onclick = () => { calmDown(); yes(); }; b.onclick = calmDown; b.focus({ preventScroll: true }); }
  function calmDown() { $('#ask').classList.remove('on'); back?.focus?.({ preventScroll: true }); }
  const leave = async () => { Room.leave(); await home(); };
  $('#go').onclick = () => { Sound.wake(); Room.status.bad ? Room.retry() : Room.role === 'host' ? Room.start() : solo(); };
  $('#friends').onclick = () => { Sound.wake(); Room.status.bad ? leave() : Room.open(); };
  $('#replay').onclick = async () => { await clear(); Room.role ? Room.start() : solo(); };
  $('#swap').onclick = () => Room.role ? Room.lobby() : home();
  $('#home').onclick = () => { if (body.dataset.mode === 'end' && !Room.role) return leave(); if (Room.status.bad) return leave(); sure(Room.role === 'host' ? '離開的話，房間會關掉' : Room.role ? '離開這個房間？' : '離開的話，這局不會留著', leave); };
  $('#fast').onclick = e => { const on = !UI.fast; UI.fast = on; e.currentTarget.setAttribute('aria-pressed', on); };
  $('#copy').onclick = async e => { const t = e.currentTarget.querySelector('span'), was = '複製邀請連結'; let ok = true; try { await navigator.clipboard.writeText(Room.link); } catch { ok = false; } if (!ok) { const i = Object.assign(document.createElement('input'), { value: Room.link }); body.append(i); i.select(); ok = document.execCommand('copy'); i.remove(); } t.textContent = ok ? '複製好了' : '複製網址列那串'; clearTimeout(t.t); t.t = setTimeout(() => t.textContent = was, 2200); };
  const nameBox = $('#name'); nameBox.value = store('name') || ''; nameBox.oninput = () => { store('name', nameBox.value); Room.rename(nameBox.value); };

  // 滑鼠點完把焦點放掉，空白鍵才會是「擲骰」；用 Tab 走過來的不動它
  addEventListener('click', e => { if (e.detail && document.activeElement?.tagName === 'BUTTON' && !$('#ask').classList.contains('on')) document.activeElement.blur(); });
  addEventListener('keydown', e => {
    const box = $('#ask').classList.contains('on');
    if (e.key === 'Escape') return box ? calmDown() : Film.playing ? Film.skip() : shut();
    if (box) { if (e.key === 'Tab') { e.preventDefault(); const [a, b] = $$('#ask button'); (document.activeElement === a ? b : a).focus(); } return; }
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === 'INPUT') return; const free = document.activeElement === body;
    if (/^[1-6]$/.test(e.key)) { const k = e.key - 1; UI.asking === 'keep' ? UI.dice[k].e.click() : UI.asking === 'shop' && $$('.shop')[k]?.click(); }
    else if (free && e.key === ' ') { e.preventDefault(); Film.playing ? Film.skip() : (UI.asking === 'roll' || UI.asking === 'keep') && $('#main').click(); }
    else if (free && e.key === 'Enter') { if (UI.asking === 'keep' || UI.asking === 'shop') $('#skip').click(); else if (UI.asking === 'roll') $('#main').click(); }
  });

  // 玩的時候螢幕別自己暗掉
  let lock = null; async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) Film.skip(); else if (playing()) awake(); });

  addEventListener('click', () => Sound.wake(), true); addEventListener('keydown', () => Sound.wake(), true);   // 按過任何東西就能出聲

  const api = { show, awake, start, clear, home, pick, paint, stand, films, banner, leave, store, get me() { return me; }, set me(i) { me = i; }, get table() { return table; } };

  /* ---- 開場 ---- */
  setTimeout(async () => {   // 等 App 這個名字接好，net.js 才叫得到
    try { await Stage.init($('#stage')); } catch (e) { console.error(e); $('#title').textContent = '打不開'; banner(e.message.includes('瀏覽器') ? e.message : '圖沒載到，檢查網路再試', '再試一次', () => location.reload()); return; }
    if (q.has('fast')) $('#fast').click(); await home(); const code = location.hash.slice(1).toUpperCase();
    if (auto) { me = +q.get('you') || 0; films(); return solo(); } if (q.has('you')) pick(+q.get('you') & 3, false); if (/^[2-9A-Z]{6}$/.test(code)) Room.enter(code);
  });
  addEventListener('hashchange', () => location.reload());
  return api;
})();
