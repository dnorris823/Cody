// A small engine in the manner of 1998, with no library.
//
// The level is brushes with 64 pixel pictures on them. Every wall carries tiny
// stored pictures of the light on it, one for each light that can switch, and
// this adds them up. It draws a low resolution frame, dithers it to sixteen
// bits, and lets the browser scale it up with hard pixels.
//
// Nothing runs while nothing changes.

const FINISH = `
uniform vec2 res; uniform float px; uniform vec3 ground; uniform vec3 edge; uniform float soft; uniform vec4 V; uniform float deep;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float seam(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f)-.5; }
float bayer(vec2 p){ ivec2 q=ivec2(p)&3; int m=q.x+q.y*4;
  int t[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(t[m])+.5)/16.-.5; }
vec4 finish(vec3 c, float a){
  vec2 f=vec2(gl_FragCoord.x, res.y-gl_FragCoord.y)*px;
  if(soft<.5){ vec3 n=vec3(31.,63.,31.); c=floor(clamp(c,0.,1.)*n+bayer(gl_FragCoord.xy)*.9+.5)/n; }
  float wb=seam(f.x*.012)*8.+seam(f.x*.08)*4.+seam(f.x*.35)*2.;
  float wv=seam(f.y*.013+40.)*9.+seam(f.y*.08+9.)*4.+seam(f.y*.35)*2.;
  float wz=V.y+(1.-2.*(f.y/(res.y*px)))/V.w;
  bool out_=f.y>edge.y-7.+wb || (edge.x>1. && f.y<edge.x+7.+wb) || f.x>edge.z-8.+wv || wz<deep+wb*.12;
  if(out_) return vec4(ground,1.);
  return vec4(c,a); }`;

const LEVEL_V = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec2 t; layout(location=2) in vec2 l; layout(location=3) in vec2 i;
uniform vec4 V; uniform vec3 E; uniform float ox; uniform vec2 far; uniform vec2 lsize;
out vec2 uv; out vec2 lm; out vec3 w; flat out float k;
void main(){ vec3 q=p/256.; q.x+=ox; float depth=q.y+E.z; float s=depth/E.z;
  uv=t/1024.; lm=l/32./lsize; w=q; k=i.x;
  gl_Position=vec4(((E.x-V.x)*s+q.x-E.x)*V.z,((E.y-V.y)*s+q.z-E.y)*V.w,(far.x*depth+far.y)/E.z,s); }`;

const LEVEL_F = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 uv; in vec2 lm; in vec3 w; flat in float k; out vec4 o;
uniform sampler2DArray tex; uniform sampler2DArray light; uniform sampler2D rock;
uniform vec3 W[7]; uniform float glow; uniform float bays[7]; uniform float useBays; uniform vec4 dl; uniform float wet; uniform float time; uniform float gain;
${FINISH}
void main(){
  vec2 q=uv; if(wet>.5) q+=sin(q.yx*6.2832+time*1.7)*.055;
  vec4 t= k>254. ? vec4(texture(rock,q).rgb,.5) : texture(tex,vec3(q,k));
  // Holes are cut from the full picture, so thin steel survives a distance.
  if(k<254. && textureLod(tex,vec3(q,k),0.).a<.2) discard;
  vec3 L=vec3(0.);
  for(int i=0;i<7;i++){ if(W[i].r+W[i].g+W[i].b<=0.) continue;
    vec3 m=pow(texture(light,vec3(lm,float(i))).rgb,vec3(2.2))*W[i];
    if(i==5 && useBays>.5){ float b=w.x/6.+3.; float a=.12; for(int j=0;j<7;j++) if(abs(b-float(j))<.5) a=bays[j]; m*=a; }
    L+=m; }
  // The tram's lamps, stepped to the same half metre grid as the stored light.
  if(dl.w>0.){ vec3 g=floor(w*2.+.5)*.5; float d=length((g-vec3(dl.x,1.8,dl.y))*vec3(.62,1.,1.)); L+=vec3(1.,.9,.66)*dl.w*max(0.,1.-d/5.2); }
  vec3 g=pow(max(L*gain,0.),vec3(1./2.2));
  vec3 c=t.rgb*min(g*1.28,vec3(1.9));
  float b=smoothstep(.72,.92,t.a);
  float gl=glow; if(useBays>.5){ float bb=w.x/6.+3.; float a=.12; for(int j=0;j<7;j++) if(abs(bb-float(j))<.5) a=bays[j]; gl*=a; }
  c=mix(c,t.rgb*(min(g,vec3(.6))*.7+gl*1.1),b);
  o=finish(c, wet>.5 ? .6 : 1.); }`;

const SKY_V = `#version 300 es
layout(location=0) in vec2 p; void main(){ gl_Position=vec4(p*2.-1.,.9999,1.); }`;

const SKY_F = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D a; uniform vec3 E; uniform vec3 flash;
${FINISH}
void main(){ vec2 n=gl_FragCoord.xy/res*2.-1.; vec2 d=(vec2(V.x+n.x/V.z,V.y+n.y/V.w)-E.xy)/E.z;
  vec2 q=vec2(d.x*.75+.47,.985-d.y*2.4); q.y=clamp(q.y,.004,.996);
  o=finish(texture(a,q).rgb+flash,1.); }`;

const GLOW_V = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec2 c; layout(location=2) in vec4 r;
uniform vec4 V; uniform vec3 E; uniform vec2 far; out vec2 q; out vec4 k;
void main(){ float depth=p.y+E.z; float s=depth/E.z; q=c; k=r;
  gl_Position=vec4(((E.x-V.x)*s+p.x-E.x)*V.z,((E.y-V.y)*s+p.z-E.y)*V.w,(far.x*depth+far.y)/E.z,s); }`;

const GLOW_F = `#version 300 es
precision highp float; in vec2 q; in vec4 k; out vec4 o; uniform float time;
${FINISH}
void main(){ float a;
  if(k.a<0.){ float x=abs(q.x); a=(smoothstep(1.,.0,x)*.5+smoothstep(.34,.0,x))*-k.a; a*=.8+.2*sin(q.y*9.-time*30.); }
  else { float d=length(q); a=max(0.,1.-d); a=a*a*k.a; a=floor(a*24.+bayer(gl_FragCoord.xy)*.9+.5)/24.; }
  if(a<=.002) discard;
  vec4 f=finish(vec3(0.),1.); if(f.rgb==ground) discard;
  o=vec4(k.rgb*a,1.); }`;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Light patterns as letters, the way those levels stored them: a is dark, m is
 * normal, z is twice as bright, and each letter lasts a twentieth of a second.
 */
const STRIKE = "aakaabqaaacmazbqzxusqonmm";
const style = (s, ms) => {
  const i = Math.floor(ms / 50);
  return i >= s.length ? 1 : (s.charCodeAt(Math.max(0, i)) - 97) / 12;
};

/** Halfway between two views. The camera moves through the place, not over a picture. */
export function between(a, b, t) {
  const mix = (p, q) => p + (q - p) * t;
  const lg = (p, q) => Math.exp(mix(Math.log(p), Math.log(q)));
  const ppu = lg(a.ppu, b.ppu);
  const k = Math.abs(a.ppu - b.ppu) < 0.01 ? t : (1 / a.ppu - 1 / ppu) / (1 / a.ppu - 1 / b.ppu);
  const q = t + (k - t) * 0.55;
  return { x: a.x + (b.x - a.x) * q, z: a.z + (b.z - a.z) * q, ppu, d: lg(a.d, b.d), ex: a.ex + (b.ex - a.ex) * q, ez: a.ez + (b.ez - a.ez) * q };
}

/** A file, or the same bytes packed into the page as text. */
async function bytes(url) {
  if (!url.startsWith("data:")) return (await fetch(url)).blob();
  const raw = atob(url.slice(url.indexOf(",") + 1));
  const b = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
  if (url.startsWith("data:application/deflate"))
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
  return new Blob([b], { type: url.slice(5, url.indexOf(";")) });
}

export async function createScene(canvas, data, src, opts = {}) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no-webgl");

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name.replace("[0]", "");
      u[n] = gl.getUniformLocation(p, n);
    }
    return { p, u };
  };
  const level = program(LEVEL_V, LEVEL_F);
  const sky = program(SKY_V, SKY_F);
  const glow = program(GLOW_V, GLOW_F);

  // ------------------------------------------------------------------- state
  const mode = opts.soft ?? false;
  const S = {
    w: 1, h: 1, px: opts.px ?? 1, soft: mode,
    view: { x: 1, z: -10, ppu: 8.5, d: 62, ex: 1, ez: 2.2 },
    night: opts.mode === "dark" ? 1 : 0,
    pm: opts.pm ? 1 : 0,
    ground: opts.ground ?? [1, 1, 1],
    deep: opts.deep ?? -90,
    edge: [0, 1e5, 1e5],
    lamps: { control: 0, chamber: 0, biodome: 0, machines: 0, coolant: 0, motorpool: 0, bunks: 0, archive: 0, tunnel: 1, silo: 0, topside: 0, standby: 1, beam: 0, tram: 1 },
    tint: {}, bays: [1, 1, 1, 1, 1, 1, 1], flash: 0, shake: 0, tram: null, time: 0,
  };

  // ------------------------------------------------------------------- files
  const pixels = async (name) => {
    const im = await createImageBitmap(await bytes(src(name)));
    const c = document.createElement("canvas");
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    return g.getImageData(0, 0, c.width, c.height);
  };
  const [sheet, mask, mesh] = await Promise.all([pixels("textures"), pixels("masks"), bytes(src("mesh")).then((b) => b.arrayBuffer())]);
  for (let i = 0; i < sheet.data.length; i += 4) sheet.data[i + 3] = mask.data[i];
  const array = (w, h, n) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, n > 20 ? 6 : 1, gl.RGBA8, w, h, n);
    return t;
  };
  const tex = array(64, 64, data.count);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 64, 64, data.count, gl.RGBA, gl.UNSIGNED_BYTE, sheet.data);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  const [lw, lh] = data.light;
  const light = array(lw, lh, 7);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const flat = (im, wrap) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const rock = flat(await pixels("rock"), gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const skies = {};
  const have = new Set();
  /** Each mode needs only its own light and its own sky. */
  async function loadLight(name) {
    const i = data.layers.indexOf(name);
    if (have.has(name)) return;
    have.add(name);
    const im = await pixels(`light-${name}`);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, light);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, lw, lh, 1, gl.RGBA, gl.UNSIGNED_BYTE, im.data);
  }
  async function loadSky(name) {
    if (!skies[name]) skies[name] = flat(await pixels(`sky-${name}`), gl.REPEAT);
    filters();
  }
  const skyName = (l = S) => (l.night > 0.5 ? "night" : l.pm > 0.5 ? "pm" : "am");
  const need = (l) => Promise.all([...(l.night > 0.5 ? ["night"] : ["day", l.pm > 0.5 ? "pm" : "am"]).map(loadLight), loadSky(skyName(l))]);

  /** Hard pixels, or the smeared look of a 3D card from the same year. */
  function filters() {
    const f = S.soft ? [gl.LINEAR, gl.LINEAR_MIPMAP_LINEAR] : [gl.NEAREST, gl.NEAREST_MIPMAP_NEAREST];
    for (const [t, kind] of [[tex, gl.TEXTURE_2D_ARRAY], [rock, gl.TEXTURE_2D], ...Object.values(skies).map((s) => [s, gl.TEXTURE_2D])]) {
      gl.bindTexture(kind, t);
      gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, f[0]);
      gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, f[1]);
    }
  }

  // -------------------------------------------------------------------- mesh
  const parts = {};
  for (const c of data.chunks) {
    const va = gl.createVertexArray();
    gl.bindVertexArray(va);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mesh, c.v[0], c.v[1] * 16), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(mesh, c.i[0], c.i[1] * 2), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0);
    gl.vertexAttribPointer(1, 2, gl.SHORT, false, 16, 6);
    gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, false, 16, 10);
    gl.vertexAttribPointer(3, 2, gl.UNSIGNED_BYTE, false, 16, 14);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    parts[c.name] = { ...c, va };
  }
  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const fx = gl.createVertexArray();
  const fxBuf = gl.createBuffer();
  gl.bindVertexArray(fx);
  gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
  for (const [i, n, o] of [[0, 3, 0], [1, 2, 12], [2, 4, 20]]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o);
  }
  gl.bindVertexArray(null);

  // -------------------------------------------------------------------- draw
  let ready = false;
  function resize(w, h, px = S.px) {
    // Whole pixels only, so the grid stays even. A sliver may hang over the edge.
    canvas.width = Math.ceil(w / px - 0.01);
    canvas.height = Math.ceil(h / px - 0.01);
    Object.assign(S, { w: canvas.width * px, h: canvas.height * px, px });
    canvas.style.width = `${S.w}px`;
    canvas.style.height = `${S.h}px`;
    canvas.style.imageRendering = S.soft ? "auto" : "pixelated";
    wake();
  }
  const V = () => {
    const v = S.view;
    const j = S.shake ? [(Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake] : [0, 0];
    return [v.x + j[0], v.z + j[1], (2 * v.ppu) / S.w, (2 * v.ppu) / S.h];
  };
  function shared(p, v) {
    gl.useProgram(p.p);
    gl.uniform4f(p.u.V, ...v);
    gl.uniform3f(p.u.E, S.view.ex, S.view.ez, S.view.d);
    gl.uniform2f(p.u.res, canvas.width, canvas.height);
    gl.uniform1f(p.u.px, S.w / canvas.width);
    gl.uniform3f(p.u.ground, ...S.ground);
    gl.uniform3f(p.u.edge, ...S.edge);
    gl.uniform1f(p.u.deep, S.deep);
    gl.uniform1f(p.u.soft, S.soft ? 1 : 0);
    const near = Math.max(0.5, S.view.d - 1.5);
    const f = S.view.d + 150;
    if (p.u.far) gl.uniform2f(p.u.far, (f + near) / (f - near), (-2 * f * near) / (f - near));
    if (p.u.time) gl.uniform1f(p.u.time, S.time);
  }
  const LEVELS = { day: 0.8, sun: 0.7, night: 1.15, standby: [0.3, 1.5], own: [0.7, 1.0] };
  function chunkLight(c) {
    const d = 1 - S.night;
    const own = c.group === "standby" ? 0 : (S.lamps[c.group] ?? 0);
    const t = S.tint[c.group] ?? [1, 1, 1];
    const n = c.scale;
    const g = LEVELS.own[0] * d + LEVELS.own[1] * S.night;
    const x = c.name === "chamber" ? S.lamps.beam : c.name === "tram" ? S.lamps.tunnel * g * 0.8 : 0;
    const sb = S.lamps.standby * (LEVELS.standby[0] * d + LEVELS.standby[1] * S.night);
    const flatw = [LEVELS.day * d, LEVELS.sun * d * (1 - S.pm), LEVELS.sun * d * S.pm, LEVELS.night * S.night, sb];
    return [...flatw.flatMap((v, i) => [v * n[i], v * n[i], v * n[i]]), own * g * n[5] * t[0], own * g * n[5] * t[1], own * g * n[5] * t[2], x * n[6], x * n[6], x * n[6]];
  }
  const EVEN = { bunks: 1.5, biodome: 1.1, archive: 1.15, topside: 1.4 };

  function draw() {
    const v = V();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    // The painted sky, behind everything.
    shared(sky, v);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, skies[skyName()] ?? Object.values(skies)[0]);
    gl.uniform3f(sky.u.flash, S.flash * 0.1, S.flash * 0.34, S.flash * 0.06);
    gl.bindVertexArray(quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    shared(level, v);
    gl.uniform1i(level.u.tex, 0);
    gl.uniform1i(level.u.light, 1);
    gl.uniform1i(level.u.rock, 2);
    gl.uniform2f(level.u.lsize, lw, lh);
    gl.uniform1f(level.u.gain, 1);
    gl.uniform1fv(level.u.bays, S.bays);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, light);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, rock);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    const part = (c, ox = 0) => {
      const e = EVEN[c.name] ?? 1;
      const L = chunkLight(c);
      for (let i = 15; i < 18; i++) L[i] *= e;
      gl.uniform3fv(level.u.W, L);
      gl.uniform1f(level.u.glow, c.group === "standby" ? S.lamps.standby : (S.lamps[c.group] ?? 0));
      gl.uniform1f(level.u.ox, ox);
      gl.uniform1f(level.u.useBays, c.name === "tunnel" ? 1 : 0);
      gl.uniform1f(level.u.wet, c.name === "water" ? 1 : 0);
      gl.uniform4f(level.u.dl, (S.tram ?? 0) + 0.4, -20.3, 0, c.name === "tunnel" && S.tram !== null ? S.lamps.tram * (0.28 + 0.5 * S.night) : 0);
      gl.bindVertexArray(c.va);
      gl.drawElements(gl.TRIANGLES, c.i[1], gl.UNSIGNED_SHORT, 0);
    };
    for (const n in parts) if (n !== "water" && n !== "tram") part(parts[n]);
    if (S.tram !== null) part(parts.tram, S.tram);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    part(parts.water);
    sprites(v);
    gl.depthMask(true);
    gl.bindVertexArray(null);
    if (ready) opts.onDraw?.(S);
  }

  const rgb = (h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255);
  /** Glows, the beam and the arcs: flat pictures added on top. */
  function sprites(v) {
    const out = [];
    const put = (pts, c) => {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const i of [0, 1, 2, 0, 2, 3]) out.push(...pts[i], ...q[i], ...c);
    };
    const dim = 0.28 + 0.72 * S.night;
    for (const n in parts) {
      const c = parts[n];
      const lv = c.group === "standby" ? 0 : (S.lamps[c.group] ?? 0);
      const t = S.tint[c.group] ?? [1, 1, 1];
      for (const [x, y, z, s, col, pw] of c.glow) {
        const amber = col === "#ff8c2e";
        let a = (amber ? S.lamps.standby * 0.8 : lv) * pw * dim;
        const px = n === "tram" ? x + (S.tram ?? -99) : x;
        if (n === "tunnel") {
          const b = Math.round(x / data.bay + 3);
          a *= S.bays[b] ?? 0.12;
        }
        if (a < 0.02) continue;
        const k = rgb(col);
        const h = s / 2;
        put([[px - h, y, z - h], [px + h, y, z - h], [px + h, y, z + h], [px - h, y, z + h]], [k[0] * t[0], k[1] * t[1], k[2] * t[2], Math.min(1.3, a)]);
      }
    }
    if (S.lamps.beam > 0.02) {
      const r = data.rooms.chamber;
      const [lo, hi, y] = [r[2] + 1.3, r[3] - 5.1, 5.2];
      const b = Math.min(1.4, S.lamps.beam);
      for (const w of [0.24, 0.75]) put([[-w, y, lo], [w, y, lo], [w, y, hi], [-w, y, hi]], [0.45, 1, 0.3, -b]);
      put([[-3.4, y - 0.4, lo - 3], [3.4, y - 0.4, lo - 3], [3.4, y - 0.4, lo + 3.8], [-3.4, y - 0.4, lo + 3.8]], [0.4, 1, 0.28, b * 0.8]);
      if (S.lamps.beam > 1.3)
        for (let k = 0; k < 5; k++) {
          // Arcs that jump from the pedestal to whatever is near.
          let [x, z] = [0, lo + 1 + Math.random() * 3];
          const [tx, tz] = [(Math.random() < 0.5 ? -1 : 1) * (2.4 + Math.random() * 2.2), r[2] + 0.5 + Math.random() * 11];
          for (let i = 1; i <= 7; i++) {
            const nx = (tx * i) / 7 + (Math.random() - 0.5) * 0.9;
            const nz = lo + 2 + ((tz - lo - 2) * i) / 7 + (Math.random() - 0.5) * 0.9;
            const [dx, dz] = [nx - x, nz - z];
            const m = Math.hypot(dx, dz) || 1;
            const [ax, az] = [(-dz / m) * 0.09, (dx / m) * 0.09];
            put([[x - ax, y - 0.6, z - az], [x + ax, y - 0.6, z + az], [nx + ax, y - 0.6, nz + az], [nx - ax, y - 0.6, nz - az]], [0.75, 1, 0.65, -1.6]);
            [x, z] = [nx, nz];
          }
        }
    }
    if (!out.length) return;
    shared(glow, v);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(fx);
    gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, out.length / 9);
  }

  // ------------------------------------------------------------------ motion
  const tweens = new Map();
  let raf = 0;
  let slow = 0;
  let until = 0;
  function wake() {
    if (ready && !raf) raf = requestAnimationFrame(frame);
  }
  /** Water keeps moving for a few seconds after someone touches the page. */
  function stir(ms = 6000) {
    if (opts.calm) return;
    until = performance.now() + ms;
    wake();
  }
  function frame(now) {
    raf = 0;
    S.time = now / 1000;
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
    else if (now < until && !slow) {
      slow = setTimeout(() => {
        slow = 0;
        wake();
      }, 90);
    }
  }
  const tween = (key, ms, step, more = {}) =>
    new Promise((done) => {
      tweens.get(key)?.done?.();
      tweens.set(key, { ms: Math.max(1, ms), step, done, ...more });
      wake();
    });

  const api = {
    S,
    data,
    resize,
    wake,
    stir,
    tween,
    /** The view that fits a world rectangle in part of the canvas, from a given eye. */
    fit([x0, x1, z0, z1], area = { x: 0, y: 0, w: S.w, h: S.h }, cover = false, eye = {}) {
      const ppu = (cover ? Math.max : Math.min)(area.w / (x1 - x0), area.h / (z1 - z0));
      return {
        ppu,
        x: (x0 + x1) / 2 - (area.x + area.w / 2 - S.w / 2) / ppu,
        z: (z0 + z1) / 2 + (area.y + area.h / 2 - S.h / 2) / ppu,
        d: 62, ex: 1, ez: 2.2, ...eye,
      };
    },
    look(view, ms = 0) {
      if (ms <= 0) {
        tweens.delete("view");
        S.view = view;
        wake();
        return Promise.resolve();
      }
      const from = { ...S.view };
      return tween("view", ms, (t) => {
        S.view = between(from, view, ease(t));
      });
    },
    toPx: (x, z) => [(x - S.view.x) * S.view.ppu + S.w / 2, S.h / 2 - (z - S.view.z) * S.view.ppu],
    setLamp(name, v) {
      tweens.delete(`lamp-${name}`);
      S.lamps[name] = v;
      wake();
    },
    /** Turn a room's lights to a level, the way tubes do. */
    strike(name, to) {
      const from = S.lamps[name];
      stir();
      if (to <= from) return tween(`lamp-${name}`, 160, (t) => {
        S.lamps[name] = t < 1 ? from * 0.4 : to;
      });
      return tween(`lamp-${name}`, STRIKE.length * 50, (t, ms) => {
        S.lamps[name] = t >= 1 ? to : from + (to - from) * style(STRIKE, ms);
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
    async setLook({ mode: m, pm, ground }) {
      const to = { night: m === "dark" ? 1 : 0, pm: pm ? 1 : 0 };
      await need(to);
      Object.assign(S, to, { ground });
      wake();
    },
    /** Software or 3D card. */
    setRender(soft, px) {
      S.soft = soft;
      filters();
      resize(S.w, S.h, px);
    },
    async still(target, rect, w, h, lamps = {}, eye = {}) {
      const keep = { view: S.view, w: S.w, h: S.h, px: S.px, lamps: S.lamps, deep: S.deep, edge: S.edge };
      Object.assign(S, { lamps: { ...S.lamps, ...lamps }, deep: -90, edge: [0, 1e5, 1e5], w, h });
      canvas.width = Math.round(w / S.px);
      canvas.height = Math.round(h / S.px);
      S.view = api.fit(rect, undefined, true, eye);
      const was = ready;
      ready = false;
      draw();
      target.width = canvas.width;
      target.height = canvas.height;
      target.getContext("2d").drawImage(canvas, 0, 0);
      ready = was;
      Object.assign(S, keep);
      canvas.width = Math.round(S.w / S.px);
      canvas.height = Math.round(S.h / S.px);
      draw();
    },
    /** The test goes wrong. The beam runs hot, the place goes dark, it comes back. */
    cascade(ms = 3400) {
      const rest = { ...S.lamps };
      const reach = (n) => {
        const r = data.rooms[n];
        return r ? Math.hypot((r[0] + r[1]) / 2, (r[2] + r[3]) / 2 + 10) / 22 : n === "topside" ? 0.5 : 0.7;
      };
      const rooms = Object.keys(rest).filter((n) => !["beam", "standby", "tram"].includes(n));
      const green = [0.3, 1.5, 0.35];
      stir(ms + 4000);
      return tween("cascade", ms, (t) => {
        const s = t * 3.4;
        // Ten steps a second, as a light pattern would.
        const j = [1, 0.62, 0.9, 0.5, 1, 0.75, 0.4, 0.95][Math.floor(s * 20) % 8];
        S.lamps.beam = s < 1 ? s * s * 1.1 * (0.7 + 0.3 * j) : s < 2 ? 1.5 + 1.1 * j : 0;
        S.shake = s < 1 ? s * 0.12 : s < 2 ? 0.42 : s < 2.5 ? 0.42 * (2.5 - s) * 2 : 0;
        for (const n of rooms) {
          const d = reach(n) * 0.6;
          let lv = rest[n];
          let mix = 0;
          if (s < 1) lv = rest[n] * (1 - s * 0.75 * (1.3 - j));
          else if (s < 2) {
            mix = s - 1 > d ? 1 : 0;
            lv = mix ? 0.75 + 0.7 * j : rest[n] * 0.15;
          } else {
            const back = (s - 2.25 - d * 0.7) * 1000;
            lv = back < 0 ? 0 : rest[n] * style(STRIKE.slice(4), back);
          }
          S.lamps[n] = lv;
          S.tint[n] = green.map((g) => 1 + (g - 1) * mix);
        }
        S.lamps.tram = s < 1 ? 1 : s < 2.4 ? 0 : 1;
        S.flash = s > 1 && s < 2 ? j : 0;
        if (t >= 1) {
          S.lamps = rest;
          S.lamps.beam = 0;
          S.tint = {};
          S.flash = 0;
          S.shake = 0;
        }
      });
    },
  };
  await Promise.all([need(S), loadLight("standby"), loadLight("own"), loadLight("extra")]);
  filters();
  ready = true;
  return api;
}
