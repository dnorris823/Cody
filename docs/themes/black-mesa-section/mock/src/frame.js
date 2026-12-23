import { mount } from "./app.js";
import { sound } from "./sound.js";

const frame = document.getElementById("frame");
if (!OPTIONS.embed) document.body.classList.add("alone");
// On a real phone there is no stand: the mock takes the whole screen.
const hand = !OPTIONS.embed && innerWidth < 520;
document.body.classList.toggle("hand", hand);
let device = OPTIONS.device ?? (innerWidth > 1000 ? "desk" : "phone");
let look = OPTIONS.look ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "morning");
let app;
let soft = OPTIONS.soft ?? false;

async function build() {
  const max = hand ? innerWidth : Math.max(300, frame.clientWidth - (OPTIONS.embed ? 0 : 24));
  const size = device === "desk" ? [OPTIONS.w ?? Math.max(1180, Math.min(1440, max)), OPTIONS.h ?? 860] : hand ? [innerWidth, innerHeight - 56] : [Math.min(390, max), 844];
  const scale = Math.min(1, max / size[0]);
  frame.innerHTML = `<div class="stand"><div class="knobs">
    ${OPTIONS.device || hand ? "" : `<button data-device="phone" aria-pressed="${device === "phone"}">Phone</button><button data-device="desk" aria-pressed="${device === "desk"}">Desktop</button><span></span>`}
    ${[["morning", "Morning"], ["afternoon", "Afternoon"], ["night", "Night"]].map(([k, t]) => `<button data-look="${k}" aria-pressed="${look === k}">${t}</button>`).join("")}
    <span></span><button data-do="render" aria-pressed="${!!soft}">3D card</button><button data-do="rare">Play the rare one</button><button data-do="sound" aria-pressed="${sound.on}">Sound</button><button data-do="reset">Reset</button></div>
    <div class="case ${device}" style="width:${size[0] * scale}px;height:${size[1] * scale}px"><div style="transform:scale(${scale});transform-origin:0 0"><div class="app"></div></div></div></div>`;
  app?.destroy();
  app = await mount(frame.querySelector(".app"), { data: SCENE, src: (n) => PICS[n], look, width: size[0], height: size[1], soft });
  window.mock = app;
}
frame.addEventListener("click", (e) => {
  const b = e.target.closest(".knobs button");
  if (!b) return;
  if (b.dataset.device) {
    device = b.dataset.device;
    build();
  } else if (b.dataset.look) {
    look = b.dataset.look;
    for (const x of frame.querySelectorAll("[data-look]")) x.setAttribute("aria-pressed", String(x === b));
    app.setLook(look);
  } else if (b.dataset.do === "render") {
    soft = !soft;
    b.setAttribute("aria-pressed", String(soft));
    app.setRender(soft);
  } else if (b.dataset.do === "rare") app.cascade();
  else if (b.dataset.do === "reset") app.reset();
  else {
    sound.set(!sound.on);
    b.setAttribute("aria-pressed", String(sound.on));
  }
});
build();
