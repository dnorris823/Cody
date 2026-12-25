import scene from "./assets/scene.json";
import type { Layout, View } from "./rooms.ts";

// A small engine in the manner of 1998, with no library.
//
// The level is brushes with 64 pixel pictures on them. Every wall carries tiny
// stored pictures of the light on it, one for each light that can switch, and
// this adds them up. It draws a low resolution frame, dithers it to sixteen
// bits, and lets the browser scale it up with hard pixels.
//
// Nothing runs while nothing changes. The level comes from
// docs/themes/black-mesa-section/model.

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
uniform vec3 W[7]; uniform float glow; uniform float bays[7]; uniform float useBays; uniform vec4 dl; uniform float wet; uniform float time; uniform float inside;
${FINISH}
void main(){
  vec2 q=uv; if(wet>.5) q+=sin(q.yx*6.2832+time*1.7)*.055;
  vec4 t= k>254. ? vec4(texture(rock,q).rgb,.5) : texture(tex,vec3(q,k));
  // Holes are cut from the full picture, so thin steel survives a distance.
  if(k<254. && textureLod(tex,vec3(q,k),0.).a<.2) discard;
  vec3 L=vec3(0.);
  for(int i=0;i<7;i++){ if(W[i].r+W[i].g+W[i].b<=0.) continue;
    vec3 m=pow(texture(light,vec3(lm,float(i))).rgb,vec3(2.2))*W[i];
    if(i<3 && w.y>.2) m*=inside;
    if(i==5 && useBays>.5){ float b=w.x/6.+3.; float a=.12; for(int j=0;j<7;j++) if(abs(b-float(j))<.5) a=bays[j]; m*=a; }
    L+=m; }
  // The tram's lamps, stepped to the same half metre grid as the stored light.
  if(dl.w>0.){ vec3 g=floor(w*2.+.5)*.5; float d=length((g-vec3(dl.x,1.8,dl.y))*vec3(.62,1.,1.)); L+=vec3(1.,.9,.66)*dl.w*max(0.,1.-d/5.2); }
  vec3 g=pow(max(L,0.),vec3(1./2.2));
  vec3 c=t.rgb*min(g*1.28,vec3(1.9));
  float b=smoothstep(.72,.92,t.a);
  float gl=glow; if(useBays>.5){ float bb=w.x/6.+3.; float a=.12; for(int j=0;j<7;j++) if(abs(bb-float(j))<.5) a=bays[j]; gl*=a; }
  c=mix(c,t.rgb*(min(g,vec3(.6))*.7+gl*1.1),b);
  o=finish(c, wet>.5 ? .6 : 1.); }`;

const SKY_V = `#version 300 es
layout(location=0) in vec2 p; void main(){ gl_Position=vec4(p*2.-1.,.9999,1.); }`;

const SKY_F = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D a; uniform sampler2D b; uniform float k; uniform vec3 E; uniform vec3 flash;
${FINISH}
void main(){ vec2 n=gl_FragCoord.xy/res*2.-1.; vec2 d=(vec2(V.x+n.x/V.z,V.y+n.y/V.w)-E.xy)/E.z;
  vec2 q=vec2(d.x*.75+.47,.985-d.y*2.4); q.y=clamp(q.y,.004,.996);
  o=finish(mix(texture(a,q).rgb,texture(b,q).rgb,k)+flash,1.); }`;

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

/** The files the engine reads, by name. Vite gives each one its address in the build. */
const FILES = import.meta.glob<string>("./assets/*.{webp,bin}", {
  query: "?url",
  import: "default",
  eager: true,
});
function file(name: string): string {
  const url = FILES[`./assets/${name}`];
  if (!url) throw new Error(`No picture called ${name}`);
  return url;
}

export const LAYOUT = {
  rooms: scene.rooms,
  silo: scene.silo,
  shaft: scene.shaft,
  bay: scene.bay,
} as unknown as Layout;

/** The groups of lights that switch on their own. */
export type Lamp =
  | keyof typeof scene.rooms
  | "topside"
  | "tunnel"
  | "silo"
  | "standby"
  | "beam"
  | "tram";

type Vec3 = [number, number, number];
type Vec4 = [number, number, number, number];
type Glow = [x: number, y: number, z: number, size: number, colour: string, power: number];

interface Chunk {
  name: string;
  group: string | null;
  v: [offset: number, count: number];
  i: [offset: number, count: number];
  /** How bright a full pixel is in each of the seven stored pictures of light. */
  scale: number[];
  glow: Glow[];
}
interface Part extends Chunk {
  va: WebGLVertexArrayObject;
}
const CHUNKS = scene.chunks as unknown as Chunk[];
const [LIGHT_W, LIGHT_H] = scene.light as [number, number];
const LAYERS = ["day", "am", "pm", "night", "standby", "own", "extra"] as const;
type Layer = (typeof LAYERS)[number];

/** The rooms under the rock. Daylight only reaches them through the cut. */
const INDOORS = new Set<string | null>(Object.keys(scene.rooms));

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const glide = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * Light patterns as letters, the way those levels stored them: a is dark, m is
 * normal, z is twice as bright, and each letter lasts a twentieth of a second.
 */
const STRIKE = "aakaabqaaacmazbqzxusqonmm";
const LETTER_MS = 50;
export const STRIKE_MS = STRIKE.length * LETTER_MS;
const style = (pattern: string, ms: number) => {
  const i = Math.floor(ms / LETTER_MS);
  return i >= pattern.length ? 1 : (pattern.charCodeAt(Math.max(0, i)) - 97) / 12;
};

/** Halfway between two views. The camera moves through the place, not over a picture. */
export function between(a: View, b: View, t: number): View {
  const mix = (p: number, q: number, k: number) => p + (q - p) * k;
  const lg = (p: number, q: number) => Math.exp(mix(Math.log(p), Math.log(q), t));
  const ppu = lg(a.ppu, b.ppu);
  const k = Math.abs(a.ppu - b.ppu) < 0.01 ? t : (1 / a.ppu - 1 / ppu) / (1 / a.ppu - 1 / b.ppu);
  const q = t + (k - t) * 0.55;
  return {
    x: mix(a.x, b.x, q),
    z: mix(a.z, b.z, q),
    ppu,
    d: lg(a.d, b.d),
    ex: mix(a.ex, b.ex, q),
    ez: mix(a.ez, b.ez, q),
  };
}

const rgb = (h: string) =>
  [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255) as Vec3;

/** The pixels of a picture, read without the browser's colour changes. */
async function pixels(name: string): Promise<ImageData> {
  const im = await createImageBitmap(await (await fetch(file(`${name}.webp`))).blob());
  const c = document.createElement("canvas");
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("no-canvas");
  g.drawImage(im, 0, 0);
  im.close();
  return g.getImageData(0, 0, c.width, c.height);
}

async function meshBytes(): Promise<ArrayBuffer> {
  const packed = (await fetch(file("mesh.bin"))).body;
  if (!packed) throw new Error("no-mesh");
  return new Response(packed.pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
}

interface Program {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

interface Tween {
  ms: number;
  step: (t: number, ms: number) => void;
  done: () => void;
  start?: number;
}

export interface SceneState {
  w: number;
  h: number;
  /** One drawn pixel, in CSS pixels. */
  px: number;
  soft: boolean;
  view: View;
  /** 0 by day, 1 at night. */
  night: number;
  /** 1 once the sun is in the west. */
  pm: number;
  ground: Vec3;
  /** Below this, in metres, the picture is the page's own background. */
  deep: number;
  /** Where the picture stops: top, bottom and right, in CSS pixels. */
  edge: Vec3;
  lamps: Record<Lamp, number>;
  tint: Partial<Record<string, Vec3>>;
  bays: number[];
  flash: number;
  shake: number;
  tram: number | null;
  time: number;
}

export interface SceneOptions {
  dark: boolean;
  /** 0 is the morning sun, 1 the afternoon sun. */
  pm: number;
  ground: string;
  soft: boolean;
  /** Less motion: nothing moves by itself. */
  calm: boolean;
  px: number;
  onDraw: () => void;
  /** The phone took the picture away, as it may in the background. */
  onLost: () => void;
}

export type Scene = Awaited<ReturnType<typeof createScene>>;

/** Throws when the browser has no WebGL2. The caller then shows a flat picture. */
export async function createScene(canvas: HTMLCanvasElement, opts: SceneOptions) {
  const context = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "low-power",
  });
  if (!context) throw new Error("no-webgl");
  const gl = context;
  let dead = false;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    if (dead) return;
    dead = true;
    opts.onLost();
  });

  const program = (vs: string, fs: string): Program => {
    const p = gl.createProgram();
    for (const [type, code] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type);
      if (!s) throw new Error("no-shader");
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      }
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) ?? "program");
    }
    const u: Program["u"] = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i)?.name.replace("[0]", "");
      if (name) u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  };
  const at = (p: Program, name: string) => p.u[name] ?? null;
  const level = program(LEVEL_V, LEVEL_F);
  const sky = program(SKY_V, SKY_F);
  const glow = program(GLOW_V, GLOW_F);

  // ------------------------------------------------------------------- state
  const S: SceneState = {
    w: 1,
    h: 1,
    px: opts.px,
    soft: opts.soft,
    view: { x: 1, z: -10, ppu: 8.5, d: 62, ex: 1, ez: 2.2 },
    night: opts.dark ? 1 : 0,
    pm: opts.pm,
    ground: rgb(opts.ground),
    deep: -33.4,
    edge: [0, 1e5, 1e5],
    lamps: {
      control: 0,
      chamber: 0,
      biodome: 0,
      machines: 0,
      coolant: 0,
      motorpool: 0,
      bunks: 0,
      archive: 0,
      topside: 0,
      tunnel: 1,
      silo: 0,
      standby: 1,
      beam: 0,
      tram: 1,
    },
    tint: {},
    bays: [1, 1, 1, 1, 1, 1, 1],
    flash: 0,
    shake: 0,
    tram: null,
    time: 0,
  };

  // ------------------------------------------------------------------- files
  const [sheet, mask, mesh, rockPixels] = await Promise.all([
    pixels("textures"),
    pixels("masks"),
    meshBytes(),
    pixels("rock"),
  ]);
  for (let i = 0; i < sheet.data.length; i += 4) sheet.data[i + 3] = mask.data[i] ?? 0;
  const array = (w: number, h: number, n: number, levels: number) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, w, h, n);
    return t;
  };
  const put = (z: number, w: number, h: number, n: number, im: ImageData) =>
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, z, w, h, n, gl.RGBA, gl.UNSIGNED_BYTE, im.data);
  const tex = array(64, 64, scene.count, 6);
  put(0, 64, 64, scene.count, sheet);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  const light = array(LIGHT_W, LIGHT_H, LAYERS.length, 1);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const flat = (im: ImageData, wrapT: number) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
    return t;
  };
  const rock = flat(rockPixels, gl.REPEAT);
  type Sky = "night" | "pm" | "am";
  const skies: Partial<Record<Sky, WebGLTexture>> = {};
  const have = new Map<Layer, Promise<void>>();

  /** Each mode needs only its own light and its own sky. */
  function loadLight(name: Layer): Promise<void> {
    const before = have.get(name);
    if (before) return before;
    const loading = pixels(`light-${name}`).then((im) => {
      if (dead) return;
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, light);
      put(LAYERS.indexOf(name), LIGHT_W, LIGHT_H, 1, im);
    });
    have.set(name, loading);
    return loading;
  }
  async function loadSky(name: Sky) {
    if (skies[name]) return;
    const im = await pixels(`sky-${name}`);
    if (dead) return;
    skies[name] = flat(im, gl.CLAMP_TO_EDGE);
    filters();
  }
  type Hour = Pick<SceneState, "night" | "pm">;
  /** The skies to draw, the second one over the first. Around midday there are two. */
  const skiesOf = (l: Hour): Sky[] =>
    l.night > 0.5 ? ["night"] : l.pm <= 0 ? ["am"] : l.pm >= 1 ? ["pm"] : ["am", "pm"];
  const need = (l: Hour) => {
    const names = skiesOf(l);
    const layers: Layer[] = l.night > 0.5 ? names : ["day", ...names];
    return Promise.all([...layers.map(loadLight), ...names.map(loadSky)]);
  };

  /** Hard pixels, or the smeared look of a graphics card from the same year. */
  function filters() {
    const [near, far] = S.soft
      ? [gl.LINEAR, gl.LINEAR_MIPMAP_LINEAR]
      : [gl.NEAREST, gl.NEAREST_MIPMAP_NEAREST];
    const all: [WebGLTexture, number][] = [
      [tex, gl.TEXTURE_2D_ARRAY],
      [rock, gl.TEXTURE_2D],
      ...Object.values(skies).map((s): [WebGLTexture, number] => [s, gl.TEXTURE_2D]),
    ];
    for (const [t, kind] of all) {
      gl.bindTexture(kind, t);
      gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, near);
      gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, far);
    }
  }

  // -------------------------------------------------------------------- mesh
  const parts: Part[] = CHUNKS.map((c) => {
    const va = gl.createVertexArray();
    gl.bindVertexArray(va);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mesh, c.v[0], c.v[1] * 16), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint8Array(mesh, c.i[0], c.i[1] * 2),
      gl.STATIC_DRAW,
    );
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0);
    gl.vertexAttribPointer(1, 2, gl.SHORT, false, 16, 6);
    gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, false, 16, 10);
    gl.vertexAttribPointer(3, 2, gl.UNSIGNED_BYTE, false, 16, 14);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    return { ...c, va };
  });
  const solid = parts.filter((c) => c.name !== "water" && c.name !== "tram");
  const tram = parts.find((c) => c.name === "tram");
  const water = parts.find((c) => c.name === "water");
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
  for (const [i, n, o] of [
    [0, 3, 0],
    [1, 2, 12],
    [2, 4, 20],
  ] as const) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o);
  }
  gl.bindVertexArray(null);

  // -------------------------------------------------------------------- draw
  let ready = false;
  let shown = true;
  function resize(w: number, h: number, px = S.px) {
    // Whole pixels only, so the grid stays even. A sliver may hang over the edge.
    const cw = Math.max(1, Math.ceil(w / px - 0.01));
    const ch = Math.max(1, Math.ceil(h / px - 0.01));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    S.w = cw * px;
    S.h = ch * px;
    S.px = px;
    canvas.style.width = `${S.w}px`;
    canvas.style.height = `${S.h}px`;
    canvas.style.imageRendering = S.soft ? "auto" : "pixelated";
    // A resized canvas is blank, so fill it before the browser shows it.
    if (ready) draw();
  }
  const frameView = (): Vec4 => {
    const v = S.view;
    const j = () => (S.shake ? (Math.random() - 0.5) * S.shake : 0);
    return [v.x + j(), v.z + j(), (2 * v.ppu) / S.w, (2 * v.ppu) / S.h];
  };
  function shared(p: Program, v: Vec4) {
    // biome-ignore lint/correctness/useHookAtTopLevel: a WebGL call, not a React hook
    gl.useProgram(p.p);
    gl.uniform4f(at(p, "V"), ...v);
    gl.uniform3f(at(p, "E"), S.view.ex, S.view.ez, S.view.d);
    gl.uniform2f(at(p, "res"), canvas.width, canvas.height);
    gl.uniform1f(at(p, "px"), S.w / canvas.width);
    gl.uniform3f(at(p, "ground"), ...S.ground);
    gl.uniform3f(at(p, "edge"), ...S.edge);
    gl.uniform1f(at(p, "deep"), S.deep);
    gl.uniform1f(at(p, "soft"), S.soft ? 1 : 0);
    const near = Math.max(0.5, S.view.d - 1.5);
    const f = S.view.d + 150;
    gl.uniform2f(at(p, "far"), (f + near) / (f - near), (-2 * f * near) / (f - near));
    gl.uniform1f(at(p, "time"), S.time);
  }

  const lamp = (group: string | null) =>
    group === null || group === "standby" ? 0 : (S.lamps[group as Lamp] ?? 0);
  const WHITE: Vec3 = [1, 1, 1];
  const EVEN: Record<string, number> = { bunks: 1.5, biodome: 1.1, archive: 1.15, topside: 1.4 };

  /** How much of each stored picture of light falls on a chunk, as colours. */
  function chunkLight(c: Chunk): number[] {
    const day = 1 - S.night;
    const own = lamp(c.group);
    const tint = S.tint[c.group ?? ""] ?? WHITE;
    const lampGain = 0.95 * day + S.night;
    const extra =
      c.name === "chamber"
        ? S.lamps.beam
        : c.name === "tram"
          ? S.lamps.tunnel * (0.7 * day + S.night) * 0.8
          : 0;
    const plain = [
      0.8 * day,
      0.7 * day * (1 - S.pm),
      0.7 * day * S.pm,
      1.15 * S.night,
      S.lamps.standby * (0.3 * day + 1.5 * S.night),
    ];
    const scale = (i: number) => c.scale[i] ?? 0;
    return [
      ...plain.flatMap((v, i) => [v * scale(i), v * scale(i), v * scale(i)]),
      ...tint.map((t) => own * lampGain * (EVEN[c.name] ?? 1) * scale(5) * t),
      ...[0, 0, 0].map(() => extra * scale(6)),
    ];
  }

  function drawPart(c: Part, ox = 0) {
    const own = lamp(c.group);
    gl.uniform3fv(at(level, "W"), chunkLight(c));
    gl.uniform1f(at(level, "glow"), c.group === "standby" ? S.lamps.standby : own);
    // By day a dark room has to look dark, or nobody can tell what is done.
    gl.uniform1f(at(level, "inside"), INDOORS.has(c.group) ? 0.24 + 0.76 * Math.min(1, own) : 1);
    gl.uniform1f(at(level, "ox"), ox);
    gl.uniform1f(at(level, "useBays"), c.name === "tunnel" ? 1 : 0);
    gl.uniform1f(at(level, "wet"), c.name === "water" ? 1 : 0);
    const lit = c.name === "tunnel" && S.tram !== null;
    gl.uniform4f(
      at(level, "dl"),
      (S.tram ?? 0) + 0.4,
      -20.3,
      0,
      lit ? S.lamps.tram * (0.28 + 0.5 * S.night) : 0,
    );
    gl.bindVertexArray(c.va);
    gl.drawElements(gl.TRIANGLES, c.i[1], gl.UNSIGNED_SHORT, 0);
  }

  function draw() {
    if (dead) return;
    const v = frameView();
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
    const [under, over = under] = skiesOf(S).map((n) => skies[n] ?? null);
    gl.bindTexture(gl.TEXTURE_2D, under ?? Object.values(skies)[0] ?? null);
    gl.uniform1i(at(sky, "a"), 0);
    gl.uniform1i(at(sky, "b"), 3);
    gl.uniform1f(at(sky, "k"), over === under || !over ? 0 : S.pm);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, over ?? under ?? null);
    gl.uniform3f(at(sky, "flash"), S.flash * 0.1, S.flash * 0.34, S.flash * 0.06);
    gl.bindVertexArray(quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    shared(level, v);
    gl.uniform1i(at(level, "tex"), 0);
    gl.uniform1i(at(level, "light"), 1);
    gl.uniform1i(at(level, "rock"), 2);
    gl.uniform2f(at(level, "lsize"), LIGHT_W, LIGHT_H);
    gl.uniform1fv(at(level, "bays"), S.bays);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, light);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, rock);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    for (const c of solid) drawPart(c);
    if (tram && S.tram !== null) drawPart(tram, S.tram);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (water) drawPart(water);
    sprites(v);
    gl.depthMask(true);
    gl.bindVertexArray(null);
    if (ready) opts.onDraw();
  }

  /** Glows, the beam and the arcs: flat pictures added on top. */
  function sprites(v: Vec4) {
    const out: number[] = [];
    const CORNERS = [
      [0, -1, -1],
      [1, 1, -1],
      [2, 1, 1],
      [0, -1, -1],
      [2, 1, 1],
      [3, -1, 1],
    ] as const;
    const sprite = (pts: readonly [Vec3, Vec3, Vec3, Vec3], c: Vec4) => {
      for (const [i, u, w] of CORNERS) out.push(...pts[i], u, w, ...c);
    };
    const box = (x: number, y: number, z: number, hw: number, hh: number, c: Vec4) =>
      sprite(
        [
          [x - hw, y, z - hh],
          [x + hw, y, z - hh],
          [x + hw, y, z + hh],
          [x - hw, y, z + hh],
        ],
        c,
      );
    const dim = 0.28 + 0.72 * S.night;
    for (const c of parts) {
      const tint = S.tint[c.group ?? ""] ?? WHITE;
      for (const [x, y, z, size, colour, power] of c.glow) {
        let a = (colour === STANDBY ? S.lamps.standby * 0.8 : lamp(c.group)) * power * dim;
        if (c.name === "tunnel") a *= S.bays[Math.round(x / scene.bay + 3)] ?? 0.12;
        if (a < 0.02) continue;
        const k = rgb(colour);
        const shift = c.name === "tram" ? (S.tram ?? -99) : 0;
        box(x + shift, y, z, size / 2, size / 2, [
          k[0] * tint[0],
          k[1] * tint[1],
          k[2] * tint[2],
          Math.min(1.3, a),
        ]);
      }
    }
    if (S.lamps.beam > 0.02) beam(box, sprite);
    if (out.length > 0) addLight(v, out);
  }

  function addLight(v: Vec4, out: number[]) {
    shared(glow, v);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(fx);
    gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, out.length / 9);
  }

  function beam(
    box: (x: number, y: number, z: number, hw: number, hh: number, c: Vec4) => void,
    sprite: (pts: readonly [Vec3, Vec3, Vec3, Vec3], c: Vec4) => void,
  ) {
    const [, , bottom, top] = LAYOUT.rooms.chamber;
    const [lo, hi, y] = [bottom + 1.3, top - 5.1, 5.2];
    const power = Math.min(1.4, S.lamps.beam);
    for (const w of [0.24, 0.75]) {
      box(0, y, (lo + hi) / 2, w, (hi - lo) / 2, [0.45, 1, 0.3, -power]);
    }
    box(0, y - 0.4, lo + 0.4, 3.4, 3.4, [0.4, 1, 0.28, power * 0.8]);
    if (S.lamps.beam <= 1.3) return;
    const STEPS = 7;
    for (let k = 0; k < 5; k++) {
      // Arcs that jump from the pedestal to whatever is near.
      let [x, z] = [0, lo + 1 + Math.random() * 3];
      const tx = (Math.random() < 0.5 ? -1 : 1) * (2.4 + Math.random() * 2.2);
      const tz = bottom + 0.5 + Math.random() * 11;
      for (let i = 1; i <= STEPS; i++) {
        const nx = (tx * i) / STEPS + (Math.random() - 0.5) * 0.9;
        const nz = lo + 2 + ((tz - lo - 2) * i) / STEPS + (Math.random() - 0.5) * 0.9;
        const m = Math.hypot(nx - x, nz - z) || 1;
        const [ax, az] = [(-(nz - z) / m) * 0.09, ((nx - x) / m) * 0.09];
        sprite(
          [
            [x - ax, y - 0.6, z - az],
            [x + ax, y - 0.6, z + az],
            [nx + ax, y - 0.6, nz + az],
            [nx - ax, y - 0.6, nz - az],
          ],
          [0.75, 1, 0.65, -1.6],
        );
        [x, z] = [nx, nz];
      }
    }
  }

  // ------------------------------------------------------------------ motion
  const tweens = new Map<string, Tween>();
  let raf = 0;
  let slow: ReturnType<typeof setTimeout> | null = null;
  let until = 0;
  function wake() {
    if (ready && shown && !dead && !raf) raf = requestAnimationFrame(frame);
  }
  /** Water and sparks keep moving for a few seconds after someone touches the page. */
  function stir(ms = 6000) {
    if (opts.calm) return;
    until = Math.max(until, performance.now() + ms);
    wake();
  }
  function frame(now: number) {
    raf = 0;
    S.time = now / 1000;
    for (const [key, tw] of tweens) {
      tw.start ??= now;
      const ms = now - tw.start;
      const t = clamp(ms / tw.ms);
      tw.step(t, ms);
      if (t >= 1) {
        if (tweens.get(key) === tw) tweens.delete(key);
        tw.done();
      }
    }
    draw();
    if (tweens.size > 0) wake();
    else if (now < until && slow === null) {
      slow = setTimeout(() => {
        slow = null;
        wake();
      }, 90);
    }
  }
  /** Run `step` from 0 to 1. A new one with the same key takes over from the old. */
  function tween(key: string, ms: number, step: Tween["step"]): Promise<void> {
    return new Promise((done) => {
      tweens.get(key)?.done();
      tweens.set(key, { ms: Math.max(1, ms), step, done });
      if (dead || !shown) {
        // Nobody is looking, so go straight to the end.
        tweens.delete(key);
        step(1, ms);
        done();
        return;
      }
      wake();
    });
  }

  const api = {
    S,
    resize,
    wake,
    stir,
    /** Whether any of the picture is on screen. Off screen it draws nothing. */
    show(on: boolean) {
      shown = on;
      wake();
    },
    look(view: View, ms = 0): Promise<void> {
      if (ms <= 0) {
        tweens.get("view")?.done();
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
    /** Where a point on the cut face of the mountain is in the picture. */
    toPx: (x: number, z: number): [number, number] => [
      (x - S.view.x) * S.view.ppu + S.w / 2,
      S.h / 2 - (z - S.view.z) * S.view.ppu,
    ],
    setLamp(name: Lamp, to: number) {
      tweens.delete(`lamp-${name}`);
      if (S.lamps[name] === to) return;
      S.lamps[name] = to;
      wake();
    },
    /** Turn a room's lights to a level, the way tubes do. */
    strike(name: Lamp, to: number): Promise<void> {
      const from = S.lamps[name];
      stir();
      if (to <= from) {
        return tween(`lamp-${name}`, 160, (t) => {
          S.lamps[name] = t < 1 ? from * 0.4 : to;
        });
      }
      return tween(`lamp-${name}`, STRIKE_MS, (t, ms) => {
        S.lamps[name] = t >= 1 ? to : from + (to - from) * style(STRIKE, ms);
      });
    },
    setBays(list: number[]) {
      S.bays = list;
      wake();
    },
    tramTo(x: number, ms: number): Promise<void> {
      const from = S.tram;
      if (from === null || ms <= 0) {
        S.tram = x;
        wake();
        return Promise.resolve();
      }
      return tween("tram", ms, (t) => {
        S.tram = from + (x - from) * glide(t);
      });
    },
    async setHour(dark: boolean, pm: number, ground: string): Promise<void> {
      const to = { night: dark ? 1 : 0, pm };
      await need(to);
      Object.assign(S, to, { ground: rgb(ground) });
      wake();
    },
    setSoft(soft: boolean, px: number) {
      if (dead) return;
      S.soft = soft;
      filters();
      const { w, h } = S;
      S.px = px;
      resize(w, h, px);
    },
    /** A picture of one place, taken without moving the camera anyone sees. */
    still(view: View, w: number, h: number, lamps: Partial<Record<Lamp, number>>): string | null {
      if (dead) return null;
      const keep = { ...S };
      const wasReady = ready;
      const size: [number, number] = [canvas.width, canvas.height];
      ready = false;
      Object.assign(S, {
        lamps: { ...S.lamps, ...lamps },
        deep: -90,
        edge: [0, 1e5, 1e5],
        shake: 0,
        w,
        h,
        view,
      });
      canvas.width = Math.round(w / S.px);
      canvas.height = Math.round(h / S.px);
      draw();
      const url = canvas.toDataURL();
      Object.assign(S, keep);
      [canvas.width, canvas.height] = size;
      ready = wasReady;
      draw();
      return url;
    },
    /** The test goes wrong. The beam runs hot, the place goes dark, it comes back. */
    cascade(ms = 3400): Promise<void> {
      const rest = { ...S.lamps };
      const rooms = (Object.keys(rest) as Lamp[]).filter(
        (n) => n !== "beam" && n !== "standby" && n !== "tram",
      );
      const reach = (n: Lamp) => {
        const r = (LAYOUT.rooms as Partial<Record<Lamp, readonly number[]>>)[n];
        if (!r) return n === "topside" ? 0.5 : 0.7;
        const [x0 = 0, x1 = 0, z0 = 0, z1 = 0] = r;
        return Math.hypot((x0 + x1) / 2, (z0 + z1) / 2 + 10) / 22;
      };
      const green: Vec3 = [0.3, 1.5, 0.35];
      stir(ms + 4000);
      return tween("cascade", ms, (t) => {
        const s = t * 3.4;
        const j = [1, 0.62, 0.9, 0.5, 1, 0.75, 0.4, 0.95][Math.floor(s * 20) % 8] ?? 1;
        S.lamps.beam = s < 1 ? s * s * 1.1 * (0.7 + 0.3 * j) : s < 2 ? 1.5 + 1.1 * j : 0;
        S.shake = s < 1 ? s * 0.12 : s < 2 ? 0.42 : s < 2.5 ? 0.84 * (2.5 - s) : 0;
        for (const n of rooms) {
          const d = reach(n) * 0.6;
          let to = rest[n];
          let mix = 0;
          if (s < 1) to = rest[n] * (1 - s * 0.75 * (1.3 - j));
          else if (s < 2) {
            mix = s - 1 > d ? 1 : 0;
            to = mix ? 0.75 + 0.7 * j : rest[n] * 0.15;
          } else {
            const back = (s - 2.25 - d * 0.7) * 1000;
            to = back < 0 ? 0 : rest[n] * style(STRIKE.slice(4), back);
          }
          S.lamps[n] = to;
          S.tint[n] = green.map((g) => 1 + (g - 1) * mix) as Vec3;
        }
        S.lamps.tram = s < 1 || s >= 2.4 ? 1 : 0;
        S.flash = s > 1 && s < 2 ? j : 0;
        if (t >= 1) {
          // The rooms keep their own levels: a chore may have been done meanwhile.
          Object.assign(S.lamps, rest, { beam: 0 });
          S.tint = {};
          S.flash = 0;
          S.shake = 0;
        }
      });
    },
    /** Give the phone its memory back. */
    destroy() {
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      if (slow !== null) clearTimeout(slow);
      for (const tw of tweens.values()) tw.done();
      tweens.clear();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
  await Promise.all([need(S), loadLight("standby"), loadLight("own"), loadLight("extra")]);
  filters();
  ready = true;
  return api;
}

/** The small amber lamps that stay on when a room is dark. */
const STANDBY = "#ff8c2e";
