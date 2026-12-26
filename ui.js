/* 介面：名牌、骰子、能力卡、按鈕，還有「每一件事怎麼演」。
   規則那邊發生一件事，就變成一個 { a:動作, d:內容, s:當下整桌的狀態 }，房主和朋友的畫面都是照這個演。
   朋友傳來的名字只用 textContent 放，不會被當成程式。 */
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
const PATH = {
  tower: 'M-0.09 -0.62L0.09 -0.62L0.16 -0.12L-0.16 -0.12ZM-0.30 0L0.30 0L0.30 -0.09L-0.30 -0.09ZM-0.19 0.04L-0.03 0.04L-0.20 0.62L-0.46 0.62ZM0.03 0.04L0.19 0.04L0.46 0.62L0.20 0.62ZM-0.03 -0.62L0.03 -0.62L0.03 -0.80L-0.03 -0.80Z',
  shrine: 'M-0.40 -0.10L0.40 -0.10L0.40 -0.40L0.28 -0.54L-0.28 -0.54L-0.40 -0.40ZM-0.40 0.34L-0.24 0.34L-0.24 -0.06L-0.40 -0.06ZM0.24 0.34L0.40 0.34L0.40 -0.06L0.24 -0.06ZM-0.20 0.34L0.20 0.34L0.20 0.10L-0.20 0.10ZM-0.30 0.42L-0.14 0.42L-0.34 0.66L-0.50 0.66ZM0.14 0.42L0.30 0.42L0.50 0.66L0.34 0.66Z',
  bridge: 'M-0.70 0.34L0.70 0.34L0.70 0.20L-0.70 0.20ZM-0.40 0.62L-0.28 0.62L-0.28 -0.50L-0.40 -0.50ZM0.28 0.62L0.40 0.62L0.40 -0.50L0.28 -0.50ZM-0.70 0.08L-0.63 -0.04L-0.63 0.05L-0.70 0.17ZM-0.63 -0.04L-0.56 -0.15L-0.56 -0.06L-0.63 0.05ZM-0.56 -0.15L-0.49 -0.26L-0.49 -0.17L-0.56 -0.06ZM-0.49 -0.26L-0.42 -0.37L-0.42 -0.28L-0.49 -0.17ZM-0.42 -0.37L-0.35 -0.48L-0.35 -0.39L-0.42 -0.28ZM-0.35 -0.48L-0.28 -0.28L-0.28 -0.19L-0.35 -0.39ZM-0.28 -0.28L-0.21 -0.14L-0.21 -0.05L-0.28 -0.19ZM-0.21 -0.14L-0.14 -0.03L-0.14 0.06L-0.21 -0.05ZM-0.14 -0.03L-0.07 0.03L-0.07 0.12L-0.14 0.06ZM-0.07 0.03L0.00 0.05L0.00 0.14L-0.07 0.12ZM0.00 0.05L0.07 0.03L0.07 0.12L0.00 0.14ZM0.07 0.03L0.14 -0.03L0.14 0.06L0.07 0.12ZM0.14 -0.03L0.21 -0.14L0.21 -0.05L0.14 0.06ZM0.21 -0.14L0.28 -0.28L0.28 -0.19L0.21 -0.05ZM0.28 -0.28L0.35 -0.48L0.35 -0.39L0.28 -0.19ZM0.35 -0.48L0.42 -0.37L0.42 -0.28L0.35 -0.39ZM0.42 -0.37L0.49 -0.26L0.49 -0.17L0.42 -0.28ZM0.49 -0.26L0.56 -0.15L0.56 -0.06L0.49 -0.17ZM0.56 -0.15L0.63 -0.04L0.63 0.05L0.56 -0.06ZM0.63 -0.04L0.70 0.08L0.70 0.17L0.63 0.05Z',
  claw: 'M-0.16 -0.64L-0.34 -0.10L-0.58 0.62L-0.46 -0.10ZM0.22 -0.64L0.04 -0.10L-0.20 0.62L-0.08 -0.10ZM0.60 -0.64L0.42 -0.10L0.18 0.62L0.30 -0.10Z',
  heart: 'M-0.17 0.58L0.17 0.58L0.17 -0.58L-0.17 -0.58ZM-0.58 0.17L0.58 0.17L0.58 -0.17L-0.58 -0.17Z',
  volt: 'M0.60 0L0.30 -0.52L-0.30 -0.52L-0.60 0L-0.30 0.52L0.30 0.52ZM0.20 0.35L-0.20 0.35L-0.40 0L-0.20 -0.35L0.20 -0.35L0.40 0ZM0.20 0L0.10 -0.17L-0.10 -0.17L-0.20 0L-0.10 0.17L0.10 0.17Z',
};
const INK = { tower: '#ffa35c', shrine: '#ffa35c', bridge: '#ffa35c', claw: '#ff6a55', heart: '#7ee0a0', volt: '#a9d4ff' };
const icon = f => `<svg viewBox="-.85 -.85 1.7 1.7" fill="${INK[f]}" color="${INK[f]}" aria-hidden="true"><path d="${PATH[f]}"/></svg>`;

const UI = (() => {
  const { MON, CARD, FACES, FACE_NAME, RULE } = Game, body = document.body, calm = matchMedia('(prefers-reduced-motion:reduce)');
  let S = null, me = -1, owner = ['', '', '', ''], speed = 1, fast = false, gen = 0;
  const wait = ms => new Promise(r => setTimeout(r, ms / speed)), nm = i => i === me ? '你' : MON[i].name;
  const done = (a, ms) => Promise.race([a.finished.catch(() => { }), new Promise(r => setTimeout(r, ms + 80))]);   // 分頁在背景時動畫不會自己結束，時間到就當它演完
  const mode = m => { body.dataset.mode = m; }, say = t => { $('#say').textContent = t; };

  /* ---- 名牌 ---- */
  const tags = MON.map((m, i) => {
    const e = Object.assign(document.createElement('button'), { className: 'tag pick', type: 'button' }); e.style.setProperty('--c', m.color); e.style.setProperty('--n', i);
    e.innerHTML = `<b><span></span><em></em></b><div class="hp">${'<i></i>'.repeat(RULE.hp)}</div><div class="pt"><span class="sc"></span><span class="vo">${icon('volt')}<i style="font-style:normal"></i></span></div>`;
    e.querySelector('b span').textContent = m.name; $('#tags').append(e); return { e, em: e.querySelector('em'), hp: [...e.querySelectorAll('.hp i')], sc: e.querySelector('.sc'), vo: e.querySelector('.vo i') };
  });
  function sync(i, s = S) {
    if (i === undefined) return MON.forEach((_, k) => sync(k, s)); if (!s) return; const p = s.P[i], t = tags[i];
    t.hp.forEach((h, k) => h.classList.toggle('on', k < p.hp)); t.sc.textContent = `${p.score} 分`; t.vo.textContent = p.volt; t.e.classList.toggle('out', p.dead); t.e.classList.toggle('in', s.tokyo === i); t.e.classList.toggle('now', s.turn === i && !p.dead);
    t.e.setAttribute('aria-label', `${MON[i].name}，${owner[i]}，體力 ${p.hp}，${p.score} 分，能量 ${p.volt}${s.tokyo === i ? '，在東京' : ''}${p.dead ? '，出局' : ''}`);
  }
  function setOwner(list) { owner = list; tags.forEach((t, i) => t.em.textContent = list[i]); }
  Stage.onFrame = () => {   // 名牌跟著頭頂走；手機排在上面，交給 CSS
    if (Stage.tall) { if (tags[0].at) tags.forEach(t => { t.e.style.transform = ''; t.at = ''; }); return; }
    const home = body.dataset.mode === 'home', B = tags.map((t, i) => { const b = Stage.box(i), w = t.e.offsetWidth, h = t.e.offsetHeight; return { x: b.cx - (home ? w * .32 : w / 2), y: Math.max(66, b.y - h - 6), w, h }; });
    const top = S ? S.tokyo : -1; B.forEach((b, i) => { if (i === top) return; const c = B[top]; if (c && Math.abs(b.x - c.x) < (b.w + c.w) / 2 && Math.abs(b.y - c.y) < c.h) b.x = c.x + (b.x < c.x ? -1 : 1) * (b.w + 12); });
    B.forEach((b, i) => { const at = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px)`; if (tags[i].at !== at) tags[i].e.style.transform = tags[i].at = at; });
  };

  /* ---- 浮出來的數字、飛過去的圖示 ---- */
  function num(i, text, color) {
    const b = Stage.box(i), e = document.createElement('b'); e.textContent = text; e.style.color = color; $('#nums').append(e); const x = b.cx - e.offsetWidth / 2, y = b.y + b.h * .32;
    e.animate([{ transform: `translate(${x}px,${y + 14}px) scale(.6)`, opacity: 0 }, { transform: `translate(${x}px,${y}px) scale(1.15)`, opacity: 1, offset: .16 }, { transform: `translate(${x}px,${y - 10}px)`, opacity: 1, offset: .6 }, { transform: `translate(${x}px,${y - 46}px)`, opacity: 0 }], { duration: 1150 / speed, easing: 'cubic-bezier(.2,.7,.2,1)' }).finished.then(() => e.remove(), () => e.remove());
  }
  async function fly(ks, i) {
    const t = tags[i].e.getBoundingClientRect(), to = [t.left + t.width * .4, t.top + t.height * .6];
    await Promise.all(ks.map(async (k, n) => { const r = dice[k].e.getBoundingClientRect(), h = document.createElement('div'); h.innerHTML = icon(S.dice[k].face); const v = h.firstChild; v.style.width = v.style.height = r.width * .8 + 'px'; $('#nums').append(v); dice[k].e.classList.add('dim');
      const a = `translate(${r.left + r.width * .1}px,${r.top + r.height * .1}px)`, mid = `translate(${(r.left + to[0]) / 2}px,${Math.min(r.top, to[1]) - 30}px)`; await done(v.animate([{ transform: a }, { transform: `${a} scale(1.3)`, offset: .2 }, { transform: `${mid} scale(.9)`, offset: .6 }, { transform: `translate(${to[0]}px,${to[1]}px) scale(.3)`, opacity: .4 }], { duration: 560 / speed, delay: n * 60 / speed, easing: 'ease-in-out', fill: 'both' }), (560 + n * 60) / speed); v.remove(); }));
  }

  /* ---- 骰子：真的六面，停在規則給的那一面 ---- */
  const SIDE = [[0, 0], [0, 180], [0, 90], [0, -90], [90, 0], [-90, 0]], TURN = [[0, 0], [0, 180], [0, -90], [0, 90], [-90, 0], [90, 0]];   // 每一面貼在哪、要轉多少才朝前
  const dice = Array.from({ length: RULE.dice }, (_, k) => {
    const e = Object.assign(document.createElement('button'), { className: 'die none', type: 'button', disabled: true }); e.innerHTML = `<span class="hop"><span class="cube">${FACES.map((f, n) => `<i style="transform:rotateX(${SIDE[n][0]}deg) rotateY(${SIDE[n][1]}deg) translateZ(calc(var(--d)/2))">${icon(f)}</i>`).join('')}</span></span>`;
    $('#dice').append(e); const d = { e, c: e.querySelector('.cube'), h: e.querySelector('.hop'), r: [0, 0, 0] }; d.c.style.transform = 'translateZ(calc(var(--d)/-2))'; e.onclick = () => flip(k); return d;
  });
  const turn3 = (r, z = 0) => `translateZ(calc(var(--d)/-2)) rotateX(${r[0]}deg) rotateY(${r[1]}deg) rotateZ(${z}deg)`;
  function face(k, f) { const d = dice[k]; d.e.classList.toggle('none', !f); d.r = f ? [...TURN[FACES.indexOf(f)]] : [0, 0]; d.c.style.transform = turn3(d.r); }
  function showDice(s) { s.dice.forEach((x, k) => { face(k, x.face); dice[k].e.setAttribute('aria-pressed', !!x.keep); dice[k].e.classList.remove('dim'); dice[k].e.setAttribute('aria-label', x.face ? FACE_NAME[x.face] : '還沒擲'); }); }
  async function rollDice(go, s) {
    Sound.play('dice', { duck: .8 });
    await Promise.all(go.map(async (k, n) => {
      const d = dice[k], f = s.dice[k].face, end = TURN[FACES.indexOf(f)]; d.e.setAttribute('aria-pressed', false); d.e.classList.remove('none', 'dim'); const spin = [end[0] - 720 - 360 * (n % 2), end[1] + 540 + 360 * ((n + 1) % 2) - 180]; d.r = [...end]; d.c.style.transform = turn3(end); d.e.setAttribute('aria-label', FACE_NAME[f]);
      if (calm.matches) return wait(200);
      const ms = (880 + n * 55) / speed, x = (n - 2.5) * -34 + Math.random() * 30, up = innerHeight * .2;
      d.h.animate([{ transform: `translate(${x}px,${up}px) rotateX(-13deg)`, opacity: 0 }, { transform: `translate(${x * .55}px,-${up * .62}px) rotateX(-13deg)`, opacity: 1, offset: .28, easing: 'ease-in' }, { transform: 'translate(0,0) rotateX(-13deg)', offset: .58, easing: 'ease-out' }, { transform: `translate(0,-${up * .16}px) rotateX(-13deg)`, offset: .73, easing: 'ease-in' }, { transform: 'translate(0,0) rotateX(-13deg)', offset: .88 }, { transform: 'translate(0,0) rotateX(-13deg)' }], { duration: ms });
      await done(d.c.animate([{ transform: turn3(spin, 40) }, { transform: turn3(end, 0) }], { duration: ms * .9, easing: 'cubic-bezier(.15,.55,.35,1)' }), ms);
    })); await wait(120);
  }

  /* ---- 能力卡 ---- */
  const shops = [0, 1, 2].map(k => { const e = Object.assign(document.createElement('button'), { className: 'shop', type: 'button', disabled: true }); e.innerHTML = `<u>${icon('volt')}<i style="font-style:normal"></i><small></small></u><b></b><span></span>`; e.onclick = () => answer(k); $('#shop').append(e); return e; });
  function drawShop(s, buying = false) {
    shops.forEach((e, k) => { const c = CARD[s.shop[k]], v = me >= 0 ? s.P[me].volt : 0; e.classList.toggle('gone', !c); if (!c) return e.disabled = true; const can = buying && c.cost <= v; e.classList.toggle('can', can); e.disabled = !can;
      e.querySelector('u i').textContent = c.cost; e.querySelector('u small').textContent = buying && !can ? `差 ${c.cost - v}` : ''; e.querySelector('b').textContent = c.name; e.querySelector('span').textContent = c.text; });
  }

  /* ---- 問玩家 ---- */
  let reply = null, asking = '', keep = [], clock = null;
  const btn = (id, on, text, small) => { const e = $(id); e.classList.toggle('on', !!on); if (text) { e.textContent = text; if (small) e.append(Object.assign(document.createElement('small'), { textContent: small })); } };
  function quiet() { asking = ''; ['#main', '#skip', '#yes', '#no'].forEach(b => btn(b, false)); dice.forEach(d => d.e.disabled = true); if (S) drawShop(S); clock?.cancel(); clock = null; $('#clock').classList.remove('on'); }
  function answer(v) { if (!reply) return; const r = reply; reply = null; quiet(); r(v); }
  function flip(k) { if (asking !== 'keep') return; keep[k] = !keep[k]; dice[k].e.setAttribute('aria-pressed', keep[k]); paintKeep(); }
  function paintKeep() { const all = keep.every(Boolean); $('#main').disabled = all; btn('#main', true, all ? '全部留下了' : '再擲一次', all ? '' : `剩 ${S.left}`); }
  // kind：roll 擲骰／keep 留骰／yield 讓位／shop 買能力。limit：幾秒內要回（有朋友在時才給）
  function ask(kind, s, limit) {
    S = s; quiet(); asking = kind; $('#main').disabled = false;
    if (kind === 'roll') { say('你的回合'); btn('#main', true, '擲骰'); }
    else if (kind === 'keep') { keep = s.dice.map(d => d.keep); dice.forEach(d => d.e.disabled = false); say('點骰子留下'); paintKeep(); btn('#skip', true, '就這樣'); }
    else if (kind === 'yield') { say(`體力剩 ${s.P[me].hp}，讓出東京？`); btn('#yes', true); btn('#no', true); }
    else { say('買能力'); drawShop(s, true); btn('#skip', true, '不買'); }
    if (limit) { $('#clock').classList.add('on'); clock = $('#clock').animate([{ transform: 'none', background: '#a9d4ff' }, { background: '#a9d4ff', offset: .75 }, { transform: 'scaleX(0)', background: '#ff6a55' }], { duration: limit * 1000 }); }
    return new Promise(r => reply = r);
  }
  $('#main').onclick = () => asking === 'roll' ? answer(true) : asking === 'keep' && answer({ go: true, keep: [...keep] });
  $('#skip').onclick = () => asking === 'keep' ? answer({ go: false, keep: [...keep] }) : asking === 'shop' && answer(-1);
  $('#yes').onclick = () => asking === 'yield' && answer(true); $('#no').onclick = () => asking === 'yield' && answer(false);

  /* ---- 每一件事怎麼演 ---- */
  const used = (s, f) => s.dice.flatMap((d, k) => d.face === f ? [k] : []);
  const ACT = {
    async begin(d, s) { mode('play'); say(''); showDice({ dice: s.P.map(() => 0).concat(0, 0).map(() => ({ face: null })) }); MON.forEach((_, i) => { const m = Stage.M[i]; Object.assign(m, { alpha: 1, gray: 0, lean: 0, jump: 0, flash: 0 }); Stage.pose(i, 'stand'); Stage.move(i, 'home', 900); }); Stage.weather(null); drawShop(s); await wait(900); },
    async turn({ p }, s) { showDice(s); drawShop(s); Stage.active = p; say(p === me ? '你的回合' : `${nm(p)}的回合`); await wait(p === me ? 250 : 480); },
    async stay({ p, n }) { say(p === me ? '你守住東京' : `${nm(p)}守住東京`); num(p, `+${n}`, INK.tower); Stage.flash(.4); await wait(850); },
    async wait({ p, kind }) { if (p !== me) say(`等${owner[p] || MON[p].name}${{ roll: '擲骰', keep: '選骰子', yield: '決定讓不讓', shop: '選能力' }[kind]}`); },
    async roll({ p, go }, s) { say(p === me ? '' : `${nm(p)}擲骰`); await rollDice(go, s); if (p !== me) await wait(140); },
    async keep({ p }, s) { s.dice.forEach((d, k) => dice[k].e.setAttribute('aria-pressed', !!d.keep)); if (p !== me) await wait(420); },
    async settle({ p, w }, s) { const on = new Set(w.sets.flatMap(x => x.faces)); on.add('claw').add('volt'); if (s.tokyo !== p) on.add('heart'); s.dice.forEach((d, k) => { dice[k].e.setAttribute('aria-pressed', false); dice[k].e.classList.toggle('dim', !on.has(d.face)); }); await wait(380); },
    async gain({ p, s: x }, s) { const ks = x.faces.length > 1 ? x.faces.map(f => used(s, f)[0]) : used(s, x.faces[0]); say(x.faces.length > 1 ? '三種地標各一' : `${FACE_NAME[x.faces[0]]} ${x.n} 個`); await fly(ks, p); sync(p, s); num(p, `+${x.score}`, INK.tower); await wait(420); },
    async heal({ p, n }, s) { say(n ? '恢復體力' : '體力已滿'); if (n) { await fly(used(s, 'heart'), p); sync(p, s); num(p, `+${n}`, INK.heart); } await wait(380); },
    async noisy(d, s) { say('在東京不能恢復體力'); used(s, 'heart').forEach(k => { dice[k].e.classList.add('dim'); dice[k].h.animate([-6, 6, -4, 4, 0].map(x => ({ transform: `translateX(${x}px) rotateX(-13deg)` })), { duration: 300 / speed }); }); await wait(620); },
    async power({ p, n }, s) { say(`能量 +${n}`); await fly(used(s, 'volt'), p); sync(p, s); await wait(240); },
    async miss(d, s) { say('東京沒有對手，揮空'); used(s, 'claw').forEach(k => dice[k].e.classList.add('dim')); await wait(620); },
    // 打中：先播整支影片，再回到台上看每一隻扣多少
    async hit({ p, list, n }, s) {
      const to = list.map(x => x.q), star = to.includes(me) ? me : list.reduce((a, b) => b.n > a.n ? b : a).q, others = to.filter(q => q !== star), show = () => list.forEach(({ q, n }) => { sync(q, s); num(q, n ? `-${n}` : '擋下', n ? INK.claw : '#fff'); });
      say(`${nm(p)}出手`); used(s, 'claw').forEach(k => dice[k].e.classList.add('dim')); let stop; const side = Stage.M[star].x >= Stage.M[p].x ? 1 : -1;
      const seen = !fast && await Film.play(`hit-${MON[p].key}-${MON[star].key}`, { onStart: async at => { stop = await Sound.play('hit', { from: at, still: true, duck: .5 }); } });
      if (seen) { if (seen === 'skip') stop?.(.4); Stage.shake(5 + n); show(); await Stage.reel(to, side); }
      else await Stage.strike(p, [star, ...others], () => { Sound.play('hit', { from: .6 }); Stage.shake(6 + n * 2); Stage.flash(.7, 260); show(); });
      await wait(260);
    },
    async thorn({ p, n }, s) { say('反震甲殼'); sync(p, s); num(p, `-${n}`, INK.claw); Stage.shake(4); await Stage.reel([p], Stage.M[p].x > innerWidth / 2 ? 1 : -1); },
    async die({ q }, s) { say(q === me ? '你倒下了' : `${nm(q)}倒下了`); sync(q, s); Stage.pose(q, 'hurt'); const m = Stage.M[q]; Stage.shake(10); await Stage.to(m, { lean: .28, jump: -m.h * .1, gray: 1, alpha: .0 }, 1100, 'in'); if (Stage.where[q] === 'tokyo') { Stage.where[q] = 'home'; Stage.weather(null); } await wait(300); },
    async hold({ q }) { say(q === me ? '你留在東京' : `${nm(q)}不走`); await Stage.to(q, { h: Stage.M[q].h * 1.05 }, 160, 'out'); await Stage.to(q, { h: Stage.M[q].h / 1.05 }, 300); await wait(160); },
    async leave({ q }, s) { say(q === me ? '你讓出東京' : `${nm(q)}讓出東京`); sync(q, s); Stage.weather(null); await Stage.move(q, 'home', 620); },
    async enter({ p, n }, s) {
      say(p === me ? '你踏進東京' : `${nm(p)}踏進東京`); const k = MON[p].key; let stop = [];
      const boom = () => { Stage.shake(16); Sound.play(k, { duck: .5, gain: .9 }).then(f => stop.push(f)); };
      const seen = !fast && await Film.play(`enter-${k}`, { caption: `${MON[p].name}踏進東京`, color: MON[p].color, cues: [[2.0, boom]], onStart: async at => stop.push(await Sound.play('enter', { from: 3.1 + at, fade: 4.2 })) });
      Stage.weather(k); sync(undefined, s); if (seen) { if (seen === 'skip') stop.forEach(f => f(.4)); const m = Stage.M[p]; Stage.where[p] = 'tokyo'; Object.assign(m, Stage.spot(p, 'tokyo')); Stage.shake(5); }
      else { await Stage.to(p, { jump: Stage.M[p].h * .3 }, 220, 'out'); Stage.move(p, 'tokyo', 420); await Stage.to(p, { jump: 0 }, 420, 'in'); Sound.play('enter', { from: 3.88, fade: 2 }); boom(); Stage.flash(.6); }
      num(p, `+${n}`, INK.tower); await wait(760);
    },
    async buy({ p, c, k, h }, s) { say(`${nm(p)}取得${CARD[c].name}`); shops[k].classList.add('gone'); const f = Stage.M[p]; f.flash = .5; Stage.to(f, { flash: 0 }, 500, 'out'); if (h) num(p, `+${h}`, INK.heart); else if (c === 'news') num(p, '+2', INK.tower); sync(p, s); await wait(420); drawShop(s, false); await wait(420); },
    async win({ p, how }, s) {
      quiet(); say(''); Stage.active = -1; MON.forEach((_, i) => i !== p && !s.P[i].dead && Stage.to(i, { alpha: .25 }, 600)); await Stage.move(p, 'tokyo', 700); Stage.weather(MON[p].key); Stage.flash(1, 900); Stage.shake(12); Sound.play(MON[p].key, { gain: 1 });
      $('#end h2').textContent = how === 'score' ? `${MON[p].name}拿下東京` : `最後一隻，${MON[p].name}`; $('#end p').textContent = `${owner[p] ? owner[p] + '，' : ''}${s.P[p].score} 分，第 ${s.round} 回合`; mode('end'); window.DONE = { who: MON[p].name, how, round: s.round }; setTimeout(() => $('#replay').offsetParent && $('#replay').focus({ preventScroll: true }), 900);
    },
  };

  // 中途接上（重新連線）：直接擺成現在的樣子
  function restore(s) {
    S = s; gen++; mode('play'); quiet(); showDice(s); drawShop(s); say(''); MON.forEach((_, i) => { const m = Stage.M[i], w = s.tokyo === i ? 'tokyo' : 'home'; Stage.where[i] = w; Object.assign(m, Stage.spot(i, w), { alpha: s.P[i].dead ? 0 : 1, gray: 0, lean: 0, jump: 0 }); m.want = m.pose = 'stand'; m.mix = 1; }); Stage.weather(s.tokyo === null ? null : MON[s.tokyo].key); Stage.active = s.turn; sync();
  }
  async function play(ev) { const g = gen; S = ev.s; if (['turn', 'leave', 'win'].includes(ev.a)) sync(undefined, S); await ACT[ev.a]?.(ev.d, ev.s); if (g === gen && ev.a !== 'wait') sync(undefined, ev.s); }

  return {
    play, ask, restore, setOwner, sync, say, mode, tags, quiet, cancel() { reply = null; quiet(); }, get asking() { return asking; }, get state() { return S; }, get owner() { return owner; },
    set me(i) { me = i; }, get me() { return me; }, reset() { S = null; gen++; reply = null; quiet(); say(''); window.DONE = null; tags.forEach(t => t.e.classList.remove('in', 'out', 'now')); },
    set fast(v) { fast = v; speed = Stage.speed = v ? 2.2 : 1; if (v) Film.skip(); }, get fast() { return fast; }, set speed(v) { speed = Stage.speed = v; }, dice,
  };
})();
