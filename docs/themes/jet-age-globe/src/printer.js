// Cody, on the teleprinter. The machine always stands in the same place: its top
// edge is the sill of the window, and its sides are the sides of the desk.
//
// Everything on the paper sits on one grid of 28px lines. The green bars are
// three lines deep, there is one sprocket hole a line, and photos, cards and
// keys are whole numbers of lines. Nothing can drift off the bars.

const LINE = 28;
const drawn = (d, w = 1.9) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
// The app's own icons, so a button looks the same in every theme.
const GLYPH = {
  past: drawn("M12 7v5l3 2M3.500 12a8.500 8.500 0 1 0 2.500-6M3 4v4h4"),
  fresh: drawn("M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M17.500 3.500l3 3L12 15l-4 1 1-4z"),
  close: drawn("M6 6l12 12M18 6 6 18"),
  attach: drawn("M20 11.500 12 19.500a5 5 0 0 1-7-7l8.500-8.500a3.500 3.500 0 0 1 5 5L10 17.500a2 2 0 0 1-3-3l7.500-7.500"),
  mic: drawn("M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M9 21h6"),
  stop: drawn("M7 7h10v10H7z"),
  up: drawn("M12 19V5M6 11l6-6 6 6", 2.4),
  more: drawn("M5 12h.01M12 12h.01M19 12h.01", 3),
};
// The type ball on its carrier. It rides along under the line it is printing.
const BALL =
  '<svg viewBox="0 0 40 32" aria-hidden="true"><path class="arm" d="M8 32l5-11h14l5 11z"/><circle class="ball" cx="20" cy="13" r="11.500"/><path class="type" d="M10.500 9.500q9.500 4 19 0M8.800 14q11.200 4.600 22.400 0M10.500 18.600q9.500 4 19 0"/><path class="cap" d="M15 3.200h10l-1.500-2.700h-7z"/></svg>';

const RECEIPT = { name: "library-slip.jpg", size: "412 KB" };
/** A photo of a library slip, drawn from scratch. */
const SLIP =
  '<svg viewBox="0 0 84 112" role="img" aria-label="A library slip with three titles"><path fill="#8a6a4c" d="M0 0h84v112H0z"/><path fill="#7b5c40" d="M0 26h84v3H0zM0 78h84v3H0z"/><g transform="rotate(-4 42 56)"><path fill="#f7f5ee" d="M16 8h52v96l-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3z"/><path fill="none" stroke="#2c3b45" stroke-width="2.200" d="M22 18h26M22 33h36M22 40h28M22 50h38M22 57h20M22 67h32M22 74h26"/><path fill="none" stroke="#b3261e" stroke-width="3" d="M22 88h32"/></g></svg>';

const DRAFT = {
  title: "Weekend at the lake",
  tasks: [
    ["Book the cabin", "by December 28"],
    ["Ask next door to feed the cat", "by January 8"],
    ["Check the tires", "by January 10"],
    ["Buy food for two dinners", "January 14"],
    ["Pack the swim bags", "January 15"],
    ["Load the car", "January 15"],
    ["Turn the heating down", "January 16"],
  ],
};

const FILED = [
  {
    title: "What to do before the beach",
    when: "Yesterday",
    pinned: true,
    talk: [["What should I do first for the beach trip?", "Pick the dates, because every other task counts back from them. **Book the train** is next. Sam's note says the 9:40 has a family car."]],
  },
  {
    title: "The washer shows E3",
    when: "Sunday",
    talk: [["The washer stopped and shows E3", "Your washer note says E3 is a blocked drain filter.\n- Turn it off at the wall\n- Open the small door at the bottom right\n- Put a towel down, then unscrew the filter slowly"]],
  },
  {
    title: "Swapping bath night",
    when: "December 17",
    talk: [["Can Sam do bath night on Thursday?", "Sam is free on Thursday. I moved **Clean the bathtub** to Sam, and it shows on the History page."]],
  },
  {
    title: "Birthday ideas for Juno",
    when: "December 9",
    talk: [["What did Juno say they wanted?", "Your note from November lists three things.\n- A headlamp\n- The second dragon book\n- Swimming with one friend"]],
  },
];

const MODELS = [
  ["Haiku", "Fastest and cheapest. Good for quick lookups."],
  ["Sonnet", "Quick and capable. Right for most questions."],
  ["Opus", "Slower and costs more. Better at planning and hard questions."],
];
const THINKING = [
  ["Off", "No thinking. The fastest answer."],
  ["Low", "A little thinking."],
  ["Medium", "Some thinking."],
  ["High", "Thinks it through. The usual level."],
  ["Extra high", "Thinks longer. Slower and costs more."],
  ["Max", "Thinks as long as it needs. The slowest and costliest."],
];
const STYLES = [
  ["Plain", "Short, clear sentences. Cody's usual voice."],
  ["Just the facts", "As few words as possible. Lists over sentences."],
  ["Friendly", "Warm and encouraging, with a little humour."],
  ["For kids", "Simple words, short sentences, and cheering on."],
];

/** **Bold**, lists and links, the only formatting Cody uses. */
function rich(text) {
  const words = (s) => s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\[(.+?)\]/g, '<a href="#" data-link>$1</a>');
  let html = "";
  for (const line of text.split("\n")) {
    if (line.startsWith("- ")) html = html.endsWith("</ul>") ? `${html.slice(0, -5)}<li>${words(line.slice(2))}</li></ul>` : `${html}<ul><li>${words(line.slice(2))}</li></ul>`;
    else if (line) html += `<p>${words(line)}</p>`;
  }
  return html;
}

/** A title as holes in a punched card, in IBM's own card code. One column a letter. */
function punched(title) {
  const holes = [...title.toUpperCase()].flatMap((ch, col) => {
    const n = ch.charCodeAt(0) - 65;
    if (n < 0 || n > 25) return [];
    const [zone, digit] = n < 9 ? [0, n + 1] : n < 18 ? [1, n - 8] : [2, n - 16];
    return [zone, digit + 2].map((row) => `M${6 + col * 11} ${row * 7 + 1}h5v5h-5z`);
  });
  return `<svg class="holes" viewBox="0 0 ${title.length * 11 + 6} 84" height="84" aria-hidden="true"><path d="${holes.join("")}"/></svg>`;
}

/**
 * The machine. `house` is what Cody can see and do: `left()`, `mark(id)`,
 * `look(id)` and `washer()`. `moved(top)` runs when it opens or closes.
 */
function makePrinter({ root, house, sound, moved }) {
  const box = document.createElement("section");
  box.className = "printer";
  box.setAttribute("aria-label", "Chat with Cody");
  box.inert = true;
  box.innerHTML = `
    <header class="rail">
      <div><h2>Cody</h2><p class="title"></p></div>
      <button type="button" class="key icon" data-past aria-label="Past chats" title="Past chats">${GLYPH.past}</button>
      <button type="button" class="key icon" data-fresh aria-label="New chat" title="New chat">${GLYPH.fresh}</button>
      <button type="button" class="key icon" data-shut aria-label="Close chat" title="Close chat">${GLYPH.close}</button>
    </header>
    <div class="bay" role="log" tabindex="0" aria-label="The conversation"><div class="paper"></div></div>
    <div class="strip" aria-hidden="true"><i class="knob"></i><i class="knob"></i><span class="typist">${BALL}</span></div>
    <form class="front">
      <p class="status" role="status"></p>
      <div class="chips" hidden></div>
      <textarea class="message" rows="1" maxlength="4000" placeholder="Ask Cody anything" aria-label="Message to Cody"></textarea>
      <div class="keys">
        <button type="button" class="key icon" data-attach aria-label="Attach files" title="Attach photos, PDFs, text or Word files">${GLYPH.attach}</button>
        <button type="button" class="key model" data-choice></button>
        <button type="button" class="key icon" data-mic aria-label="Voice typing" aria-pressed="false" title="Voice typing">${GLYPH.mic}</button>
        <button type="submit" class="key send" aria-label="Send">${GLYPH.up}</button>
      </div>
    </form>`;
  root.append(box);
  const $ = (q) => box.querySelector(q);
  const bay = $(".bay");
  const head = $(".typist");
  const field = $(".message");
  let paper = $(".paper");

  let open = false;
  let busy = false;
  let rush = false;
  let offline = false;
  let file = null;
  /** Counts sends and changes of chat. Work left over from an earlier one stops. */
  let job = 0;
  let title = "";
  const choice = { Model: "Sonnet", Thinking: "High", Style: "Plain" };
  const by = () => `${choice.Model}, ${choice.Thinking === "Off" ? "no" : choice.Thinking.toLowerCase()} thinking`;
  const wait = (ms) => new Promise((go) => setTimeout(go, calmly() ? Math.min(ms, 60) : ms));

  // ---------------------------------------------------------- the paper

  let tall = 0;
  /** Follows the newest line until someone scrolls back to read. */
  let atEnd = true;
  const readBack = () => {
    atEnd = bay.scrollHeight - bay.scrollTop - bay.clientHeight < LINE;
  };
  for (const by of ["wheel", "touchmove", "keyup"]) bay.addEventListener(by, () => requestAnimationFrame(readBack), { passive: true });

  /** Moves the paper up by the lines just added, the way the sprockets pull it. */
  function feed() {
    const more = paper.offsetHeight - tall;
    tall += more;
    if (more === 0) return;
    if (atEnd) bay.scrollTop = bay.scrollHeight;
    if (more < 0 || !atEnd || calmly() || !open) return;
    const lines = Math.round(more / LINE);
    paper.animate([{ transform: `translateY(${more}px)` }, { transform: "none" }], {
      duration: Math.min(420, 40 + lines * 45),
      easing: lines > 1 ? `steps(${lines})` : "ease-out",
    });
  }

  function add(kind, html = "") {
    const el = document.createElement("div");
    el.className = kind;
    el.innerHTML = html;
    paper.append(el);
    feed();
    return el;
  }

  const park = () => head.style.setProperty("--x", "0px");

  /**
   * Prints text a letter at a time. A word takes its full width before its first
   * letter lands, so no word ever jumps to the next line half typed. A long
   * answer prints faster, so none takes more than about three seconds. A tap on
   * the paper prints the rest at once.
   */
  async function print(into, html, fast = 1) {
    const source = document.createElement("div");
    source.innerHTML = html;
    if (calmly()) {
      into.append(...source.childNodes);
      return feed();
    }
    const mine = job;
    const rate = (Math.max(110, source.textContent.length / 3) * fast) / 1000;
    const zoom = box.getBoundingClientRect().width / box.offsetWidth;
    const edge = head.parentElement.getBoundingClientRect().left;
    let credit = 0;
    let last = performance.now();
    paper.classList.add("printing");
    const letters = async (word, to) => {
      const cell = document.createElement("span");
      cell.className = "word";
      cell.innerHTML = "<span></span><i></i>";
      const [on, off] = cell.childNodes;
      off.textContent = word;
      to.append(cell);
      feed();
      for (let i = 1; i <= word.length; i++) {
        if (rush || job !== mine) break;
        if (--credit > 0) continue;
        on.textContent = word.slice(0, i);
        off.textContent = word.slice(i);
        head.style.setProperty("--x", `${((on.getBoundingClientRect().right - edge) / zoom - 28).toFixed(1)}px`);
        sound.tick();
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        credit = Math.min(30, (now - last) * rate);
        last = now;
      }
      cell.replaceWith(word);
    };
    const walk = async (from, to) => {
      for (const node of [...from.childNodes]) {
        if (node.nodeType === 3) {
          for (const bit of node.data.match(/\s+|\S+/g) ?? []) {
            if (bit.trim()) await letters(bit, to);
            else to.append(bit);
          }
          to.normalize();
        } else {
          const copy = node.cloneNode(false);
          to.append(copy);
          await walk(node, copy);
        }
      }
    };
    await walk(source, into);
    paper.classList.remove("printing");
    feed();
    if (job === mine) park();
  }

  /** Tears off the sheet, and feeds in a new one with `fill` already on it. */
  function tear(fill) {
    job++;
    busy = false;
    const old = paper;
    if (old.childElementCount > 0 && open && !calmly()) {
      const sheet = old.cloneNode(true);
      sheet.classList.add("torn");
      sheet.style.top = `${bay.offsetTop + old.offsetTop - bay.scrollTop}px`;
      box.append(sheet);
      sheet
        .animate([{ transform: "none" }, { transform: "translateY(-14px) rotate(-0.8deg)", offset: 0.3 }, { transform: "translate(40px, -130%) rotate(7deg)" }], { duration: 560, easing: "cubic-bezier(.5,0,.8,.5)" })
        .finished.finally(() => sheet.remove());
      sound.rip();
    }
    paper = document.createElement("div");
    paper.className = "paper";
    old.replaceWith(paper);
    tall = 0;
    atEnd = true;
    park();
    fill?.();
    if (open && !calmly()) {
      const lines = Math.min(20, Math.round(paper.offsetHeight / LINE));
      paper.getAnimations().forEach((a) => a.cancel());
      paper.animate([{ transform: `translateY(${lines * LINE}px)` }, { transform: "none" }], { duration: 160 + lines * 32, delay: 160, easing: `steps(${lines})`, fill: "backwards" });
    }
    refresh();
  }

  function blank() {
    title = "";
    tear(() =>
      add(
        "msg hello",
        `<h3>What can Cody help with?</h3><p>Ask about chores, the calendar or your notes, or ask for a change.</p><p class="legend">${ICON.spark} This runs Cody and uses a little money.</p><div class="starts"><button type="button" class="key" data-play="left">What's left tonight?</button><button type="button" class="key" data-play="plan">Plan a weekend at the lake</button></div>`,
      ),
    );
  }

  // ---------------------------------------------------------- the front panel

  function status(lamp, words) {
    const el = $(".status");
    el.className = `status ${lamp}`;
    el.innerHTML = `<i></i>${words}`;
  }

  function refresh() {
    $(".title").textContent = title || "New chat";
    $(".model").innerHTML = `<strong>${choice.Model}</strong> ${choice.Thinking === "Off" ? "No thinking" : choice.Thinking}`;
    $(".model").setAttribute("aria-label", `Model and thinking: ${by()}. Change model, thinking or style`);
    $(".send").disabled = busy || (!field.value.trim() && !file?.done);
    for (const q of ["[data-past]", "[data-attach]", "[data-choice]", "[data-mic]"]) $(q).disabled = busy;
    $("[data-fresh]").disabled = busy || !title;
    if (!busy && !$(".status.bad, .status.hear")) status("ok", "Ready");
  }

  function chips() {
    const el = $(".chips");
    el.hidden = !file;
    if (!file) return;
    el.innerHTML = `<div class="chip">${SLIP}<span><b>${RECEIPT.name}</b><small>${file.done ? RECEIPT.size : `Uploading ${file.at}%`}</small></span><button type="button" class="key icon" data-unattach aria-label="Remove ${RECEIPT.name}">${GLYPH.close}</button></div><p>Don't attach passwords or card numbers. Files are deleted after 30 days.</p>`;
  }

  async function attach() {
    const mine = { at: 0, done: false };
    file = mine;
    for (; mine.at < 100; mine.at += 20) {
      chips();
      await wait(90);
      if (file !== mine) return;
    }
    mine.done = true;
    chips();
    refresh();
  }

  /** Fills the box the way fingers or a voice would. */
  async function fill(text, ms) {
    for (const part of text.match(/\S+\s*/g)) {
      field.value += part;
      await wait(ms);
    }
    refresh();
  }

  async function listen() {
    const key = $("[data-mic]");
    const on = key.getAttribute("aria-pressed") !== "true";
    const set = (yes) => {
      key.setAttribute("aria-pressed", String(yes));
      key.innerHTML = yes ? GLYPH.stop : GLYPH.mic;
      field.placeholder = yes ? "Listening…" : "Ask Cody anything";
      status(yes ? "hear" : "ok", yes ? "Listening" : "Ready");
    };
    set(on);
    if (!on) return;
    await wait(900);
    for (const part of ["Who's ", "doing ", "the ", "washer?"]) {
      if (key.getAttribute("aria-pressed") !== "true") return refresh();
      await fill(part, 260);
    }
    set(false);
    refresh();
  }

  // ---------------------------------------------------------- what Cody says

  const TALK = {
    left: {
      name: "What's left tonight",
      ask: "What's left tonight?",
      hear: /left|tonight|to ?do|what.*chores/i,
      tool: "Checking chores",
      say() {
        const todo = house.left();
        const min = todo.filter((c) => c.minimum);
        const rest = todo.filter((c) => !c.minimum);
        if (todo.length === 0) return "Nothing. The couch is clear for landing.";
        house.look(todo[0].id);
        const total = todo.reduce((s, c) => s + c.minutes, 0);
        if (min.length === 0) return `The minimum is done. ${say(rest.length, "chore")} can wait, about ${total} minutes in all.`;
        return `${min.length === 1 ? "One chore" : `${min.length} chores`} for the minimum.\n${min.map((c) => `- **${c.title}**, ${c.minutes} minutes`).join("\n")}\nThe other ${rest.length} can wait. All ${todo.length} together take about ${total} minutes.`;
      },
    },
    did: {
      name: "Dishwasher done",
      ask: "The dishwasher is running",
      hear: /dishwasher|did|done|finished/i,
      tool: "Marking it done",
      say() {
        const was = house.mark(1);
        const next = house.left().find((c) => c.minimum);
        const then = next ? `One more for the minimum: **${next.title}**, about ${next.minutes} minutes.` : "That was the last of the minimum. You're free to move about the house.";
        return was ? `Marked **Run the dishwasher** done. ${then}` : `**Run the dishwasher** is already done. ${then}`;
      },
    },
    long: {
      name: "Beach trip, what's left",
      ask: "What do we still need for the beach trip?",
      hear: /beach|trip|pack|need/i,
      tool: "Reading notes",
      say: () =>
        "You have 9 tasks left and 16 days. Nothing is late yet.\n**This week**\n- Book the train. Sam's note says the 9:40 has a family car.\n- Check everyone's travel documents by Friday. Nobody has taken this one yet.\n**The week before**\n- Ask next door to feed the cat\n- Buy sunscreen. Your note says the last bottle is empty.\n- Wash the beach towels. They're in the garage.\n**The night before**\n- Charge the tablet and both headphones\n- Pack snacks for five hours\n- Put the car seat by the front door\nI'd book the train tonight. Your note from last year says the family car sold out two weeks ahead.\n[Open the plan]",
    },
    who: {
      name: "Who has the washer",
      ask: "Who's doing the washer?",
      hear: /wash|who/i,
      tool: "Checking chores",
      say() {
        house.look(4);
        return `Sam started it ${house.washer()} minutes ago. **Fold and put away** opens up when it's done.`;
      },
    },
    photo: {
      name: "Library books due",
      ask: "When are these due back?",
      hear: /due|book|library/i,
      tool: "Checking chores",
      say() {
        house.look(11);
        return "Thursday, all three of them. That matches **Return the library books**, which is already on your list for Thursday.";
      },
    },
    plan: {
      name: DRAFT.title,
      ask: "Plan a weekend at the lake",
      hear: /plan|weekend|lake/i,
      tool: "Writing the list",
      say: () => "Here's a first list, counted back from Saturday, January 16. Change anything you like.",
      card: true,
    },
  };

  function card() {
    const kept = DRAFT.tasks.length;
    const el = add(
      "msg card",
      `<div class="stock"><h3>${DRAFT.title}</h3><p>${kept} tasks. Nothing is saved until you save it.</p>${punched(DRAFT.title)}<button type="button" class="key go" data-review>Look it over</button></div>`,
    );
    el.querySelector("[data-review]").onclick = () => review(el);
  }

  async function send(text, talk) {
    const words = text.trim();
    if (busy || (!words && !file?.done)) return;
    const mine = ++job;
    const stale = () => job !== mine;
    const sent = file;
    if (!title) paper.querySelector(".hello")?.remove();
    tall = paper.offsetHeight;
    busy = true;
    rush = false;
    atEnd = true;
    field.value = "";
    file = null;
    chips();
    status("on", "Thinking");
    refresh();
    const you = add("msg you", sent ? `<div class="shot">${SLIP}<span><b>${RECEIPT.name}</b><small>${RECEIPT.size}</small></span></div>` : "");
    await print(you, `<p>${words.replace(/[<&]/g, "")}</p>`, 2.5);
    if (stale()) return;
    if (offline) {
      await wait(900);
      if (stale()) return;
      // Nothing was sent, so the paper rolls back and the words return to the box.
      offline = false;
      busy = false;
      you.remove();
      tall = paper.offsetHeight;
      field.value = words;
      if (sent) file = sent;
      chips();
      status("bad", "Cody isn't reachable right now");
      if (!title) return blank();
      return refresh();
    }
    const found = talk ?? (sent ? TALK.photo : Object.values(TALK).find((t) => t.hear.test(words)));
    await wait(700);
    if (stale()) return;
    if (found) {
      status("on", found.tool);
      await wait(900);
      if (stale()) return;
    }
    const cody = add("msg cody");
    rush = false;
    await print(cody, rich(found ? found.say() : "This is a mock, so I only know a few answers. Ask me what's left tonight, or who's doing the washer."));
    if (stale()) return;
    if (found?.card) card();
    add("by", by());
    if (!title) title = found?.name ?? words;
    busy = false;
    status("ok", "Ready");
    refresh();
  }

  // ---------------------------------------------------------- the drawers

  function drawer(name, html) {
    $(".drawer")?.remove();
    const el = document.createElement("div");
    el.className = "drawer";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", name);
    el.innerHTML = `<header class="rail"><div><h2>${name}</h2></div><button type="button" class="key icon" data-back aria-label="Close">${GLYPH.close}</button></header><div class="inside">${html}</div>`;
    box.append(el);
    el.querySelector("[data-back]").onclick = () => el.remove();
    return el;
  }

  function past() {
    const row = (c) =>
      `<li><button type="button" class="open" data-chat="${FILED.indexOf(c)}"><b>${c.title}</b><small>${c.when}${c.pinned ? ", pinned" : ""}</small></button><button type="button" class="key icon" data-more aria-label="More for ${c.title}" aria-expanded="false">${GLYPH.more}</button><div class="acts" hidden><button type="button" class="key">${c.pinned ? "Unpin" : "Pin"}</button><button type="button" class="key">Rename</button><button type="button" class="key">Delete</button></div></li>`;
    const list = (find) => {
      const shown = FILED.filter((c) => `${c.title} ${c.talk.flat().join(" ")}`.toLowerCase().includes(find));
      return shown.length > 0 ? shown.map(row).join("") : `<li class="none">No chat mentions "${find}".</li>`;
    };
    const el = drawer("Past chats", `<label>Find<input type="search" placeholder="Words in a chat, like dentist"></label><ul class="filed">${list("")}</ul>`);
    el.querySelector("input").oninput = (e) => {
      el.querySelector("ul").innerHTML = list(e.target.value.trim().toLowerCase().replace(/[<&]/g, ""));
    };
    el.addEventListener("click", (e) => {
      const more = e.target.closest("[data-more]");
      if (more) {
        const acts = more.nextElementSibling;
        acts.hidden = !acts.hidden;
        more.setAttribute("aria-expanded", String(!acts.hidden));
      }
      const pick = e.target.closest("[data-chat]");
      if (!pick) return;
      const chat = FILED[pick.dataset.chat];
      el.remove();
      title = chat.title;
      tear(() => {
        for (const [q, a] of chat.talk) {
          add("msg you", `<p>${q}</p>`);
          add("msg cody", rich(a));
          add("by", "Sonnet, high thinking");
        }
      });
    });
  }

  function choose() {
    const group = (name, list) =>
      `<fieldset><legend>${name}</legend>${list.map(([k, help]) => `<label><input type="radio" name="${name}" value="${k}" ${choice[name] === k ? "checked" : ""}><i></i><span><b>${k}</b><small>${help}</small></span></label>`).join("")}</fieldset>`;
    const el = drawer("Model, thinking and style", `${group("Model", MODELS)}${group("Thinking", THINKING)}${group("Style", STYLES)}`);
    el.onchange = (e) => {
      choice[e.target.name] = e.target.value;
      refresh();
    };
  }

  function review(el) {
    const kept = new Set(DRAFT.tasks.keys());
    const view = drawer(
      "New plan",
      `<h3>${DRAFT.title}</h3><p>Saturday, January 16</p><ul class="tasks">${DRAFT.tasks.map(([t, when], i) => `<li><button type="button" aria-pressed="true" data-keep="${i}"><i></i><span><b>${t}</b><small>${when}</small></span></button></li>`).join("")}</ul><div class="btns"><button type="button" class="key go" data-save></button><button type="button" class="key" data-drop>Discard</button></div>`,
    );
    const save = view.querySelector("[data-save]");
    const count = () => {
      save.textContent = `Save ${say(kept.size, "task")}`;
      save.disabled = kept.size === 0;
    };
    count();
    view.addEventListener("click", (e) => {
      const task = e.target.closest("[data-keep]");
      if (task) {
        const i = Number(task.dataset.keep);
        if (!kept.delete(i)) kept.add(i);
        task.setAttribute("aria-pressed", String(kept.has(i)));
        count();
      }
      if (e.target.closest("[data-save]")) {
        view.remove();
        el.className = "msg cody";
        el.innerHTML = rich(`Saved **${DRAFT.title}**, ${say(kept.size, "task")}. [Open the plan]`);
        tall = paper.offsetHeight;
      }
      if (e.target.closest("[data-drop]")) {
        view.remove();
        el.remove();
        tall = paper.offsetHeight;
      }
    });
  }

  // ---------------------------------------------------------- opening, and taps

  function toggle(yes = !open) {
    if (yes === open) return;
    open = yes;
    box.inert = !yes;
    box.classList.toggle("up", yes);
    if (!yes) $(".drawer")?.remove();
    // Where its top edge comes to rest, before any animation.
    moved(yes ? box.offsetTop : null);
    if (yes) bay.scrollTop = bay.scrollHeight;
  }

  /** Plays one of the examples, for the buttons under the mock. */
  async function play(name) {
    toggle(true);
    $(".drawer")?.remove();
    if (busy) {
      rush = true;
      return;
    }
    field.value = "";
    if (name === "past") return past();
    if (name === "choice") return choose();
    if (name === "fresh") return blank();
    if (name === "offline") {
      offline = true;
      await fill("Add milk to the list", 60);
      return send(field.value);
    }
    if (name === "photo") {
      await attach();
      await fill(TALK.photo.ask, 90);
      await wait(700);
    } else await fill(TALK[name].ask, 45);
    return send(field.value, TALK[name]);
  }

  box.addEventListener("submit", (e) => {
    e.preventDefault();
    send(field.value);
  });
  field.addEventListener("input", () => {
    if ($(".status.bad")) status("ok", "Ready");
    refresh();
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && e.target === field) {
      e.preventDefault();
      send(field.value);
    }
    if (e.key === "Escape") {
      const d = $(".drawer");
      if (d) d.remove();
      else toggle(false);
    }
  });
  box.addEventListener("click", (e) => {
    const d = e.target.closest("button, a")?.dataset;
    if (!d) {
      if (busy && e.target.closest(".bay")) rush = true;
      return;
    }
    if ("link" in d) e.preventDefault();
    if ("past" in d) past();
    if ("fresh" in d) blank();
    if ("shut" in d) toggle(false);
    if ("attach" in d) attach();
    if ("unattach" in d) {
      file = null;
      chips();
      refresh();
    }
    if ("choice" in d) choose();
    if ("mic" in d) listen();
    if (d.play) play(d.play);
  });

  blank();
  return {
    box,
    toggle,
    play,
    focus: () => field.focus({ preventScroll: true }),
    get open() {
      return open;
    },
    stop() {
      job++;
    },
  };
}
