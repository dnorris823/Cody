// The WebGL half of the window: the ball, the sky and the mountains. A phone may
// have no WebGL2, or take it away while the app is in the background, so
// everything here can be built again, and `ready` says whether it can draw.

import type { Mode } from "../../../shared/themes.ts";
import { GLOW, INKS } from "./inks.ts";
import { printMap } from "./printMap.ts";
import { FRAG, VERT } from "./shader.ts";
import type { World } from "./world.ts";

export interface Camera {
  lon: number;
  lat: number;
  /** Radius and middle of the ball, in CSS px from the top left of the window. */
  r: number;
  x: number;
  y: number;
  /** 0 with the lamp off, 1 with it on. */
  lamp: number;
  /** The lean of the axis. */
  tilt: number;
  /** Looks at the target from below, so it sits near the top of the ball. */
  dip: number;
  /** Lowers the mountains behind the sill, in px. */
  sink: number;
}

const UNIFORMS = [
  "uC",
  "uR",
  "uRot",
  "uDay",
  "uNight",
  "uLamp",
  "uPx",
  "uView",
  "uT",
  "uSink",
  "uShade",
  "uGlow",
] as const;
type Uniform = (typeof UNIFORMS)[number];

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

export interface Sphere {
  readonly ready: boolean;
  /** The map to print. It prints when a lamp setting first needs it. */
  setWorld(world: World, width: number): void;
  need(mode: Mode): void;
  draw(
    cam: Camera,
    turn: Float32Array,
    dpr: number,
    scene: readonly [number, number],
    wind: number,
  ): void;
  stop(): void;
}

export function createSphere(canvas: HTMLCanvasElement, onChange: () => void): Sphere {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  let at: Partial<Record<Uniform, WebGLUniformLocation | null>> = {};
  let ready = false;
  let world: World | null = null;
  let width = 2048;
  const printed = new Set<Mode>();
  const wanted = new Set<Mode>();

  function build(gl: WebGL2RenderingContext): boolean {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) return false;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram is not a React hook
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    at = Object.fromEntries(UNIFORMS.map((u) => [u, gl.getUniformLocation(program, u)]));
    gl.uniform1i(at.uDay ?? null, 0);
    gl.uniform1i(at.uNight ?? null, 1);
    gl.uniform3fv(at.uShade ?? null, rgb(INKS.light.shade));
    gl.uniform3fv(at.uGlow ?? null, rgb(GLOW));
    // One pixel each, so a map that isn't printed yet is plain sea.
    for (const [unit, sea] of [INKS.light.sea, INKS.dark.sea].entries()) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      const px = new Uint8Array(rgb(sea).map((v) => v * 255));
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, px);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    }
    return true;
  }

  function print(mode: Mode) {
    if (!gl || !ready || !world || printed.has(mode)) return;
    printed.add(mode);
    const size = Math.min(width, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    gl.activeTexture(gl.TEXTURE0 + (mode === "light" ? 0 : 1));
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGB,
      gl.RGB,
      gl.UNSIGNED_BYTE,
      printMap(world, INKS[mode], size),
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  const lost = (e: Event) => {
    // Asks for it back. Until then the globe draws flat.
    e.preventDefault();
    ready = false;
    onChange();
  };
  const back = () => {
    printed.clear();
    ready = gl !== null && build(gl);
    for (const mode of wanted) print(mode);
    onChange();
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", back);
  ready = gl !== null && !gl.isContextLost() && build(gl);

  return {
    get ready() {
      return ready;
    },
    setWorld(next, size) {
      if (next === world && size === width) return;
      world = next;
      width = size;
      printed.clear();
      for (const mode of wanted) print(mode);
    },
    need(mode) {
      wanted.add(mode);
      print(mode);
    },
    draw(cam, turn, dpr, scene, wind) {
      if (!gl || !ready) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at.uC ?? null, cam.x * dpr, canvas.height - cam.y * dpr);
      gl.uniform1f(at.uR ?? null, cam.r * dpr);
      gl.uniform1f(at.uPx ?? null, dpr);
      gl.uniform2f(at.uView ?? null, scene[0], scene[1]);
      gl.uniform1f(at.uT ?? null, wind);
      gl.uniform1f(at.uSink ?? null, cam.sink);
      gl.uniform1f(at.uLamp ?? null, cam.lamp);
      gl.uniformMatrix3fv(at.uRot ?? null, false, turn);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    stop() {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", back);
      ready = false;
      // Gives the graphics memory back at once, not whenever the page is collected.
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
