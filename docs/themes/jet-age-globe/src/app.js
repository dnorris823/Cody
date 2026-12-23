// The mock app: Summary, Chores and Family, in a phone or a desktop frame.
// Everything it shows is invented, and nothing is saved.

const person = (id) => PEOPLE.find((p) => p.id === id);
const say = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const calmly = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Dark or light lettering on a person's own colour, whichever reads better. */
function onColour(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#011f35" : "#ffffff";
}

const ICON = {
  lens: '<svg viewBox="0 0 38 38" aria-hidden="true"><circle class="bezel" cx="19" cy="19" r="17.500"/><circle class="glass" cx="19" cy="19" r="13"/><path class="shine" d="M10.500 16a9.500 9.500 0 0 1 6-6"/><path class="tick" d="M13.200 19.600 17.300 23.500 25 15.400"/></svg>',
  belt: '<svg viewBox="0 0 38 30" aria-hidden="true"><path d="M2 11h9M2 19h9M27 11h9M27 19h9"/><rect x="11" y="6" width="16" height="18" rx="2.500"/><path d="M16 11h6v8h-6z"/></svg>',
  toggle:
    '<svg viewBox="0 0 38 38" aria-hidden="true"><circle class="plate" cx="19" cy="19" r="17"/><circle class="nut" cx="19" cy="19" r="8"/><path class="bat" d="M16.500 19 14.800 5.500a4.200 4.200 0 0 1 8.400 0L21.500 19Z"/></svg>',
  spark:
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.500c.8 5.400 3.300 8.200 9 9.500-5.700 1.300-8.200 4.100-9 9.500-.8-5.400-3.300-8.200-9-9.500 5.700-1.300 8.200-4.100 9-9.500Z"/></svg>',
  jet: (colour) =>
    `<svg class="plane" viewBox="-54 -46 108 92" aria-hidden="true"><path fill="${colour}" transform="rotate(-24)" d="${JET_LINE}"/></svg>`,
};

// ------------------------------------------------------------- the dials

const spoke = (deg, r) => {
  const a = (deg - 90) * RAD;
  return `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
};
const arc = (from, to, r) => `M${spoke(from, r)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${spoke(to, r)}`;

/** A round cockpit gauge. The needle runs from 240 degrees, "due", to 120, "fresh". */
function dial(value) {
  let marks = "";
  for (let i = 0; i <= 20; i++) {
    const d = -120 + i * 12;
    marks += `<path class="${i % 5 === 0 ? "mark" : "fine"}" d="M${spoke(d, 36)}L${spoke(d, i % 5 === 0 ? 28 : 32)}"/>`;
  }
  return `<svg class="dial" viewBox="0 0 100 100" aria-hidden="true"><circle class="rim" cx="50" cy="50" r="49"/><circle class="plate" cx="50" cy="50" r="44"/><path class="arc low" d="${arc(-120, -30, 39.5)}"/><path class="arc mid" d="${arc(-27, 45, 39.5)}"/><path class="arc high" d="${arc(48, 120, 39.5)}"/>${marks}<path class="needle" style="--turn:${-120 + value * 240}deg" d="M48.300 56 49.200 17h1.600L51.700 56Z"/><circle class="hub" cx="50" cy="50" r="8"/></svg>`;
}

/** The tidy's elapsed-time clock. The green sector is the time still to go. */
function timerDial(left) {
  let marks = "";
  for (let m = 0; m < 15; m++) {
    marks += `<path class="${m % 5 === 0 ? "mark" : "fine"}" d="M${spoke(m * 24, 42)}L${spoke(m * 24, m % 5 === 0 ? 35 : 38)}"/>`;
  }
  const turn = left * 359.9;
  return `<svg class="dial" style="max-width:118px" viewBox="0 0 100 100" aria-hidden="true"><circle class="rim" cx="50" cy="50" r="49"/><circle class="plate" cx="50" cy="50" r="44"/>${left > 0 ? `<path class="sweep" d="M50 50L${spoke(0, 33)}${arc(0, turn, 33).replace(/^M[^A]*/, "")}Z"/>` : ""}${marks}<path class="needle" style="--turn:${turn}deg" d="M48.300 54 49.200 13h1.600L51.700 54Z"/><circle class="hub" style="--at:#c3d3dc" cx="50" cy="50" r="5"/></svg>`;
}

// ------------------------------------------------------------- split flaps

const flap = (slot, inside, more = "") =>
  `<span class="flap" data-slot="${slot}"${more}><span class="face">${inside}</span></span>`;

/** Turns one card over, from what it showed to what it shows now. */
function turnCard(el, from, to, ms) {
  const half = (part, card) => {
    const h = document.createElement("span");
    h.className = `half ${part}`;
    h.style.cssText = card.style;
    if (card.colour) h.style.color = card.colour;
    h.innerHTML = `<span class="face">${card.html}</span>`;
    el.append(h);
    return h;
  };
  const parts = [half("up", to), half("down", from)];
  const falling = half("up", from);
  const landing = half("down", to);
  parts.push(falling, landing);
  falling.animate([{ transform: "rotateX(0)" }, { transform: "rotateX(-90deg)" }], { duration: ms / 2, easing: "ease-in", fill: "both" });
  return landing
    .animate([{ transform: "rotateX(90deg)" }, { transform: "rotateX(0)" }], { duration: ms / 2, delay: ms / 2, easing: "ease-out", fill: "both" })
    .finished.catch(() => {})
    .then(() => {
      for (const p of parts) p.remove();
    });
}

const LETTERS = "ABCDEFGHIKLMNOPRSTUVWXYZ";

/** A card looks up its own tile colour, so an old card keeps the colour it had. */
function cardOf(el) {
  const css = getComputedStyle(el);
  return {
    html: el.querySelector(".face").innerHTML,
    style: `--top:${css.getPropertyValue("--top")};--low:${css.getPropertyValue("--low")}`,
    colour: css.color,
  };
}

/** Riffles every card that changed. Code cells pass through a few letters on the way. */
function riffle(root, before) {
  let slowest = 0;
  for (const el of root.querySelectorAll(".flap[data-slot]")) {
    const old = before.get(el.dataset.slot) ?? { html: "", style: "", colour: "" };
    const now = cardOf(el);
    if (old.html === now.html && old.colour === now.colour) continue;
    const [, row, cell] = el.dataset.slot.match(/(\d+)(?:-(\d))?$/) ?? [0, 0, 0];
    const wait = Number(row) * 45 + Number(cell ?? 0) * 35;
    const steps = el.parentElement.classList.contains("cells") && !el.closest(".clock") ? 3 + ((Number(row) + Number(cell)) % 3) : 0;
    slowest = Math.max(slowest, wait + (steps + 1) * 85);
    const cards = [old];
    for (let i = 0; i < steps; i++) cards.push({ ...now, html: LETTERS[Math.floor(Math.random() * LETTERS.length)] });
    cards.push(now);
    // Until its turn comes, the old card stays up.
    const cover = document.createElement("span");
    cover.className = "half";
    cover.style.cssText = old.style;
    cover.style.color = old.colour;
    cover.innerHTML = `<span class="face">${old.html}</span>`;
    el.append(cover);
    setTimeout(async () => {
      for (let i = 1; i < cards.length; i++) {
        const turning = turnCard(el, cards[i - 1], cards[i], i === cards.length - 1 ? 150 : 85);
        cover.remove();
        await turning;
      }
    }, wait);
  }
  return slowest;
}

// ------------------------------------------------------------- sound

/** A jet going over, the board's clatter and the cabin chime. Off until someone turns it on. */
function makeSound() {
  let ctx = null;
  let struck = 0;
  const noise = (seconds, shape) => {
    const source = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = shape(i / ctx.sampleRate, i);
    source.buffer = buffer;
    return source;
  };
  const ready = (sound) => {
    if (!sound.on) return false;
    ctx ??= new AudioContext();
    return true;
  };
  return {
    on: false,
    /** One letter from the type ball. */
    tick() {
      if (!ready(this) || ctx.currentTime - struck < 0.035) return;
      struck = ctx.currentTime;
      const key = noise(0.02, (t) => (Math.random() * 2 - 1) * (1 - t / 0.02) ** 2 * 0.16);
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 1500 + Math.random() * 900;
      key.connect(band).connect(ctx.destination);
      key.start();
    },
    rip() {
      if (!ready(this)) return;
      const paper = noise(0.32, (t) => (Math.random() * 2 - 1) * Math.sin((Math.PI * t) / 0.32) * 0.2);
      const high = ctx.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = 2200;
      paper.connect(high).connect(ctx.destination);
      paper.start();
    },
    pass(seconds) {
      if (!ready(this)) return;
      const now = ctx.currentTime;
      let low = 0;
      const wind = noise(seconds + 0.6, () => {
        low = low * 0.96 + (Math.random() * 2 - 1) * 0.04;
        return low * 6;
      });
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 0.8;
      band.frequency.setValueAtTime(240, now);
      band.frequency.exponentialRampToValueAtTime(900, now + seconds * 0.5);
      band.frequency.exponentialRampToValueAtTime(180, now + seconds);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.15, now + seconds * 0.5);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds + 0.3);
      wind.connect(band).connect(gain).connect(ctx.destination);
      wind.start();
    },
    clatter(ms) {
      if (!ready(this) || ms === 0) return;
      const flaps = noise(ms / 1000, (t) => {
        const beat = (t * 62) % 1;
        return beat < 0.16 ? (Math.random() * 2 - 1) * (1 - beat / 0.16) * 0.22 : 0;
      });
      const high = ctx.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = 1400;
      flaps.connect(high).connect(ctx.destination);
      flaps.start();
    },
    ding() {
      if (!ready(this)) return;
      const now = ctx.currentTime;
      for (const [freq, level] of [
        [587, 0.16],
        [1174, 0.05],
        [1763, 0.02],
      ]) {
        const tone = ctx.createOscillator();
        const gain = ctx.createGain();
        tone.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(level, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
        tone.connect(gain).connect(ctx.destination);
        tone.start(now);
        tone.stop(now + 1.6);
      }
    },
  };
}

// ------------------------------------------------------------- the app

function mountCody(root, { width, height, mode = "light", page = "summary", spin = true, time = null }) {
  const chores = CHORES.map((c) => ({ ...c, done: null, air: null }));
  const log = LOG.map((l) => ({ ...l }));
  const areas = AREAS.map((a) => ({ ...a }));
  const world = buildWorld(areas, chores);
  const at = (id) => world.airports.get(id).at;
  const code = (id) => world.airports.get(id).code;
  const byId = (id) => chores.find((c) => c.id === id);
  const desk = width >= 1040;
  const sound = makeSound();
  const ui = { page, open: null, who: null, filter: "all", tidy: null, minutes: 12 };

  // Sam put the washer on 12 minutes ago, so one plane is in the air on open.
  byId(4).air = "sam";

  root.classList.add("device");
  root.style.width = `${width}px`;
  root.style.height = `${height}px`;
  root.style.setProperty("--stage", desk ? "100%" : "330px");
  root.dataset.mode = mode;
  root.innerHTML = `
    <div class="scroller">
      <header class="stage">
        <canvas class="sphere"></canvas>
        <canvas class="overlay" aria-label="A globe of the house. Every country is an area, and every airport is a chore."></canvas>
        <h1></h1>
        <div class="caption" hidden></div>
      </header>
      <div class="console">
        ${desk ? '<div class="dials"></div>' : ""}
        <div class="sign minimum" role="status"></div>
        ${desk ? '<div class="sign air"></div>' : ""}
        <div class="clock" role="img"></div>
        <button type="button" class="toggle">${ICON.toggle}<span>Lamp</span></button>
      </div>
      <main class="sheet"></main>
    </div>
    <nav class="bar" aria-label="Main"></nav>`;
  const $ = (q) => root.querySelector(q);
  const stage = $(".stage");
  const sheet = $(".sheet");
  const scroller = desk ? sheet : $(".scroller");

  const globe = makeGlobe({ canvas: $(".sphere"), overlay: $(".overlay"), world, inks: INKS, onTap: tapped });
  globe.mount = desk;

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

  const key = (n) => (n.islands ? "islands" : n.index);
  const countryOf = (c) => world.airports.get(c.id).country;
  const tint = (c) => `--at:var(--land-${key(countryOf(c))})`;

  /** The country under the middle of the globe, named on a label. */
  function setCaption(country) {
    const el = $(".caption");
    const show = (back, ink, name, rest) => {
      el.hidden = false;
      el.style.setProperty("--at", back);
      el.style.setProperty("--on-at", ink);
      el.innerHTML = `<strong>${name}</strong> ${rest}`;
    };
    if (ui.page === "family") {
      const p = ui.who && person(ui.who);
      const n = log.filter((l) => !p || l.by === p.id).length;
      return show("#01426a", "#ffffff", p ? `${ICON.jet(p.colour)}${p.name}` : "This week", `${say(n, "chore")} done`);
    }
    if (!country || ui.page !== "chores") {
      el.hidden = true;
      return;
    }
    const owner = country.owner ? `${person(country.owner).name}'s` : "anyone's";
    show(`var(--land-${key(country)})`, "var(--ink-on-land)", country.name, `${say(country.chores.length, "chore")}, ${owner}`);
  }

  // ---------------------------------------------------------- the console

  const minimumLeft = () => chores.filter((c) => c.minimum && c.who === ME && !c.done).length;
  const clock = () => {
    const d = time ?? new Date();
    return [String(d.getHours() % 12 || 12), String(d.getMinutes()).padStart(2, "0")];
  };
  const clockText = () => clock().join(":");

  function renderConsole() {
    const left = minimumLeft();
    const sign = $(".sign.minimum");
    sign.classList.toggle("lit", left > 0);
    sign.innerHTML = `${ICON.belt}<span><b>${left > 0 ? `${left} to go` : "All done"}</b><small>${left > 0 ? "for the minimum" : "Free to move about"}</small></span>`;
    const up = chores.filter((c) => c.air);
    if (desk) {
      const first = up[0];
      $(".sign.air").innerHTML = first
        ? `${ICON.jet(person(first.air).colour)}<span><b>${up.length > 1 ? `${up.length} in the air` : `${person(first.air).name} is up`}</b><small>${up.length > 1 ? up.map((c) => person(c.air).name).join(" and ") : first.title}</small></span>`
        : `${ICON.jet("#41535f")}<span><b style="color:#dfe8ec">All parked</b><small>Nobody is on a chore</small></span>`;
    }
    const [h, m] = clock();
    const face = $(".clock");
    face.setAttribute("aria-label", `The time is ${h}:${m}`);
    const old = new Map([...face.querySelectorAll(".flap")].map((f) => [f.dataset.slot, cardOf(f)]));
    face.innerHTML = `<span class="cells" style="display:contents;">${flap("clock-0", h, ' style="--top:var(--flap);--low:var(--flap-low);color:var(--letters)"')}${flap("clock-1", m, ' style="--top:var(--flap);--low:var(--flap-low);color:var(--letters)"')}</span>`;
    for (const f of face.querySelectorAll(".flap")) f.style.font = "400 33px/43px var(--code)";
    if (old.size > 0 && !calmly()) riffle(face, old);
    $(".toggle").setAttribute("aria-label", root.dataset.mode === "dark" ? "Turn the lamp off" : "Turn the lamp on");
    if (desk) $(".dials").innerHTML = dials();
  }

  const health = (n) => (n.health > 0.7 ? "Fresh" : n.health > 0.4 ? "Fine for now" : "Needs a visit");
  const dials = () =>
    world.countries
      .filter((n) => !n.islands)
      .map(
        (n) =>
          `<button type="button" data-area="${n.index}" style="--at:var(--land-${n.index})">${dial(n.health)}<span><b>${n.name}</b><small>${health(n)}</small></span></button>`,
      )
      .join("");

  // ---------------------------------------------------------- the board

  function meta(c, long) {
    if (c.done) return `Done at ${c.done.at}`;
    if (c.air) return `<span class="on">${c.air === ME ? "You're on it now" : `${person(c.air).name} is on it, ${ui.minutes} min`}</span>`;
    if (c.waits && !byId(4).done) return `Waits for ${c.waits.toLowerCase()}`;
    const who = c.who ? (c.who === ME ? "You" : person(c.who).name) : "Nobody yet";
    const parts = long ? [who, c.often] : [countryOf(c).name, c.often];
    if (c.minimum) parts.push("minimum");
    return parts.join(", ");
  }

  /**
   * What a card says. A long title is set smaller, and a longer one runs on to
   * the lower half, so no title is ever cut off.
   */
  const room = desk ? width * 0.54 - 340 : width - 184;
  function card(c, long) {
    const size = room / (c.title.length * 0.425);
    if (size >= 16) {
      return `<b style="font-size:${Math.min(21, size).toFixed(1)}px">${c.title}</b><small>${meta(c, long)}</small>`;
    }
    const words = c.title.split(" ");
    let first = words.shift();
    while (words.length > 0 && `${first} ${words[0]}`.length * 7.2 < room) first += ` ${words.shift()}`;
    return `<b style="font-size:18px">${first}</b><small><b class="rest">${words.join(" ")}</b> ${c.done || c.air ? meta(c, long) : c.often}</small>`;
  }

  function row(c, i, board, long = false) {
    const open = ui.open === c.id;
    const idle = !c.due && !c.done && !c.air;
    const spell = [...code(c.id)].map((ch, k) => flap(`${board}${i}-${k}`, ch)).join("");
    return `<li class="row${open ? " open" : ""}${c.done ? " done" : ""}${idle ? " idle" : ""}" data-id="${c.id}" style="${tint(c)}">
      <div class="line">
        <span class="cells" aria-hidden="true">${spell}</span>
        <button type="button" class="what" data-open="${c.id}" aria-expanded="${open}">${flap(`${board}${i}`, card(c, long))}</button>
        <span class="cost">${c.minutes} min<br>${say(c.points, "point")}</span>
        <button type="button" class="lens" data-${c.done ? "undo" : "done"}="${c.id}" aria-label="${c.done ? "Undo" : "Mark"} &quot;${c.title}&quot;${c.done ? "" : " done"}">${ICON.lens}</button>
      </div>
      ${
        open
          ? `<div class="more"><p>${c.done ? "Pressed by mistake? Undo puts it back on the list." : `${c.step ? `Start with: ${c.step}. ` : ""}About ${say(c.minutes, "minute")}, worth ${say(c.points, "point")}.`}</p>
        <div class="btns">${
          c.done
            ? `<button type="button" class="key go" data-undo="${c.id}">Undo</button>`
            : `<button type="button" class="key go" data-start="${c.id}">${c.air === ME ? "Stop" : c.air ? "Join in" : "Start"}</button>${c.who === null && c.due ? `<button type="button" class="key" data-take="${c.id}">I'll take it</button>` : ""}`
        }<button type="button" class="key">Details</button></div></div>`
          : ""
      }
    </li>`;
  }

  const PAGES = {
    summary() {
      const mine = chores.filter((c) => c.due && c.who === ME);
      const left = mine.filter((c) => !c.done);
      const done = mine.filter((c) => c.done);
      const min = minimumLeft();
      const line =
        left.length === 0
          ? "Nothing on your list. Enjoy the couch."
          : min === 0
            ? "Minimum done. You're free to move about the house."
            : null;
      const grabs = chores.filter((c) => c.due && c.who === null);
      return `
        <section class="board">
          <div class="head"><h2>Yours tonight</h2><span>${done.length} of ${mine.length} done</span></div>
          ${line ? `<p class="sub" role="status">${line}</p>` : ""}
          <ul>${[...left, ...done].map((c, i) => row(c, i, "mine")).join("")}</ul>
        </section>
        ${grabs.length > 0 ? `<section class="block"><h2>Up for grabs</h2><p class="sub">Nobody has this yet.</p><div class="board"><ul>${grabs.map((c, i) => row(c, i, "grab")).join("")}</ul></div></section>` : ""}
        <section class="block">
          <div class="head"><h2>${PLAN.title}</h2><span>in ${PLAN.days} days</span></div>
          <p class="sub">${PLAN.done} of ${PLAN.total} tasks done. "Book the train" is next.</p>
          <ul class="legs">${PLAN.legs.map(([t, d]) => `<li class="${d ? "did" : ""}"><i></i>${t}</li>`).join("")}</ul>
        </section>
        <section class="tidy">
          <div class="time">${timerDial(ui.tidy === null ? 1 : ui.tidy / 900)}</div>
          <div><h2>15-minute tidy</h2>${
            ui.tidy === null
              ? `<p>Everyone goes up together. When it lands, you're all done for the night.</p><button type="button" class="key go" data-tidy>Start the clock</button>`
              : `<div class="left" role="timer">${mmss()}</div><button type="button" class="key" data-tidy>Stop early</button>`
          }</div>
        </section>
        <section class="block dials-block"><h2>How the house is doing</h2><div class="dials">${dials()}</div></section>`;
    },

    chores() {
      const shown = world.countries
        .flatMap((n) => n.chores.map((c) => byId(c.id)))
        .filter((c) => ui.filter === "all" || (ui.filter === "mine" ? c.who === ME : c.due && !c.done));
      const set = (name, list, chosen, attr) =>
        `<div class="set" role="${attr === "tab" ? "tablist" : "group"}" aria-label="${name}">${list.map(([k, t]) => `<button type="button" class="key" ${attr === "tab" ? `role="tab" aria-selected="${k === chosen}"` : `data-filter="${k}" aria-pressed="${k === chosen}"`}>${t}</button>`).join("")}</div>`;
      return `
        ${set("Chores, areas or plans", [["chores", "Chores"], ["areas", "Areas"], ["plans", "Plans"]], "chores", "tab")}
        <div class="tools">
          <button type="button" class="key" data-one>Just one</button>
          <button type="button" class="key">Add</button>
          <button type="button" class="key" data-cody>Tell Cody</button>
          <button type="button" class="key">Filter and sort</button>
        </div>
        <section class="board">
          ${`<div style="margin-bottom:9px">${set("Show", [["all", `All ${chores.length}`], ["ready", "Ready now"], ["mine", "Mine"]], ui.filter, "filter")}</div>`}
          <ul>${shown.map((c, i) => row(c, i, "all", true)).join("")}</ul>
        </section>`;
    },

    family() {
      const minutes = PEOPLE.map((p) => ({ p, m: { alex: 175, sam: 210, juno: 95 }[p.id] }));
      const total = minutes.reduce((s, x) => s + x.m, 0);
      return `
        <ul>${PEOPLE.map((p, i) => {
          const due = chores.filter((c) => c.who === p.id && c.due && !c.done);
          const left = String(due.reduce((s, c) => s + c.minutes, 0)).padStart(2, "0");
          const flying = chores.find((c) => c.air === p.id);
          const last = [...log].reverse().find((l) => l.by === p.id);
          const where = flying
            ? `Now: ${flying.title.toLowerCase()}`
            : last
              ? `${last.today ? `At ${last.at}` : last.at.split(",")[0]}: ${byId(last.id).title.toLowerCase()}`
              : "Nothing yet this week";
          return `<li><button type="button" class="person" data-who="${p.id}" aria-pressed="${ui.who === p.id}">
            <span class="top">${ICON.jet(p.colour)}<span><strong>${p.name}</strong><small>${where}</small></span><span class="n"><span class="cells">${[...left].map((d, k) => flap(`left${i}-${k}`, d)).join("")}</span>min left</span></span>
            ${due.length > 0 ? `<span class="codes">${due.map((c) => `<span class="tagged" style="${tint(c)}" title="${c.title}">${code(c.id)}</span>`).join("")}</span>` : ""}
          </button></li>`;
        }).join("")}</ul>
        <section class="block">
          <div class="head"><h2>The split</h2><span>minutes a week</span></div>
          <div class="split" role="img" aria-label="${minutes.map((x) => `${x.p.name} ${Math.round((x.m / total) * 100)}%`).join(", ")}">${minutes
            .map((x) => `<span style="--c:${x.p.colour};color:${onColour(x.p.colour)};flex:${x.m}">${x.m}</span>`)
            .join("")}</div>
        </section>
        <section class="block">
          <h2>Who owns what</h2>
          <ul class="owners">${world.countries
            .filter((n) => !n.islands)
            .map((n) => `<li style="--at:var(--land-${n.index})"><b>${n.name}</b><span>${person(n.owner).name}</span></li>`)
            .join("")}</ul>
        </section>`;
    },
  };

  const mmss = () => `${Math.floor(ui.tidy / 60)}:${String(ui.tidy % 60).padStart(2, "0")}`;

  function renderBar() {
    const bar = $(".bar");
    if (!bar.firstChild) {
      const pages = [["summary", "Summary"], ["chores", "Chores"], ["calendar", "Calendar"], ["family", "Family"]];
      const more = desk ? ["Notes", "Perks", "Me", "More"] : ["More"];
      bar.innerHTML = `${pages.map(([k, t]) => `<button type="button" data-page="${k}">${t}</button>`).join("")}${more.map((t) => `<button type="button">${t}</button>`).join("")}<button type="button" class="ask" data-cody aria-label="Ask Cody">${ICON.spark}</button>`;
    }
    for (const b of bar.querySelectorAll("[data-page]")) {
      if (b.dataset.page === ui.page) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
  }

  function greeting() {
    const h = (time ?? new Date()).getHours();
    return `Good ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}`;
  }
  function hello() {
    if (ui.page === "chores") return "Chores";
    if (ui.page === "family") return "Family";
    return `${greeting()}, ${person(ME).name}`;
  }

  /** Draws the page again. With `flip`, every card that changed turns over. */
  function render({ flip = false } = {}) {
    const old = new Map();
    if (flip) for (const f of sheet.querySelectorAll(".flap[data-slot]")) old.set(f.dataset.slot, cardOf(f));
    root.dataset.page = ui.page;
    const kept = scroller.scrollTop;
    sheet.innerHTML = PAGES[ui.page]();
    scroller.scrollTop = kept;
    $("h1").innerHTML = hello();
    renderBar();
    renderConsole();
    if (flip && !calmly()) sound.clatter(riffle(sheet, old));
    syncGlobe();
  }

  // ---------------------------------------------------------- moving about

  let view = {};
  function measure() {
    const h = desk ? stage.clientHeight : 330;
    const w = desk ? stage.clientWidth : width;
    if (desk) {
      const r = Math.min(h * 0.345, w * 0.4);
      const spot = { r, x: w * 0.485, y: h - r * 1.375 };
      view = { summary: spot, chores: spot, family: spot };
    } else {
      // The canvas is as tall as the tallest window and sits on its sill.
      view = {
        summary: { r: 158, x: width * 0.52, y: 42 + 214 },
        chores: { r: 146, x: width * 0.6, y: 74 + 186 },
        family: { r: 148, x: width * 0.5, y: 202 },
      };
    }
    globe.resize(w, h);
  }

  function goTo(next) {
    if (!PAGES[next]) return;
    // A phone has no room for both, so a page key puts the machine away.
    if (!desk) printer.toggle(false);
    ui.page = next;
    ui.who = null;
    ui.open = null;
    scroller.scrollTop = 0;
    render({ flip: true });
    sight(620);
    if (next === "chores") {
      reading = null;
      follow();
    } else {
      setCaption(null);
      const spot = next === "summary" ? nextUp()?.id : 3;
      if (spot) globe.turnTo(at(spot), 900);
    }
  }

  const zoomed = () => root.getBoundingClientRect().width / width;

  /** On Chores, the globe turns to the country of the row under the window. */
  let reading = null;
  function follow() {
    if (ui.page !== "chores") return;
    const top = desk ? sheet.getBoundingClientRect().top + 80 * zoomed() : stage.getBoundingClientRect().bottom;
    const rows = [...sheet.querySelectorAll(".row")];
    const first = rows.find((r) => r.getBoundingClientRect().bottom > top + 20) ?? rows[0];
    if (!first) return;
    const country = countryOf({ id: Number(first.dataset.id) });
    if (country === reading) return;
    reading = country;
    setCaption(country);
    globe.turnTo(country.centre, 800);
  }
  scroller.addEventListener("scroll", follow, { passive: true });

  function showCountry(country, id = country.chores[0]?.id) {
    const el = sheet.querySelector(`[data-id="${id}"]`);
    if (!el) return;
    const zoom = zoomed();
    const rootTop = root.getBoundingClientRect().top;
    // Once the window has shrunk, its sill sits here.
    const sill = desk ? 78 : stage.offsetHeight - 76;
    scroller.scrollBy({ top: (el.getBoundingClientRect().top - rootTop) / zoom - sill - 4, behavior: "smooth" });
  }

  function tapped({ airport, country }) {
    if (airport && ui.page !== "family") {
      const c = byId(airport);
      if (ui.page === "summary" && !(c.due && c.who === ME)) {
        goTo("chores");
        ui.open = airport;
        render();
        return showCountry(countryOf(c), airport);
      }
      ui.open = airport;
      render();
      globe.turnTo(at(airport), 600);
      sheet.querySelector(`[data-id="${airport}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (country) {
      if (ui.page === "chores") showCountry(country);
      else globe.turnTo(country.centre, 700);
    }
  }

  // ---------------------------------------------------------- doing a chore

  let sky = Promise.resolve();
  let waiting = 0;

  function done(id) {
    const c = byId(id);
    if (c.done) return;
    const before = [...log].reverse().find((l) => l.by === ME);
    const lastOfMinimum = c.minimum && minimumLeft() === 1;
    const wasUp = c.air === ME;
    c.air = null;
    c.done = { by: ME, at: clockText() };
    const n = countryOf(c);
    if (!n.islands) n.health = Math.min(0.98, n.health + 0.16);

    // The light comes on at once. The flight is free to take its time.
    sheet.querySelector(`.row[data-id="${id}"]`)?.classList.add("done");
    renderConsole();
    if (lastOfMinimum) setTimeout(() => sound.ding(), 380);
    setTimeout(() => {
      if (ui.open === id) ui.open = null;
      render({ flip: true });
    }, 480);

    waiting++;
    sky = sky.then(async () => {
      const s = globe.state;
      s.airports.set(id, { due: true });
      s.focus = id;
      const hurry = waiting > 1 ? 2.2 : 1;
      sound.pass(lastOfMinimum ? 3 : 1.3 / hurry);
      await globe.fly({
        from: wasUp && !lastOfMinimum ? travel(at(id), 2, 0.2) : at(before?.id ?? 1),
        to: at(id),
        by: ME,
        colour: person(ME).colour,
        bow: 0.05,
        hurry,
        around: lastOfMinimum,
      });
      log.push({ by: ME, id, at: clockText(), today: true, around: lastOfMinimum });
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

  function undo(id) {
    const c = byId(id);
    c.done = null;
    const n = countryOf(c);
    if (!n.islands) n.health = AREAS.find((a) => a.id === n.id).health;
    const i = log.findLastIndex((l) => l.id === id && l.today);
    if (i >= 0) log.splice(i, 1);
    ui.open = null;
    render({ flip: true });
  }

  // Planes over a chore keep moving, so frames are drawn only while there is one.
  let holding = null;
  function hold() {
    const flying = chores.some((c) => c.air);
    if (flying && !holding) {
      holding = setInterval(() => {
        if (!document.hidden && !calmly()) globe.pass(50);
      }, 50);
    } else if (!flying && holding) {
      clearInterval(holding);
      holding = null;
    }
  }

  // ---------------------------------------------------------- Cody, on the teleprinter

  const printer = makePrinter({
    root,
    sound,
    house: {
      left: () => chores.filter((c) => c.due && c.who === ME && !c.done),
      washer: () => ui.minutes,
      look: (id) => globe.turnTo(at(id), 900),
      mark(id) {
        if (byId(id).done) return false;
        done(id);
        return true;
      },
    },
    /** The window rises until its sill meets the machine, and sinks back after. */
    moved(top) {
      const open = top !== null;
      if (open) {
        // Offsets, not rectangles, so a half-finished animation can't skew them.
        const above = stage.offsetTop - (desk ? 0 : scroller.scrollTop);
        root.style.setProperty("--lift", `${above + stage.offsetHeight - top}px`);
        root.style.setProperty("--hold", `${stage.offsetHeight - top}px`);
      }
      root.toggleAttribute("data-cody", open);
      for (const el of desk ? [$(".console")] : [$(".console"), sheet]) el.inert = open;
      for (const b of root.querySelectorAll(".bar .ask")) b.setAttribute("aria-expanded", String(open));
      sight(420, top);
    },
  });

  /** Swings the camera to the view this page uses, or to the strip over the machine. */
  function sight(ms, sill = printer.box.offsetTop) {
    const h = desk ? stage.clientHeight : 330;
    const w = desk ? stage.clientWidth : width;
    const v = root.hasAttribute("data-cody")
      ? desk
        ? { r: w * 0.5, x: w * 0.56, y: h - sill + 98 + w * 0.5, dip: 0.98, sink: h * 0.27 }
        : { r: 205, x: width * 0.5, y: 330 - sill + 60 + 205, dip: 0.98, sink: 96 }
      : { ...view[ui.page], dip: 0, sink: 0 };
    const from = { ...globe.cam };
    globe.animate("view", calmly() ? 0 : ms, (e) => {
      for (const k of ["r", "x", "y", "dip", "sink"]) globe.cam[k] = from[k] + (v[k] - from[k]) * e;
    });
  }

  // ---------------------------------------------------------- taps

  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !root.contains(b)) return;
    const d = b.dataset;
    if (b.classList.contains("toggle")) return api.lamp(root.dataset.mode !== "dark");
    if (d.done) return done(Number(d.done));
    if (d.undo) return undo(Number(d.undo));
    if (d.open) {
      const id = Number(d.open);
      ui.open = ui.open === id ? null : id;
      render();
      if (ui.open) globe.turnTo(at(id), 700);
      return;
    }
    if (d.start) {
      const c = byId(Number(d.start));
      const from = [...log].reverse().find((l) => l.by === ME);
      for (const other of chores) if (other.air === ME && other !== c) other.air = null;
      c.air = c.air === ME ? null : ME;
      render({ flip: true });
      if (c.air === ME && from) {
        sound.pass(1.3);
        globe.fly({ from: at(from.id), to: at(c.id), by: ME, colour: person(ME).colour, bow: 0.05 });
      }
      return;
    }
    if (d.take) {
      byId(Number(d.take)).who = ME;
      ui.open = null;
      return render({ flip: true });
    }
    if (d.page) return goTo(d.page);
    if (d.area) {
      goTo("chores");
      return showCountry(world.countries[Number(d.area)]);
    }
    if (d.filter) {
      ui.filter = d.filter;
      reading = null;
      render({ flip: true });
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
      ui.tidy = ui.tidy === null ? 900 : null;
      return render();
    }
    if ("cody" in d) {
      printer.toggle();
      if (printer.open && desk) printer.focus();
      return;
    }
    if ("one" in d) goTo("summary");
  });

  const everySecond = setInterval(() => {
    if (!time && $(".clock .flap:last-child .face")?.textContent !== clock()[1]) renderConsole();
    if (ui.tidy === null || ui.tidy <= 0) return;
    ui.tidy--;
    const left = $(".tidy .left");
    if (left) {
      left.textContent = mmss();
      $(".tidy .time").innerHTML = timerDial(ui.tidy / 900);
    }
  }, 1000);

  const api = {
    root,
    globe,
    goTo,
    done,
    ui,
    sound,
    printer,
    next: nextUp,
    /** Changes the page behind the machine and leaves the machine open. */
    behind(next) {
      goTo(next);
      printer.toggle(true);
    },
    /** Shows the layout with a phone's keyboard up. The real one can't open in a mock. */
    thumbs(up) {
      $(".thumbs")?.remove();
      root.toggleAttribute("data-keys", up);
      if (up) {
        const el = document.createElement("div");
        el.className = "thumbs";
        el.innerHTML = `${"<i></i>".repeat(40)}<p>Your phone's own keyboard</p>`;
        root.append(el);
      }
      printer.box.querySelector(".bay").scrollTop = 1e6;
    },
    /** Ends this copy, so "Start over" can make a new one. */
    stop() {
      clearInterval(everySecond);
      clearInterval(holding);
      printer.stop();
      globe.stop();
    },
    lamp(on, ms) {
      root.dataset.mode = on ? "dark" : "light";
      globe.lamp(on, ms);
      $("h1").innerHTML = hello();
      renderConsole();
    },
  };

  render();
  measure();
  Object.assign(globe.cam, view[page]);
  const start = at(page === "family" ? 3 : 1);
  const [lon, lat] = lonLat(start);
  globe.cam.lon = lon;
  globe.cam.lat = Math.max(-0.7, Math.min(0.7, lat));
  globe.lamp(mode === "dark", 0);
  if (page === "chores") follow();
  if (page === "family") setCaption(null);
  if (spin && !calmly()) {
    // The one thing that moves on its own: the board fills in, and the globe
    // comes to rest on your next chore.
    globe.cam.lon = lon - 2.4;
    globe.turnTo(start, 1700, { ease: "out" });
    riffle(sheet, new Map());
  }
  return api;
}
