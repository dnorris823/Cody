// Prints on the graphics chip. A page's pictures are over a million dots, and the light
// changes while somebody drags the sun, so doing it dot by dot in JavaScript is too slow on
// a phone. Without WebGL 2, print.ts does it the slow way and the result looks the same.

const VERTEX = `#version 300 es
in vec2 p; out vec2 q; uniform vec2 cut;
void main(){ q=vec2(mix(cut.x,cut.y,p.x),1.-p.y); gl_Position=vec4(p*2.-1.,0.,1.); }`;

const FRAGMENT = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 q; out vec4 o; uniform sampler2D art; uniform sampler3D inks;
void main(){ vec4 c=texture(art,q); o=vec4(texture(inks,c.bgr).rgb*c.a,c.a); }`;

/** The chip lets go of the pictures when nothing has been printed for this long. */
const IDLE_MS = 10_000;

interface Press {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  cut: WebGLUniformLocation | null;
  arts: Map<HTMLImageElement | ImageBitmap, WebGLTexture>;
  inks: string;
  idle?: ReturnType<typeof setTimeout>;
}
/** Undefined before the first print. Null when this device can't. */
let press: Press | null | undefined;

function build(): Press | null {
  if (typeof document === "undefined" || !document.createElement) return null;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's own name, not a React hook
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.uniform1i(gl.getUniformLocation(program, "art"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "inks"), 1);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
  smooth(gl, gl.TEXTURE_3D);
  gl.activeTexture(gl.TEXTURE0);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  // The chip is taken away sometimes, such as after a long nap. The next print starts over.
  canvas.addEventListener("webglcontextlost", () => {
    press = undefined;
  });
  return { canvas, gl, cut: gl.getUniformLocation(program, "cut"), arts: new Map(), inks: "" };
}

function smooth(gl: WebGL2RenderingContext, kind: number) {
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(kind, side, gl.CLAMP_TO_EDGE);
  gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
}

/** The inks for one light: `steps` each of red, green and blue, and what every one becomes. */
export interface Inks {
  key: string;
  steps: number;
  out: () => Float32Array;
}

/**
 * Draws `image` on `to` in these inks, from `cut[0]` to `cut[1]` of its width. False when
 * this device can't, and then `to` is as it was.
 */
export function pressed(
  to: CanvasRenderingContext2D,
  image: HTMLImageElement | ImageBitmap,
  cut: readonly [number, number],
  inks: Inks,
): boolean {
  if (press === undefined) press = build();
  if (!press || press.gl.isContextLost()) return false;
  const { gl, canvas, arts } = press;
  const { width: w, height: h } = to.canvas;
  if (canvas.width < w) canvas.width = w;
  if (canvas.height < h) canvas.height = h;
  if (press.inks !== inks.key) {
    const n = inks.steps;
    const bytes = new Uint8Array(n * n * n * 4);
    const out = inks.out();
    for (let i = 0, k = 0; k < bytes.length; k += 4, i += 3) {
      for (const c of [0, 1, 2]) {
        bytes[k + c] = Math.min(255, Math.max(0, Math.round(out[i + c] as number)));
      }
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.activeTexture(gl.TEXTURE0);
    press.inks = inks.key;
  }
  const known = arts.get(image);
  if (known) gl.bindTexture(gl.TEXTURE_2D, known);
  else {
    const art = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, art);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    smooth(gl, gl.TEXTURE_2D);
    arts.set(image, art);
  }
  gl.viewport(0, 0, w, h);
  gl.uniform2f(press.cut, cut[0], cut[1]);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (gl.isContextLost()) return false;
  to.clearRect(0, 0, w, h);
  to.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);

  clearTimeout(press.idle);
  press.idle = setTimeout(() => {
    for (const art of arts.values()) gl.deleteTexture(art);
    arts.clear();
  }, IDLE_MS);
  return true;
}
