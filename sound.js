/* 聲音。訊號：配樂、雨 → 底（音效響時自動壓低）→ 總音量 → 限幅；音效 → 總音量。
   瀏覽器規定要先按過一下才能出聲，所以第一次按任何鈕時呼叫 wake()。 */
const Sound = (() => {
  const LOOP = { rain: 20, music: 60 }, PAD = .5;   // 循環檔頭尾各多接半秒，只在中間繞，才不會有停頓
  const save = { vol: 80, music: true, rain: true }; try { Object.assign(save, JSON.parse(localStorage.getItem('tokyo-landfall-sound') || '{}')); } catch { }
  const keep = () => { try { localStorage.setItem('tokyo-landfall-sound', JSON.stringify(save)); } catch { } };
  let ac, master, bed; const raw = {}, buf = {}, beds = {}, level = v => (v / 100) ** 2 * 1.25;
  const get = k => raw[k] ??= fetch(`media/${k}.mp3`).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).catch(e => { delete raw[k]; throw e; });
  const decode = k => buf[k] ??= get(k).then(a => ac.decodeAudioData(a.slice(0))).catch(e => { delete buf[k]; throw e; });
  const ramp = (g, v, t, at = ac.currentTime) => { g.cancelScheduledValues(at); g.setValueAtTime(g.value, at); g.linearRampToValueAtTime(v, at + t); };
  async function setBed(k, on) {
    save[k] = on; keep(); if (!ac) return; const o = beds[k];
    if (!on) { beds[k] = null; if (o?.g) { ramp(o.g.gain, 0, .6); o.n.stop(ac.currentTime + .7); } return; }
    if (o) return; const me = beds[k] = {};
    try { const x = await decode(k); if (beds[k] !== me) return; me.g = ac.createGain(); me.g.gain.value = 0; me.n = Object.assign(ac.createBufferSource(), { buffer: x, loop: true, loopStart: PAD, loopEnd: PAD + LOOP[k] }); me.n.connect(me.g).connect(bed); me.n.start(0, PAD); ramp(me.g.gain, 1, 1.4); } catch { if (beds[k] === me) beds[k] = null; }
  }
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
  return {
    save, setBed,
    preload() { ['dice', 'hit', 'enter', 'lamp', 'raiju', 'lava', 'namazu'].reduce((p, k) => p.then(() => get(k)).catch(() => { }), Promise.resolve()); },
    wake() {
      if (!ac) {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); master = ac.createGain(); bed = ac.createGain(); master.gain.value = level(save.vol);
        const lim = ac.createDynamicsCompressor(); lim.threshold.value = -2; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = .002; lim.release.value = .12; bed.connect(master).connect(lim).connect(ac.destination);
        for (const k of ['music', 'rain']) if (save[k]) setBed(k, true); ['dice', 'hit', 'enter'].forEach(k => decode(k).catch(() => { }));
      }
      ac.resume().catch(() => { });
    },
    // 播一聲。from：從聲音的第幾秒開始；fade：幾秒後淡出；回傳可以提早收掉的函式
    async play(k, { from = 0, gain = 1, fade = 0, duck = .5, still = false } = {}) {
      if (!ac || ac.state !== 'running') return () => { }; const asked = ac.currentTime; let x; try { x = await decode(k); } catch { return () => { }; }
      const late = ac.currentTime - asked; if (late > .5) return () => { };   // 太晚才載好，乾脆不播，對不上畫面更怪
      const g = ac.createGain(), n = Object.assign(ac.createBufferSource(), { buffer: x }), t = ac.currentTime + .01; g.gain.value = gain; n.connect(g).connect(master); n.start(t, from + late);
      if (duck < 1) { ramp(bed.gain, duck, .15); if (still) { const z = t - from - late; bed.gain.setValueAtTime(duck, z + .6); bed.gain.linearRampToValueAtTime(0, z + .63); bed.gain.setValueAtTime(0, z + .72); bed.gain.linearRampToValueAtTime(duck, z + 1.1); } n.onended = () => ramp(bed.gain, 1, .8); }   // still：打中定格那 0.1 秒全靜
      const stop = (s = .3) => { try { ramp(g.gain, 0, s); n.stop(ac.currentTime + s + .02); } catch { } }; if (fade) setTimeout(() => stop(.5), fade * 1000); return stop;
    },
    set vol(v) { save.vol = v; keep(); if (ac) master.gain.setTargetAtTime(level(v), ac.currentTime, .02); },
    get state() { return ac?.state; },
  };
})();

/* 影片：踏進東京、打中。先整支抓下來放著，要演的時候才不會卡。演不了（省電模式、還沒抓到）就回 false，由舞台自己演。 */
const Film = (() => {
  const box = document.querySelector('#film'), v = box.querySelector('video'), cap = box.querySelector('p'), got = {}, calm = matchMedia('(prefers-reduced-motion:reduce)'); let end = null;
  const get = n => got[n] ??= fetch(`media/${n}.mp4`).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); }).then(b => URL.createObjectURL(new Blob([b], { type: 'video/mp4' }))).catch(e => { delete got[n]; throw e; });
  const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('太慢')), ms))]);
  box.onclick = () => end?.(true);
  return {
    get playing() { return !!end; }, skip() { end?.(true); },
    async preload(list) { for (const n of list) await get(n).catch(() => { }); },
    // cues：[[第幾秒, 做什麼], …]；caption：下面那行字
    async play(n, { cues = [], caption = '', color = '#fff', onStart } = {}) {
      if (calm.matches || document.hidden) return false;
      try { v.src = await within(get(n), 900); v.currentTime = 0; await within(v.play(), 900); } catch { v.pause(); return false; }
      cap.textContent = caption; box.style.setProperty('--c', color); box.classList.toggle('hit', n.startsWith('hit-')); box.classList.add('on'); Stage.hidden = true; onStart?.(v.currentTime); const todo = [...cues];
      const skipped = await new Promise(done => { end = done; v.onended = () => done(false); v.onerror = () => done(true); const wd = setTimeout(() => done(true), 6000);
        (function tick() { if (!end) return clearTimeout(wd); while (todo.length && v.currentTime >= todo[0][0]) todo.shift()[1](); requestAnimationFrame(tick); })(); });
      end = null; Stage.hidden = false; todo.forEach(c => c[2] && c[1]()); box.classList.remove('on'); v.pause(); return skipped ? 'skip' : true;
    },
  };
})();
