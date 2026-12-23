// The facility, live. Every light was path traced on its own (see ../../model),
// so this only adds them up: one textured rectangle per layer, in linear light,
// then one pass that exposes the result and paints the sky.
//
// Nothing runs while nothing changes. A frame is drawn when a light, the
// camera or the tram moves, and the loop stops with it.

const VERT = `#version 300 es
in vec2 p; uniform vec4 r; uniform vec4 v; out vec2 uv; out vec2 w;
void main(){ uv=vec2(p.x,1.-p.y); w=vec2(mix(r.x,r.y,p.x),mix(r.z,r.w,p.y));
  gl_Position=vec4((w.x-v.x)*v.z,(w.y-v.y)*v.w,0.,1.); }`;

const LIGHT = `#version 300 es
precision highp float; in vec2 uv; in vec2 w; uniform sampler2D t; uniform vec3 k;
uniform float bays[7]; uniform float useBays; out vec4 o;
void main(){ vec3 c=pow(texture(t,uv).rgb,vec3(2.2))*k;
  if(useBays>.5){ float b=w.x/6.+3.; float e=0.; float n=0.;
    for(int i=0;i<7;i++){ float d=abs(b-float(i)); float q=1.-smoothstep(.40,.60,d); e+=q*bays[i]; n+=q; }
    c*=mix(.22,e/max(n,.001),step(.001,n)); }
  o=vec4(c,1.); }`;

const MASK = `#version 300 es
precision highp float; in vec2 uv; in vec2 w; uniform sampler2D t; out vec4 o;
void main(){ float a=texture(t,uv).r; o=vec4(a,a,a,a); }`;

const POST_V = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

const POST = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D t; uniform vec4 v; uniform vec2 res;
uniform float night, pm, bloom, flash, dpr; uniform vec3 ground; uniform float deep; uniform vec3 edge; out vec4 o;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float seam(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h(vec2(i,3.)),h(vec2(i+1.,3.)),f)-.5; }
vec3 tone(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 enc(vec3 x){ return pow(x,vec3(1./2.2)); }
void main(){
  vec2 w=vec2(v.x+(uv.x*2.-1.)/v.z, v.y+(uv.y*2.-1.)/v.w);
  vec4 s=texture(t,uv);
  vec3 glow=textureLod(t,uv,3.).rgb*.5+textureLod(t,uv,4.5).rgb*.3+textureLod(t,uv,6.).rgb*.2;
  float a=clamp(s.a,0.,1.);
  vec3 c=enc(tone(s.rgb/max(a,.02)+glow*bloom));
  // The sky. Its light side follows the sun.
  float up=clamp((w.y-2.)/17.,0.,1.); float side=clamp((w.x+30.)/60.,0.,1.);
  vec3 dTop=mix(vec3(.455,.655,.725),vec3(.42,.585,.675),pm);
  vec3 dLow=mix(vec3(.905,.885,.805),vec3(.955,.835,.68),pm);
  float warm=mix(1.-side,side,pm);
  vec3 day=mix(mix(dLow,vec3(.985,.915,.77),warm*.55),dTop,pow(up,.62));
  vec3 nit=mix(vec3(.255,.285,.32),vec3(.052,.085,.118),pow(up,.5));
  nit+=vec3(.16,.09,.045)*exp(-up*7.)*(.35+.65*(1.-side));
  vec2 g=w*2.1; vec2 id=floor(g); float r=h(id);
  vec2 f=fract(g)-.5-(vec2(h(id+7.),h(id+19.))-.5)*.7;
  float st=step(.955,r)*smoothstep(.075,.0,length(f))*(.25+.75*h(id+3.))*smoothstep(.12,.5,up);
  nit+=st*vec3(.85,.9,1.);
  vec3 sky=mix(day,nit,night)+enc(glow)*.10*night+flash*vec3(.16,.42,.10);
  c=mix(sky,c,a);
  // The page is the next layer of rock, so it meets the picture on a seam.
  float px=gl_FragCoord.x/dpr, py=res.y-gl_FragCoord.y/dpr;
  float wob=seam(px*.012+w.x*0.)*7.+seam(px*.075)*2.4+seam(px*.42)*1.1;
  float bot=smoothstep(-.6,.6,py-(edge.y-6.5+wob));
  float top=smoothstep(.6,-.6,py-(edge.x+6.5+wob))*step(1.,edge.x);
  float und=smoothstep(.6,-.6,(w.y-deep)*v.w*res.y*.5+wob*1.6);
  float wv=seam(py*.013+40.)*8.+seam(py*.08+9.)*2.6+seam(py*.42)*1.1;
  float rgt=smoothstep(-.6,.6,px-(edge.z-7.+wv));
  c=mix(c,ground,max(max(bot,top),max(und,rgt)));
  c+=(h(gl_FragCoord.xy)-.5)/255.;
  o=vec4(c,1.); }`;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** A fluorescent tube catching: two false starts, then it holds. */
export function strikeCurve(ms) {
  if (ms < 40) return 0;
  if (ms < 85) return 0.75;
  if (ms < 170) return 0.06;
  if (ms < 215) return 0.95;
  if (ms < 330) return 0.16;
  if (ms < 520) return 0.5 + 0.72 * ((ms - 330) / 190);
  if (ms < 900) return 1.22 - 0.22 * ((ms - 520) / 380);
  return 1;
}

/** A picture from a file, or from text packed into the page. */
async function toBlob(url) {
  if (!url.startsWith("data:")) return (await fetch(url)).blob();
  const raw = atob(url.slice(url.indexOf(",") + 1));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], { type: url.slice(5, url.indexOf(";")) });
}

/** Halfway between two views, moving in even zoom steps. */
export function between(a, b, t) {
  const p = Math.exp(Math.log(a.ppu) * (1 - t) + Math.log(b.ppu) * t);
  // Pan in step with the zoom, so the target grows from where it stands.
  const k = Math.abs(a.ppu - b.ppu) < 0.01 ? t : (1 / a.ppu - 1 / p) / (1 / a.ppu - 1 / b.ppu);
  const q = t + (k - t) * 0.55;
  return { x: a.x + (b.x - a.x) * q, z: a.z + (b.z - a.z) * q, ppu: p };
}

export async function createScene(canvas, data, src, opts = {}) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl || !(gl.getExtension("EXT_color_buffer_half_float") || gl.getExtension("EXT_color_buffer_float")))
    throw new Error("no-webgl");

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name.replace("[0]", "");
      u[n] = gl.getUniformLocation(p, n);
    }
    return { p, u };
  };
  const light = program(VERT, LIGHT);
  const mask = program(VERT, MASK);
  const post = program(POST_V, POST);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // ---------------------------------------------------------------- textures
  const tex = {};
  async function loadTex(name) {
    if (tex[name]) return tex[name];
    const slot = { ready: false };
    tex[name] = slot;
    const blob = await toBlob(src(name));
    const im = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    slot.t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, slot.t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    im.close();
    slot.ready = true;
    wake();
    return slot;
  }
  const layer = Object.fromEntries(data.layers.map((l) => [l.name, l]));
  const places = Object.keys(data.rooms).concat("tunnel", "silo");

  // ------------------------------------------------------------------- state
  const S = {
    w: 1, h: 1, dpr: 1,
    view: { x: 1, z: -10, ppu: 8.5 },
    night: opts.mode === "dark" ? 1 : 0,
    pm: opts.pm ? 1 : 0,
    ground: opts.ground ?? [1, 1, 1],
    deep: opts.deep ?? -90,
    edge: opts.edge ?? [0, 1e5, 1e5],
    lamps: Object.fromEntries([...Object.keys(data.rooms), "tunnel", "silo", "topside", "standby", "beam"].map((n) => [n, 0])),
    tint: {},
    bays: [0, 0, 0, 0, 0, 0, 0],
    dip: 1,
    flash: 0,
    tram: null,
  };
  S.lamps.standby = 1;
  S.lamps.tunnel = 1;

  let fbo, acc;
  let ready = false;
  function resize(w, h, dpr = Math.min(2, window.devicePixelRatio || 1)) {
    if (w === S.w && h === S.h && dpr === S.dpr) return;
    Object.assign(S, { w, h, dpr });
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    if (acc) gl.deleteTexture(acc);
    acc = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, acc);
    const levels = Math.floor(Math.log2(Math.max(canvas.width, canvas.height))) + 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, canvas.width, canvas.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    fbo ??= gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, acc, 0);
    wake();
  }

  // -------------------------------------------------------------------- draw
  const vec = () => [S.view.x, S.view.z, (2 * S.view.ppu) / S.w, (2 * S.view.ppu) / S.h];
  const seen = (r) => {
    const hw = S.w / S.view.ppu / 2, hh = S.h / S.view.ppu / 2;
    return r[1] > S.view.x - hw && r[0] < S.view.x + hw && r[3] > S.view.z - hh && r[2] < S.view.z + hh;
  };
  let skyRect;

  function quad(prog, name, rect, k, bays = false) {
    const slot = tex[name];
    if (!slot?.ready) return false;
    gl.useProgram(prog.p);
    gl.bindTexture(gl.TEXTURE_2D, slot.t);
    gl.uniform4f(prog.u.r, ...rect);
    gl.uniform4f(prog.u.v, ...vec());
    if (k) {
      const s = layer[name].scale;
      gl.uniform3f(prog.u.k, k[0] * s, k[1] * s, k[2] * s);
      gl.uniform1f(prog.u.useBays, bays ? 1 : 0);
      gl.uniform1fv(prog.u.bays, S.bays);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  function bases() {
    const out = [];
    const d = 1 - S.night;
    if (d > 0.001) {
      out.push(["day", [0.54 * d, 0.56 * d, 0.58 * d]]);
      if (S.pm < 0.999) out.push(["am", Array(3).fill(0.62 * d * (1 - S.pm))]);
      if (S.pm > 0.001) out.push(["pm", [0.62 * d * S.pm, 0.6 * d * S.pm, 0.56 * d * S.pm]]);
    }
    if (S.night > 0.001) out.push(["night", [0.42 * S.night, 0.45 * S.night, 0.45 * S.night]]);
    return out;
  }

  function draw() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const full = layer.day.rect;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    // What is ground and what is sky.
    gl.colorMask(false, false, false, true);
    quad(mask, "ground", full, null);
    gl.colorMask(true, true, true, false);
    const base = bases();
    for (const [n, k] of base) quad(light, n, full, k);
    // Close up, a sharper cut of the same picture takes its place.
    if (S.view.ppu * S.dpr > 27) {
      for (const pl of places) {
        const r = layer[`${pl}-day`].rect;
        if (!seen(r)) continue;
        const names = base.map(([n, k]) => [`${pl}-${n}`, k]);
        if (!names.every(([n]) => tex[n]?.ready)) {
          for (const [n] of names) loadTex(n);
          continue;
        }
        gl.disable(gl.BLEND);
        quad(light, names[0][0], r, names[0][1]);
        gl.enable(gl.BLEND);
        for (const [n, k] of names.slice(1)) quad(light, n, r, k);
      }
    }
    const gain = 0.8 + 0.2 * S.night;
    const EVEN = { bunks: 1.7, archive: 1.25, biodome: 1.15 };
    for (const n in S.lamps) {
      const a = S.lamps[n] * (n === "beam" ? 1 : S.dip) * (n === "standby" ? 0.4 + 1.5 * S.night : gain) * (EVEN[n] ?? 1);
      if (a < 0.002 || !seen(layer[n].rect)) continue;
      const c = S.tint[n] ?? [1, 1, 1];
      quad(light, n, layer[n].rect, [a * c[0], a * c[1], a * c[2]], n === "tunnel");
    }
    if (S.tram !== null) {
      const r = layer["tram-day"].rect;
      const at = [r[0] + S.tram, r[1] + S.tram, r[2], r[3]];
      if (seen(at)) {
        const g = gain * S.dip;
        quad(light, "tram-glow", at, [g, g, g]);
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_COLOR);
        quad(mask, "tram-mask", at, null);
        gl.blendFunc(gl.ONE, gl.ONE);
        const d = 0.62 * (1 - S.night) + 0.14 * S.night;
        quad(light, "tram-day", at, [d, d, d * (1 + 0.2 * S.night)]);
        quad(light, "tram-lit", at, [g, g, g]);
      }
    }
    gl.disable(gl.BLEND);
    gl.colorMask(true, true, true, true);
    gl.bindTexture(gl.TEXTURE_2D, acc);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(post.p);
    gl.uniform4f(post.u.v, ...vec());
    gl.uniform1f(post.u.night, S.night);
    gl.uniform1f(post.u.pm, S.pm);
    gl.uniform1f(post.u.bloom, 0.022 + 0.13 * S.night);
    gl.uniform1f(post.u.flash, S.flash);
    gl.uniform3f(post.u.ground, ...S.ground);
    gl.uniform1f(post.u.deep, S.deep);
    gl.uniform3f(post.u.edge, ...S.edge);
    gl.uniform1f(post.u.dpr, S.dpr);
    gl.uniform2f(post.u.res, S.w, S.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (ready) opts.onDraw?.(S);
  }

  // ------------------------------------------------------------------ motion
  const tweens = new Map();
  let raf = 0;
  function wake() {
    if (acc && !raf) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    for (const [key, tw] of tweens) {
      tw.start ??= now;
      const ms = now - tw.start - (tw.delay ?? 0);
      if (ms < 0) continue;
      const t = clamp(ms / tw.ms);
      tw.step(t, ms);
      if (t >= 1) {
        if (tweens.get(key) === tw) tweens.delete(key);
        tw.done?.();
      }
    }
    draw();
    if (tweens.size) wake();
  }
  const tween = (key, ms, step, more = {}) =>
    new Promise((done) => {
      tweens.get(key)?.done?.();
      tweens.set(key, { ms: Math.max(1, ms), step, done, ...more });
      wake();
    });

  // --------------------------------------------------------------------- api
  const api = {
    S,
    data,
    resize,
    wake,
    tween,
    /** The view that fits a world rectangle in part of the canvas. */
    fit([x0, x1, z0, z1], area = { x: 0, y: 0, w: S.w, h: S.h }, cover = false) {
      const f = cover ? Math.max : Math.min;
      const ppu = f(area.w / (x1 - x0), area.h / (z1 - z0));
      return {
        ppu,
        x: (x0 + x1) / 2 - (area.x + area.w / 2 - S.w / 2) / ppu,
        z: (z0 + z1) / 2 + (area.y + area.h / 2 - S.h / 2) / ppu,
      };
    },
    look(view, ms = 0, e = ease) {
      if (ms <= 0) {
        tweens.delete("view");
        S.view = view;
        wake();
        return Promise.resolve();
      }
      const from = { ...S.view };
      return tween("view", ms, (t) => {
        S.view = between(from, view, e(t));
      });
    },
    toPx: (x, z) => [(x - S.view.x) * S.view.ppu + S.w / 2, S.h / 2 - (z - S.view.z) * S.view.ppu],
    setLamp(name, v) {
      tweens.delete(`lamp-${name}`);
      S.lamps[name] = v;
      wake();
    },
    /** Turn a room's lights to a level, the way tubes do. */
    strike(name, to, delay = 0) {
      const from = S.lamps[name];
      if (to <= from)
        return tween(`lamp-${name}`, 220, (t) => {
          S.lamps[name] = from + (to - from) * t;
        }, { delay });
      return tween(`lamp-${name}`, 900, (t, ms) => {
        S.lamps[name] = from + (to - from) * strikeCurve(ms);
      }, { delay });
    },
    fadeLamp(name, to, ms) {
      const from = S.lamps[name];
      return tween(`lamp-${name}`, ms, (t) => {
        S.lamps[name] = from + (to - from) * ease(t);
      });
    },
    setBays(list) {
      S.bays = list;
      wake();
    },
    tramTo(x, ms) {
      if (S.tram === null || ms <= 0) {
        S.tram = x;
        wake();
        return Promise.resolve();
      }
      const from = S.tram;
      return tween("tram", ms, (t) => {
        S.tram = from + (x - from) * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
      });
    },
    async setLook({ mode, pm, ground }, ms = 0) {
      const from = { night: S.night, pm: S.pm, ground: [...S.ground] };
      const to = { night: mode === "dark" ? 1 : 0, pm: pm ? 1 : 0, ground };
      await Promise.all(needed(to).map(loadTex));
      const set = (t) => {
        S.night = from.night + (to.night - from.night) * t;
        S.pm = from.pm + (to.pm - from.pm) * t;
        S.ground = from.ground.map((g, i) => g + (to.ground[i] - g) * t);
      };
      if (ms <= 0) {
        set(1);
        wake();
        return;
      }
      return tween("look", ms, (t) => set(ease(t)));
    },
    /** Copy one view into a flat canvas, for a picture inside the page. */
    async still(target, rect, w, h, lamps = {}) {
      await Promise.all(bases().flatMap(([n]) => [`silo-${n}`]).map(loadTex));
      const keep = { view: S.view, w: S.w, h: S.h, dpr: S.dpr, lamps: S.lamps, deep: S.deep, edge: S.edge };
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      S.lamps = { ...S.lamps, ...lamps };
      S.deep = -90;
      S.edge = [0, 1e5, 1e5];
      resize(w, h, dpr);
      S.view = api.fit(rect, undefined, true);
      const quiet = opts.onDraw;
      opts.onDraw = null;
      draw();
      target.width = canvas.width;
      target.height = canvas.height;
      target.getContext("2d").drawImage(canvas, 0, 0);
      opts.onDraw = quiet;
      Object.assign(S, { lamps: keep.lamps, deep: keep.deep, edge: keep.edge });
      resize(keep.w, keep.h, keep.dpr);
      S.view = keep.view;
      draw();
    },
    /** The test goes wrong. The beam runs hot, the place goes dark, it comes back. */
    cascade(ms = 3000) {
      const rest = { ...S.lamps };
      const [cx, cz] = [0, -10];
      const reach = (n) => {
        const r = data.rooms[n];
        return r ? Math.hypot((r[0] + r[1]) / 2 - cx, (r[2] + r[3]) / 2 - cz) / 22 : n === "topside" ? 0.5 : 0.7;
      };
      const rooms = Object.keys(rest).filter((n) => n !== "beam" && n !== "standby");
      const green = [0.35, 1.35, 0.42];
      return tween("cascade", ms, (t) => {
        const s = t * 3;
        const jitter = 0.82 + 0.18 * Math.sin(t * 190) * Math.sin(t * 77);
        S.lamps.beam = s < 0.9 ? (s / 0.9) ** 2 * 1.1 * jitter : s < 1.75 ? 2.6 * jitter : 0;
        for (const n of rooms) {
          const d = reach(n) * 0.55;
          let level = rest[n];
          let mix = 0;
          if (s < 0.9) level = rest[n] * (1 - 0.75 * (s / 0.9) * (0.6 + 0.4 * jitter));
          else if (s < 1.75) {
            const wave = clamp((s - 0.9 - d) / 0.12);
            level = rest[n] * 0.22 * (1 - wave) + 1.25 * wave * jitter;
            mix = wave;
          } else {
            const back = (s - 1.98 - d * 0.9) * 1000;
            level = back < 0 ? 0 : rest[n] * strikeCurve(back);
          }
          S.lamps[n] = level;
          S.tint[n] = green.map((g) => 1 + (g - 1) * mix);
        }
        S.flash = s > 0.9 && s < 1.75 ? 0.75 * jitter * (1 - (s - 0.9) / 1.1) : 0;
        if (t >= 1) {
          S.lamps = rest;
          S.lamps.beam = 0;
          S.tint = {};
          S.flash = 0;
        }
      });
    },
  };
  function needed(look) {
    return look.night ? ["night"] : ["day", look.pm ? "pm" : "am"];
  }
  layer.ground = { scale: 1 };
  layer["tram-mask"] = { scale: 1 };
  await Promise.all([
    ...needed(S),
    "ground", "standby", "topside", "beam", "tunnel", "silo",
    "tram-day", "tram-lit", "tram-glow", "tram-mask",
    ...Object.keys(data.rooms),
  ].map(loadTex));
  ready = true;
  return api;
}
