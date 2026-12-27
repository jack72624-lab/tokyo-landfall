/* 聲音：全部剪在一支 media/t/sfx.mp3 裡，這裡記每一聲從第幾秒開始、多長（表由工作單 附件/音效.py 印出來，換聲音就重跑再貼）。
   瀏覽器規定要先按過一下才能出聲，所以第一次按任何地方時呼叫 wake()。 */
const Sound = (() => {
  const AT = {"boom":[[0.42,0.95]],"hit":[[1.49,0.369]],"fall":[[1.979,0.214]],"die":[[2.312,0.059],[2.492,0.061],[2.673,0.057],[2.85,0.058]],"shake":[[3.027,0.6]],"throw":[[3.747,0.21],[4.078,0.152]],"tick":[[4.349,0.054]],"tock":[[4.523,0.067]],"chip":[[4.71,0.065],[4.895,0.04],[5.055,0.12]],"fan":[[5.295,0.683]],"slide":[[6.099,0.089],[6.307,0.169],[6.597,0.316]],"place":[[7.033,0.149],[7.301,0.218]],"whoosh":[[7.64,0.42]],"turn":[[8.18,0.227]],"win":[[8.527,3.682]]};
  const MARK = .1, save = { vol: 80, on: true }; try { Object.assign(save, JSON.parse(localStorage.getItem('tokyo-landfall-sfx') || '{}')); } catch { }
  const keep = () => { try { localStorage.setItem('tokyo-landfall-sfx', JSON.stringify(save)); } catch { } }, level = () => save.on ? (save.vol / 100) ** 2 * 1.4 : 0;
  let ac, master, buf, raw, busy, off = 0, last = {};
  const load = () => raw ??= fetch('media/t/sfx.mp3').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).catch(() => { raw = null; });
  function open() {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); master = ac.createGain(); master.gain.value = level();
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = .002; lim.release.value = .1; master.connect(lim).connect(ac.destination);
  }
  // 網路不穩沒抓到聲音檔：下次再按任何地方就重抓
  async function read() {
    const b = await load(); if (!b) return; const x = await ac.decodeAudioData(b.slice(0)), d = x.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < .3) i++;
    off = i / x.sampleRate - MARK; buf = x;   // 開頭那聲記號實際落在哪，後面全部跟著挪
  }
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
  return {
    save, load, get state() { return ac?.state; }, get ready() { return !!buf; }, get log() { return last; },
    wake() { if (!ac) open(); if (ac && !buf) busy ??= read().catch(() => { raw = null; }).finally(() => { busy = null; }); ac?.resume().catch(() => { }); },
    play(k, { gain = 1 } = {}) {
      last[k] = (last[k] || 0) + 1; if (!buf || ac.state !== 'running' || !AT[k]) return;
      const l = AT[k], [t, s] = l[Math.random() * l.length | 0], n = ac.createBufferSource(), g = ac.createGain(); n.buffer = buf; n.playbackRate.value = l.length > 1 ? .94 + Math.random() * .12 : 1; g.gain.value = gain; n.connect(g).connect(master); n.start(0, Math.max(0, t + off), s + .03);
    },
    set vol(v) { save.vol = v; keep(); if (ac) master.gain.setTargetAtTime(level(), ac.currentTime, .02); }, set on(v) { save.on = v; keep(); if (ac) master.gain.setTargetAtTime(level(), ac.currentTime, .02); },
  };
})();
