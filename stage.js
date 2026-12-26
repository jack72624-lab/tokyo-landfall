/* 舞台：雨夜的街和站著的怪獸，一張 WebGL2 畫布畫完。
   怪獸是一張去背圖切成網格，每一格頂點自己動：胸口呼吸、重心慢慢晃、尾巴翅膀鬍鬚會飄。
   座標一律用畫面上的 px；腳踩的點是原點。動作用 Stage.to(i, {屬性}, 毫秒)。 */
const Stage = (() => {
  // [寬, 高, 腳在圖裡的左右位置]，由 遊戲素材.py 印出來；三張姿勢圖同一個比例，直接換不會忽大忽小
  const META = { 'lamp-stand': [757, 1060, .526], 'lamp-atk': [965, 901, .5], 'lamp-hurt': [846, 967, .5], 'raiju-stand': [726, 965, .455], 'raiju-atk': [949, 675, .5], 'raiju-hurt': [935, 862, .5], 'lava-stand': [478, 1049, .458], 'lava-atk': [940, 969, .5], 'lava-hurt': [880, 976, .5], 'namazu-stand': [883, 980, .504], 'namazu-atk': [979, 755, .5], 'namazu-hurt': [1012, 902, .5] };
  const KEYS = ['lamp', 'raiju', 'lava', 'namazu'], TALL = { lamp: 1, raiju: .84, lava: 1.06, namazu: .86 }, FACE = { lamp: -1, raiju: -1, lava: 1, namazu: -1 };   // FACE：站姿圖原本朝哪邊；出手圖一律朝右、挨打圖一律朝左
  const RGB = { lamp: [.45, 1, .75], raiju: [.5, .74, 1], lava: [1, .42, .16], namazu: [1, .74, .34], none: [.62, .76, .95] };
  const calmQ = matchMedia('(prefers-reduced-motion:reduce)');
  let gl, cv, W = 1, H = 1, dpr = 1, tall = false, t = 0, last = 0, busy = true, live = true, onFrame = null, active = -1;
  const tex = {}, cam = { x: 0, y: 0, z: 1, shake: 0 }, sky = { c: [...RGB.none], k: 0, flash: 0, kind: 'none', next: 3 }, pool = { c: [...RGB.none], a: 0 };
  const M = KEYS.map((k, i) => ({ i, k, x: 0, y: 0, h: 100, dir: 1, lean: 0, jump: 0, dim: 1, haze: 0, flash: 0, alpha: 0, gray: 0, glow: 1, amp: 1, face: 1, pose: 'stand', old: null, mix: 1, front: 0 }));
  const tweens = new Set(), E = { io: x => x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2, out: x => 1 - (1 - x) ** 3, in: x => x * x * x, back: x => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2, line: x => x };

  /* ---- 著色 ---- */
  const HEAD = '#version 300 es\nprecision highp float;\n';
  const SPRITE_V = `uniform vec2 uRes,uPos,uSize,uCam;uniform float uFoot,uDir,uT,uPh,uLean,uJump,uAmp,uZoom,uMirror;in vec2 q;out vec2 uv;out float up;
  void main(){uv=q;up=1.-q.y;float s=q.x-uFoot,w=up*up,b=sin(uT*1.25+uPh);vec2 p=vec2(s*uSize.x,-up*uSize.y);
   float chest=exp(-(s*s/.07+(q.y-.34)*(q.y-.34)/.035)),far=smoothstep(.2,.6,abs(s))*smoothstep(0.,.3,up);
   p.x+=s*uSize.x*chest*.05*b*uAmp;p.y-=uSize.y*(.007*w+.008*chest)*b*uAmp;p.x+=uSize.x*w*.012*sin(uT*.62+uPh*2.)*uAmp;
   p+=uSize.y*far*.02*uAmp*vec2(sin(uT*1.5+q.y*7.+uPh),cos(uT*1.15+q.x*9.+uPh));
   p.x=p.x*uDir+uLean*w*uSize.y;p.y-=uJump;
   if(uMirror>.5){p.y=-p.y*.82;p.x+=sin(p.y*.11+uT*2.6)*1.8;}
   vec2 o=(uPos+p-uRes*.5)*uZoom+uRes*.5+uCam;gl_Position=vec4(o/uRes*vec2(2,-2)+vec2(-1,1),0,1);}`;
  const SPRITE_F = `uniform sampler2D tx;uniform float uAlpha,uHaze,uFlash,uGray,uGlow,uT,uPh,uMirror,uDim;uniform vec3 uRim,uFog;uniform vec2 uPx;in vec2 uv;in float up;out vec4 o;
  void main(){vec4 c=texture(tx,uv);float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),g=smoothstep(.45,.95,hi)*smoothstep(.12,.45,hi-lo);
   float edge=c.a*(1.-texture(tx,uv+vec2(0,-uPx.y*7.)).a)+c.a*.5*(1.-texture(tx,uv+vec2(uPx.x*6.,0)).a);
   vec3 k=c.rgb*vec3(.86,.93,1.04)*uDim;k+=uRim*edge*.55;k+=c.rgb*g*uGlow*(.55+.4*sin(uT*1.9+uPh));
   k=mix(k,vec3(dot(k,vec3(.3,.6,.1)))*.6,uGray);k=mix(k,uFog*c.a,uHaze*(.55+.45*(1.-up)));k=mix(k,vec3(1.,.97,.92)*c.a,uFlash);
   float a=uAlpha;if(uMirror>.5)a*=.34*(1.-smoothstep(0.,.75,up));o=vec4(k,c.a)*a;}`;
  const BACK_V = `uniform vec2 uRes,uCam,uFit;uniform float uZoom;in vec2 q;out vec2 uv;void main(){uv=(q-.5)*uFit+.5;vec2 o=(q-.5)*uRes*uZoom*1.03+uRes*.5+uCam;gl_Position=vec4(o/uRes*vec2(2,-2)+vec2(-1,1),0,1);}`;
  const BACK_F = `uniform sampler2D tx;uniform float uT,uFlash,uK;uniform vec3 uSky;in vec2 uv;out vec4 o;
  void main(){vec2 p=uv;float g=smoothstep(.63,.75,p.y);p.x+=g*.0022*sin(p.y*210.+uT*2.1)*sin(p.y*57.-uT);vec3 c=texture(tx,p).rgb;float l=dot(c,vec3(.3,.6,.1));
   c=mix(c,l*uSky*1.9+uSky*.03,uK*(.5+.25*sin(uT*.5+p.x*5.)));c+=uFlash*vec3(.55,.68,.9)*(1.-smoothstep(.0,.8,p.y))*(.35+l);o=vec4(c,1);}`;
  const SPOT_V = `uniform vec2 uRes,uPos,uSize,uCam;uniform float uZoom;in vec2 q;out vec2 s;void main(){s=q*2.-1.;vec2 o=(uPos+s*uSize-uRes*.5)*uZoom+uRes*.5+uCam;gl_Position=vec4(o/uRes*vec2(2,-2)+vec2(-1,1),0,1);}`;
  const SPOT_F = `uniform vec4 uCol;uniform float uRing;in vec2 s;out vec4 o;void main(){float r=length(s),a=pow(max(0.,1.-r),1.6);a=mix(a,smoothstep(.1,.0,abs(r-.86))*.9+a*.35,uRing);o=vec4(uCol.rgb*a*uCol.a,uRing<0.?a*uCol.a:0.);if(uRing<0.)o=vec4(0,0,0,pow(max(0.,1.-r),1.1)*uCol.a);}`;
  const BIT_V = `uniform vec2 uRes;uniform float uT,uKind,uDpr;out float a;float h(float n){return fract(sin(n*91.345)*47453.5453);}
  void main(){float id=uKind<.5?floor(float(gl_VertexID)/2.):float(gl_VertexID),e=uKind<.5?float(gl_VertexID%2):0.,r=h(id+1.),z=h(id+71.);vec2 p;
   if(uKind<.5){float v=1.5+z*1.1,y=fract(h(id+9.)+uT*v)*1.25-.12,l=.022+.03*z;p=vec2(r*1.15-.05-y*.05-e*l*.05,y+e*l);a=(.09+.2*z)*(1.-e*.8);gl_PointSize=1.;}
   else{float v=uKind<1.5?.07+.13*z:.015+.03*z,y=fract(h(id+9.)-uT*v);p=vec2(r+.03*sin(uT*(.5+z)+id),.08+y*.72);a=sin(y*3.14159)*(.35+.65*z)*(uKind<1.5?.9:.55);gl_PointSize=(uKind<1.5?1.4+z*2.4:2.+z*5.)*uDpr;}
   gl_Position=vec4(p*vec2(2,-2)+vec2(-1,1),0,1);}`;
  const BIT_F = `uniform vec4 uCol;uniform float uKind;in float a;out vec4 o;void main(){float k=uKind<.5?1.:smoothstep(.5,uKind<1.5?.1:.0,length(gl_PointCoord-.5));o=vec4(uCol.rgb*a*k*uCol.a,0);}`;

  function program(v, f) {
    const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(k); gl.shaderSource(x, HEAD + s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.bindAttribLocation(p, 0, 'q'); gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, set(o) { gl.useProgram(p); for (const k in o) { const v = o[k], l = u[k]; if (l) Array.isArray(v) ? gl['uniform' + v.length + 'f'](l, ...v) : gl.uniform1f(l, v); } } };
  }
  const picture = async url => { const im = new Image(); im.src = url; await im.decode(); return im; };
  async function load(name) {
    if (tex[name]) return tex[name]; const im = await picture(`media/${name}.webp`); if (lost) { if (!lost.includes(name)) lost.push(name); throw Error('畫面被收走了'); } const x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    x.w = im.naturalWidth; x.h = im.naturalHeight; return tex[name] = x;
  }
  let P = {}, quad, mesh, meshN;
  function setup() {
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) throw Error('這台的瀏覽器畫不出立體畫面，換一個新一點的瀏覽器');
    P = { sprite: program(SPRITE_V, SPRITE_F), back: program(BACK_V, BACK_F), spot: program(SPOT_V, SPOT_F), bit: program(BIT_V, BIT_F) };
    const buf = a => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return v; };
    quad = buf([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]); const g = [], X = 22, Y = 26;
    for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const a = x / X, b = y / Y, c = (x + 1) / X, d = (y + 1) / Y; g.push(a, b, c, b, a, d, a, d, c, b, c, d); }
    mesh = buf(g); meshN = g.length / 2; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /* ---- 站位：東京在正中間，四隻各有自己的老位置 ---- */
  function spot(i, where) {
    const k = KEYS[i];
    if (tall) return where === 'tokyo' ? { x: W * .5, y: H * .625, h: Math.min(H * .33, W * .66) * TALL[k], dir: FACE[k], haze: 0, dim: 1.08, front: 9 }
      : { x: W * [.13, .3, .71, .87][i], y: H * [.608, .592, .592, .608][i], h: Math.min(H * .33, W * .66) * [.56, .42, .42, .52][i] * TALL[k], dir: (i < 2 ? 1 : -1) , haze: [.2, .42, .42, .2][i], dim: .86, front: [2, 1, 1, 2][i] };
    return where === 'tokyo' ? { x: W * .5, y: H * .772, h: H * .575 * TALL[k], dir: FACE[k], haze: 0, dim: 1.08, front: 9 }
      : { x: W * .5 + Math.min(W, H * 2.1) * [-.38, -.215, .215, .38][i], y: H * [.765, .715, .715, .765][i], h: H * [.4, .29, .29, .37][i] * TALL[k], dir: (i < 2 ? 1 : -1), haze: [.12, .36, .36, .12][i], dim: .88, front: [2, 1, 1, 2][i] };
  }
  const where = M.map(() => 'home');
  function resize() {
    W = innerWidth; H = innerHeight; tall = W / H < .8; dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    M.forEach(m => { for (const w of tweens) if (w.o === m) Object.assign(m, w.v); stopTween(m); Object.assign(m, spot(m.i, where[m.i]), { lean: 0, jump: 0 }); }); need();
  }

  /* ---- 動作 ---- */
  let speed = 1;
  function stopTween(o) { for (const w of [...tweens]) if (w.o === o) { tweens.delete(w); w.done(); } }
  function to(o, v, ms = 300, ease = 'io', each) {
    if (typeof o === 'number') o = M[o];
    if (document.hidden) { stopTween(o); Object.assign(o, v); return Promise.resolve(); }   // 分頁在背景時畫面不會動，直接擺到終點，這局才走得下去
    return new Promise(done => { const a = {}; for (const k in v) a[k] = o[k]; tweens.add({ o, a, v, ms: Math.max(1, ms / speed), t: 0, ease: E[ease], each, done }); need(); });
  }
  // 圖還沒載到就先維持原本的姿勢，載到才換，不然怪獸會憑空消失
  function pose(i, name) {
    const m = M[i], key = `${m.k}-${name}`, go = () => { if (m.want !== name || m.pose === name) return; m.old = m.pose; m.pose = name; m.mix = 0; to(m, { mix: 1 }, 150, 'line'); };
    m.want = name; tex[key] ? go() : load(key).then(go).catch(() => { });
  }
  function move(i, w, ms = 700) { where[i] = w; const s = spot(i, w), m = M[i]; m.front = Math.max(m.front, s.front); m.dir = s.dir; return to(m, { x: s.x, y: s.y, h: s.h, haze: s.haze, dim: s.dim }, ms).then(() => { m.front = s.front; }); }
  function weather(k) { sky.kind = k || 'none'; const c = RGB[sky.kind]; to(sky, { k: k ? .42 : 0 }, 1200); sky.c = [...c]; pool.c = [...c]; to(pool, { a: k ? .5 : .32 }, 900); }
  const shake = n => { if (!calmQ.matches) { cam.shake = Math.max(cam.shake, n); need(); } };
  const flash = (v = 1, ms = 420) => { if (calmQ.matches) return; sky.flash = v; to(sky, { flash: 0 }, ms, 'out'); };

  /* ---- 每一格 ---- */
  const need = () => { if (!busy) { busy = true; last = performance.now(); requestAnimationFrame(frame); } };
  function sprite(m, name, alpha, mirror) {
    const x = tex[`${m.k}-${name}`]; if (!x || alpha <= .003) return; const d = META[`${m.k}-${name}`], base = META[`${m.k}-stand`], s = m.h / base[1], c = RGB[m.k], f = RGB[sky.kind];
    gl.bindTexture(gl.TEXTURE_2D, x);
    P.sprite.set({ uRes: [W, H], uPos: [m.x, m.y], uSize: [d[0] * s, d[1] * s], uCam: [cam.x, cam.y], uFoot: d[2], uDir: name === 'stand' ? m.dir * FACE[m.k] : name === 'atk' ? m.face : -m.face, uT: t, uPh: m.i * 1.9, uLean: m.lean, uJump: m.jump, uAmp: calmQ.matches ? 0 : m.amp, uZoom: cam.z, uMirror: mirror ? 1 : 0, uAlpha: alpha * m.alpha, uHaze: m.haze, uFlash: m.flash, uGray: m.gray, uGlow: m.glow, uDim: m.dim, uRim: c.map(v => v * (.5 + .5 * (m.front > 5))), uFog: [.17 + f[0] * .05, .23 + f[1] * .06, .34 + f[2] * .05], uPx: [1 / d[0], 1 / d[1]] });
    gl.drawArrays(gl.TRIANGLES, 0, meshN);
  }
  function draw() {
    gl.viewport(0, 0, cv.width, cv.height); const bg = tex[tall ? 'tall' : 'wide']; if (!bg) return;
    gl.bindVertexArray(quad); gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, bg); const r = (W / H) / (bg.w / bg.h);
    P.back.set({ uRes: [W, H], uCam: [cam.x * .35, cam.y * .35], uFit: r > 1 ? [1, 1 / r] : [r, 1], uZoom: 1 + (cam.z - 1) * .4, uT: t, uFlash: sky.flash, uK: sky.k, uSky: sky.c }); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.enable(gl.BLEND);
    const c = spot(0, 'tokyo'), light = (x, y, w, h, col, a, ring) => { P.spot.set({ uRes: [W, H], uPos: [x, y], uSize: [w, h], uCam: [cam.x, cam.y], uZoom: cam.z, uCol: [...col, a], uRing: ring }); gl.drawArrays(gl.TRIANGLES, 0, 6); };
    light(c.x, c.y + c.h * .02, c.h * .95, c.h * .17, pool.c, pool.a * .6, 0);
    const order = [...M].sort((a, b) => a.front - b.front || a.y - b.y);
    for (const m of order) if (m.alpha > .01) {
      gl.bindVertexArray(quad); if (m.i === active) light(m.x, m.y + m.h * .01, m.h * .52, m.h * .09, RGB[m.k], .75 * m.alpha, 1); light(m.x, m.y, m.h * .42, m.h * .06, [0, 0, 0], .8 * m.alpha, -1);
      gl.bindVertexArray(mesh); sprite(m, m.pose, m.mix, true); if (m.mix < 1 && m.old) sprite(m, m.old, 1 - m.mix); sprite(m, m.pose, m.mix < 1 ? .35 + .65 * m.mix : 1);
    }
    gl.bindVertexArray(quad); const bit = (kind, n, col, a) => { P.bit.set({ uRes: [W, H], uT: t, uKind: kind, uDpr: dpr, uCol: [...col, a] }); gl.drawArrays(kind ? gl.POINTS : gl.LINES, 0, kind ? n : n * 2); };
    if (sky.kind === 'lava') bit(1, 90, [1, .5, .2], sky.k * 2); else if (sky.kind === 'lamp') bit(2, 46, [.5, 1, .8], sky.k * 1.6); else if (sky.kind === 'namazu') bit(2, 60, [1, .78, .42], sky.k * 1.3);
    if (!calmQ.matches) bit(0, tall ? 130 : 260, [.7, .82, 1], 1);
  }
  function frame(now) {
    if (!cv) return; const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; if (live) t += dt;
    for (const w of [...tweens]) { w.t += dt * 1000; const k = Math.min(1, w.t / w.ms), e = w.ease(k); for (const p in w.v) w.o[p] = w.a[p] + (w.v[p] - w.a[p]) * e; w.each?.(k); if (k >= 1) { tweens.delete(w); w.done(); } }
    cam.shake *= Math.exp(-dt * 7); if (cam.shake < .2) cam.shake = 0; cam.x = cam.shake * Math.sin(now * .071); cam.y = cam.shake * .7 * Math.sin(now * .093 + 1);
    if (live && sky.kind === 'raiju' && !calmQ.matches && (sky.next -= dt) < 0) { sky.next = 3.5 + Math.random() * 5; flash(.55, 520); }   // 雷獸在東京：偶爾遠遠閃一下
    if (!hidden && !lost) { draw(); onFrame?.(); }
    if (live || tweens.size || cam.shake) requestAnimationFrame(frame); else busy = false;
  }
  let hidden = false, lost = null;
  document.addEventListener('visibilitychange', () => { if (document.hidden) for (const w of [...tweens]) { Object.assign(w.o, w.v); tweens.delete(w); w.done(); } });

  /* ---- 台上的一擊：沒播影片時用（快轉、影片還沒載好） ---- */
  async function strike(a, list, onHit) {
    const m = M[a], q = M[list[0]], side = q.x >= m.x ? 1 : -1, f = m.front; m.front = 10; m.face = side;
    await to(m, { lean: -.05 * side, jump: 0 }, 130, 'out'); pose(a, 'atk'); await to(m, { x: q.x - side * (q.h * .42 + m.h * .1), y: q.y, h: (m.h + q.h) / 2 + q.h * .1, lean: .05 * side, jump: m.h * .06 }, 170, 'in');
    onHit?.(); shake(9); to(m, { jump: 0 }, 60); await reel(list, side); await wait(140); pose(a, 'stand'); const { x, y, h } = spot(a, where[a]); await to(m, { x, y, h, lean: 0 }, 300, 'io'); m.front = f;   // 回去的位置現在才算：中途可能轉了手機
  }
  const wait = ms => new Promise(r => setTimeout(r, ms / speed));
  // 挨打的往後仰再站回來
  async function reel(list, side = 1) {
    await Promise.all(list.map(async i => { const q = M[i], x = q.x; q.face = -side; pose(i, 'hurt'); q.flash = .85; to(q, { flash: 0 }, 260, 'out'); await to(q, { x: x + side * q.h * .13, lean: .07 * side }, 130, 'out'); await wait(220); await to(q, { x: spot(i, where[i]).x, lean: 0 }, 360, 'io'); pose(i, 'stand'); }));
  }

  return {
    KEYS, RGB, M, to, pose, move, weather, shake, flash, strike, reel, spot, where, load,
    async init(canvas) { cv = canvas; setup(); W = innerWidth; H = innerHeight; tall = W / H < .8; await Promise.all([load(tall ? 'tall' : 'wide'), ...KEYS.map(k => load(k + '-stand'))]); resize(); addEventListener('resize', () => { resize(); load(tall ? 'tall' : 'wide').then(need).catch(() => { }); }); last = performance.now(); requestAnimationFrame(frame);
      // 顯示卡把畫面收走時（手機切出去、記憶體不夠），規則照跑，還回來再把圖重新放上去
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = Object.keys(tex); lost.forEach(k => delete tex[k]); });
      cv.addEventListener('webglcontextrestored', async () => { const names = lost; lost = null; setup(); await Promise.all(names.map(k => load(k).catch(() => { }))); need(); }); },
    rest() { for (const k of KEYS) for (const p of ['atk', 'hurt']) load(`${k}-${p}`).catch(() => { }); },
    set speed(v) { speed = v; }, get tall() { return tall; }, set live(v) { live = v; if (v) need(); }, get live() { return live; }, set active(i) { active = i; need(); }, set hidden(v) { hidden = v; }, set onFrame(f) { onFrame = f; },
    box(i) { const m = M[i], d = META[m.k + '-stand'], s = m.h / d[1]; return { x: m.x - d[0] * s * .5, y: m.y - m.h, w: d[0] * s, h: m.h, cx: m.x }; },
  };
})();
