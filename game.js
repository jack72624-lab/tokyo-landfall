/* 東京上陸：規則和數字只有這一份。
   Game.run(view, {seats:[怪獸編號…], human:[座位…], first}) → view 要會的動作都列在 run() 裡，每個都回傳 Promise，規則會等它演完才往下走。
   骰子由這裡決定，畫面只負責停在那一面。開房間時只有房主那台在跑這份，別台只收到「演什麼」。
   p.ai 可以中途改：有人斷線就換電腦接手，回來再還他。 */
const Game = (() => {
  const RULE = {
    seats: [2, 6], hp: 10, goal: 20,
    dice: 6, rolls: 3, same: 3,     // 幾顆骰子、最多丟幾次、幾個一樣才算分（分數＝那個數字，每多一個加 1）
    enter: 1, stay: 2, bay: 5,      // 踏進東京、輪到你時還在、幾隻以上才開東京灣
    sweep: 2, idle: 1,              // 換三張新卡要幾能量、整回合沒買卡拿幾能量
  };
  const FACES = ['1', '2', '3', 'energy', 'claw', 'heart'];

  // like：電腦的個性，數字越大越愛
  const MON = [
    { name: '雷獸', color: '#e0b13a', tall: 3.5, like: { score: .95, claw: 1.35, heart: .9, volt: .8 } },
    { name: '嵐鶴', color: '#c5402b', tall: 4.1, like: { score: 1.2, claw: .9, heart: 1, volt: .9 } },
    { name: '熔岩', color: '#d9713a', tall: 4.1, like: { score: .95, claw: 1.2, heart: 1.2, volt: .9 } },
    { name: '提燈', color: '#3d8f8a', tall: 4.1, like: { score: 1, claw: .95, heart: 1, volt: 1.35 } },
    { name: '大鯰', color: '#2f6f86', tall: 3.4, like: { score: 1.05, claw: 1, heart: 1.25, volt: 1 } },
    { name: '雪角', color: '#8a6f9c', tall: 4, like: { score: 1.1, claw: 1.1, heart: 1, volt: 1.05 } },
  ];

  // keep：買了一直有效；沒有 keep 的買了馬上用掉。順序就是卡圖的順序
  const CARD = {
    claw: { name: '鐵橋利爪', cost: 5, text: '打人時多打 1 點', keep: true },
    armor: { name: '玄武岩甲', cost: 6, text: '被爪子打，少扣 1 血', keep: true },
    spike: { name: '背鰭帶刺', cost: 4, text: '誰打到你，誰扣 1 血', keep: true },
    luck: { name: '手氣正旺', cost: 5, text: '每回合多丟一次', keep: true },
    die7: { name: '第七顆骰', cost: 6, text: '多一顆骰子', keep: true },
    plant: { name: '夜班電廠', cost: 4, text: '每回合多拿 1 能量', keep: true },
    sight: { name: '觀光名勝', cost: 4, text: '湊到三個一樣，多拿 1 分', keep: true },
    grand: { name: '隆重登場', cost: 4, text: '進東京多拿 2 分', keep: true },
    spa: { name: '溫泉常客', cost: 3, text: '補血時多補 1 血', keep: true },
    haggle: { name: '殺價高手', cost: 3, text: '買卡都便宜 1', keep: true },
    home: { name: '東京是我家', cost: 4, text: '守住東京一輪，多拿 1 分', keep: true },
    clinic: { name: '城裡診所', cost: 4, text: '在東京也能補血', keep: true },
    tall: { name: '又長高了', cost: 4, text: '血最多到 12，並補 2 血', keep: true },
    hunter: { name: '打遍天下', cost: 4, text: '打倒一隻，拿 3 分', keep: true },
    save: { name: '省吃儉用', cost: 2, text: '沒買卡的回合，多拿 1 能量', keep: true },
    tea: { name: '電廠早茶', cost: 4, text: '馬上拿 7 能量' },
    train: { name: '電車散步', cost: 3, text: '馬上拿 2 分' },
    news: { name: '頭版頭條', cost: 6, text: '馬上拿 4 分' },
    bath: { name: '泡湯半日', cost: 3, text: '馬上補 3 血' },
    lights: { name: '探照燈隊', cost: 5, text: '其他怪獸都扣 2 血' },
    jets: { name: '戰機誤傷', cost: 4, text: '拿 4 分，自己扣 3 血' },
    dark: { name: '大停電', cost: 3, text: '別人的能量都剩一半' },
    shove: { name: '閃開', cost: 4, text: '趕走東京那隻，換你進去' },
    extra: { name: '加班', cost: 6, text: '馬上再玩一個回合' },
  };

  const has = (p, c) => p.cards.includes(c), top = p => RULE.hp + (has(p, 'tall') ? 2 : 0), price = (p, c) => Math.max(0, CARD[c].cost - (has(p, 'haggle') ? 1 : 0));
  const count = faces => { const c = {}; FACES.forEach(f => c[f] = 0); faces.forEach(f => c[f]++); return c; };
  const inside = (G, p) => G.tokyo === p.i || G.bay === p.i;
  // 為什麼不能買：'' 就是可以買
  const block = (G, p, c) => price(p, c) > p.volt ? `差 ${price(p, c) - p.volt} 能量` : c === 'jets' && p.hp <= 3 ? '血不夠扣' : c === 'shove' && G.tokyo === p.i ? '你就在東京' : '';

  // 骰子值多少：幾分（一組一組，畫面要一組一組演）、打幾下、補幾血、拿幾能量
  function worth(c, p) {
    const sets = ['1', '2', '3'].filter(f => c[f] >= RULE.same).map(f => ({ face: f, score: +f + c[f] - RULE.same }));
    if (sets.length && has(p, 'sight')) sets.forEach(s => s.score++);
    return { sets, score: sets.reduce((s, x) => s + x.score, 0), hit: c.claw ? c.claw + (has(p, 'claw') ? 1 : 0) : 0, heal: c.heart ? c.heart + (has(p, 'spa') ? 1 : 0) : 0, volt: c.energy };
  }
  const hurt = (n, q) => Math.max(0, n - (has(q, 'armor') ? 1 : 0));

  function run(view, opt = {}) {
    const rnd = opt.rnd || Math.random, seats = opt.seats || [0, 1, 2, 3], human = opt.human || [], first = opt.first ?? Math.floor(rnd() * seats.length), pick = a => a[Math.floor(rnd() * a.length)];
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const deck = shuffle(Object.keys(CARD)), used = [];
    const G = {
      P: seats.map((mon, i) => ({ i, mon, ai: !human.includes(i), hp: RULE.hp, score: 0, volt: 0, cards: [], dead: false })),
      tokyo: null, bay: null, turn: first, round: 1, dice: [], left: 0, shop: deck.splice(0, 3), winner: null, how: '',
    };
    const alive = () => G.P.filter(p => !p.dead), like = p => MON[p.mon].like;
    const deal = () => { if (!deck.length) deck.push(...shuffle(used.splice(0))); return deck.shift() || null; };
    const over = () => {
      if (G.winner) return true;
      const score = [G.P[G.turn], ...G.P].find(p => !p.dead && p.score >= RULE.goal), last = alive();
      if (score) { G.winner = score; G.how = 'score'; } else if (last.length === 1) { G.winner = last[0]; G.how = 'last'; }
      return !!G.winner;
    };
    const targets = p => alive().filter(q => q !== p && inside(G, p) !== inside(G, q));

    /* ---- 電腦怎麼想 ---- */
    function value(c, p) {
      const w = worth(c, p), k = like(p), home = inside(G, p);
      let v = w.score * k.score + (p.score + w.score >= RULE.goal ? 50 : 0);
      if (w.hit) targets(p).forEach(q => { const d = hurt(w.hit, q); v += Math.min(d, q.hp) * k.claw * .7 + (d >= q.hp ? 3 : 0) + (q.score >= RULE.goal - 5 ? d * .5 : 0); });
      if (!home || has(p, 'clinic')) v += Math.min(w.heal, top(p) - p.hp) * (p.hp <= 3 ? 2 : p.hp <= 6 ? 1.1 : .4) * k.heart;
      return v + w.volt * .55 * k.volt + (c['1'] === 2 ? .1 : 0) + (c['2'] === 2 ? .2 : 0) + (c['3'] === 2 ? .3 : 0);
    }
    // 每一種留法都試，缺的顆數隨機補幾十次看平均，挑最好的
    function think(p) {
      const f = G.dice.map(d => d.face), seen = new Set(); let best = -1, keep = null;
      for (let m = 0; m < 1 << f.length; m++) {
        const kept = f.filter((_, k) => m >> k & 1), id = [...kept].sort().join();
        if (seen.has(id)) continue; seen.add(id);
        const miss = f.length - kept.length, tries = miss ? opt.tries || 40 : 1; let sum = 0;
        for (let t = 0; t < tries; t++) sum += value(count([...kept, ...Array.from({ length: miss }, () => pick(FACES))]), p);
        if (sum / tries > best) { best = sum / tries; keep = f.map((_, k) => !!(m >> k & 1)); }
      }
      return keep;
    }
    const flee = p => p.score + RULE.stay >= RULE.goal ? p.hp <= 2 : p.hp <= 3 || (p.hp <= 6 && rnd() < .55);
    function want(p) {
      const rest = alive().filter(q => q !== p), can = G.shop.map((c, k) => ({ c, k })).filter(x => x.c && !block(G, p, x.c)); let best = { k: -1, v: 1 };
      for (const x of can) {
        const card = CARD[x.c], pt = { train: 2, news: 4, jets: 4, shove: 1 }[x.c] || 0;
        const v = pt && p.score + pt >= RULE.goal ? 99 : { bath: Math.min(3, top(p) - p.hp) * (p.hp <= 5 ? 1.6 : .4), lights: rest.length * 1.3 + rest.filter(q => q.hp <= 2).length * 4, dark: rest.reduce((s, q) => s + q.volt / 2, 0) * .35, jets: p.hp > 6 ? 3.2 : .5, news: 4, train: 2.2, shove: p.hp > 5 ? 2.5 : 0, tea: 2.5, extra: 4.5, save: 1.5 }[x.c] ?? card.cost * (p.score > 14 ? .6 : 1);
        if (v > best.v) best = { k: x.k, v };
      }
      if (best.k < 0 && !can.length && p.volt >= RULE.sweep + 6 && rnd() < .5) return 3;
      return best.k;
    }

    /* ---- 一個回合 ---- */
    const leave = q => { if (G.tokyo === q.i) G.tokyo = null; if (G.bay === q.i) G.bay = null; };
    const lose = (q, n) => { q.hp = Math.max(0, q.hp - n); if (!q.hp) { q.dead = true; leave(q); } };
    // 誰倒了：先演，再看東京灣要不要關
    async function fallen(p, list) {
      for (const q of list) if (q.dead) {
        used.push(...q.cards); q.cards = []; await view.die(q);
        if (p && !p.dead && has(p, 'hunter')) { p.score += 3; await view.bonus(p, 3); }
      }
      if (alive().length < RULE.bay && G.bay !== null) { const q = G.P[G.bay]; G.bay = null; await view.leave(q); }
    }
    async function enter(p, spot) {
      const n = RULE.enter + (has(p, 'grand') ? 2 : 0);
      if (!p.ai) await view.askEnter(p, spot);
      leave(p); G[spot] = p.i; p.score += n; await view.enter(p, spot, n);
    }
    const room = () => G.tokyo === null ? 'tokyo' : alive().length >= RULE.bay && G.bay === null ? 'bay' : '';

    async function turn(p) {
      G.turn = p.i; G.dice = Array.from({ length: RULE.dice + (has(p, 'die7') ? 1 : 0) }, () => ({ face: null, keep: false }));
      G.left = RULE.rolls + (has(p, 'luck') ? 1 : 0); let again = false;
      await view.turn(p);
      if (inside(G, p)) { const n = RULE.stay + (has(p, 'home') ? 1 : 0); p.score += n; await view.stay(p, n); if (over()) return; }

      // 丟骰：每丟一次之前都能改要留哪幾顆
      if (!p.ai) await view.askRoll(p);
      while (G.left > 0) {
        const go = G.dice.flatMap((d, k) => d.keep ? [] : [k]);
        if (!go.length) break;
        go.forEach(k => G.dice[k].face = pick(FACES)); G.left--;
        await view.roll(p, go);
        if (!G.left) break;
        const more = p.ai || await view.askKeep(p);      // 玩家直接改 G.dice[k].keep，回傳 false＝不丟了；太久沒回會變成 p.ai，就由電腦挑
        if (p.ai) { think(p).forEach((k, i) => G.dice[i].keep = k); await view.keep(p); } else if (!more) break;
      }

      const w = worth(count(G.dice.map(d => d.face)), p);
      await view.settle(p);
      for (const s of w.sets) { p.score += s.score; await view.gain(p, s); }
      if (over()) return;
      if (w.heal && inside(G, p) && !has(p, 'clinic')) await view.noisy(p);          // 東京太吵，補不了血
      else if (w.heal) { const n = Math.min(w.heal, top(p) - p.hp); if (n > 0) { p.hp += n; await view.heal(p, n); } }
      const volt = w.volt + (has(p, 'plant') ? 1 : 0); if (volt) { p.volt += volt; await view.power(p, volt, w.volt); }

      // 攻擊：在東京打外面全部，在外面打東京裡的
      if (w.hit) {
        const to = targets(p).map(q => ({ q, n: hurt(w.hit, q) }));
        if (to.length) {
          for (const t of to) lose(t.q, t.n);
          const back = Math.min(p.hp - 1, to.filter(t => t.n && has(t.q, 'spike')).length);   // 被刺最多扣到剩 1，不然會同時倒光、沒人贏
          const spots = to.filter(t => !t.q.dead && t.n && inside(G, t.q)).map(t => t.q);
          await view.hit(p, to, w.hit);
          if (back) { lose(p, back); await view.thorn(p, back); }
          await fallen(p, to.map(t => t.q)); if (over()) return;
          // 東京裡被打的，可以選擇退出去
          for (const q of spots) if (inside(G, q)) {
            let go = !q.ai && await view.askYield(q, p); if (q.ai) go = flee(q);
            if (go) { leave(q); await view.leave(q); } else await view.hold(q);
          }
        } else await view.miss(p);
      }
      if (!inside(G, p) && room()) { await enter(p, room()); if (over()) return; }

      // 買能力卡
      let bought = 0;
      for (let n = 0; n < 12; n++) {
        const can = G.shop.some(c => c && !block(G, p, c)) || p.volt >= RULE.sweep;
        const k = !can ? -1 : p.ai ? want(p) : await view.askShop(p);
        if (k === 3 && p.volt >= RULE.sweep) { p.volt -= RULE.sweep; used.push(...G.shop.filter(Boolean)); G.shop = [deal(), deal(), deal()]; await view.sweep(p); continue; }
        const c = G.shop[k]; if (!c || block(G, p, c)) break;   // -1＝不買；亂給的編號、買不起的也當不買
        p.volt -= price(p, c); bought++; G.shop[k] = null;
        if (CARD[c].keep) p.cards.push(c); else used.push(c);
        const was = { hp: p.hp, volt: p.volt, score: p.score }, rest = alive().filter(q => q !== p); let hits = null;
        if (c === 'tall') p.hp = Math.min(top(p), p.hp + 2); if (c === 'bath') p.hp = Math.min(top(p), p.hp + 3);
        if (c === 'tea') p.volt += 7; if (c === 'dark') rest.forEach(q => q.volt = Math.floor(q.volt / 2)); if (c === 'extra') again = true;
        if (c === 'train') p.score += 2; if (c === 'news') p.score += 4; if (c === 'jets') { p.score += 4; p.hp -= 3; }
        if (c === 'lights') { hits = rest.map(q => ({ q, n: Math.min(2, q.hp) })); hits.forEach(t => lose(t.q, t.n)); }
        const back = c === 'shove' && G.tokyo !== null ? G.P[G.tokyo] : null; if (back) leave(back);
        G.shop[k] = deal();
        await view.buy(p, c, k, { hp: p.hp - was.hp, volt: p.volt - was.volt, score: p.score - was.score });
        if (hits) { await view.hit(p, hits, 2); await fallen(p, rest); }
        if (back) await view.leave(back);
        if (c === 'shove') await enter(p, 'tokyo');
        if (over()) return;
      }
      if (!bought) { const n = RULE.idle + (has(p, 'save') ? 1 : 0); p.volt += n; await view.idle(p, n); }
      return again;
    }

    return (async () => {
      await view.begin(G);
      for (let i = first; ; i = (i + 1) % G.P.length) {
        if (i === first && G.dice.length) G.round++;
        while (!G.P[i].dead && !over() && await turn(G.P[i]));
        if (over()) break;
      }
      await view.win(G.winner, G.how);
      return G;
    })();
  }
  return { RULE, FACES, MON, CARD, count, worth, block, price, top, inside, run };
})();
if (typeof module !== 'undefined') module.exports = Game;
