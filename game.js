/* 東京上陸：規則和數字只有這一份。
   Game.run(view, {human:[座位…], first}) → view 要會的動作都列在 run() 裡，每個都回傳 Promise，規則會等它演完才往下走。
   骰子由這裡決定，畫面只負責停在那一面。開房間時只有房主那台在跑這份，別台只收到「演什麼」。
   p.ai 可以中途改：有人斷線就換電腦接手，回來再還他。 */
const Game = (() => {
  const RULE = {
    hp: 8, goal: 15,              // 體力、幾分就贏
    dice: 6, rolls: 3,            // 幾顆骰子、最多丟幾次
    same: 3, set: 2, more: 1, combo: 1,   // 幾個一樣才算、算幾分、每多一個加幾分、三種地標各一加幾分
    enter: 1, stay: 2,            // 踏進東京、輪到你時還在東京
    lead: [0, 1, 2, 3],           // 第幾個動的先拿幾格能量，補先手的便宜
  };
  const LAND = ['tower', 'shrine', 'bridge'];
  const FACES = [...LAND, 'claw', 'heart', 'volt'];
  const FACE_NAME = { tower: '鐵塔', shrine: '神社', bridge: '大橋', claw: '爪痕', heart: '體力', volt: '能量' };

  // like：電腦的個性，數字越大越愛丟那一種
  const MON = [
    { key: 'lamp', name: '提燈', color: '#9df5c6', like: { land: 1.15, claw: 1, heart: 1, volt: .9 } },
    { key: 'raiju', name: '雷獸', color: '#8fc4ff', like: { land: .95, claw: 1.35, heart: .9, volt: .8 } },
    { key: 'lava', name: '熔岩', color: '#ff7a3d', like: { land: 1, claw: 1, heart: 1.3, volt: 1 } },
    { key: 'namazu', name: '大鯰', color: '#ffc061', like: { land: 1, claw: .9, heart: 1, volt: 1.4 } },
  ];

  // keep：買了一直有效；沒有 keep 的買了馬上用掉
  const CARD = {
    again: { name: '連擊本能', cost: 4, text: '多丟一次', keep: true },
    spike: { name: '反震甲殼', cost: 3, text: '打你的扣 1', keep: true },
    talon: { name: '裂地之爪', cost: 5, text: '攻擊多 1', keep: true },
    hide: { name: '深海厚皮', cost: 5, text: '挨打少 1', keep: true },
    hunter: { name: '地標獵手', cost: 4, text: '湊三個多 1 分', keep: true },
    quake: { name: '震撼登場', cost: 4, text: '踏進東京多 2 分', keep: true },
    regrow: { name: '急速再生', cost: 2, text: '體力補 3' },
    news: { name: '頭條新聞', cost: 3, text: '馬上得 2 分' },
  };
  const DECK = [...Object.keys(CARD), 'regrow', 'news', 'regrow', 'news'];

  const has = (p, card) => p.cards.includes(card);
  const count = faces => { const c = {}; FACES.forEach(f => c[f] = 0); faces.forEach(f => c[f]++); return c; };

  // 六顆骰子值多少：得幾分（拆成一組一組，畫面要一組一組演）、打幾下、補幾格、拿幾格能量
  function worth(c, p) {
    const sets = [];
    LAND.forEach(f => { if (c[f] >= RULE.same) sets.push({ faces: [f], n: c[f], score: RULE.set + (c[f] - RULE.same) * RULE.more + (has(p, 'hunter') ? 1 : 0) }); });
    if (LAND.every(f => c[f])) sets.push({ faces: LAND, n: 3, score: RULE.combo });
    return { sets, score: sets.reduce((s, x) => s + x.score, 0), hit: c.claw ? c.claw + (has(p, 'talon') ? 1 : 0) : 0, heal: c.heart, volt: c.volt };
  }
  const hurt = (n, q) => Math.max(0, n - (has(q, 'hide') ? 1 : 0));

  function run(view, opt = {}) {
    const rnd = opt.rnd || Math.random, human = opt.human || [], first = opt.first ?? Math.floor(rnd() * MON.length), pick = a => a[Math.floor(rnd() * a.length)];
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const deck = shuffle([...DECK]);
    const G = {
      RULE, P: MON.map((m, i) => ({ i, m, ai: !human.includes(i), hp: RULE.hp, score: 0, volt: RULE.lead[(i - first + MON.length) % MON.length], cards: [], dead: false })),
      tokyo: null, turn: first, first, round: 1, dice: [], left: 0, shop: deck.splice(0, 3), winner: null, how: '',
    };
    const alive = () => G.P.filter(p => !p.dead);
    const over = () => {
      const score = G.P.find(p => !p.dead && p.score >= RULE.goal), last = alive();
      if (score) { G.winner = score; G.how = 'score'; } else if (last.length === 1) { G.winner = last[0]; G.how = 'last'; }
      return !!G.winner;
    };

    /* ---- 電腦怎麼想 ---- */
    function value(c, p) {
      const w = worth(c, p), like = p.m.like, inside = G.tokyo === p.i;
      let v = w.score * like.land + (p.score + w.score >= RULE.goal ? 50 : 0);
      G.P.filter(q => !q.dead && q !== p && (inside || q.i === G.tokyo)).forEach(q => {
        const d = hurt(w.hit, q);
        v += Math.min(d, q.hp) * like.claw * .75 + (d >= q.hp ? 3 : 0) + (q.score >= RULE.goal - 4 ? d * .5 : 0);
      });
      if (!inside) v += Math.min(w.heal, RULE.hp - p.hp) * (p.hp <= 3 ? 2 : p.hp <= 5 ? 1.1 : .45) * like.heart;
      return v + w.volt * .6 * like.volt;
    }
    // 每一種留法都試，缺的顆數隨機補 40 次看平均，挑最好的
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
    const flee = p => p.score + RULE.stay >= RULE.goal ? p.hp <= 2 : p.hp <= 2 || (p.hp <= 5 && rnd() < .6);
    function want(p) {
      const can = G.shop.map((c, k) => ({ c, k })).filter(x => x.c && CARD[x.c].cost <= p.volt);
      const win = can.find(x => x.c === 'news' && p.score + 2 >= RULE.goal), sick = can.find(x => x.c === 'regrow' && p.hp <= 4);
      const good = can.filter(x => CARD[x.c].keep && !has(p, x.c)).sort((a, b) => CARD[b.c].cost - CARD[a.c].cost)[0];
      return (win || sick || good || can.find(x => x.c === 'news') || { k: -1 }).k;
    }

    /* ---- 一個回合 ---- */
    async function enter(p) {
      const n = RULE.enter + (has(p, 'quake') ? 2 : 0);
      G.tokyo = p.i; p.score += n; await view.enter(p, n);
    }
    async function lose(q, n) { q.hp = Math.max(0, q.hp - n); if (!q.hp) { q.dead = true; if (G.tokyo === q.i) G.tokyo = null; } }

    async function turn(p) {
      G.turn = p.i; G.dice = Array.from({ length: RULE.dice }, () => ({ face: null, keep: false }));
      G.left = RULE.rolls + (has(p, 'again') ? 1 : 0);
      await view.turn(p);
      if (G.tokyo === p.i) { p.score += RULE.stay; await view.stay(p, RULE.stay); if (over()) return; }

      // 丟骰：每丟一次之前都能改要留哪幾顆
      if (!p.ai) await view.askRoll(p);
      while (G.left > 0) {
        const go = G.dice.flatMap((d, k) => d.keep ? [] : [k]);
        if (!go.length) break;
        go.forEach(k => G.dice[k].face = pick(FACES)); G.left--;
        await view.roll(p, go);
        if (!G.left) break;
        const more = p.ai || await view.askKeep(p);      // 玩家直接改 G.dice[k].keep，回傳 false＝不丟了
        if (p.ai) { think(p).forEach((k, i) => G.dice[i].keep = k); await view.keep(p); } else if (!more) break;
      }

      const w = worth(count(G.dice.map(d => d.face)), p);
      await view.settle(p, w);
      for (const s of w.sets) { p.score += s.score; await view.gain(p, s); }
      if (over()) return;
      if (w.heal && G.tokyo !== p.i) { const n = Math.min(w.heal, RULE.hp - p.hp); p.hp += n; await view.heal(p, n); }
      else if (w.heal) await view.noisy(p);          // 東京太亂，補不了體力
      if (w.volt) { p.volt += w.volt; await view.power(p, w.volt); }

      // 攻擊：在東京打外面全部，在外面只打東京那隻
      if (w.hit) {
        const to = G.P.filter(q => !q.dead && q !== p && (G.tokyo === p.i || q.i === G.tokyo)).map(q => ({ q, n: hurt(w.hit, q) }));
        const was = G.tokyo;
        for (const t of to) await lose(t.q, t.n);
        const back = Math.min(p.hp - 1, to.filter(t => t.n && has(t.q, 'spike')).length);   // 反震最多扣到剩 1，不然會兩隻同時倒、沒人贏
        if (to.length) await view.hit(p, to, w.hit); else await view.miss(p);
        if (back) { await lose(p, back); await view.thorn(p, back); }
        for (const t of to) if (t.q.dead) await view.die(t.q);
        if (over()) return;
        // 東京那隻被打了，可以選擇讓位
        const q = was !== null && was !== p.i ? G.P[was] : null;
        if (q && !q.dead && to.some(t => t.q === q && t.n)) {
          let go = !q.ai && await view.askYield(q, p); if (q.ai) go = flee(q);
          if (go) { G.tokyo = null; await view.leave(q); } else await view.hold(q);
        }
      }
      if (G.tokyo === null) { await enter(p); if (over()) return; }

      // 買能力
      for (;;) {
        if (!G.shop.some(c => c && CARD[c].cost <= p.volt)) break;
        let k = p.ai ? -1 : await view.askShop(p); if (p.ai) k = want(p);
        if (!(G.shop[k] && CARD[G.shop[k]].cost <= p.volt)) break;   // -1＝不買；亂給的編號、買不起的也當不買
        const c = G.shop[k]; p.volt -= CARD[c].cost;
        if (CARD[c].keep) p.cards.push(c);
        const hp = p.hp; if (c === 'regrow') p.hp = Math.min(RULE.hp, p.hp + 3); if (c === 'news') p.score += 2;
        if (!deck.length) { const rest = [...DECK]; G.shop.forEach((y, j) => { if (j !== k && y) rest.splice(rest.indexOf(y), 1); }); deck.push(...shuffle(rest.filter(x => !G.P.some(q => has(q, x))))); }   // 另外兩格擺著的那兩張不算，其餘的重洗
        G.shop[k] = deck.shift() || null;
        await view.buy(p, c, k, p.hp - hp);
        if (over()) return;
      }
    }

    return (async () => {
      await view.begin(G);
      for (let i = first; ; i = (i + 1) % G.P.length) {
        if (i === first && G.dice.length) G.round++;
        if (!G.P[i].dead) await turn(G.P[i]);
        if (G.winner) break;
      }
      await view.win(G.winner, G.how);
      return G;
    })();
  }
  return { RULE, FACES, LAND, FACE_NAME, MON, CARD, count, worth, run };
})();
if (typeof module !== 'undefined') module.exports = Game;
