// The mock app: Summary, Chores and Family, in a phone or a desktop frame.
// Everything it shows is invented, and nothing is saved.

const person = (id) => PEOPLE.find((p) => p.id === id);
/** Dark or light lettering on a person's own colour, whichever reads better. */
function onColour(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#2b0a16" : "#ffffff";
}
const say = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const ICON = {
  tick: '<svg viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15"/><path d="M10 17.6 15 22.4 24 12.4"/></svg>',
  lamp: '<svg viewBox="0 0 28 28" aria-hidden="true"><path class="glass" d="M14 3.5a7.6 7.6 0 0 0-4.6 13.6c1 .8 1.6 1.9 1.6 3.1h6c0-1.2.6-2.3 1.6-3.1A7.6 7.6 0 0 0 14 3.5Z"/><path d="M11.4 23h5.2M12.6 25.6h2.8"/></svg>',
  spark:
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.500c.8 5.400 3.300 8.200 9 9.500-5.700 1.300-8.200 4.100-9 9.500-.8-5.400-3.300-8.200-9-9.500 5.700-1.300 8.200-4.100 9-9.500Z"/></svg>',
  jet: (colour, lean = 0, name = "") =>
    `<svg class="${name}" viewBox="-54 -46 108 92" aria-hidden="true"><path fill="${colour}" transform="rotate(${lean})" d="${JET_LINE}"/></svg>`,
};

/** The sound of a jet going over, and wheels on tarmac. Off until someone turns it on. */
function makeSound() {
  let ctx = null;
  return {
    on: false,
    pass(seconds) {
      if (!this.on) return;
      ctx ??= new AudioContext();
      const now = ctx.currentTime;
      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, ctx.sampleRate * (seconds + 0.6), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        low = low * 0.96 + (Math.random() * 2 - 1) * 0.04;
        data[i] = low * 6;
      }
      noise.buffer = buffer;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 0.8;
      band.frequency.setValueAtTime(240, now);
      band.frequency.exponentialRampToValueAtTime(900, now + seconds * 0.5);
      band.frequency.exponentialRampToValueAtTime(180, now + seconds);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + seconds * 0.5);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds + 0.3);
      noise.connect(band).connect(gain).connect(ctx.destination);
      noise.start();
      const thud = ctx.createOscillator();
      const tap = ctx.createGain();
      thud.frequency.setValueAtTime(130, now + seconds);
      thud.frequency.exponentialRampToValueAtTime(55, now + seconds + 0.12);
      tap.gain.setValueAtTime(0.0001, now + seconds - 0.01);
      tap.gain.exponentialRampToValueAtTime(0.2, now + seconds);
      tap.gain.exponentialRampToValueAtTime(0.0001, now + seconds + 0.16);
      thud.connect(tap).connect(ctx.destination);
      thud.start(now + seconds - 0.01);
      thud.stop(now + seconds + 0.2);
    },
  };
}

function mountCody(root, { width, height, mode = "light", page = "summary", hour = 7, spin = true }) {
  const chores = CHORES.map((c) => ({ ...c, done: null, air: null }));
  const log = LOG.map((l) => ({ ...l }));
  const world = buildWorld(AREAS, chores);
  const at = (id) => world.airports.get(id).at;
  const code = (id) => world.airports.get(id).code;
  const byId = (id) => chores.find((c) => c.id === id);
  const desk = width >= 1040;
  const sound = makeSound();
  const ui = { page, open: null, who: null, mine: false, ready: false, tab: "chores", tidy: null, minutes: 12 };

  // Sam put the washer on 12 minutes ago, so one plane is in the air on open.
  byId(4).air = "sam";

  root.classList.add("device");
  root.style.width = `${width}px`;
  root.style.height = `${height}px`;
  root.dataset.mode = mode;
  root.innerHTML = `
    <div class="scroller">
      <header class="stage">
        <canvas class="sphere"></canvas>
        <canvas class="overlay" aria-label="A globe of the house. Every country is an area, and every airport is a chore."></canvas>
        <h1></h1>
        <button type="button" class="lamp">${ICON.lamp}</button>
        <div class="caption" hidden></div>
      </header>
      <main class="sheet"></main>
    </div>
    <nav class="bar" aria-label="Main"></nav>`;
  const $ = (q) => root.querySelector(q);
  const stage = $(".stage");
  const sheet = $(".sheet");
  const scroller = desk ? sheet : $(".scroller");

  const globe = makeGlobe({
    canvas: $(".sphere"),
    overlay: $(".overlay"),
    world,
    inks: INKS,
    onTap: tapped,
  });
  globe.mount = desk;

  // ---------------------------------------------------------- the view

  const VIEW = desk
    ? {
        summary: { r: height * 0.3, x: width * 0.222, y: height * 0.54 },
        chores: { r: height * 0.3, x: width * 0.222, y: height * 0.54 },
        family: { r: height * 0.3, x: width * 0.222, y: height * 0.54 },
      }
    : {
        summary: { r: 192, x: 210, y: 262 },
        chores: { r: 190, x: 236, y: 208 },
        family: { r: 172, x: 195, y: 236 },
      };

  function syncGlobe() {
    const s = globe.state;
    const legs = [];
    const last = new Map();
    for (const l of log) {
      const from = last.get(l.by);
      if (from !== undefined) {
        const pair = legs.filter((x) => (x.from === from && x.to === l.id) || (x.from === l.id && x.to === from));
        legs.push({
          from,
          to: l.id,
          a: at(from),
          b: at(l.id),
          by: l.by,
          colour: person(l.by).colour,
          today: l.today,
          around: l.around,
          bow: 0.05 + 0.07 * pair.length,
        });
      }
      last.set(l.by, l.id);
    }
    // Someone who has started a chore is already on the way to it.
    for (const c of chores) {
      const from = last.get(c.air);
      if (from !== undefined && from !== c.id) {
        legs.push({ a: at(from), b: at(c.id), by: c.air, colour: person(c.air).colour, today: true, bow: 0.05 });
      }
    }
    s.routes = legs;
    s.airports = new Map(
      chores.map((c) => [
        c.id,
        { due: c.due && !c.done, done: Boolean(c.done), by: c.done?.by, colour: c.done && person(c.done.by).colour },
      ]),
    );
    const parked = new Map();
    s.planes = PEOPLE.map((p, i) => {
      const flying = chores.find((c) => c.air === p.id);
      const spot = flying?.id ?? last.get(p.id) ?? 1;
      const slot = parked.get(spot) ?? 0;
      parked.set(spot, slot + 1);
      return { by: p.id, colour: p.colour, at: at(spot), air: Boolean(flying), slot, phase: i * 2 };
    });
    s.only = ui.page === "family" ? ui.who : null;
    hold();
    s.focus = ui.page === "family" ? null : (ui.open ?? (ui.page === "summary" ? nextUp()?.id : null));
    globe.wake();
  }

  /** The first chore still to do, which the globe turns to when nothing is open. */
  function nextUp() {
    return chores.find((c) => c.due && c.who === ME && !c.done);
  }

  /** The country under the middle of the globe, named on the caption. */
  function setCaption(country) {
    const el = $(".caption");
    if (ui.page === "family") {
      const p = ui.who && person(ui.who);
      const n = log.filter((l) => !p || l.by === p.id).length;
      el.hidden = false;
      el.style.setProperty("--at", p ? p.colour : "var(--text)");
      el.style.setProperty("--on-at", p ? onColour(p.colour) : "var(--sheet)");
      el.innerHTML = `<strong>${p ? p.name : "This week"}</strong> ${say(n, "chore")} done`;
      return;
    }
    if (!country || ui.page !== "chores") {
      el.hidden = true;
      return;
    }
    const k = country.islands ? "islands" : country.index;
    el.hidden = false;
    el.style.setProperty("--at", `var(--land-${k})`);
    el.style.setProperty("--on-at", `var(--code-${k})`);
    const owner = country.owner ? `${person(country.owner).name}'s` : "anyone's";
    el.innerHTML = `<strong>${country.name}</strong> ${say(country.chores.length, "chore")}, ${owner}`;
  }

  const ink = (c) => {
    const n = world.airports.get(c.id).country;
    const k = n.islands ? "islands" : n.index;
    return `--at:var(--land-${k});--on-at:var(--code-${k})`;
  };
  const areaName = (c) => world.airports.get(c.id).country.name;

  // ---------------------------------------------------------- pieces

  function meta(c, long) {
    if (c.air) return `<span class="on">${c.air === ME ? "You're" : `${person(c.air).name} is`} on it, ${c.air === ME ? "started just now" : `${ui.minutes} minutes in`}</span>`;
    if (c.waits && !byId(4).done) return `Waits for "${c.waits}"`;
    const who = c.who ? (c.who === ME ? "You" : person(c.who).name) : "Nobody yet";
    const parts = long ? [who, c.often] : [areaName(c), c.often];
    if (c.minimum) parts.push("minimum");
    return parts.join(", ");
  }

  function row(c, { long = false } = {}) {
    const open = ui.open === c.id;
    const idle = !c.due && !c.done && !c.air;
    return `<li class="row${open ? " open" : ""}${c.done ? " done" : ""}${idle ? " idle" : ""}" data-key="${c.id}" data-id="${c.id}" style="${ink(c)}">
      <div class="line">
        <span class="tag" aria-hidden="true">${code(c.id)}</span>
        <button type="button" class="what" data-open="${c.id}" aria-expanded="${open}"><b>${c.title}</b><small>${meta(c, long)}</small></button>
        <span class="cost">${c.minutes} min, ${say(c.points, "point")}</span>
        <button type="button" class="ring" data-done="${c.id}" aria-label="Mark &quot;${c.title}&quot; done">${ICON.tick}</button>
      </div>
      ${
        open
          ? `<div class="more"><p>${c.step ? `Start with: ${c.step}. ` : ""}About ${say(c.minutes, "minute")}, worth ${say(c.points, "point")}.</p>
        <div class="btns"><button type="button" class="btn solid" data-start="${c.id}">${c.air === ME ? "Stop" : c.air ? "Join in" : "Start"}</button>${
          c.who === null && c.due ? `<button type="button" class="btn" data-take="${c.id}">I'll take it</button>` : ""
        }<button type="button" class="btn quiet">Details</button></div></div>`
          : ""
      }
    </li>`;
  }

  const landed = (c) => `<li class="row" data-key="${c.id}" style="${ink(c)};padding-block:0">
      <div class="landed"><span class="tag" aria-hidden="true">${code(c.id)}</span><span>${c.title}<em>${c.done.at}</em></span>
      <button type="button" class="btn quiet" data-undo="${c.id}" aria-label="Undo &quot;${c.title}&quot;">Undo</button></div></li>`;

  // ---------------------------------------------------------- pages

  const PAGES = {
    summary() {
      const mine = chores.filter((c) => c.due && c.who === ME);
      const left = mine.filter((c) => !c.done || c.lingering);
      const done = mine.filter((c) => c.done && !c.lingering);
      const min = mine.filter((c) => c.minimum && !c.done).length;
      const minimum =
        min === 0 ? "Minimum done. The rest can wait." : min === 1 ? "One more and the minimum is done." : "The first two are the minimum.";
      const grabs = chores.filter((c) => c.due && c.who === null && !c.done);
      return `
        <section>
          <div class="head"><h2>Yours tonight</h2><span>${done.length} of ${mine.length} done</span></div>
          <p class="sub" role="status">${left.length === 0 ? "Nothing on your list. Enjoy the couch." : minimum}</p>
          <ul class="rows">${left.map((c) => row(c)).join("")}${done.map(landed).join("")}</ul>
        </section>
        ${grabs.length > 0 ? `<section class="block"><h2>Up for grabs</h2><p class="sub">Nobody has this yet.</p><ul class="rows">${grabs.map((c) => row(c)).join("")}</ul></section>` : ""}
        <section class="block">
          <div class="head"><h2>${PLAN.title}</h2><span>in ${PLAN.days} days</span></div>
          <p class="sub">${PLAN.done} of ${PLAN.total} tasks done. "Book the train" is next.</p>
          <ul class="legs">${PLAN.legs.map(([t, d]) => `<li class="${d ? "did" : ""}"><i></i>${t}</li>`).join("")}</ul>
        </section>
        <section class="tidy">
          ${
            ui.tidy === null
              ? `<div><strong>15-minute tidy</strong>Everyone goes up together. When it ends, you're all done for the night.</div><button type="button" class="btn" data-tidy>Start</button>`
              : `<div class="clock" role="timer">${Math.floor(ui.tidy / 60)}:${String(ui.tidy % 60).padStart(2, "0")}</div><button type="button" class="btn" data-tidy>Stop early</button>`
          }
        </section>
        <section class="block">
          <h2>How the house is doing</h2>
          <div class="health">${world.countries
            .filter((n) => !n.islands)
            .map(
              (n) =>
                `<button type="button" data-area="${n.index}" style="--at:var(--land-${n.index});--on-at:var(--code-${n.index});--w:${Math.max(26, n.health * 100)}%"><span>${n.name}</span><em>${n.health > 0.7 ? "Fresh" : n.health > 0.45 ? "Fine for now" : "Could use a visit"}</em></button>`,
            )
            .join("")}</div>
        </section>`;
    },

    chores() {
      const shown = world.countries
        .flatMap((n) => n.chores.map((c) => byId(c.id)))
        .filter((c) => (!ui.mine || c.who === ME) && (!ui.ready || c.due));
      return `
        <div class="tabs" role="tablist" aria-label="Chores, areas or plans">
          ${["Chores", "Areas", "Plans"].map((t) => `<button type="button" role="tab" aria-selected="${t === "Chores"}">${t}</button>`).join("")}
        </div>
        <div class="tools">
          <button type="button" class="btn solid" data-one>Just one</button>
          <button type="button" class="btn">Add</button>
          <button type="button" class="btn">Tell Cody</button>
          <button type="button" class="btn">Filter and sort</button>
        </div>
        <div class="filters">
          <button type="button" data-filter="all" aria-pressed="${!ui.mine && !ui.ready}">All ${chores.length}</button>
          <button type="button" data-filter="ready" aria-pressed="${ui.ready}">Ready now</button>
          <button type="button" data-filter="mine" aria-pressed="${ui.mine}">Mine</button>
        </div>
        <ul class="rows">${shown.map((c) => row(c, { long: true })).join("")}</ul>`;
    },

    family() {
      const minutes = PEOPLE.map((p) => ({ p, m: { alex: 175, sam: 210, juno: 95 }[p.id] }));
      const total = minutes.reduce((s, x) => s + x.m, 0);
      return `
        <ul class="people">${PEOPLE.map((p) => {
          const due = chores.filter((c) => c.who === p.id && c.due && !c.done);
          const left = due.reduce((s, c) => s + c.minutes, 0);
          const flying = chores.find((c) => c.air === p.id);
          const last = [...log].reverse().find((l) => l.by === p.id);
          const where = flying
            ? `Now: ${flying.title.toLowerCase()}`
            : last
              ? `${last.today ? `At ${last.at}` : last.at.split(",")[0]}: ${byId(last.id).title.toLowerCase()}`
              : "Nothing yet this week";
          return `<li><button type="button" class="person" data-who="${p.id}" aria-pressed="${ui.who === p.id}">
            <span class="top">${ICON.jet(p.colour, -24)}<span><strong>${p.name}</strong><small>${where}</small></span><span class="n">${left > 0 ? `<b>${left}</b>min left` : "Done for<br>tonight"}</span></span>
            ${due.length > 0 ? `<span class="codes">${due.map((c) => `<span class="tag" style="${ink(c)}" title="${c.title}">${code(c.id)}</span>`).join("")}</span>` : ""}
          </button></li>`;
        }).join("")}</ul>
        <section class="block">
          <div class="head"><h2>The split</h2><span>minutes a week</span></div>
          <div class="split" role="img" aria-label="${minutes.map((x) => `${x.p.name} ${Math.round((x.m / total) * 100)}%`).join(", ")}">${minutes
            .map((x) => `<span style="--c:${x.p.colour};color:${onColour(x.p.colour)};flex:${x.m}">${x.m}</span>`)
            .join("")}</div>
        </section>
        <section class="block">
          <div class="head"><h2>Who owns what</h2></div>
          <ul class="owners">${world.countries
            .filter((n) => !n.islands)
            .map((n) => `<li style="--at:var(--land-${n.index});--on-at:var(--code-${n.index})"><b>${n.name}</b><span>${person(n.owner).name}</span></li>`)
            .join("")}</ul>
        </section>`;
    },
  };

  const NAV = [
    ["summary", "Summary"],
    ["chores", "Chores"],
    ["calendar", "Calendar"],
    ["family", "Family"],
  ];
  const MORE = desk ? ["Notes", "Perks", "Me"] : [];

  function renderBar() {
    const bar = $(".bar");
    if (!bar.firstChild) {
      bar.innerHTML = `${ICON.jet("currentColor", 0, "taxi")}${NAV.map(([k, t]) => `<button type="button" data-page="${k}">${t}</button>`).join("")}${MORE.map((t) => `<button type="button">${t}</button>`).join("")}<button type="button">More</button><button type="button" class="ask" aria-label="Ask Cody">${ICON.spark}</button>`;
    }
    for (const b of bar.querySelectorAll("[data-page]")) {
      if (b.dataset.page === ui.page) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    const b = bar.querySelector(`[data-page="${ui.page}"]`);
    const jet = bar.querySelector(".taxi");
    const to = b.offsetLeft + b.offsetWidth / 2;
    jet.style.setProperty("--way", to < (Number.parseFloat(jet.dataset.at) || 0) ? -1 : 1);
    jet.style.setProperty("--to", `${to}px`);
    jet.dataset.at = to;
  }

  function hello() {
    if (ui.page === "chores") return "Chores";
    if (ui.page === "family") return "Family";
    const dark = root.dataset.mode === "dark";
    return `Good ${dark ? "evening" : hour < 12 ? "morning" : "afternoon"},<br>${person(ME).name}`;
  }

  /** Draws the page again, and slides any row that moved to its new place. */
  function render({ slide = false } = {}) {
    const before = new Map();
    if (slide) {
      for (const el of sheet.querySelectorAll("[data-key]")) before.set(el.dataset.key, el.getBoundingClientRect().top);
    }
    root.dataset.page = ui.page;
    sheet.innerHTML = PAGES[ui.page]();
    $("h1").innerHTML = hello();
    $(".lamp").setAttribute("aria-label", root.dataset.mode === "dark" ? "Turn the lamp off" : "Turn the lamp on");
    renderBar();
    if (slide && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const zoom = root.getBoundingClientRect().width / width;
      for (const el of sheet.querySelectorAll("[data-key]")) {
        const was = before.get(el.dataset.key);
        const now = el.getBoundingClientRect().top;
        if (was !== undefined && Math.abs(was - now) > 1) {
          el.style.zIndex = was < now ? 2 : 1;
          el.animate([{ transform: `translateY(${(was - now) / zoom}px)` }, { transform: "none" }], {
            duration: 420,
            easing: "cubic-bezier(0.3, 0, 0.1, 1)",
          });
        }
      }
    }
    syncGlobe();
  }

  function goTo(next) {
    if (!PAGES[next]) return;
    ui.page = next;
    ui.who = null;
    scroller.scrollTop = 0;
    if (next === "chores") ui.open = null;
    if (next === "summary") ui.open = null;
    render();
    const v = VIEW[next];
    const from = { r: globe.cam.r, x: globe.cam.x, y: globe.cam.y };
    globe.animate("view", 620, (e) => {
      for (const k of ["r", "x", "y"]) globe.cam[k] = from[k] + (v[k] - from[k]) * e;
    });
    if (next === "chores") {
      reading = null;
      follow();
    } else {
      setCaption(null);
      const spot = next === "summary" ? nextUp()?.id : 3;
      if (spot) globe.turnTo(at(spot), 900);
    }
  }

  // ---------------------------------------------------------- the globe follows the list

  let reading = null;
  function follow() {
    if (ui.page !== "chores") return;
    const line = sheet.getBoundingClientRect().top;
    const top = desk ? line + (90 * root.getBoundingClientRect().width) / width : stage.getBoundingClientRect().bottom;
    const rows = [...sheet.querySelectorAll(".row")];
    const first = rows.find((r) => r.getBoundingClientRect().bottom > top + 24) ?? rows[0];
    if (!first) return;
    const country = world.airports.get(Number(first.dataset.id)).country;
    if (country === reading) return;
    reading = country;
    setCaption(country);
    globe.turnTo(country.centre, 800);
  }
  scroller.addEventListener("scroll", follow, { passive: true });

  function tapped({ airport, country }) {
    if (airport && ui.page !== "family") {
      const c = byId(airport);
      if (ui.page === "summary" && !(c.due && !c.done)) return goToChore(airport);
      ui.open = airport;
      render({ slide: true });
      globe.turnTo(at(airport), 600);
      sheet.querySelector(`[data-id="${airport}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (country) {
      if (ui.page === "chores") showCountry(country);
      else globe.turnTo(country.centre, 700);
    }
  }
  function goToChore(id) {
    goTo("chores");
    ui.open = id;
    render();
    showCountry(world.airports.get(id).country, id);
  }
  function showCountry(country, id = country.chores[0]?.id) {
    const el = sheet.querySelector(`[data-id="${id}"]`);
    if (!el) return;
    const zoom = root.getBoundingClientRect().width / width;
    const bar = desk ? sheet.getBoundingClientRect().top + 78 * zoom : stage.getBoundingClientRect().top + stage.offsetHeight * zoom;
    const stuck = desk ? 0 : Math.max(0, stage.getBoundingClientRect().top - root.getBoundingClientRect().top) + 84 * zoom;
    const gone = Math.min(stuck, 84 * zoom);
    scroller.scrollBy({ top: (el.getBoundingClientRect().top - bar + (scroller.scrollTop > 84 ? 0 : gone)) / zoom, behavior: "smooth" });
  }

  // ---------------------------------------------------------- doing a chore

  let sky = Promise.resolve();
  let waiting = 0;
  const now = () => {
    const d = new Date();
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  function done(id) {
    const c = byId(id);
    if (c.done) return;
    const before = [...log].reverse().find((l) => l.by === ME);
    const lastOfMinimum = c.minimum && chores.filter((x) => x.minimum && x.who === ME && !x.done).length === 1;
    const holding = c.air === ME;
    c.air = null;
    c.done = { by: ME, at: now() };
    c.lingering = true;

    // The row answers at once. The flight is free to take its time.
    const el = sheet.querySelector(`.row[data-id="${id}"]`);
    el?.classList.add("done");
    setTimeout(
      () => {
        c.lingering = false;
        if (ui.open === id) ui.open = null;
        render({ slide: true });
      },
      lastOfMinimum ? 700 : 520,
    );

    waiting++;
    sky = sky.then(async () => {
      const s = globe.state;
      s.airports.set(id, { due: true });
      s.focus = id;
      const flight = { from: holding && !lastOfMinimum ? travel(at(id), 2, 0.2) : at(before?.id ?? 1), to: at(id), by: ME, colour: person(ME).colour, bow: 0.05, hurry: waiting > 1 ? 2.2 : 1, around: lastOfMinimum };
      sound.pass(lastOfMinimum ? 3 : 1.3 / flight.hurry);
      await globe.fly(flight);
      log.push({ by: ME, id, at: now(), today: true, around: lastOfMinimum });
      waiting--;
      syncGlobe();
      if (waiting === 0 && ui.page === "summary") {
        setTimeout(() => {
          const target = ui.open ?? nextUp()?.id;
          if (waiting === 0 && target) globe.turnTo(at(target), 900);
        }, 900);
      }
    });
  }

  // Planes over a chore keep moving, so frames are drawn only while there is one.
  let holding = null;
  function hold() {
    const flying = chores.some((c) => c.air);
    if (flying && !holding) {
      holding = setInterval(() => {
        if (!document.hidden && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) globe.pass(50);
      }, 50);
    } else if (!flying && holding) {
      clearInterval(holding);
      holding = null;
    }
  }

  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !root.contains(b)) return;
    const d = b.dataset;
    if (b.classList.contains("lamp")) return api.lamp(root.dataset.mode !== "dark");
    if (d.done) return done(Number(d.done));
    if (d.open) {
      const id = Number(d.open);
      ui.open = ui.open === id ? null : id;
      render({ slide: true });
      if (ui.open) globe.turnTo(at(id), 700);
      return;
    }
    if (d.start) {
      const c = byId(Number(d.start));
      const from = [...log].reverse().find((l) => l.by === ME);
      for (const other of chores) if (other.air === ME && other !== c) other.air = null;
      c.air = c.air === ME ? null : ME;
      hold();
      render();
      if (c.air === ME && from) {
        sound.pass(1.3);
        globe.fly({ from: at(from.id), to: at(c.id), by: ME, colour: person(ME).colour, bow: 0.05 });
      }
      return;
    }
    if (d.take) {
      byId(Number(d.take)).who = ME;
      return render({ slide: true });
    }
    if (d.undo) {
      const c = byId(Number(d.undo));
      c.done = null;
      const i = log.findLastIndex((l) => l.id === c.id && l.today);
      if (i >= 0) log.splice(i, 1);
      ui.open = c.id;
      return render({ slide: true });
    }
    if (d.page) return goTo(d.page);
    if (d.area) {
      goTo("chores");
      return showCountry(world.countries[Number(d.area)]);
    }
    if (d.filter) {
      ui.mine = d.filter === "mine";
      ui.ready = d.filter === "ready";
      reading = null;
      render();
      return follow();
    }
    if (d.who) {
      ui.who = ui.who === d.who ? null : d.who;
      render();
      setCaption(null);
      const last = [...log].reverse().find((l) => l.by === d.who);
      if (ui.who && last) globe.turnTo(at(chores.find((c) => c.air === d.who)?.id ?? last.id), 1000);
      return;
    }
    if ("tidy" in d) {
      ui.tidy = ui.tidy === null ? 15 * 60 : null;
      return render();
    }
    if ("one" in d) {
      goTo("summary");
    }
  });

  const tidying = setInterval(() => {
    if (ui.tidy === null || ui.tidy <= 0) return;
    ui.tidy--;
    const el = $(".clock");
    if (el) el.textContent = `${Math.floor(ui.tidy / 60)}:${String(ui.tidy % 60).padStart(2, "0")}`;
  }, 1000);

  const api = {
    root,
    globe,
    goTo,
    done,
    ui,
    sound,
    next: nextUp,
    /** Ends this copy, so "Start over" can make a new one. */
    stop() {
      clearInterval(tidying);
      clearInterval(holding);
      globe.stop();
    },
    lamp(on, ms) {
      root.dataset.mode = on ? "dark" : "light";
      globe.lamp(on, ms);
      $("h1").innerHTML = hello();
      $(".lamp").setAttribute("aria-label", on ? "Turn the lamp off" : "Turn the lamp on");
    },
  };

  globe.resize(desk ? Math.round(width * 0.46) : width, desk ? height : 440);
  Object.assign(globe.cam, VIEW[page]);
  render();
  const start = at(page === "family" ? 3 : 1);
  const [lon, lat] = lonLat(start);
  globe.cam.lon = lon;
  globe.cam.lat = Math.max(-0.7, Math.min(0.7, lat));
  globe.lamp(mode === "dark", 0);
  if (spin) {
    // The one thing that moves on its own: the globe comes to rest on your next chore.
    globe.cam.lon = lon - 2.4;
    globe.turnTo(start, 1700, { ease: "out" });
  }
  if (page === "chores") follow();
  if (page === "family") setCaption(null);
  return api;
}
