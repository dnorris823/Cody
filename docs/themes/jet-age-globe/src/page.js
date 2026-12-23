// Puts the frames on the page. FRAMES lists the groups this build shows. The
// frames in one group share one set of buttons, so light and dark play together.
const ASK = [
  ["left", "What's left"],
  ["did", "Mark a chore done"],
  ["long", "A long answer"],
  ["photo", "A photo"],
  ["plan", "A plan"],
  ["offline", "No connection"],
];
const SHOW = [
  ["past", "Past chats"],
  ["choice", "Model and style"],
  ["fresh", "New chat"],
];
const fonts = ["20px 'Special Gothic Expanded One'", "20px 'Special Gothic Condensed One'", "500 20px 'Special Gothic Variable'"];
// A font that fails to load must not stop the mock.
Promise.allSettled(fonts.map((f) => document.fonts.load(f))).then(() => {
  const list = document.querySelector(".frames");
  const room = list.clientWidth;
  for (const group of FRAMES) {
    const frames = group.filter((f) => !f.wideOnly || room >= 700);
    const phones = group[0].width < 1040;
    const box = document.createElement("div");
    box.className = "group";
    const chips = (name, all, more = "") =>
      `<div class="ctl"><b>${name}</b>${all.map(([k, t]) => `<button type="button" data-play="${k}">${t}</button>`).join("")}${more}</div>`;
    box.innerHTML = `${chips("Ask Cody", ASK)}${chips("Show", SHOW, `${phones ? '<button type="button" data-thumbs aria-pressed="false">Phone keyboard</button>' : ""}<button type="button" data-shut>Open or close Cody</button>`)}
      <div class="ctl"><b>Page</b>${["summary", "chores", "family"].map((p) => `<button type="button" data-behind="${p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join("")}<button type="button" data-do>Do the next chore</button><button type="button" data-again>Start over</button><button type="button" data-sound aria-pressed="false">Sound is off</button></div>
      <div class="row-of"></div>`;
    list.append(box);
    const slots = frames.map((f) => {
      const width = phones ? Math.min(f.width, room) : f.width;
      const fit = Math.min(1, (frames.length > 1 ? (room - 24) / 2 : room) / width);
      const hold = document.createElement("div");
      hold.className = `hold ${phones ? "" : "desk"}`;
      hold.style.cssText = `width:${width * fit}px;height:${f.height * fit}px`;
      hold.innerHTML = `<div style="transform:scale(${fit});transform-origin:0 0"><div class="mount"></div></div>`;
      box.querySelector(".row-of").append(hold);
      return { f, hold, width };
    });
    const start = () =>
      slots.map(({ f, hold, width }) => {
        const root = document.createElement("div");
        root.className = "mount";
        hold.querySelector(".mount").replaceWith(root);
        const app = mountCody(root, { width, height: f.height, mode: f.mode, page: f.page });
        if (f.play) setTimeout(() => app.printer.play(f.play), 900);
        return app;
      });
    let apps = start();
    box.addEventListener("click", (e) => {
      const b = e.target.closest(".ctl button");
      if (!b) return;
      const d = b.dataset;
      const press = (yes) => b.setAttribute("aria-pressed", String(yes));
      if ("again" in d) {
        for (const a of apps) a.stop();
        apps = start();
        box.querySelector("[data-thumbs]")?.setAttribute("aria-pressed", "false");
        return;
      }
      if ("sound" in d) {
        // One frame is enough to hear.
        apps[0].sound.on = !apps[0].sound.on;
        b.textContent = apps[0].sound.on ? "Sound is on" : "Sound is off";
        return press(apps[0].sound.on);
      }
      const up = b.getAttribute("aria-pressed") !== "true";
      if ("thumbs" in d) press(up);
      for (const app of apps) {
        if (d.play) app.printer.play(d.play);
        if (d.behind) app.behind(d.behind);
        if ("shut" in d) app.printer.toggle();
        if ("thumbs" in d) {
          app.printer.toggle(true);
          app.thumbs(up);
        }
        if ("do" in d) {
          const next = app.next();
          if (next) app.done(next.id);
        }
      }
    });
    window.apps = [...(window.apps ?? []), ...apps];
  }
  window.ready = true;
});
