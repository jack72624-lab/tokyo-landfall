/* 聲音：音效全部剪在一支 media/t/sfx2.mp3 裡，這裡記每一聲從第幾秒開始、多長（表由工作單 附件/音效.py 印出來，換聲音就重跑再貼）。
   配樂是 media/t/music.mp3（工作單 附件/配樂.py 做的），另外抓，抓不到也不影響音效。
   瀏覽器規定要先按過一下才能出聲，所以第一次按任何地方時呼叫 wake()。 */
const Sound = (() => {
  const AT = {"boom":[[0.42,0.95]],"hit":[[1.49,0.33],[1.94,0.297]],"fall":[[2.357,1.1]],"die":[[3.577,0.059],[3.756,0.061],[3.937,0.057],[4.114,0.058]],"shake":[[4.292,0.6]],"throw":[[5.012,0.21],[5.342,0.152]],"tick":[[5.614,0.054]],"tock":[[5.787,0.067]],"chip":[[5.974,0.065],[6.159,0.04],[6.32,0.12]],"fan":[[6.56,0.683]],"slide":[[7.363,0.089],[7.572,0.169],[7.861,0.316]],"place":[[8.297,0.149],[8.566,0.218]],"whoosh":[[8.904,0.36]],"turn":[[9.384,0.63]],"note":[[10.134,0.55],[10.804,0.55],[11.474,0.55],[12.144,0.55],[12.814,0.55],[13.484,0.55]],"pluck":[[14.154,0.5],[14.774,0.5],[15.394,0.5],[16.014,0.5],[16.634,0.5],[17.254,0.5]],"buy":[[17.874,0.81]],"miss":[[18.804,0.79]],"win":[[19.714,2.5]],"claw":[[22.334,0.28],[22.734,0.28]]};
  // 有音高的聲音（木琴、撥弦）和爪子耳朵聽起來比敲木頭、撞擊大很多，這裡逐聲壓回來；照耳朵加權量的，順序跟 AT 一樣
  const EVEN = {"note":[0.65,0.60,0.55,0.54,0.45,0.46],"pluck":[0.60,0.57,0.66,0.80,0.61,0.82],"buy":[0.52],"win":[0.70],"miss":[0.68],"turn":[0.70],"claw":[0.77,0.67]};
  // vol＝音效音量、tune＝音樂音量。以前只有一條 vol 管全部，舊玩家沒有 tune 就沿用原本的 vol
  const MARK = .1, save = { vol: 80, on: true, music: true }; try { Object.assign(save, JSON.parse(localStorage.getItem('tokyo-landfall-sfx') || '{}')); } catch { } save.tune ??= save.vol;
  const keep = () => { try { localStorage.setItem('tokyo-landfall-sfx', JSON.stringify(save)); } catch { } }, level = v => (v / 100) ** 2 * 1.4, loud = () => save.on ? level(save.vol) : 0;
  const FROM = 24.520000, TO = 112.645351, QUIET = .32;   // 配樂從頭播，播到 TO 接回 FROM 一直繞（檔尾多接了半秒）；QUIET＝配樂比音效小聲多少
  let ac, sfx, mus, buf, raw, busy, off = 0, last = {}, band, tune, song;
  const load = () => raw ??= fetch('media/t/sfx2.mp3').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).catch(() => { raw = null; });
  function open() {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); sfx = ac.createGain(); sfx.gain.value = loud(); mus = ac.createGain(); mus.gain.value = level(save.tune);   // 音樂、音效各走各的音量
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = .002; lim.release.value = .1; sfx.connect(lim); mus.connect(lim); lim.connect(ac.destination);
  }
  // 網路不穩沒抓到聲音檔：下次再按任何地方就重抓
  async function read() {
    const b = await load(); if (!b) return; const x = await ac.decodeAudioData(b.slice(0)), d = x.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < .3) i++;
    off = i / x.sampleRate - MARK; buf = x;   // 開頭那聲記號實際落在哪，後面全部跟著挪
  }
  // 配樂：第一次按下去才抓；關掉就淡出停掉，打開從頭放
  async function music() {
    if (!ac || !save.music || band || tune) return; const me = tune = {};
    try { song ??= await fetch('media/t/music.mp3').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)); } catch { if (tune === me) tune = null; return; }   // 沒抓到：下次再按任何地方重抓
    if (tune !== me) return; tune = null; const n = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime; Object.assign(n, { buffer: song, loop: true, loopStart: FROM, loopEnd: TO }); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(QUIET, t + 1.2); n.connect(g).connect(mus); n.start(); band = { n, g };
  }
  function hush() { tune = null; if (!band) return; const { n, g } = band, t = ac.currentTime; band = null; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .12); n.stop(t + .8); }
  // 贏的那段旋律出來時，配樂先讓開，奏完再回來
  function aside(s) { if (!band) return; const g = band.g.gain, t = ac.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, .08); g.setTargetAtTime(QUIET, t + s, .7); }
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
  return {
    save, load, get state() { return ac?.state; }, get ready() { return !!buf; }, get log() { return last; }, get playing() { return !!band; },
    wake() { if (!ac) open(); if (ac && !buf) busy ??= read().catch(() => { raw = null; }).finally(() => { busy = null; }); ac?.resume().catch(() => { }); music(); },
    // step：第幾顆。得分、拿能量時一顆比一顆高，音高要準，所以不隨機變調
    play(k, { gain = 1, step } = {}) {
      last[k] = (last[k] || 0) + 1; if (!buf || ac.state !== 'running' || !AT[k]) return;
      const l = AT[k], j = step === undefined ? Math.random() * l.length | 0 : Math.min(step, l.length - 1), [t, s] = l[j], n = ac.createBufferSource(), g = ac.createGain(); n.buffer = buf; n.playbackRate.value = l.length > 1 && step === undefined ? .94 + Math.random() * .12 : 1; g.gain.value = gain * (EVEN[k]?.[j] ?? 1); n.connect(g).connect(sfx); n.start(0, Math.max(0, t + off), s + .03); if (k === 'win' && save.on) aside(s + .3);
    },
    set music(v) { save.music = v; keep(); v ? music() : hush(); },
    set tune(v) { save.tune = v; keep(); if (ac) mus.gain.setTargetAtTime(level(v), ac.currentTime, .02); },
    set vol(v) { save.vol = v; keep(); if (ac) sfx.gain.setTargetAtTime(loud(), ac.currentTime, .02); }, set on(v) { save.on = v; keep(); if (ac) sfx.gain.setTargetAtTime(loud(), ac.currentTime, .02); },
  };
})();
