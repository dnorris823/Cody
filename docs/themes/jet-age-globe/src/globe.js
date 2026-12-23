// The globe itself. The sphere is one quad and a fragment shader, so its edge
// is smooth at any size and it needs no 3D library. The map is printed once to
// a 2D canvas and used as the texture. Airports, routes and planes are drawn
// on a second canvas on top, so their type stays sharp. Nothing draws while
// nothing changes.

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uC; uniform float uR; uniform mat3 uRot;
uniform sampler2D uDay; uniform sampler2D uNight;
uniform float uLamp; uniform float uPx; uniform vec2 uView; uniform float uT; uniform float uSink;
uniform vec3 uShade; uniform vec3 uGlow;
out vec4 o;
const float PI=3.14159265;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float grain(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float zig(float v){ return abs(fract(v)-.5)*2.; }
// A range of cut-paper mountains, every second peak in front of its neighbours.
// x: how far inside, y: lit face, z: snow.
vec3 range(vec2 s,float seed,float wide,float lo,float hi){
  float cell=floor(s.x/wide); vec3 r=vec3(0);
  for(float pass=0.;pass<2.;pass++) for(float k=-1.;k<=1.;k++){
    if(abs(mod(cell+k,2.)-pass)>.5) continue;
    float i=cell+k+seed*37.; float xp=(cell+k+.5+(h1(i)-.5)*.5)*wide;
    float h=mix(lo,hi,mix(h1(i+3.1),pass,.35)); float side=s.x<xp?.70+.35*h1(i+5.3):.72+.38*h1(i+7.7);
    float y=h-abs(s.x-xp)*h/(wide*side); float in1=smoothstep(-.7,.7,(y-s.y)*.8);
    if(in1<=0.) continue;
    float down=(h-s.y)/h;
    // One ridge runs down from the peak in three straight cuts.
    float bend=down<.34?down*.10:down<.62?.034-(down-.34)*.42:-.084+(down-.62)*.62;
    float edge=xp+bend*wide*(.8+.5*h1(i+9.));
    float cut=.30+.10*h1(i+2.)+(zig((s.x-xp)/(wide*.30)+h1(i))-.5)*.15;
    r=mix(r,vec3(1.,smoothstep(.7,-.7,s.x-edge),smoothstep(.7,-.7,(down-cut)*h)),in1);
    r.x=max(r.x,in1);
  }
  return r; }
vec3 outside(vec2 s){
  float up=s.y/uView.y;
  vec3 day=mix(vec3(.945,.975,.985),vec3(.775,.895,.945),smoothstep(.12,1.,up));
  // A low sun: flat rings, like a poster.
  float sun=length(s-vec2(uView.x*.13,uView.y*.40));
  float ring=smoothstep(.7,-.7,sun-uView.y*.115)*.75+smoothstep(.7,-.7,sun-uView.y*.19)*.3+smoothstep(.7,-.7,sun-uView.y*.275)*.22;
  day=mix(day,vec3(1.),min(1.,ring));
  vec3 night=mix(vec3(.022,.165,.255),vec3(.004,.060,.120),smoothstep(.0,.8,up));
  vec2 g=s/11.; vec2 gi=floor(g); float st=h2(gi);
  night+=step(.955,st)*smoothstep(1.5,.2,length((fract(g)-.5)*11.-(vec2(h2(gi+3.),h2(gi+7.))-.5)*7.))*(.25+.6*h2(gi+1.));
  // The aurora: three curtains with rays, brightest along their lower edge.
  float x=s.x/uView.y;
  for(float k=0.;k<3.;k++){
    float foot=.40+.15*k+.085*sin(x*(2.3+k*.7)+k*2.1+uT*.35)+.05*sin(x*5.3-k+uT*.6);
    float d=up-foot;
    float ray=.35+.65*grain(vec2(x*(34.-k*7.)+d*2.+uT*.5,k*9.))*(.55+.45*grain(vec2(x*5.+uT*.2,k*4.+2.)));
    float I=smoothstep(-.015,.02,d)*exp(-d*(5.2-k*.7))*ray*(.95-k*.2);
    vec3 hue=mix(vec3(.60,.92,.42),mix(vec3(.10,.74,.60),vec3(.02,.45,.80),smoothstep(.12,.42,d)),smoothstep(.0,.10,d));
    night+=hue*I*.85;
  }
  vec3 c=mix(day,night,uLamp);
  vec3 m=range(s+vec2(31.,-uView.y*.05),1.,uView.y*.40,uView.y*.22,uView.y*.50);
  c=mix(c,mix(mix(vec3(.55,.725,.825),vec3(.70,.835,.90),m.y),mix(vec3(.030,.160,.245),vec3(.050,.225,.310),m.y),uLamp),m.x);
  c=mix(c,mix(mix(vec3(.80,.90,.945),vec3(1.),m.y),mix(vec3(.12,.36,.44),vec3(.28,.60,.62),m.y),uLamp),m.x*m.z);
  m=range(s+vec2(4.,0.),2.,uView.y*.33,uView.y*.10,uView.y*.27);
  c=mix(c,mix(mix(vec3(.004,.26,.415),vec3(.07,.40,.60),m.y),mix(vec3(.006,.075,.130),vec3(.012,.115,.185),m.y),uLamp),m.x);
  c=mix(c,mix(mix(vec3(.66,.81,.89),vec3(.97,.99,1.),m.y),mix(vec3(.04,.20,.28),vec3(.09,.32,.38),m.y),uLamp),m.x*m.z*.96);
  return c; }
void main(){
  vec2 p=(gl_FragCoord.xy-uC)/uR; float r=length(p); float px=1./uR;
  float a=1.-smoothstep(1.-px,1.+px*.5,r);
  vec3 bg=outside(gl_FragCoord.xy/uPx+vec2(0.,uSink));
  if(a>0.){
  vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
  vec3 q=uRot*n;
  float lon=atan(q.x,q.z), lat=asin(clamp(q.y,-1.,1.));
  // Twelve paper gores, each glued a hair off from the next.
  float g=lon/(PI/6.); float gi=floor(g); float gf=fract(g);
  float cl=max(.05,cos(lat));
  float seam=min(gf,1.-gf)*(PI/6.)*cl*uR;
  vec2 uv=vec2(lon/(2.*PI)+.5, .5-(lat+(h1(gi)-.5)*.007)/PI);
  vec2 alt=vec2(fract(uv.x+.5),uv.y);
  vec2 dx=dFdx(uv),dy=dFdy(uv),ax=dFdx(alt),ay=dFdy(alt);
  if(abs(ax.x)+abs(ay.x)<abs(dx.x)+abs(dy.x)){dx=ax;dy=ay;}
  vec3 day=textureGrad(uDay,uv,dx,dy).rgb;
  vec3 night=textureGrad(uNight,uv,dx,dy).rgb;
  float tone=(h1(gi+7.)-.5)*.022;
  float line=(1.-smoothstep(.4,1.5,seam))*.09;
  float paper=(grain(vec2(lon*cl,lat)*150.)-.5)*.03+(grain(vec2(lon*cl,lat)*46.)-.5)*.02;

  // Lamp off: daylight from a tall window, up and to the left.
  vec3 L=normalize(vec3(-.52,.62,.68));
  float lit=smoothstep(-.55,.95,dot(n,L));
  vec3 c=day*(1.+tone+paper)-line*day;
  c*=mix(uShade,vec3(1.05),lit);
  c*=mix(1.,.82,pow(1.-n.z,3.2));
  vec3 R=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);
  vec3 wx=normalize(cross(vec3(0,1,0),L)); vec3 wy=cross(L,wx);
  vec2 w=vec2(dot(R,wx),dot(R,wy))/max(.001,dot(R,L)); w.x+=w.y*.16;
  float pane=smoothstep(.30,.27,abs(w.x))*smoothstep(.46,.43,abs(w.y))*step(0.,dot(R,L));
  pane*=smoothstep(.008,.024,abs(w.x+.02))*smoothstep(.008,.024,abs(w.y-.12));
  c=mix(c,vec3(1.),pane*(.17+.10*w.y));

  // Lamp on: the bulb hangs a little below the middle and lights the paper.
  float bulb=exp(-dot(p-vec2(.04,-.06),p-vec2(.04,-.06))*1.5);
  vec3 e=night*(1.+tone*2.+paper*1.8)-line*2.2*night;
  e*=.52+.60*bulb;
  e+=uGlow*(night+.10)*bulb*bulb*.34;
  e=1.06*e/(1.+.16*e*e);
  e*=mix(1.,.42,pow(1.-n.z,2.4));
  bg=mix(bg,mix(c,e,uLamp),a);
  }
  float halo=exp(-max(0.,r-1.)*6.)*.42+exp(-max(0.,r-1.)*2.2)*.07;
  o=vec4(bg+uGlow*halo*uLamp*(1.-a),1.);
}`;

/** The same jet with no engines, for when it is small. */
const JET_SMALL = new Path2D(
  "M52 0C51 -4.5 44 -7 35 -7L16 -7 -9 -41C-10 -42.6 -12 -43 -14 -43L-21 -43 -10 -7 -31 -6" +
    " -40 -18C-41 -19.4 -42 -19.8 -43.6 -19.8L-49 -19.8 -43 0 -49 19.8 -43.6 19.8" +
    "C-42 19.8 -41 19.4 -40 18L-31 6 -10 7 -21 43 -14 43C-12 43 -10 42.6 -9 41L16 7 35 7C44 7 51 4.5 52 0Z",
);
/** A four-engine jet from above, nose to the right, 100 units long. */
const JET_LINE =
  "M50 0C49 -3 42 -4.6 34 -4.8L14 -5 -8 -40C-9 -41.6 -11 -42 -13 -42L-18 -42 -7 -5.2 -30 -4.4" +
    " -40 -16C-41 -17 -42 -17.4 -43.4 -17.4L-47 -17.4 -42 -2.6 -46 0 -42 2.6 -47 17.4 -43.4 17.4" +
    "C-42 17.4 -41 17 -40 16L-30 4.4 -7 5.2 -18 42 -13 42C-11 42 -9 41.6 -8 40L14 5 34 4.8" +
    "C42 4.6 49 3 50 0Z M12 -18.6L3 -18.6C1.6 -18.6 1.6 -15 3 -15L12 -15Z M12 18.6L3 18.6" +
    "C1.6 18.6 1.6 15 3 15L12 15Z M2 -31L-7 -31C-8.4 -31 -8.4 -27.4 -7 -27.4L2 -27.4Z" +
    " M2 31L-7 31C-8.4 31 -8.4 27.4 -7 27.4L2 27.4Z";
const JET = new Path2D(JET_LINE);

/**
 * A point on a leg. `bow` bends it sideways. `around` goes east all the way
 * round the world, near a parallel, before it lands.
 */
function along(a, b, t, bow, around) {
  if (around) {
    const [lonA, latA] = lonLat(a);
    const [lonB, latB] = lonLat(b);
    const turn = TAU + wrapLon(lonB - lonA);
    return vec(lonA + turn * t, latA + (latB - latA) * t + Math.sin(TAU * t) * 0.16);
  }
  return norm(add(slerp(a, b, t), norm(cross(a, b)), Math.sin(Math.PI * t) * bow));
}

const mix = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 4;
const wrapLon = (d) => Math.atan2(Math.sin(d), Math.cos(d));
const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);

/** Prints the map: seas, coasts, countries and their names. */
function printMap(world, ink, width) {
  const W = width;
  const H = width / 2;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  const k = W / TAU;
  c.fillStyle = ink.sea;
  c.fillRect(0, 0, W, H);

  const trace = (at, coast, grow) => {
    const pts = coast.map((p) => travel(at, p.b, p.d + grow));
    c.beginPath();
    let prev = null;
    let off = 0;
    const [base] = lonLat(at);
    const put = (v, first) => {
      const [lon, lat] = lonLat(v);
      const x0 = base + wrapLon(lon - base);
      if (prev !== null) off = 0;
      prev = x0;
      const x = (x0 + off + Math.PI) * k;
      const y = (Math.PI / 2 - lat) * k;
      if (first) c.moveTo(x, y);
      else c.lineTo(x, y);
    };
    pts.forEach((v, i) => {
      if (i === 0) put(v, true);
      const next = pts[(i + 1) % pts.length];
      for (let s = 1; s <= 5; s++) put(slerp(v, next, s / 5), false);
    });
    c.closePath();
  };
  const everywhere = (draw) => {
    for (const dx of [-W, 0, W]) {
      c.save();
      c.translate(dx, 0);
      draw();
      c.restore();
    }
  };

  // The graticule, every 15 degrees.
  c.strokeStyle = ink.grid;
  c.lineWidth = W / 2400;
  for (let i = 0; i < 24; i++) {
    c.beginPath();
    c.moveTo((i * W) / 24, H * 0.06);
    c.lineTo((i * W) / 24, H * 0.94);
    c.stroke();
  }
  for (let i = 1; i < 12; i++) {
    c.beginPath();
    c.moveTo(0, (i * H) / 12);
    c.lineTo(W, (i * H) / 12);
    c.stroke();
  }

  const lands = world.countries.flatMap((n) => n.lands.map((l) => ({ ...l, country: n })));
  everywhere(() => {
    for (const [grow, tone] of [
      [0.075, ink.shoal[2]],
      [0.048, ink.shoal[1]],
      [0.022, ink.shoal[0]],
    ]) {
      c.fillStyle = tone;
      for (const l of lands) {
        trace(l.centre, l.coast, grow);
        c.fill();
      }
    }
    for (const l of lands) {
      c.fillStyle = l.country.islands ? ink.islands : ink.land[l.country.index % ink.land.length];
      trace(l.centre, l.coast, 0);
      c.fill();
    }
  });

  /** Lettering set along a parallel, undistorted where it sits. */
  const letter = (text, lon, lat, size, track, font, colour, slope = 0) => {
    c.font = font.replace("SIZE", `${size * k}px`);
    c.fillStyle = colour;
    c.textBaseline = "middle";
    c.textAlign = "left";
    const widths = [...text].map((ch) => c.measureText(ch).width / k + track);
    let at = -widths.reduce((s, w) => s + w, -track) / 2;
    [...text].forEach((ch, i) => {
      const y = lat + slope * at;
      const x = lon + (at + (widths[i] - track) / 2) / Math.cos(y);
      for (const dx of [-W, 0, W]) {
        c.save();
        c.translate((x + Math.PI) * k + dx, (Math.PI / 2 - y) * k);
        c.scale(1 / Math.cos(y), 1);
        c.rotate(-slope);
        c.fillText(ch, (-(widths[i] - track) * k) / 2, 0);
        c.restore();
      }
      at += widths[i];
    });
  };

  for (const n of world.countries) {
    if (n.islands) continue;
    const [lon, lat] = lonLat(n.centre);
    const room = n.size * 1.25;
    const size = Math.min(0.1, room / (n.name.length * 0.82));
    letter(
      n.name,
      lon,
      lat,
      size,
      size * 0.16,
      "SIZE 'Special Gothic Expanded One'",
      ink.name[n.index % ink.name.length],
    );
  }

  // Seas, named in the gaps the countries leave.
  const seas = ["Sea of Odd Socks", "Crumb Ocean", "Gulf of Small Shoes", "Nap Sea"];
  const taken = [];
  for (const name of seas) {
    let best = null;
    let far = 0;
    for (let lat = -46; lat <= 46; lat += 4) {
      for (let lon = -180; lon < 180; lon += 6) {
        const v = vec(lon * RAD, lat * RAD);
        const d = Math.min(
          ...lands.map((l) => angle(v, l.centre) - Math.max(...l.coast.map((p) => p.d)) * 0.92),
          ...taken.map((t) => angle(v, t) - 0.35),
        );
        if (d > far) {
          far = d;
          best = v;
        }
      }
    }
    if (!best || far < 0.1) break;
    taken.push(best);
    const [lon, lat] = lonLat(best);
    letter(name, lon, lat, 0.052, 0.014, "500 SIZE 'Special Gothic Variable'", ink.seaName, 0.18);
  }
  return cv;
}

function makeGlobe({ canvas, overlay, world, inks, onTap, onFocus }) {
  let mount = false;
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  const g = overlay.getContext("2d");
  let W = 0;
  let H = 0;
  let dpr = 1;

  const cam = { lon: 0, lat: 0, r: 200, x: 0, y: 0, lamp: 0, tilt: -0.2, dip: 0, sink: 0 };
  let mode = "light";
  const anims = new Set();
  const flights = [];
  const state = { airports: new Map(), routes: [], planes: [], focus: null, only: null };
  let dirty = true;
  let turned = true;
  let running = false;
  let clock = 0;
  // The aurora moves only while something else does, so it costs nothing at rest.
  let wind = 0;
  let before = 0;
  let frames = 0;

  // ------------------------------------------------------------ WebGL
  let prog = null;
  const U = {};
  function texture(unit, source) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  if (gl) {
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const u of ["uC", "uR", "uRot", "uDay", "uNight", "uLamp", "uPx", "uView", "uT", "uSink", "uShade", "uGlow"]) {
      U[u] = gl.getUniformLocation(prog, u);
    }
    gl.uniform1i(U.uDay, 0);
    gl.uniform1i(U.uNight, 1);
    gl.uniform3fv(U.uShade, rgb(inks.light.shade));
    gl.uniform3fv(U.uGlow, rgb(inks.dark.glow));
  }

  /** Prints a map the first time its lamp setting is used. */
  const printed = new Set();
  function print(which) {
    if (!gl || printed.has(which)) return;
    printed.add(which);
    const size = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    texture(which === "light" ? 0 : 1, printMap(world, inks[which], size));
  }

  // The other map prints while nothing else is happening, so the lamp never waits.
  (window.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => {
    print("light");
    print("dark");
  });

  // ------------------------------------------------------------ camera
  let M = null;
  function matrix() {
    // Object to view: spin about the axis, look down by latitude, lean the axis.
    const [sl, cl] = [Math.sin(-cam.lon), Math.cos(-cam.lon)];
    const [sp, cp] = [Math.sin(cam.lat - cam.dip), Math.cos(cam.lat - cam.dip)];
    const [st, ct] = [Math.sin(cam.tilt), Math.cos(cam.tilt)];
    const spin = [
      [cl, 0, sl],
      [0, 1, 0],
      [-sl, 0, cl],
    ];
    const pitch = [
      [1, 0, 0],
      [0, cp, -sp],
      [0, sp, cp],
    ];
    const lean = [
      [ct, -st, 0],
      [st, ct, 0],
      [0, 0, 1],
    ];
    const mul = (a, b) =>
      a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
    M = mul(lean, mul(pitch, spin));
  }
  const toView = (v) => M.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
  const place = (v, lift = 1) => {
    const p = toView(v);
    return { x: cam.x + p[0] * lift * cam.r, y: cam.y - p[1] * lift * cam.r, z: p[2] };
  };
  const seen = (p) => p.z > 0.02 || Math.hypot(p.x - cam.x, p.y - cam.y) > cam.r;

  // ------------------------------------------------------------ drawing
  /** Draws the part of a line in view. Under `least` px, a scrap at the edge of the globe is left out. */
  function strokePath(points, width, colour, least = 0) {
    g.beginPath();
    let run = [];
    const lay = () => {
      const [a, z] = [run[0], run.at(-1)];
      if (run.length > 1 && (run.length === points.length || Math.hypot(a.x - z.x, a.y - z.y) >= least)) {
        run.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      }
      run = [];
    };
    for (const p of points) {
      if (seen(p)) run.push(p);
      else lay();
    }
    lay();
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.stroke();
  }

  /** The points of a leg. `bow` bends repeat trips apart, `lift` raises it off the paper. */
  function leg(a, b, { bow = 0, lift = 0, from = 0, to = 1, steps = 40, around = false } = {}) {
    const out = [];
    for (let i = 0; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      out.push(place(along(a, b, t, bow, around), 1 + Math.sin(Math.PI * t) ** 0.7 * lift));
    }
    return out;
  }

  /** The steel meridian that holds the globe, marked in degrees, and its foot. */
  function drawMount(ink) {
    const { x, y, r } = cam;
    const inner = r * 1.035;
    const outer = r * 1.095;
    const top = -Math.PI / 2 - cam.tilt;
    const [hi, midTone, lo] = ink.steel;

    // The foot: a stem from the low end of the ring to a disc on the counter.
    const base = y + r * 1.33;
    const foot = g.createLinearGradient(x - r * 0.42, 0, x + r * 0.42, 0);
    foot.addColorStop(0, lo);
    foot.addColorStop(0.32, hi);
    foot.addColorStop(0.6, midTone);
    foot.addColorStop(1, lo);
    g.fillStyle = ink.shadow;
    g.globalAlpha = 0.16;
    g.beginPath();
    g.ellipse(x + r * 0.09, base + r * 0.05, r * 0.52, r * 0.075, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = foot;
    g.beginPath();
    g.moveTo(x - r * 0.026, y + r * 1.06);
    g.lineTo(x + r * 0.026, y + r * 1.06);
    g.bezierCurveTo(x + r * 0.03, y + r * 1.24, x + r * 0.12, base - r * 0.03, x + r * 0.42, base);
    g.bezierCurveTo(x + r * 0.42, base + r * 0.055, x - r * 0.42, base + r * 0.055, x - r * 0.42, base);
    g.bezierCurveTo(x - r * 0.12, base - r * 0.03, x - r * 0.03, y + r * 1.24, x - r * 0.026, y + r * 1.06);
    g.fill();

    g.save();
    g.translate(x, y);
    g.rotate(top);
    // The ring runs clockwise from pole to pole, a little past each pin.
    const steel = g.createConicGradient(-0.2, 0, 0);
    steel.addColorStop(0, midTone);
    steel.addColorStop(0.1, hi);
    steel.addColorStop(0.24, midTone);
    steel.addColorStop(0.36, lo);
    steel.addColorStop(0.46, hi);
    steel.addColorStop(0.56, midTone);
    steel.addColorStop(1, midTone);
    g.beginPath();
    g.arc(0, 0, outer, -0.07, Math.PI + 0.07);
    g.arc(0, 0, inner, Math.PI + 0.07, -0.07, true);
    g.closePath();
    g.fillStyle = steel;
    g.fill();
    g.strokeStyle = ink.tick;
    g.fillStyle = ink.tick;
    g.lineCap = "butt";
    for (let d = 0; d <= 180; d += 2) {
      const a = d * RAD;
      const long = d % 10 === 0;
      g.lineWidth = long ? 1.2 : 0.6;
      g.beginPath();
      g.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      const out = inner + (outer - inner) * (long ? 0.42 : 0.24);
      g.lineTo(Math.cos(a) * out, Math.sin(a) * out);
      g.stroke();
      if (d % 30 === 0 && d > 0 && d < 180) {
        g.save();
        g.translate(Math.cos(a) * (outer - r * 0.018), Math.sin(a) * (outer - r * 0.018));
        g.rotate(a + Math.PI / 2);
        g.font = `600 ${r * 0.03}px 'Special Gothic Variable'`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(String(Math.abs(90 - d)), 0, 0);
        g.restore();
      }
    }
    // The two pins the globe turns on.
    for (const side of [1, -1]) {
      g.fillStyle = side === 1 ? hi : midTone;
      g.beginPath();
      g.arc(side * r * 1.045, 0, r * 0.03, 0, TAU);
      g.fill();
      g.lineWidth = 1;
      g.stroke();
    }
    g.restore();
    g.lineCap = "round";
  }

  function drawJet(p, heading, size, colour, edge) {
    g.save();
    g.translate(p.x, p.y);
    g.rotate(heading);
    g.scale(size / 100, size / 100);
    g.lineJoin = "round";
    const shape = size < 40 ? JET_SMALL : JET;
    g.lineWidth = 420 / size;
    if (edge) {
      g.strokeStyle = edge;
      g.stroke(shape);
    }
    g.fillStyle = colour;
    g.fill(shape);
    g.restore();
  }

  function draw() {
    matrix();
    if (gl && turned) {
      turned = false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.uC, cam.x * dpr, canvas.height - cam.y * dpr);
      gl.uniform1f(U.uR, cam.r * dpr);
      gl.uniform1f(U.uPx, dpr);
      gl.uniform2f(U.uView, W, H);
      gl.uniform1f(U.uT, wind);
      gl.uniform1f(U.uSink, cam.sink);
      gl.uniform1f(U.uLamp, cam.lamp);
      // The shader needs view to object, which is the transpose, read by columns.
      gl.uniformMatrix3fv(U.uRot, false, M.flat());
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const ink = inks[mode];
    if (mount) drawMount(ink);
    const scale = Math.max(0.8, Math.min(1.35, cam.r / 230));
    g.lineCap = "round";
    g.lineJoin = "round";

    frames++;
    for (const r of state.routes) {
      const faded = state.only !== null && r.by !== state.only;
      const pts = leg(r.a, r.b, { bow: r.bow, around: r.around, steps: r.around ? 120 : 32 });
      g.globalAlpha = faded ? 0.12 : 1;
      strokePath(pts, (r.today ? 6.2 : 4.4) * scale, ink.casing, 34);
      strokePath(pts, (r.today ? 3.4 : 2.2) * scale, r.colour, 34);
      g.globalAlpha = 1;
    }

    // Airports, back to front, so the nearest label wins.
    const dots = [];
    for (const [id, a] of world.airports) {
      const p = place(a.at);
      if (p.z < 0.06) continue;
      dots.push({ id, a, p, s: state.airports.get(id) ?? {} });
    }
    dots.sort((x, y) => (x.id === state.focus) - (y.id === state.focus) || x.p.z - y.p.z);
    const boxes = [];
    for (const d of [...dots].reverse()) {
      // Decide which labels fit, nearest first.
      const big = d.id === state.focus;
      const size = (big ? 25 : 16) * scale;
      g.font = `${size}px 'Special Gothic Condensed One'`;
      const w = g.measureText(d.a.code).width;
      const gap = (big ? 13 : 10) * scale;
      const right = { x: d.p.x + gap, y: d.p.y - size / 2, w: w + 4, h: size };
      const left = { ...right, x: d.p.x - gap - w - 4 };
      const free = (box) =>
        (big || box.x + box.w < W - 4) &&
        !boxes.some(
          (b) =>
            box.x < b.x + b.w && b.x < box.x + box.w && box.y < b.y + b.h && b.y < box.y + box.h,
        );
      const box = free(right) ? right : free(left) ? left : null;
      d.label = box && d.p.z > (mount ? 0.42 : 0.2) ? { size, box } : null;
      if (box) boxes.push(box, { x: d.p.x - 7, y: d.p.y - 7, w: 14, h: 14 });
    }
    for (const { id, a, p, s, label } of dots) {
      const near = Math.min(1, (p.z - 0.06) / 0.2);
      g.globalAlpha = near * (state.only !== null && s.by !== state.only && !s.due ? 0.4 : 1);
      const big = id === state.focus;
      const r = (big ? 7.5 : s.due || s.done ? 5.4 : 3) * scale;
      if (mode === "dark" && s.done) {
        const glow = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.6);
        glow.addColorStop(0, ink.lightCore);
        glow.addColorStop(1, ink.lightEdge);
        g.fillStyle = glow;
        g.beginPath();
        g.arc(p.x, p.y, r * 3.6, 0, TAU);
        g.fill();
      }
      g.beginPath();
      g.arc(p.x, p.y, r, 0, TAU);
      if (s.done) {
        // Landed: a solid disc in the person's colour, ringed twice.
        g.fillStyle = ink.pin;
        g.arc(p.x, p.y, r + 3.4 * scale, 0, TAU);
        g.fill();
        g.beginPath();
        g.arc(p.x, p.y, r + 1.8 * scale, 0, TAU);
        g.fillStyle = mode === "dark" ? "#fff1d0" : ink.casing;
        g.fill();
        g.beginPath();
        g.arc(p.x, p.y, r - 0.6 * scale, 0, TAU);
        g.fillStyle = s.colour ?? ink.pin;
        g.fill();
      } else if (s.due) {
        g.fillStyle = ink.hole;
        g.fill();
        g.lineWidth = (big ? 3.4 : 2.6) * scale;
        g.strokeStyle = ink.pin;
        g.stroke();
      } else {
        g.fillStyle = a.country.islands ? ink.pin : ink.code[a.country.index % ink.code.length];
        g.fill();
      }
      if (label) {
        g.font = `${label.size}px 'Special Gothic Condensed One'`;
        g.textBaseline = "middle";
        g.textAlign = "left";
        // A halo in the land's own ink cuts any route that crosses the letters.
        g.lineWidth = 3 * scale;
        g.strokeStyle = a.country.islands ? ink.sea : ink.land[a.country.index % ink.land.length];
        const solid = g.globalAlpha;
        g.globalAlpha = solid * 0.8;
        if (mode === "light" || !big) g.strokeText(a.code, label.box.x, p.y + 1);
        g.globalAlpha = solid;
        g.fillStyle = a.country.islands ? ink.seaCode : ink.code[a.country.index % ink.code.length];
        g.fillText(a.code, label.box.x, p.y + 1);
      }
      g.globalAlpha = 1;
    }

    for (const q of state.planes) {
      if (flights.some((f) => f.by === q.by)) continue;
      const faded = state.only !== null && q.by !== state.only;
      g.globalAlpha = faded ? 0.3 : 1;
      if (q.air) {
        // Someone has started this chore, so their plane holds over it.
        const turn = (clock / 7000) * TAU + (q.phase ?? 0);
        const spot = (d) => place(travel(q.at, turn + d, 0.13), 1.07);
        const p = spot(0);
        const next = spot(0.12);
        const ground = place(travel(q.at, turn, 0.13));
        if (p.z > 0.1) {
          const heading = Math.atan2(next.y - p.y, next.x - p.x);
          g.globalAlpha *= 0.22;
          drawJet({ x: ground.x + 5, y: ground.y + 8 }, heading, 34 * scale, ink.shadow);
          g.globalAlpha = faded ? 0.3 : 1;
          drawJet(p, heading, 36 * scale, q.colour, ink.casing);
        }
      } else {
        const p = place(q.at);
        const beside = (q.slot ?? 0) * -15 * scale;
        if (p.z > 0.1) {
          drawJet({ x: p.x + beside, y: p.y - 17 * scale }, -0.7, 25 * scale, q.colour, ink.casing);
        }
      }
      g.globalAlpha = 1;
    }

    for (const f of flights) {
      const t = f.t;
      const trail = leg(f.a, f.b, { bow: f.bow, around: f.around, steps: f.around ? 120 : 40, lift: f.lift * (1 - f.settle), to: t });
      const shade = leg(f.a, f.b, { bow: f.bow, around: f.around, steps: f.around ? 120 : 40, to: t });
      if (f.settle < 1) {
        g.globalAlpha = 0.16 * (1 - f.settle);
        strokePath(shade, 4 * scale, ink.shadow);
        g.globalAlpha = 1;
      }
      strokePath(trail, 6.2 * scale, ink.casing);
      strokePath(trail, 3.4 * scale, f.colour);
      if (t < 1 || f.settle < 1) {
        const up = Math.sin(Math.PI * t);
        const [p0, p1] = leg(f.a, f.b, {
          bow: f.bow,
          around: f.around,
          lift: f.lift,
          from: Math.max(0, t - 0.02),
          to: Math.min(1, t + 0.004),
          steps: 1,
        });
        const [s0, s1] = leg(f.a, f.b, {
          bow: f.bow,
          around: f.around,
          from: Math.max(0, t - 0.02),
          to: Math.min(1, t + 0.004),
          steps: 1,
        });
        const size = (26 + 40 * up) * scale;
        g.globalAlpha = 0.2;
        drawJet(
          { x: s1.x + 3 + up * 10, y: s1.y + 4 + up * 14, z: s1.z },
          Math.atan2(s1.y - s0.y, s1.x - s0.x),
          size,
          ink.shadow,
        );
        g.globalAlpha = 1;
        if (seen(p1)) {
          drawJet(p1, Math.atan2(p1.y - p0.y, p1.x - p0.x), size, f.colour, ink.casing);
        }
      }
    }
  }

  // ------------------------------------------------------------ motion
  function tick(now) {
    wind += Math.min(60, now - before) / 1000;
    before = now;
    // A set, because an animation that ends may start the next one from here.
    for (const a of anims) {
      const t = a.ms === 0 ? 1 : Math.min(1, Math.max(0, (now - a.start) / a.ms));
      a.step(a.ease(t), t);
      dirty = true;
      turned = true;
      if (t < 1) continue;
      anims.delete(a);
      a.done?.();
    }
    if (dirty) {
      dirty = false;
      draw();
    }
    if (anims.size > 0 || dirty) requestAnimationFrame(tick);
    else running = false;
  }
  /** Draws one more frame. `ink` redraws only the routes and planes, not the sphere. */
  function wake(ink = false) {
    dirty = true;
    if (ink !== true) turned = true;
    if (!running) {
      running = true;
      requestAnimationFrame(tick);
    }
  }
  function animate(name, ms, step, { ease = easeInOut, done } = {}) {
    for (const a of anims) if (name && a.name === name) anims.delete(a);
    anims.add({ name, ms, step, ease, done, start: performance.now() });
    wake();
  }

  const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function turnTo(v, ms = 900, { ease = "both" } = {}) {
    const [lon, lat] = lonLat(v);
    const from = { lon: cam.lon, lat: cam.lat };
    const dLon = wrapLon(lon - from.lon);
    const dLat = Math.max(-0.7, Math.min(0.7, lat)) - from.lat;
    animate("turn", calm() ? 0 : ms, (e) => {
      cam.lon = from.lon + dLon * e;
      cam.lat = from.lat + dLat * e;
    }, { ease: ease === "out" ? easeOut : easeInOut });
  }

  /**
   * One leg: take off, cross, land. Resolves when the wheels touch. `around`
   * goes the long way round the world, for the end of the minimum.
   */
  function fly({ from, to, by, colour, bow = 0, around = false, hurry = 1 }) {
    return new Promise((land) => {
      const w = angle(from, to);
      if (calm() || (w < 0.01 && !around)) {
        turnTo(to, 0);
        land();
        return;
      }
      const f = { a: from, b: to, by, colour, bow, around, t: 0, settle: 0 };
      f.lift = around ? 0.16 : 0.08 + w * 0.12;
      flights.push(f);
      const ms = (around ? 3400 : 950 + Math.min(1, w / 2) * 650) / hurry;
      const start = { lon: cam.lon, lat: cam.lat };
      const clampLat = (lat) => Math.max(-0.7, Math.min(0.7, lat));
      const finish = lonLat(to);
      let last = cam.lon + wrapLon(lonLat(from)[0] - cam.lon);
      animate(
        "turn",
        ms,
        (_, t) => {
          if (around) {
            // The camera sits a little ahead of the plane, so you see where it is going.
            const p = easeInOut(t);
            const at = lonLat(along(from, to, p, bow, true));
            const plane = last + wrapLon(at[0] - last);
            last = plane;
            const on = Math.min(1, t * 4);
            const ahead = 0.42 * Math.sin(Math.PI * t);
            cam.lon = mix(start.lon, plane + ahead, on * on * (3 - 2 * on));
            cam.lat = mix(start.lat, clampLat(at[1]), on);
            return;
          }
          const e = easeInOut(t);
          cam.lon = start.lon + wrapLon(finish[0] - start.lon) * e;
          cam.lat = mix(start.lat, clampLat(finish[1]), e);
        },
        {},
      );
      animate(
        null,
        ms,
        (_, t) => {
          f.t = around ? easeInOut(t) : mix(t * t * (3 - 2 * t), t, 0.35);
        },
        {
          done: () => {
            land();
            animate(
              null,
              260,
              (e) => {
                f.settle = e;
              },
              { done: () => flights.splice(flights.indexOf(f), 1) },
            );
          },
        },
      );
    });
  }

  // ------------------------------------------------------------ hands
  let grab = null;
  overlay.addEventListener("pointerdown", (e) => {
    for (const a of anims) if (a.name === "turn") anims.delete(a);
    grab = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, vx: 0, moved: false, at: performance.now() };
  });
  const move = (e) => {
    if (!grab) return;
    const dx = e.clientX - grab.x;
    const dy = e.clientY - grab.y;
    const box = overlay.getBoundingClientRect();
    const zoom = box.width / W || 1;
    if (!grab.moved && Math.hypot(e.clientX - grab.x0, e.clientY - grab.y0) < 6) return;
    if (!grab.moved) overlay.setPointerCapture?.(e.pointerId);
    grab.moved = true;
    cam.lon -= dx / (cam.r * zoom);
    cam.lat = Math.max(-0.8, Math.min(0.8, cam.lat + dy / (cam.r * zoom)));
    const now = performance.now();
    grab.vx = mix(grab.vx, -dx / (cam.r * zoom) / Math.max(1, now - grab.at), 0.5);
    grab.at = now;
    grab.x = e.clientX;
    grab.y = e.clientY;
    wake();
  };
  const drop = (e) => {
    if (!grab) return;
    const { moved, vx } = grab;
    grab = null;
    if (moved) {
      const from = cam.lon;
      const throwBy = Math.max(-1.5, Math.min(1.5, vx * 420));
      if (!calm()) {
        animate("turn", 1300, (t) => {
          cam.lon = from + throwBy * t;
        }, { ease: easeOut, done: () => onFocus?.(centreCountry()) });
      }
      return;
    }
    const box = overlay.getBoundingClientRect();
    const zoom = box.width / W || 1;
    tap((e.clientX - box.left) / zoom, (e.clientY - box.top) / zoom);
  };
  overlay.addEventListener("pointermove", move);
  overlay.addEventListener("pointerup", drop);
  overlay.addEventListener("pointercancel", () => {
    grab = null;
  });

  function tap(x, y) {
    matrix();
    let best = null;
    let near = 26;
    for (const [id, a] of world.airports) {
      const p = place(a.at);
      if (p.z < 0.15) continue;
      const d = Math.min(Math.hypot(p.x - x, p.y - y), Math.hypot(p.x + 18 - x, p.y - y));
      if (d < near) {
        near = d;
        best = id;
      }
    }
    if (best !== null) return onTap?.({ airport: best });
    const px = (x - cam.x) / cam.r;
    const py = -(y - cam.y) / cam.r;
    const rr = px * px + py * py;
    if (rr >= 1) return;
    const n = [px, py, Math.sqrt(1 - rr)];
    const v = [0, 1, 2].map((j) => M[0][j] * n[0] + M[1][j] * n[1] + M[2][j] * n[2]);
    const country = countryAt(v, 0.06);
    onTap?.({ country });
  }
  function countryAt(v, slack = 0) {
    let best = null;
    let near = Infinity;
    for (const c of world.countries) {
      const d = angle(v, c.centre) / c.size;
      if (d < 1.1 + slack && d < near) {
        near = d;
        best = c;
      }
    }
    return best;
  }
  function centreCountry() {
    return countryAt(vec(cam.lon, cam.lat), 0.4);
  }

  return {
    /** Show the steel ring and the foot. There is room for them only on a desktop. */
    set mount(on) {
      mount = on;
    },
    /** Moves planes that are holding over a chore. */
    pass(ms) {
      clock += ms;
      wake(true);
    },
    /** Gives the graphics memory back. */
    stop() {
      anims.clear();
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
    /** How many frames it has drawn, to check that it rests. */
    get frames() {
      return frames;
    },
    cam,
    state,
    world,
    turnTo,
    fly,
    wake,
    animate,
    ok: Boolean(gl),
    resize(w, h) {
      W = w;
      H = h;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      for (const c of [canvas, overlay]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      wake();
    },
    /** The lamp comes on like a filament: past full, then back. */
    lamp(on, ms = 620) {
      mode = on ? "dark" : "light";
      print(mode);
      const from = cam.lamp;
      const to = on ? 1 : 0;
      animate("lamp", calm() ? 0 : ms, (e, t) => {
        cam.lamp = mix(from, to, e) + (on ? Math.sin(Math.PI * t) * 0.12 : 0);
      });
    },
  };
}
