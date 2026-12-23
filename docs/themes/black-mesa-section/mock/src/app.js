import { areas, chores, people, week } from "./data.js";
import { between, createScene } from "./engine.js";
import { cascadeSound, clunk, tramGo, tubes } from "./sound.js";

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const num = (n) => WORDS[n] ?? String(n);
const areaOf = (id) => areas.find((a) => a.id === id);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const icon = {
  go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4M9.5 2.5h5M12 2.5V6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  fwd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5c.9 5.3 3.7 8.200 9.500 9.500-5.800 1.300-8.600 4.200-9.500 9.500-.9-5.300-3.700-8.200-9.500-9.500 5.800-1.300 8.600-4.200 9.500-9.500z"/></svg>',
};
const hex = (h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255);
const GROUND = { light: "#c3c4af", dark: "#292d25" };

/** How the picture is cropped when a page stands in one room. */
function roomRect(d, room, wide) {
  if (room === "topside") return wide ? [-19, 20, -3.4, 13.5] : [-16.5, 7.5, -2.9, 9.4];
  if (room === "chamber") return wide ? [-9, 9, -17.6, -1.2] : [-6.6, 6.6, -17.1, -6.2];
  const r = d.rooms[room];
  const m = wide ? 2.6 : 0.95;
  return [r[0] - m, r[1] + m, r[2] - (wide ? 1.8 : 1), r[3] + (wide ? 2.6 : 1.7)];
}

/** Where the camera stands when it is in a room: close, at a person's height. */
function roomEye(d, room, wide) {
  if (room === "topside") return { d: 30, ex: -3, ez: 3 };
  if (room === "chamber") return { d: wide ? 19 : 15, ex: 0, ez: -11.6 };
  const r = d.rooms[room];
  return { d: wide ? 15 : 12, ex: (r[0] + r[1]) / 2, ez: r[2] + 3.5 };
}

export async function mount(root, { data, src, look = "night", width, height, still = false, soft = false }) {
  const wide = width >= 900;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const go = (ms) => (reduced || still ? 0 : ms);
  const PANEL = 448;
  const VW = wide ? width - PANEL : width;
  // On a phone the picture never takes more than 57% of the screen. A short
  // screen loses sky first, then the camera steps back.
  const cap = height * 0.57;
  const roomy = (VW / 46) * 51.6 <= cap;
  const SKY = roomy ? 19 : 17.4;
  const PPU = Math.min(VW / 46, cap / (SKY + 32.6));
  const TALL = wide ? height : Math.round(PPU * (SKY + 32.6));
  const SHORT = 196;
  const SMALL = Math.round(Math.min(238, height * 0.3));

  root.className = `bm${wide ? " wide" : width < 376 ? " slim" : ""}${roomy ? "" : " short"}`;
  root.style.width = `${width}px`;
  root.style.height = `${height}px`;
  root.innerHTML = `
    <div class="scroller"><div class="view"><div class="glass"><canvas></canvas><div class="places"></div><div class="bays"></div></div>
      <div class="hello"><h1></h1><p aria-live="polite"></p></div><button class="map" aria-label="See the whole place"></button></div>
      <main class="sheet"></main></div>
    <nav class="bar" aria-label="Main">${["Summary", "Chores", "Calendar", "Family", "More"].map((p) => `<a href="#" data-page="${p}">${p}</a>`).join("")}
      <button class="ask" aria-label="Ask Cody">${icon.spark}<span>Ask Cody</span></button></nav>`;
  const $ = (s) => root.querySelector(s);
  const scroller = $(".scroller");
  const viewEl = $(".view");
  const glass = $(".glass");
  const sheet = $(".sheet");
  const places = $(".places");
  const bays = $(".bays");
  const hello = $(".hello");
  const map = $(".map");
  if (wide) root.insertBefore(viewEl, scroller);

  // ------------------------------------------------------------------- state
  let list = chores();
  let page = "Summary";
  let day = 2;
  let vis = TALL;
  let lookNow = look;
  let here = null;
  let busy = false;
  const started = new Map();
  const modeOf = (l) => (l === "night" ? "dark" : "light");
  root.dataset.mode = modeOf(look);

  /** One drawn pixel, in CSS pixels. */
  function pixel(s) {
    const dpr = window.devicePixelRatio || 1;
    return s ? 1 / Math.min(2, dpr) : Math.max(1, Math.round((wide ? 2 : 1.1) * dpr)) / dpr;
  }
  const scene = await createScene($("canvas"), data, src, {
    mode: modeOf(look),
    pm: look === "afternoon",
    ground: hex(GROUND[modeOf(look)]),
    deep: -33.4,
    onDraw: place,
    soft,
    calm: reduced,
    px: pixel(soft),
  });
  scene.resize(VW, TALL);

  // ------------------------------------------------------------------ lights
  const counts = (id) => {
    const l = list.filter((c) => c.area === id);
    return { left: l.filter((c) => c.due).length, done: l.filter((c) => c.done).length };
  };
  const level = (id) => {
    const { left, done } = counts(id);
    if (!left) return 1;
    return done ? 0.2 + 0.55 * (done / (left + done)) : 0;
  };
  const setLights = () => {
    for (const a of areas) scene.setLamp(a.room, level(a.id));
    scene.setLamp("silo", 0.45);
  };
  const setBays = () => scene.setBays(week.map((w, i) => (page === "Calendar" && i === day ? 1.15 : w.events.length ? 0.72 : 0.12)));

  // ------------------------------------------------------------------- views
  const area = (h = vis) => ({ x: 0, y: 0, w: VW, h });
  const over = (h) => {
    if (wide) return scene.fit([-21.6, 35, -32.6, 17], { x: 0, y: 0, w: VW, h });
    const ppu = PPU;
    const t = (TALL - h) / (TALL - SHORT);
    const top = SKY - (SKY - 1) * Math.min(1, t);
    return { ppu, x: 1, z: top - TALL / ppu / 2, d: 62, ex: 1, ez: 2.2 };
  };
  const inRoom = (room, h = vis) => {
    return scene.fit(roomRect(data, room, wide), area(h), false, roomEye(data, room, wide));
  };
  const tunnel = (i, h = vis) => {
    const x = (i - 3) * data.bay;
    if (wide) {
      const ppu = VW / 46;
      return { ppu, x: 0, z: -34.2 + h / ppu / 2, d: 40, ex: 0, ez: -14 };
    }
    return scene.fit([x - 9.2, x + 9.2, -25.6, -14.9], area(h), false, { d: 20, ex: x, ez: -19.2 });
  };
  const PLACE = { Family: "bunks", More: "archive" };
  const target = (h = vis) => {
    if (page === "Summary") return over(h);
    if (page === "Calendar") return tunnel(day, h);
    if (page === "Chores") return inRoom(here ?? "chamber", h);
    return inRoom(PLACE[page], h);
  };

  // ----------------------------------------------------------------- overlay
  places.innerHTML = areas
    .map((a) => `<button class="place${a.room === "topside" ? " up" : ""}" data-area="${a.id}"><span class="name">${a.name}<b class="left"></b></span></button>`)
    .join("") + (wide ? `<button class="place up silo"><span class="name">Beach trip, 16 days</span></button>` : "") + `<span class="crew" style="--who:${people.Sam}" title="Sam is folding" aria-hidden="true">S</span>`;
  bays.innerHTML = week.map((w, i) => `<button data-day="${i}">${w.d} ${w.n}</button>`).join("");
  const rectOf = (room) => (room === "topside" ? [-17, 17, -0.6, 4.7] : data.rooms[room]);

  /** Put the names back over their rooms after the camera moves. */
  function place() {
    const flat = page === "Summary" && Math.abs(scene.S.view.ppu - over(vis).ppu) < 0.6;
    places.classList.toggle("away", !flat);
    if (flat) {
      for (const a of areas) {
        const el = places.querySelector(`[data-area="${a.id}"]`);
        const r = rectOf(a.room);
        const [x0, y0] = scene.toPx(r[0], r[3]);
        const [x1, y1] = scene.toPx(r[1], r[2]);
        el.style.transform = `translate(${x0}px,${y0}px)`;
        el.style.width = `${x1 - x0}px`;
        el.style.height = `${y1 - y0}px`;
        el.style.setProperty("--gap", `${(a.room === "topside" ? 0.15 : 0.56) * scene.S.view.ppu}px`);
      }
      if (wide) {
        const [x0, y0] = scene.toPx(data.silo[0], data.silo[3] + 1.9);
        const el = places.querySelector(".silo");
        el.style.transform = `translate(${x0}px,${y0}px)`;
        el.style.width = `${(data.silo[1] - data.silo[0]) * scene.S.view.ppu}px`;
        el.style.height = `${(data.silo[3] - data.silo[2]) * scene.S.view.ppu}px`;
      }
      const m = data.rooms.machines;
      const [cx, cy] = scene.toPx(m[1] - 1.2, m[3] - 1.2);
      places.querySelector(".crew").style.transform = `translate(${cx}px,${cy}px)`;
    }
    if (wide) {
      const cal = page === "Calendar";
      bays.style.display = cal && Math.abs(scene.S.view.ppu - tunnel(day).ppu) < 0.6 ? "" : "none";
      if (cal)
        for (const b of bays.children) {
          const [x, y] = scene.toPx((b.dataset.day - 3) * data.bay, -22.75);
          b.style.transform = `translate(${x - 45}px,${y}px)`;
        }
    }
  }

  function status() {
    const mine = list.filter((c) => c.mine);
    const left = mine.filter((c) => c.due);
    const min = left.filter((c) => c.min).length;
    if (!left.length) return "All yours are done. Enjoy the couch.";
    if (!min) return left.length === mine.length ? `${num(left.length)} to do.` : "Minimum done. The rest can wait.";
    return `${num(left.length)} to do. ${min === left.length ? (min === 1 ? "It's" : "They're") : `${num(min)} ${min === 1 ? "is" : "are"}`} the minimum.`;
  }
  function greet() {
    $(".hello h1").textContent = `${{ morning: "Good morning", afternoon: "Good afternoon", night: "Good evening" }[lookNow]}, Alex`;
    $(".hello p").textContent = status();
    for (const a of areas) {
      const { left } = counts(a.id);
      const el = places.querySelector(`[data-area="${a.id}"]`);
      el.querySelector(".left").textContent = left || "";
      el.querySelector(".left").style.display = left ? "" : "none";
      el.setAttribute("aria-label", `${a.name}, ${left ? `${left} to do` : "all done"}`);
    }
    drawMap();
  }
  function drawMap() {
    const s = 64 / 40;
    map.innerHTML = `<svg viewBox="0 0 64 52" aria-hidden="true">${areas
      .map((a) => {
        const r = a.room === "topside" ? [-15, 15, 0, 1.6] : data.rooms[a.room];
        const l = level(a.id);
        return `<rect class="${l === 1 ? "lit" : l > 0 ? "half" : ""}${here === a.room ? " here" : ""}" x="${32 + r[0] * s * 0.98}" y="${3 - r[3] * s * 0.98}" width="${(r[1] - r[0]) * s * 0.98}" height="${(r[3] - r[2]) * s * 0.98}" rx="1"/>`;
      })
      .join("")}</svg>`;
  }

  // -------------------------------------------------------------------- html
  const meta = (c, withArea) => {
    if (c.done) return `${c.fresh ? `<b>${c.pts} points to you</b>` : `Done by ${c.done}`}`;
    if (c.on) return `<b>${c.on} is on it now</b>`;
    const bits = [withArea ? areaOf(c.area).name : c.who, c.when].filter(Boolean).join(", ");
    return `${c.min ? "<b>Minimum.</b> " : ""}${c.min ? bits : bits[0].toUpperCase() + bits.slice(1)}${c.next ? `, ${c.next}` : ""}`;
  };
  const row = (c, withArea) => `<li class="row${c.done ? " done" : c.due ? "" : " later"}" data-id="${c.id}">
    <div class="what"><a href="#" class="title">${c.title}</a><span class="meta">${meta(c, withArea)}</span></div>
    ${c.due && !c.on ? (started.has(c.id) ? `<button class="go on" aria-label="Stop the clock">0:00</button>` : `<button class="go" aria-label="Start &quot;${esc(c.title)}&quot;">${icon.go}</button>`) : c.fresh ? `<button class="undo" aria-label="Undo &quot;${esc(c.title)}&quot;">Undo</button>` : "<span></span>"}
    <button class="breaker${c.min ? " first" : ""}" role="switch" aria-checked="${!!c.done}" aria-label="${esc(c.title)}, done"></button></li>`;

  const pages = {
    Summary: () => {
      const mine = list.filter((c) => c.mine).sort((a, b) => a.mine - b.mine);
      const grab = list.find((c) => c.grab);
      return `<section class="block"><div class="head"><h2>${lookNow === "night" ? "Yours tonight" : "Yours today"}</h2><span class="n"></span></div>
        <ul class="run">${mine.map((c) => row(c, true)).join("")}</ul>
        <div class="btns"><button class="btn main">Show me just one</button></div></section>
      ${grab ? `<section class="block"><div class="head plain"><h2>Up for grabs</h2></div><ul class="run none"><li class="row" style="grid-template-columns:1fr auto"><div class="what"><a href="#" class="title">${grab.title}</a><span class="meta">Nobody has it. Due Friday, 2 points</span></div><button class="btn take">I'll take it</button></li></ul></section>` : ""}
      <section class="block"><div class="plan"><div class="txt"><h2>Beach trip</h2><p><strong>Leaves in 16 days.</strong></p><p>4 of 10 tasks are done. Next, book the train and find someone to feed the cat.</p><button class="btn">Open the plan</button></div><canvas aria-hidden="true"></canvas></div></section>
      <section class="block"><div class="head plain"><h2>Done this week</h2></div>${[["Alex", 9], ["Sam", 11]].map(([n, k]) => `<div class="tally" style="--who:${people[n]}"><span>${n}</span><i aria-hidden="true">${"<b></b>".repeat(k)}</i><span>${k}</span></div>`).join("")}</section>
      <section class="block"><div class="head plain"><h2>Recently</h2><a href="#" class="more">All history</a></div><ul class="feed"><li>Sam did "Restock diapers"<time>7:40 am</time></li><li>Alex did "Clear the coffee table"<time>7:25 am</time></li><li>Sam gave you "Change the sheets"<time>Yesterday</time></li></ul></section>`;
    },
    Chores: () => `<div class="btns tools"><button class="btn main">Add a chore</button><button class="btn cody">${icon.spark}Tell Cody</button><button class="btn">Filter</button></div>
      ${areas.map((a) => {
        const l = list.filter((c) => c.area === a.id).sort((x, y) => rank(x) - rank(y));
        const { left } = counts(a.id);
        return `<section class="area" data-room="${a.room}" data-id="${a.id}"><div class="head"><h2>${a.name}</h2><span>${tell(left, a)}</span></div><ul class="run">${l.map((c) => row(c, false)).join("")}</ul></section>`;
      }).join("")}<div style="height:${wide ? height - 250 : 330}px"></div>`,
    Calendar: () => {
      const w = week[day];
      return `<div class="span"><div class="seg" role="group" aria-label="Show"><button aria-pressed="false">Today</button><button aria-pressed="true">Week</button><button aria-pressed="false">Month</button></div><div class="steps"><button aria-label="Week before">${icon.back}</button><button aria-label="Week after">${icon.fwd}</button></div></div>
        <div class="week">${week.map((d, i) => `<button class="day" data-day="${i}" aria-pressed="${i === day}" aria-label="${d.d} ${d.n}, ${d.events.length} events"><small>${d.d}</small><strong>${d.n}</strong><i>${d.events.map((x) => `<b style="--c:${x.c}"></b>`).join("")}</i></button>`).join("")}</div>
        <section class="block" style="margin-top:14px"><div class="head plain"><h2>${{ Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday" }[w.d]}, December ${w.n}</h2>${w.today ? "<span>Today</span>" : ""}</div>
        ${w.events.length ? `<ul>${w.events.map((x) => `<li class="event" style="--c:${x.c}"><time>${x.time}</time><div><a href="#" class="title">${x.title}</a><span class="meta">${x.where}</span></div></li>`).join("")}</ul>` : '<p class="empty">Nothing booked. The platform is yours.</p>'}</section>
        ${w.today ? `<section class="block"><div class="head"><h2>Chores for today</h2></div><ul class="run">${list.filter((c) => c.mine && c.mine < 4).map((c) => row(c, true)).join("")}</ul></section>` : ""}`;
    },
    Family: () => '<p class="note">Family lives in the bunks. It isn\'t in this mock, but every page gets a room of its own like this.</p>',
    More: () => '<p class="note">Perks, notes, history and settings each get a room. This is the stores, where perks are kept.</p>',
  };
  const rank = (c) => (c.due ? 0 : c.done ? 1 : 2);
  const tell = (left, a) => (left ? `${left} to do${a.who ? `, ${a.who} looks after it` : ""}` : "All done");

  // ------------------------------------------------------------------ paging
  function setVis(h) {
    vis = h;
    scene.S.edge = wide ? [page === "Summary" ? 0 : 64, 1e5, VW] : [0, h, 1e5];
    if (wide) return;
    const s = page === "Summary" ? scroller.scrollTop : 0;
    viewEl.style.height = `${page === "Summary" ? TALL : h}px`;
    glass.style.transform = page === "Summary" ? `translateY(${Math.min(s, TALL - SHORT)}px)` : "";
  }
  function show(next, { room = null, ms = 900, area: toArea = null } = {}) {
    page = next;
    hello.classList.remove("away");
    here = page === "Chores" ? (room ?? "topside") : null;
    for (const a of root.querySelectorAll(".bar a")) a.toggleAttribute("aria-current", a.dataset.page === page);
    $(".bar").classList.toggle("deep", wide && page !== "Summary");
    sheet.innerHTML = pages[page]();
    hello.style.opacity = page === "Summary" ? 1 : 0;
    map.style.opacity = page === "Summary" || page === "Calendar" ? 0 : 1;
    map.style.pointerEvents = page === "Summary" || page === "Calendar" ? "none" : "";
    viewEl.style.top = wide ? "" : `${page === "Summary" ? SHORT - TALL : 0}px`;
    root.style.setProperty("--stick", wide ? "0px" : `${SMALL}px`);
    scroller.scrollTop = 0;
    if (toArea) {
      const el = sheet.querySelector(`[data-id="${toArea}"]`);
      scroller.scrollTop = el.offsetTop + (wide ? 0 : sheet.offsetTop - SMALL);
    }
    setVis(wide ? TALL : page === "Summary" ? TALL : SMALL);
    setBays();
    greet();
    count();
    if (page === "Summary") poster();
    if (page === "Calendar") {
      for (const b of bays.children) b.setAttribute("aria-pressed", String(Number(b.dataset.day) === day));
    }
    busy = true;
    return scene.look(target(), go(ms)).then(() => {
      busy = false;
      if (page === "Chores") follow();
    });
  }
  function count() {
    const n = $(".n");
    if (!n) return;
    const m = list.filter((c) => c.mine && c.min);
    n.textContent = `Minimum ${m.filter((c) => c.done).length} of ${m.length}`;
  }
  let posted = "";
  async function poster() {
    const c = $(".plan canvas");
    if (!c) return;
    posted = lookNow;
    const s = data.silo;
    await scene.still(c, [s[0] - 0.8, s[1] + 0.8, s[2] - 0.5, s[2] + 17.7], 144, 302, { silo: 1 }, { d: 34, ex: (s[0] + s[1]) / 2, ez: -20 });
  }

  /** On Chores, the camera walks down the building as the list scrolls. */
  function follow() {
    const secs = [...sheet.querySelectorAll(".area")];
    for (const s of secs) s.style.setProperty("--slip", `${-s.offsetTop}px`);
    const line = scroller.scrollTop + (wide ? 90 : 60);
    const top = (el) => el.offsetTop + (wide ? 0 : sheet.offsetTop - SMALL);
    let i = 0;
    while (i < secs.length - 1 && top(secs[i + 1]) <= line) i++;
    const now = secs[i].dataset.room;
    if (now !== here) {
      here = now;
      drawMap();
    }
    if (busy) return;
    const nextTop = i < secs.length - 1 ? top(secs[i + 1]) : Number.POSITIVE_INFINITY;
    // A short list turns late, so its own room gets the screen first.
    const run = Math.min(170, (nextTop - top(secs[i])) * 0.42);
    const t = Math.min(1, Math.max(0, (run - (nextTop - line)) / run));
    const a = inRoom(now);
    if (t > 0 && !reduced) {
      const k = t * t * (3 - 2 * t);
      // The last stretch of one room and the first of the next meet halfway.
      scene.look(between(a, inRoom(secs[i + 1].dataset.room), k));
    } else scene.look(a);
  }

  // ----------------------------------------------------------------- actions
  let calm = 0;
  async function toggle(id, el) {
    const c = list.find((x) => x.id === id);
    const a = areaOf(c.area);
    const on = !c.done;
    el.setAttribute("aria-checked", String(on));
    clunk();
    navigator.vibrate?.(on ? 14 : 8);
    if (on) {
      c.was = { due: c.due, on: c.on };
      Object.assign(c, { done: "Alex, just now", due: false, on: null, fresh: true });
      started.delete(id);
    } else {
      Object.assign(c, { done: null, due: c.was?.due ?? true, on: c.was?.on ?? null, fresh: false });
    }
    const li = el.closest(".row");
    li.className = `row${c.done ? " done" : c.due ? "" : " later"}`;
    li.querySelector(".meta").innerHTML = meta(c, page !== "Chores");
    // Everything but the breaker, which is still mid-throw.
    const fresh = document.createElement("ul");
    fresh.innerHTML = row(c, page !== "Chores");
    li.children[1].replaceWith(fresh.firstChild.children[1]);
    count();
    const to = level(a.id);
    const ticket = ++calm;
    const quiet = go(1) === 0;
    if (on && !quiet) {
      pulse(li);
      await wait(150);
    }
    greet();
    const head = li.closest(".area")?.querySelector(".head span");
    if (head) head.textContent = tell(counts(a.id).left, a);
    if (page !== "Summary") {
      if (quiet) scene.setLamp(a.room, to);
      else {
        scene.strike(a.room, to);
        if (on) tubes();
      }
      return;
    }
    // Go and see the light come on, then step back.
    if (quiet) {
      scene.setLamp(a.room, to);
      return;
    }
    if (wide) {
      // The whole building is in view here, so only the lights move.
      scene.strike(a.room, to);
      if (on) tubes();
      if (on) leaveIfDone(1300);
      return;
    }
    busy = true;
    hello.classList.add("away");
    const r = roomRect(data, a.room, false);
    const near = scene.fit([r[0] - 4, r[1] + 4, r[2] - 3, r[3] + 3], area(visNow()), false, { ...roomEye(data, a.room, false), d: 22 });
    // Stay above the page's own rock.
    near.z = Math.max(near.z, -32.8 + visNow() / near.ppu - TALL / near.ppu / 2);
    scene.look(near, 560);
    await wait(on ? 330 : 120);
    scene.strike(a.room, to);
    if (on) tubes();
    await wait(on ? 1250 : 700);
    if (ticket !== calm || page !== "Summary") return;
    // The greeting comes back once there is sky behind it again.
    setTimeout(() => ticket === calm && hello.classList.remove("away"), 430);
    await scene.look(over(visNow()), 700);
    busy = false;
    if (on) leaveIfDone(0);
  }
  /** Nothing left today, so the tram moves on to tomorrow. */
  async function leaveIfDone(ms) {
    if (list.some((x) => x.mine && !x.done)) return;
    await wait(ms);
    tramGo(2.4);
    scene.tramTo((week.findIndex((w) => w.today) - 2) * data.bay, 2400);
  }
  const visNow = () => (wide ? TALL : TALL - Math.min(scroller.scrollTop, TALL - SHORT));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function pulse(li) {
    const run = li.closest(".run");
    const p = document.createElement("i");
    p.className = "pulse";
    const y = li.offsetTop + li.offsetHeight / 2 - 40;
    p.style.top = `${y}px`;
    run.append(p);
    p.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${-y - 70}px)`, opacity: 1 }], { duration: 120 + y * 0.55, easing: "cubic-bezier(.5,0,.9,.6)" }).onfinish = () => p.remove();
  }
  async function toDay(i) {
    if (i === day) return;
    const far = Math.abs(i - day);
    day = i;
    const top = scroller.scrollTop;
    sheet.innerHTML = pages.Calendar();
    scroller.scrollTop = top;
    for (const b of bays.children) b.setAttribute("aria-pressed", String(Number(b.dataset.day) === day));
    setBays();
    const ms = go(700 + far * 260);
    if (ms) tramGo(ms / 1000);
    scene.tramTo((i - 3) * data.bay, ms);
    if (!wide) scene.look(tunnel(i), ms);
  }

  root.addEventListener("pointerdown", () => scene.stir());
  root.addEventListener("click", (ev) => {
    const el = ev.target.closest("button,a");
    if (!el) return;
    ev.preventDefault();
    if (el.dataset.page) return void (el.dataset.page !== page && show(el.dataset.page));
    if (el.classList.contains("breaker")) return void toggle(Number(el.closest(".row").dataset.id), el);
    if (el.classList.contains("undo")) {
      const li = el.closest(".row");
      return void toggle(Number(li.dataset.id), li.querySelector(".breaker"));
    }
    if (el.dataset.area) {
      const a = areaOf(el.dataset.area);
      return void show("Chores", { room: a.room, area: a.id });
    }
    if (el.dataset.day !== undefined) return void toDay(Number(el.dataset.day));
    if (el === map) return void show("Summary");
    if (el.classList.contains("go")) {
      const id = Number(el.closest(".row").dataset.id);
      if (started.has(id)) started.delete(id);
      else started.set(id, Date.now());
      const c = list.find((x) => x.id === id);
      el.closest(".row").outerHTML = row(c, page !== "Chores");
      return;
    }
    if (el.classList.contains("take")) {
      const c = list.find((x) => x.grab);
      Object.assign(c, { grab: false, who: "Alex", mine: 7 });
      const top = scroller.scrollTop;
      show("Summary", { ms: 0 });
      scroller.scrollTop = top;
    }
  });
  scroller.addEventListener("scroll", () => {
    if (page === "Chores") return follow();
    if (page === "Summary" && !wide) {
      setVis(visNow());
      hello.style.opacity = Math.max(0, 1 - scroller.scrollTop / 70);
      if (!busy) scene.look(over(visNow()));
    }
  }, { passive: true });
  const clock = setInterval(() => {
    for (const [id, at] of started) {
      const b = sheet.querySelector(`[data-id="${id}"] .go`);
      const s = Math.floor((Date.now() - at) / 1000);
      if (b) b.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }
  }, 500);

  // ------------------------------------------------------------------- begin
  setLights();
  scene.S.tram = go(1) ? -40 : (day - 3) * data.bay;
  await show("Summary", { ms: 0 });
  if (go(1)) scene.tramTo((day - 3) * data.bay, 2600);
  scene.stir();

  return {
    scene,
    show,
    toggle: (id) => toggle(id, sheet.querySelector(`[data-id="${id}"] .breaker`)),
    toDay,
    scroller,
    setRender(s) {
      scene.setRender(s, pixel(s));
      if (page === "Summary") poster();
    },
    destroy: () => clearInterval(clock),
    async setLook(next) {
      lookNow = next;
      const mode = modeOf(next);
      await scene.setLook({ mode, pm: next === "afternoon", ground: hex(GROUND[mode]) }, 0);
      root.dataset.mode = mode;
      greet();
      const h = page === "Summary" && $(".head h2");
      if (h) h.textContent = next === "night" ? "Yours tonight" : "Yours today";
      if (page === "Summary" && posted !== next) await poster();
    },
    async cascade() {
      if (reduced) return;
      if (page !== "Summary") await show("Summary");
      cascadeSound();
      await scene.cascade();
    },
    reset() {
      list = chores();
      started.clear();
      setLights();
      return show(page, { ms: 0 });
    },
  };
}
