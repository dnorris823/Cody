import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { starterTemplatesSql } from "./starterTemplates.ts";

export type Db = DatabaseSync;

/**
 * A migration that rebuilds a table. SQLite cannot change a CHECK constraint
 * in place, so the table is copied into a new one. Foreign keys go off for the
 * copy: with them on, dropping the old table would cascade-delete every row
 * that points at it. `migrate` turns them off, runs the SQL in a transaction,
 * runs `PRAGMA foreign_key_check`, and turns them back on.
 */
interface Rebuild {
  rebuild: string;
}

// Append only. Never edit a migration that has run; add a new one.
export const MIGRATIONS: Array<string | Rebuild> = [
  `
  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    tailscale_login TEXT UNIQUE,
    color TEXT NOT NULL DEFAULT '#e4572e',
    created_at TEXT NOT NULL
  );
  CREATE TABLE areas (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE chores (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
    assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly', 'once')),
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE completions (
    id INTEGER PRIMARY KEY,
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    done_at TEXT NOT NULL
  );
  CREATE INDEX completions_chore ON completions(chore_id, done_at);
  CREATE TABLE history (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    via TEXT NOT NULL CHECK (via IN ('app', 'cody', 'system')),
    entity TEXT NOT NULL,
    entity_id INTEGER,
    action TEXT NOT NULL,
    summary TEXT NOT NULL,
    before TEXT,
    after TEXT
  );
  CREATE TABLE settings (
    scope TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (scope, key)
  );
  `,
  // Scheduler state. Machine bookkeeping, so it stays out of the history log.
  `
  CREATE TABLE job_runs (
    name TEXT PRIMARY KEY,
    last_run_at TEXT NOT NULL,
    last_status TEXT NOT NULL CHECK (last_status IN ('ok', 'error', 'registered')),
    last_error TEXT
  );
  `,
  // Web push subscriptions, one per browser that turned notifications on.
  `
  CREATE TABLE push_subscriptions (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  `,
  // The minimum evening, and the shared tidy timer.
  `
  ALTER TABLE chores ADD COLUMN minimum INTEGER NOT NULL DEFAULT 0;
  CREATE TABLE timers (
    id INTEGER PRIMARY KEY,
    started_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    minutes INTEGER NOT NULL,
    started_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    stopped_at TEXT
  );
  `,
  // Cody's context notes (D15). About one person, or the whole household.
  `
  CREATE TABLE notes (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    about_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    sensitive INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL
  );
  `,
  // Undo: which entry undid this one.
  `
  ALTER TABLE history ADD COLUMN undone_by INTEGER REFERENCES history(id);
  `,
  // Chat with Cody (issue 28). Messages are guarded like every other write.
  // They get no history entries: a message changes no family data, and the
  // changes Cody makes through its tools are logged by repo.ts as usual.
  // agent_runs is cost bookkeeping, one row per question.
  `
  CREATE TABLE chat_messages (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    text TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX chat_messages_user ON chat_messages(user_id, id);
  CREATE TABLE chat_state (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    started_at TEXT NOT NULL
  );
  CREATE TABLE agent_runs (
    id INTEGER PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    model TEXT NOT NULL,
    started_at TEXT NOT NULL,
    duration_ms INTEGER NOT NULL,
    turns INTEGER NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    cost_usd REAL NOT NULL,
    outcome TEXT NOT NULL,
    error TEXT
  );
  `,
  // Energy tags (issue 94). Existing chores become medium.
  `
  ALTER TABLE chores ADD COLUMN energy TEXT NOT NULL DEFAULT 'medium'
    CHECK (energy IN ('low', 'medium', 'high'));
  `,
  // A tiny first step on each chore (issue 87): the first physical move.
  `
  ALTER TABLE chores ADD COLUMN first_step TEXT;
  `,
  // Chore sessions (issue 85). One row each time a person starts a chore.
  // A joined session points at the first session of its group. Outcome stays
  // null while the session is open. A person has at most one open session.
  `
  CREATE TABLE chore_sessions (
    id INTEGER PRIMARY KEY,
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_session_id INTEGER REFERENCES chore_sessions(id) ON DELETE SET NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    outcome TEXT CHECK (outcome IN ('done', 'stopped', 'expired')),
    CHECK ((ended_at IS NULL) = (outcome IS NULL))
  );
  CREATE UNIQUE INDEX chore_sessions_open ON chore_sessions(user_id) WHERE ended_at IS NULL;
  CREATE INDEX chore_sessions_chore ON chore_sessions(chore_id, outcome, ended_at);
  `,
  // Points (issue 101). A balance is the sum of a person's rows. Earning adds
  // a positive row tied to the completion that earned it. Spending adds a
  // negative row with no completion. `reason` is a kind, such as 'bounty'.
  `
  CREATE TABLE points (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    completion_id INTEGER REFERENCES completions(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
  );
  CREATE INDEX points_user ON points(user_id);
  CREATE INDEX points_completion ON points(completion_id);
  `,
  // "Later" on a chore notification (issue 105). A pending re-send lives here
  // so a restart keeps it. Push bookkeeping like push_subscriptions, so no
  // history entry: it changes no family data.
  `
  CREATE TABLE push_later (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    send_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX push_later_send_at ON push_later(send_at);
  `,
  // Chores that repeat every N days, and flexible chores (issue 95). Rebuilds
  // chores to widen the cadence CHECK, with SQLite's 12-step procedure. Keep
  // every column the table had, in the same order. Nothing indexes chores
  // directly, and no trigger or view uses it.
  {
    rebuild: `
    CREATE TABLE chores_new (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
      assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly', 'every', 'once')),
      archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      minimum INTEGER NOT NULL DEFAULT 0,
      energy TEXT NOT NULL DEFAULT 'medium' CHECK (energy IN ('low', 'medium', 'high')),
      first_step TEXT,
      every_days INTEGER CHECK (every_days BETWEEN 2 AND 30),
      flexible INTEGER NOT NULL DEFAULT 0 CHECK (flexible IN (0, 1)),
      CHECK ((cadence = 'every') = (every_days IS NOT NULL)),
      CHECK (cadence <> 'once' OR flexible = 0)
    );
    INSERT INTO chores_new
      (id, title, area_id, assignee_id, cadence, archived, created_at, minimum, energy, first_step)
      SELECT id, title, area_id, assignee_id, cadence, archived, created_at, minimum, energy, first_step
      FROM chores;
    DROP TABLE chores;
    ALTER TABLE chores_new RENAME TO chores;
    `,
  },
  // A typed estimate on each chore (issue 86), in whole minutes. Null means no
  // guess. The learned estimate comes from chore_sessions on read, not from here.
  `
  ALTER TABLE chores ADD COLUMN estimate_minutes INTEGER
    CHECK (estimate_minutes IS NULL OR estimate_minutes > 0);
  `,
  // Steps for a big chore (issue 90). Saved only when the person accepts them.
  // done_at is the last tick. It counts only in the chore's current round, so
  // steps reset when the chore comes due again without a job to clear them.
  `
  CREATE TABLE chore_steps (
    id INTEGER PRIMARY KEY,
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    text TEXT NOT NULL,
    done_at TEXT
  );
  CREATE INDEX chore_steps_chore ON chore_steps(chore_id, position);
  `,
  // Family perks (issue 102). A retired perk keeps its row, so old purchases
  // still name it. A purchase is a negative `points` row with reason 'perk',
  // no completion, and the perk it bought.
  `
  CREATE TABLE perks (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price > 0),
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  ALTER TABLE points ADD COLUMN perk_id INTEGER REFERENCES perks(id);
  `,
  // High fives (issue 107). One per person per completion. Undoing the
  // completion deletes the row, so its high fives go with it.
  `
  CREATE TABLE high_fives (
    id INTEGER PRIMARY KEY,
    completion_id INTEGER NOT NULL REFERENCES completions(id) ON DELETE CASCADE,
    from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    UNIQUE (completion_id, from_user_id)
  );
  CREATE INDEX high_fives_created ON high_fives(created_at);
  `,
  // Perks on offer for a day, a week or a month (issue 138). Existing perks
  // stay standing. An offer row is never deleted when it ends, so past offers
  // stay as history for Cody to learn from. Undo of an offer deletes its row.
  // `span` because `window` is an SQL keyword.
  `
  ALTER TABLE perks ADD COLUMN standing INTEGER NOT NULL DEFAULT 1 CHECK (standing IN (0, 1));
  CREATE TABLE perk_offers (
    id INTEGER PRIMARY KEY,
    perk_id INTEGER NOT NULL REFERENCES perks(id) ON DELETE CASCADE,
    span TEXT NOT NULL CHECK (span IN ('day', 'week', 'month')),
    starts_on TEXT NOT NULL,
    ends_on TEXT NOT NULL,
    created_at TEXT NOT NULL,
    CHECK (starts_on <= ends_on)
  );
  CREATE INDEX perk_offers_perk ON perk_offers(perk_id, ends_on);
  CREATE INDEX perk_offers_ends ON perk_offers(ends_on);
  `,
  // History filters (the History page). Undo needs the newest change to each
  // thing, so this index keeps that check fast as history grows.
  `
  CREATE INDEX history_entity ON history(entity, entity_id, id);
  `,
  // The questionnaire on the Notes page. Set when a person answers or skips
  // it, so it shows to each person once. The answers live in a note.
  `
  ALTER TABLE users ADD COLUMN questionnaire_done_at TEXT;
  `,
  // A few words on what an area covers, shown on its details page.
  `
  ALTER TABLE areas ADD COLUMN description TEXT NOT NULL DEFAULT '';
  `,
  // Past chats (issue 170). Each message belongs to one conversation. Before
  // this, chat_state held only the time of each person's latest "New chat", so
  // the earlier boundaries are gone. Existing messages split at that time and
  // at any gap of more than 6 hours (0.25 days). A null title shows the date.
  // Rebuilt so conversation_id can be NOT NULL.
  {
    rebuild: `
    CREATE TABLE chat_conversations (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT,
      pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX chat_conversations_user ON chat_conversations(user_id, updated_at);

    CREATE TEMP TABLE chat_split AS
      WITH marked AS (
        SELECT m.id, m.user_id, m.created_at,
          CASE
            WHEN LAG(m.created_at) OVER w IS NULL THEN 1
            WHEN julianday(m.created_at) - julianday(LAG(m.created_at) OVER w) > 0.25 THEN 1
            WHEN s.started_at > LAG(m.created_at) OVER w AND s.started_at <= m.created_at THEN 1
            ELSE 0
          END AS starts
        FROM chat_messages m LEFT JOIN chat_state s ON s.user_id = m.user_id
        WINDOW w AS (PARTITION BY m.user_id ORDER BY m.id)
      )
      SELECT id, user_id, SUM(starts) OVER (PARTITION BY user_id ORDER BY id) AS grp
      FROM marked;
    CREATE TEMP TABLE chat_groups AS
      SELECT ROW_NUMBER() OVER (ORDER BY MIN(s.id)) AS conversation_id, s.user_id, s.grp,
        MIN(m.created_at) AS created_at, MAX(m.created_at) AS updated_at
      FROM chat_split s JOIN chat_messages m ON m.id = s.id
      GROUP BY s.user_id, s.grp;
    INSERT INTO chat_conversations (id, user_id, title, pinned, created_at, updated_at)
      SELECT conversation_id, user_id, NULL, 0, created_at, updated_at FROM chat_groups;

    CREATE TABLE chat_messages_new (
      id INTEGER PRIMARY KEY,
      conversation_id INTEGER NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    INSERT INTO chat_messages_new (id, conversation_id, user_id, role, text, created_at)
      SELECT m.id, g.conversation_id, m.user_id, m.role, m.text, m.created_at
      FROM chat_messages m
      JOIN chat_split s ON s.id = m.id
      JOIN chat_groups g ON g.user_id = s.user_id AND g.grp = s.grp;
    DROP TABLE chat_messages;
    ALTER TABLE chat_messages_new RENAME TO chat_messages;
    CREATE INDEX chat_messages_conversation ON chat_messages(conversation_id, id);

    DROP TABLE chat_split;
    DROP TABLE chat_groups;
    DROP TABLE chat_state;
    `,
  },
  // The model and thinking level of each chat (issue 170). Null on a chat
  // means it has not sent a message since this migration, so it takes the
  // person's default. On an answer, the model and level that wrote it.
  `
  ALTER TABLE chat_conversations ADD COLUMN model TEXT;
  ALTER TABLE chat_conversations ADD COLUMN effort TEXT;
  ALTER TABLE chat_messages ADD COLUMN model TEXT;
  ALTER TABLE chat_messages ADD COLUMN effort TEXT;
  ALTER TABLE agent_runs ADD COLUMN effort TEXT;
  `,
  // Files attached to chat messages (issue 170). Uploaded before the message
  // is sent, so message_id stays null until then. The bytes live here so a
  // backup or a move carries them (D15). After 30 days a job clears data and
  // text and sets expired_at; the row stays so the message keeps the name.
  // text holds what the model reads from a text or Word file.
  `
  CREATE TABLE chat_attachments (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_id INTEGER REFERENCES chat_messages(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    size INTEGER NOT NULL,
    data BLOB,
    text TEXT,
    created_at TEXT NOT NULL,
    expired_at TEXT
  );
  CREATE INDEX chat_attachments_message ON chat_attachments(message_id);
  CREATE INDEX chat_attachments_created ON chat_attachments(created_at);
  `,
  // A perk is owned from its purchase until its owner uses it (issue 174).
  // used_at is null while the perk is owned, and only purchase rows set it.
  // Purchases from before this count as used, because people handled them.
  `
  ALTER TABLE points ADD COLUMN used_at TEXT;
  UPDATE points SET used_at = created_at WHERE reason = 'perk';
  `,
  // One person asks another to take one chore for one round (issue 177).
  // Asked and accepted are open. The partial index allows one open handoff
  // per chore, so two asks at once can't both land.
  `
  CREATE TABLE handoffs (
    id INTEGER PRIMARY KEY,
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    from_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    to_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    state TEXT NOT NULL
      CHECK (state IN ('asked', 'accepted', 'declined', 'cancelled', 'returned', 'done')),
    asked_at TEXT NOT NULL,
    answered_at TEXT,
    closed_at TEXT
  );
  CREATE UNIQUE INDEX handoffs_open ON handoffs(chore_id) WHERE state IN ('asked', 'accepted');
  `,
  // A weekly chore can fall on one day of the week, such as the trash on
  // Tuesday. 0 is Sunday, as in JavaScript. Null keeps the 7-day interval
  // from the last time it was done. repo.ts keeps it null for other cadences.
  `
  ALTER TABLE chores ADD COLUMN weekday INTEGER CHECK (weekday BETWEEN 0 AND 6);
  `,
  // Morning and weekly briefs (issue 25). Each one records its token counts
  // for the cost review in issue 38.
  `
  CREATE TABLE briefs (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('morning', 'weekly')),
    for_date TEXT NOT NULL,
    body TEXT NOT NULL,
    trigger TEXT NOT NULL CHECK (trigger IN ('scheduled', 'on-demand')),
    model TEXT NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX briefs_user ON briefs(user_id, kind, id);
  `,
  // When a chore runs (issue 196): between exact YYYY-MM-DD dates, or a season
  // of MM-DD days that comes every year. Null means no limit. Never both.
  `
  ALTER TABLE chores ADD COLUMN starts_on TEXT;
  ALTER TABLE chores ADD COLUMN ends_on TEXT CHECK (ends_on IS NULL OR starts_on IS NULL OR starts_on <= ends_on);
  ALTER TABLE chores ADD COLUMN season_from TEXT;
  ALTER TABLE chores ADD COLUMN season_to TEXT CHECK (
    (season_from IS NULL) = (season_to IS NULL)
    AND (season_from IS NULL OR (starts_on IS NULL AND ends_on IS NULL))
  );
  `,
  // Tags on chores (issue 199). The minimum evening becomes the one built-in
  // tag, with the point it always paid. A deleted tag is archived and keeps its
  // chore_tags rows, so undo brings it back to the same chores. DROP COLUMN
  // changes chores in place. Nothing drops the table, so nothing cascades, and
  // every other column stays whatever else main has added.
  `
  CREATE TABLE tags (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 0 CHECK (points BETWEEN 0 AND 3),
    goes_first INTEGER NOT NULL DEFAULT 0 CHECK (goes_first IN (0, 1)),
    builtin INTEGER NOT NULL DEFAULT 0 CHECK (builtin IN (0, 1)),
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
    CHECK (builtin = 0 OR archived = 0)
  );
  CREATE UNIQUE INDEX tags_name ON tags(name COLLATE NOCASE) WHERE archived = 0;
  CREATE TABLE chore_tags (
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (chore_id, tag_id)
  );
  CREATE INDEX chore_tags_tag ON chore_tags(tag_id);
  INSERT INTO tags (name, color, points, goes_first, builtin) VALUES ('Minimum', '#2e6fab', 1, 1, 1);
  INSERT INTO chore_tags (chore_id, tag_id)
    SELECT c.id, t.id FROM chores c JOIN tags t ON t.builtin = 1 WHERE c.minimum = 1;
  ALTER TABLE chores DROP COLUMN minimum;
  `,
  // The day a task is due by (issue 197), as YYYY-MM-DD. A chore with cadence
  // 'once' is a task, so the ones already here need no change. Its starts_on is
  // the day it first shows. A repeating chore has no due_on.
  `
  ALTER TABLE chores ADD COLUMN due_on TEXT CHECK (
    due_on IS NULL OR (cadence = 'once' AND (starts_on IS NULL OR starts_on <= due_on))
  );
  `,
  // Plans (issue 201): an event, and the tasks to do for it. A task in a plan
  // always has a due day. due_offset counts it from the event, and is null for
  // an exact date. show_days before it is the day it shows, so starts_on and
  // due_on always hold the real days and every other rule reads only those. A
  // removed plan is archived, like its tasks, so the link never dangles.
  //
  // batch_id is the id of the first history entry of one action that made
  // several. Null for an action that made one, as for every entry so far.
  `
  CREATE TABLE plans (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    kind TEXT NOT NULL
      CHECK (kind IN ('trip', 'birthday', 'holiday', 'visitors', 'school', 'other')),
    event_on TEXT NOT NULL,
    ends_on TEXT NOT NULL,
    closed_at TEXT,
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
    created_at TEXT NOT NULL,
    CHECK (event_on <= ends_on)
  );
  ALTER TABLE chores ADD COLUMN plan_id INTEGER REFERENCES plans(id) CHECK (
    plan_id IS NULL OR (cadence = 'once' AND due_on IS NOT NULL)
  );
  ALTER TABLE chores ADD COLUMN due_offset INTEGER CHECK (due_offset IS NULL OR plan_id IS NOT NULL);
  ALTER TABLE chores ADD COLUMN show_days INTEGER CHECK (
    (show_days IS NULL) = (plan_id IS NULL) AND (show_days IS NULL OR show_days >= 0)
  );
  CREATE INDEX chores_plan ON chores(plan_id) WHERE plan_id IS NOT NULL;
  ALTER TABLE history ADD COLUMN batch_id INTEGER REFERENCES history(id);
  CREATE INDEX history_batch ON history(batch_id) WHERE batch_id IS NOT NULL;
  `,
  // One chore or task waits for another (issue 200). chore_id can't start until
  // waits_for_id is done. repo.ts refuses a link that would make a circle. A
  // removed chore keeps its links, so undo brings them back with it. late_days is
  // how many days late waits_for_id has run since the link was made. The waiting
  // task's dates already moved for it, so a second late task adds nothing.
  `
  CREATE TABLE chore_waits (
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    waits_for_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    late_days INTEGER NOT NULL DEFAULT 0 CHECK (late_days >= 0),
    created_at TEXT NOT NULL,
    PRIMARY KEY (chore_id, waits_for_id),
    CHECK (chore_id != waits_for_id)
  );
  CREATE INDEX chore_waits_for ON chore_waits(waits_for_id);
  `,
  // Events Cody looked at, and the ones it offers to make a plan for (issue 206).
  // It holds no title: event_id is Google's ID, shared by every copy of an event
  // and every year of one that repeats. kind 'none' is an event that needs no
  // plan, kept so it is never sorted twice. event_on follows the calendar until
  // there is a plan. From then on it is the day the plan knows about, so another
  // day on the calendar means the event moved.
  //
  // draft is a PlanDraft as JSON, for someone who chose "Draft a plan". It goes
  // when the offer is answered. event_offer_people is what one person did: said
  // "Not this one", and the family day their brief named it. Rows come and go with
  // the calendar, so AUTOINCREMENT keeps an old id from meaning a new event.
  `
  CREATE TABLE event_offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL
      CHECK (kind IN ('trip', 'birthday', 'holiday', 'visitors', 'school', 'none')),
    event_on TEXT NOT NULL,
    plan_id INTEGER REFERENCES plans(id),
    draft TEXT,
    draft_tries INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    CHECK (draft IS NULL OR plan_id IS NULL)
  );
  CREATE UNIQUE INDEX event_offers_plan ON event_offers(plan_id) WHERE plan_id IS NOT NULL;
  CREATE TABLE event_offer_people (
    offer_id INTEGER NOT NULL REFERENCES event_offers(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hidden_at TEXT,
    told_on TEXT,
    PRIMARY KEY (offer_id, user_id)
  );
  `,
  // Plan templates (issue 203): lists of tasks to start a plan from. due_offset
  // counts from the event's first day, or from its last when from_end is 1. steps
  // is a JSON list of texts. tag_ids and waits_for are JSON lists of ids and of
  // positions, read and written whole with the task. A deleted tag's id stays in
  // tag_ids, so undo brings it back. A removed template is archived, and a plan
  // keeps the link to the one it came from. The last part writes the six starters.
  `
  CREATE TABLE plan_templates (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    kind TEXT NOT NULL
      CHECK (kind IN ('trip', 'birthday', 'holiday', 'visitors', 'school', 'other')),
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
    created_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX plan_templates_title ON plan_templates(title COLLATE NOCASE)
    WHERE archived = 0;
  CREATE TABLE plan_template_tasks (
    template_id INTEGER NOT NULL REFERENCES plan_templates(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    title TEXT NOT NULL,
    due_offset INTEGER NOT NULL,
    from_end INTEGER NOT NULL CHECK (from_end IN (0, 1)),
    show_days INTEGER NOT NULL CHECK (show_days >= 0),
    estimate_minutes INTEGER,
    steps TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(steps)),
    tag_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tag_ids)),
    waits_for TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(waits_for)),
    PRIMARY KEY (template_id, position)
  );
  ALTER TABLE plans ADD COLUMN template_id INTEGER REFERENCES plan_templates(id);
  ${starterTemplatesSql()}
  `,
  // Every list of chores looks for the waits someone took off, so that days spent
  // waiting don't count as late. This keeps it from reading the whole history.
  `
  CREATE INDEX history_unwait ON history(entity_id) WHERE action = 'unwait';
  `,
  // Off is no longer a thinking level, because no model on offer could honour
  // it. A saved one becomes the nearest level. The model stays as it was.
  // Messages and runs keep what they recorded.
  `
  UPDATE settings SET value = '"low"' WHERE key = 'chatEffort' AND value = '"off"';
  UPDATE chat_conversations SET effort = 'low' WHERE effort = 'off';
  `,
  // One row for each Sunday reset someone finished (issue 110). week_of is the
  // Monday it planned. session is a random id from the browser, so a save sent
  // twice counts once. What people said is never here.
  `
  CREATE TABLE weekly_resets (
    id INTEGER PRIMARY KEY,
    session TEXT NOT NULL UNIQUE,
    week_of TEXT NOT NULL,
    done_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    done_at TEXT NOT NULL,
    changes INTEGER NOT NULL,
    note_id INTEGER REFERENCES notes(id) ON DELETE SET NULL
  );
  CREATE INDEX weekly_resets_week ON weekly_resets(week_of);
  `,
  // What Cody made, and who has checked it (issue 109). made_from is where Cody was,
  // null for a person's own work. made_by is who it worked for, and created_at says
  // when. made_guess is a JSON list of the fields Cody filled in without being told.
  // checked_at is null until a person has looked. An area can be removed now, and it
  // is archived so undo brings it back.
  //
  // tell_sessions has one row for each long talk someone saved, so a save sent twice
  // counts once. What they said is never here.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data.
  // It shows a removed area again, and changes nothing else.
  //
  // The last part fills in what is here already, from the history. All of it was
  // approved on a screen or asked for by name, so it counts as checked.
  `
  ${["chores", "areas", "plans", "notes"]
    .map(
      (table) => `
  ALTER TABLE ${table} ADD COLUMN made_from TEXT
    CHECK (made_from IN ('tell', 'reset', 'chat', 'plan'));
  ALTER TABLE ${table} ADD COLUMN made_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
  ALTER TABLE ${table} ADD COLUMN made_guess TEXT;
  ALTER TABLE ${table} ADD COLUMN checked_at TEXT;
  ALTER TABLE ${table} ADD COLUMN checked_by INTEGER REFERENCES users(id) ON DELETE SET NULL;`,
    )
    .join("")}
  ALTER TABLE areas ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1));
  CREATE TABLE tell_sessions (
    id INTEGER PRIMARY KEY,
    session TEXT NOT NULL UNIQUE,
    done_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    done_at TEXT NOT NULL,
    saved TEXT NOT NULL CHECK (json_valid(saved))
  );
  CREATE TEMP TABLE made AS
    SELECT h.entity, h.entity_id, h.actor_id, h.at,
      CASE
        WHEN h.entity = 'plan' OR EXISTS (
          SELECT 1 FROM history p WHERE p.id = h.batch_id AND p.entity = 'plan'
        ) THEN 'plan'
        WHEN EXISTS (
          SELECT 1 FROM history r WHERE r.entity = 'reset' AND r.id > h.id
            AND r.actor_id IS h.actor_id
            AND abs(julianday(r.at) - julianday(h.at)) * 86400 < 5
        ) THEN 'reset'
        WHEN h.entity = 'note' OR EXISTS (
          SELECT 1 FROM agent_runs a WHERE a.kind = 'chat' AND a.user_id IS h.actor_id
            AND julianday(h.at) BETWEEN julianday(a.started_at)
              AND julianday(a.started_at) + (a.duration_ms + 2000) / 86400000.0
        ) THEN 'chat'
        ELSE 'tell'
      END AS made_from
    FROM history h
    WHERE h.via = 'cody' AND h.action = 'create'
      AND h.entity IN ('chore', 'area', 'plan', 'note');
  ${[
    ["chores", "chore"],
    ["areas", "area"],
    ["plans", "plan"],
    ["notes", "note"],
  ]
    .map(
      ([table, entity]) => `
  UPDATE ${table} SET made_from = m.made_from, made_by = m.actor_id,
      checked_at = m.at, checked_by = m.actor_id
    FROM temp.made m WHERE m.entity = '${entity}' AND m.entity_id = ${table}.id;`,
    )
    .join("")}
  DROP TABLE temp.made;
  `,
  // Evenings (step 3 of docs/redesign/PLAN.md). usual_evenings has a person's own time
  // for each weekday, 0 for Sunday. A weekday with no row has the default.
  //
  // evenings has one row for a person's list on one day. picked is 1 once Cody has filled
  // it, and changed is 1 when they set the time for that evening by hand. evening_chores
  // is the list. how is 'picked' by Cody, 'added' by the person, or 'put_off' once they
  // said not tonight. place keeps the order.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data.
  `
  CREATE TABLE usual_evenings (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
    minutes INTEGER NOT NULL CHECK (minutes BETWEEN 5 AND 180),
    PRIMARY KEY (user_id, weekday)
  );
  CREATE TABLE evenings (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    minutes INTEGER NOT NULL CHECK (minutes BETWEEN 5 AND 180),
    changed INTEGER NOT NULL DEFAULT 0,
    picked INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, date)
  );
  CREATE TABLE evening_chores (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    how TEXT NOT NULL CHECK (how IN ('picked', 'added', 'put_off')),
    place INTEGER NOT NULL,
    PRIMARY KEY (user_id, date, chore_id)
  );
  CREATE INDEX evening_chores_chore ON evening_chores(chore_id, date);
  `,
  // Turns, "Not tonight" and the Sunday question (step 4 of docs/redesign/PLAN.md).
  //
  // who_does says who each round of a chore belongs to. With 'turns', turns_at is when the
  // turns began: until someone does the chore after that, it is still with the person who
  // had it. moved_to is the day someone moved this round to, and moved_at is when they did.
  // Doing the chore ends the round, so an older move no longer counts.
  //
  // slip_answers keeps what a person answered when Cody asked about a chore that kept
  // waiting. The evenings before that day no longer count.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data. It
  // shows such a chore to its owner, on the day it would have had.
  `
  ALTER TABLE chores ADD COLUMN who_does TEXT NOT NULL DEFAULT 'owner'
    CHECK (who_does IN ('owner', 'turns', 'either'));
  ALTER TABLE chores ADD COLUMN turns_at TEXT;
  ALTER TABLE chores ADD COLUMN moved_to TEXT;
  ALTER TABLE chores ADD COLUMN moved_at TEXT;
  CREATE TABLE slip_answers (
    id INTEGER PRIMARY KEY,
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    answered_on TEXT NOT NULL,
    answer TEXT NOT NULL CHECK (answer IN ('keep', 'less', 'date', 'ask', 'drop'))
  );
  CREATE INDEX slip_answers_chore ON slip_answers(chore_id, answered_on);
  `,
  // The list's own views (docs/redesign). user_id is who a view is for, and null means
  // everyone. filters is JSON with only what differs from the whole list. A deleted view
  // stays as an archived row, so undo can bring it back.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data.
  `
  CREATE TABLE list_views (
    id INTEGER PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    filters TEXT NOT NULL,
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
  );
  `,
  // Pausing the house (step 10 of docs/redesign/PLAN.md). Both days are inside. who_id is
  // whose chores stand still, and null means everyone's. pause_chores has the chores that
  // stand still, so one that somebody adds later carries on. A pause somebody took back
  // stays as an archived row.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data. It
  // shows the chores as if nobody had paused the house.
  `
  CREATE TABLE pauses (
    id INTEGER PRIMARY KEY,
    starts_on TEXT NOT NULL,
    ends_on TEXT NOT NULL CHECK (ends_on >= starts_on),
    who_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    plan_id INTEGER REFERENCES plans(id) ON DELETE SET NULL,
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
  );
  CREATE TABLE pause_chores (
    pause_id INTEGER NOT NULL REFERENCES pauses(id) ON DELETE CASCADE,
    chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    PRIMARY KEY (pause_id, chore_id)
  );
  `,
  // The town the weather in the pictures is for. One row at most, for the whole family. The
  // numbers are rounded to 0.02 degrees. The weather itself is never stored.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data.
  `
  CREATE TABLE weather_town (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL,
    region TEXT,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL
  );
  `,
  // The mountains and tide stations on the weather page. They belong to the whole family. The
  // numbers are rounded to 0.02 degrees, elevation is in feet, and station is NOAA's number.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data.
  `
  CREATE TABLE weather_places (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('mountain', 'water')),
    name TEXT NOT NULL,
    region TEXT,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    elevation INTEGER,
    station TEXT,
    zone TEXT NOT NULL
  );
  `,
  // Which notifications about the monthly limit went out (issue 144). A person hears about
  // each share of the limit once a month. month is YYYY-MM in the family's timezone.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data.
  `
  CREATE TABLE cost_alerts (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    month TEXT NOT NULL,
    percent INTEGER NOT NULL,
    sent_at TEXT NOT NULL,
    PRIMARY KEY (user_id, month, percent)
  );
  `,
  // The grocery list (issue 50). A phone changes it with no signal and sends each change
  // later, so an item has a key the phone made up, and grocery_ops has every change that is
  // done already, with the item it was about. A row stays when somebody bought it: the days
  // things were bought say how often they run out. Nothing says who added or bought it. Only
  // the history does, because undo needs it.
  //
  // grocery_words is where somebody moved an item by hand, for the next time. grocery_state
  // counts the changes, so an open phone asks every few seconds and gets an answer only when
  // there is something new.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data.
  `
  CREATE TABLE grocery_stores (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
  );
  CREATE TABLE grocery_items (
    id INTEGER PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    rev INTEGER NOT NULL,
    name TEXT NOT NULL,
    word TEXT NOT NULL,
    amount TEXT NOT NULL DEFAULT '',
    section TEXT NOT NULL,
    store_id INTEGER REFERENCES grocery_stores(id) ON DELETE SET NULL,
    state TEXT NOT NULL CHECK (state IN ('open', 'cart', 'cleared', 'removed')),
    bought_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX grocery_items_state ON grocery_items(state, bought_at);
  CREATE TABLE grocery_words (
    word TEXT PRIMARY KEY,
    section TEXT NOT NULL,
    store_id INTEGER REFERENCES grocery_stores(id) ON DELETE SET NULL
  );
  CREATE TABLE grocery_ops (
    key TEXT PRIMARY KEY,
    item_id INTEGER REFERENCES grocery_items(id) ON DELETE CASCADE,
    at TEXT NOT NULL
  );
  CREATE TABLE grocery_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version INTEGER NOT NULL
  );
  INSERT INTO grocery_state (id, version) VALUES (1, 1);
  `,
  // Dinners (issue 51). meals has the ones the family usually makes. ingredients is JSON, a
  // list of names and amounts. dinners has one row for each day that ever had a plan, and
  // kind is null while the evening is open. A person's own dinner points at meals, so a new
  // name shows everywhere. Nothing says who cooked, and nothing says whether it was made.
  //
  // food_rules is what the family avoids, in their own words. One row at most.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data.
  `
  CREATE TABLE meals (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    ingredients TEXT NOT NULL DEFAULT '[]',
    minutes INTEGER CHECK (minutes BETWEEN 1 AND 600),
    effort TEXT NOT NULL CHECK (effort IN ('easy', 'some', 'lots')),
    link TEXT,
    careful TEXT,
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
    created_at TEXT NOT NULL
  );
  CREATE TABLE dinners (
    id INTEGER PRIMARY KEY,
    day TEXT NOT NULL UNIQUE,
    kind TEXT CHECK (kind IN ('meal', 'leftovers', 'takeout')),
    meal_id INTEGER REFERENCES meals(id) ON DELETE SET NULL
  );
  CREATE INDEX dinners_meal ON dinners(meal_id, day);
  CREATE TABLE food_rules (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    avoid TEXT NOT NULL
  );
  `,
  // "Your brief". One row for each person and each brief they changed. choices is JSON, with
  // null for everything that is as Cody does it. The mode and the time stay in settings, where
  // the family's own are. scheduled_at is when somebody last changed the days or the times, so
  // a day picked on Wednesday never sends Tuesday's brief.
  //
  // A brief's sources are the web pages behind its topics, as JSON.
  //
  // This only adds, so the version tagged before-redesign still runs on the same data.
  `
  CREATE TABLE brief_forms (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('morning', 'weekly')),
    choices TEXT NOT NULL,
    scheduled_at TEXT,
    UNIQUE (user_id, kind)
  );
  ALTER TABLE briefs ADD COLUMN sources TEXT;
  `,
  // Rich briefs. blocks is JSON: the text as Cody wrote it, and each card with what it said
  // then. It is null for a plain brief and for every one from before. body stays plain text,
  // with the words of the cards in it, so the version before this one can still read them all.
  `
  ALTER TABLE briefs ADD COLUMN blocks TEXT;
  `,
  // Which snow each person heard about, so nobody hears about it twice. Only times, and no
  // place and no forecast.
  `
  CREATE TABLE snow_alerts (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    sent_at TEXT NOT NULL
  );
  CREATE INDEX snow_alerts_user ON snow_alerts(user_id, ends_at);
  `,
  // Feedback about the app, as its writer approved it for a public page. `waiting` until GitHub
  // has it, `sent` while its issue is open, then `done` or `dropped`. What they typed first
  // isn't here.
  `
  CREATE TABLE feedback (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    labels TEXT NOT NULL,
    same_as INTEGER,
    issue INTEGER,
    url TEXT,
    state TEXT NOT NULL CHECK (state IN ('waiting', 'sent', 'done', 'dropped')),
    created_at TEXT NOT NULL
  );
  CREATE INDEX feedback_state ON feedback(state);
  `,
  // A description, in a person's own words. And shared_id, for a chore several people do, each
  // for themselves: every copy has the id of the first one. See together.ts.
  `
  ALTER TABLE chores ADD COLUMN description TEXT;
  ALTER TABLE chores ADD COLUMN shared_id INTEGER REFERENCES chores(id) ON DELETE SET NULL;
  CREATE INDEX chores_shared ON chores(shared_id);
  `,
  // The names of the screenshots that go with feedback, as JSON. The pictures are files beside
  // the database, so no backup has them.
  `
  ALTER TABLE feedback ADD COLUMN files TEXT NOT NULL DEFAULT '[]';
  `,
  // A person's own notes. One without an owner is what Cody knows, and everybody sees it. One with
  // an owner is theirs alone until they share it.
  `
  ALTER TABLE notes ADD COLUMN owner_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
  ALTER TABLE notes ADD COLUMN shared INTEGER NOT NULL DEFAULT 0 CHECK (shared IN (0, 1));
  ALTER TABLE notes ADD COLUMN label TEXT;
  ALTER TABLE notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1));
  CREATE INDEX notes_owner ON notes(owner_id);
  `,
  // What Cody found in a person's note and they haven't answered, as JSON.
  `
  ALTER TABLE notes ADD COLUMN finds TEXT;
  `,
  // back_on is the day somebody wants to see a note again. left_off is a line about what they were
  // in the middle of. kept_at is when they last said to keep a note. for_reset brings an idea into
  // the next Sunday reset, where everybody sees its name.
  `
  ALTER TABLE notes ADD COLUMN back_on TEXT;
  ALTER TABLE notes ADD COLUMN left_off INTEGER NOT NULL DEFAULT 0 CHECK (left_off IN (0, 1));
  ALTER TABLE notes ADD COLUMN kept_at TEXT;
  ALTER TABLE notes ADD COLUMN for_reset INTEGER NOT NULL DEFAULT 0 CHECK (for_reset IN (0, 1));
  `,
  // A note's photos are in the database, so a backup has them and nothing else needs to keep up.
  // words is what Cody read in one, once somebody asked. A removed one stays for Undo until the
  // daily job deletes it. chore_id is the chore a note is for.
  `
  CREATE TABLE note_photos (
    id INTEGER PRIMARY KEY,
    note_id INTEGER NOT NULL REFERENCES notes(id),
    type TEXT NOT NULL,
    data BLOB NOT NULL,
    words TEXT,
    created_at TEXT NOT NULL,
    removed_at TEXT
  );
  CREATE INDEX note_photos_note ON note_photos(note_id);
  ALTER TABLE notes ADD COLUMN chore_id INTEGER REFERENCES chores(id);
  CREATE INDEX notes_chore ON notes(chore_id);
  `,
];

export function openDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  migrate(db);
  return db;
}

/** Run the migrations the database has not run yet, up to `target`. Tests pass a lower target. */
export function migrate(db: Db, target = MIGRATIONS.length): void {
  const row = db.prepare("PRAGMA user_version").get() as { user_version: number };
  for (let version = row.user_version; version < target; version++) {
    const migration = MIGRATIONS[version] as string | Rebuild;
    if (typeof migration === "string") {
      transaction(db, () => {
        db.exec(migration);
        db.exec(`PRAGMA user_version = ${version + 1}`);
      });
    } else {
      rebuildTable(db, migration.rebuild, version + 1);
    }
  }
}

/**
 * Steps from https://www.sqlite.org/lang_altertable.html#otheralter. The
 * foreign_keys pragma does nothing inside a transaction, so it changes here,
 * outside one.
 */
function rebuildTable(db: Db, sql: string, version: number): void {
  const { foreign_keys: before } = db.prepare("PRAGMA foreign_keys").get() as {
    foreign_keys: number;
  };
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    transaction(db, () => {
      // Count what was broken already, so an old stray row can't stop the app
      // from starting. Only a key this migration breaks rolls it back.
      const broken = () => db.prepare("PRAGMA foreign_key_check").all().length;
      const already = broken();
      db.exec(sql);
      const now = broken();
      if (now > already) {
        throw new Error(`Migration ${version} broke ${now - already} foreign keys`);
      }
      db.exec(`PRAGMA user_version = ${version}`);
    });
  } finally {
    db.exec(`PRAGMA foreign_keys = ${before ? "ON" : "OFF"}`);
  }
}

/** Run `fn` in a transaction. Any throw rolls back every write inside it. */
export function transaction<T>(db: Db, fn: () => T): T {
  // Inside another transaction, use a savepoint so the inner work can roll
  // back on its own. Undo relies on this: it replays ordinary writes, each of
  // which opens its own transaction, inside one outer transaction.
  if (db.isTransaction) {
    const name = `sp_${++savepoints}`;
    db.exec(`SAVEPOINT ${name}`);
    try {
      const result = fn();
      db.exec(`RELEASE ${name}`);
      return result;
    } catch (error) {
      db.exec(`ROLLBACK TO ${name}`);
      db.exec(`RELEASE ${name}`);
      throw error;
    }
  }
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

let savepoints = 0;
