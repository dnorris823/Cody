// Puts the frames on the page. FRAMES says which ones this build shows.
const fonts = ["20px 'Special Gothic Expanded One'", "20px 'Special Gothic Condensed One'", "500 20px 'Special Gothic Variable'"];
// A font that fails to load must not stop the mock.
Promise.allSettled(fonts.map((f) => document.fonts.load(f))).then(() => {
  const list = document.querySelector(".frames");
  const room = list.clientWidth;
  for (const f of FRAMES) {
    if (f.wideOnly && room < 700) continue;
    const desk = f.width >= 1040;
    const width = desk ? f.width : Math.min(f.width, room);
    const fit = Math.min(1, (desk ? room : room >= 700 ? (room - 24) / 2 : room) / width);
    const box = document.createElement("div");
    box.className = "frame";
    box.innerHTML = `<div class="hold ${desk ? "desk" : ""}" style="width:${width * fit}px;height:${f.height * fit}px"><div style="transform:scale(${fit});transform-origin:0 0"><div class="mount"></div></div></div>
      <div class="ctl"><button type="button" data-do>Do the next chore</button><button type="button" data-again>Start over</button><button type="button" data-sound aria-pressed="false">Sound is off</button></div>`;
    list.append(box);
    const start = () => {
      const old = box.querySelector(".mount");
      const root = document.createElement("div");
      root.className = "mount";
      old.replaceWith(root);
      return mountCody(root, { width, height: f.height, mode: f.mode, page: f.page });
    };
    let app = start();
    box.querySelector("[data-do]").onclick = () => {
      if (app.ui.page !== "summary") app.goTo("summary");
      const next = app.next();
      if (next) app.done(next.id);
    };
    box.querySelector("[data-again]").onclick = () => {
      app.stop();
      app = start();
    };
    box.querySelector("[data-sound]").onclick = (e) => {
      app.sound.on = !app.sound.on;
      e.target.textContent = app.sound.on ? "Sound is on" : "Sound is off";
      e.target.setAttribute("aria-pressed", String(app.sound.on));
    };
    window.apps = [...(window.apps ?? []), app];
  }
  window.ready = true;
});
