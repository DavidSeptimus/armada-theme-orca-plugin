// Moves times stored in a stopped Orca's profile into the past, for the pictures: their
// script makes in a minute what is to look like days of work. Only ever used on the throwaway
// profile of scripts/hidden-orca.mjs.
//
// How Orca stores this is its own business, so this knows no table or column: any number, on its
// own or in JSON, that is a time in milliseconds within a step is moved. Written against 1.4.323.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

// The bots' items, and the chats
const DATABASES = ["bot-items.sqlite", "agent-session-domain.db"];

/** Records which times belong to which step. A step lasts until the next one begins. */
export function timeline() {
  const steps = [];
  let applied;
  return {
    /** From here on, what is made is `age` ms old. */
    begin(age) {
      steps.push({ from: Date.now(), age });
    },

    /**
     * Moves each step's times so that its end is its age before now. When that was done before,
     * moves them on by the time since, so that the ages are the same again.
     */
    apply(profileDir) {
      const now = Date.now();
      if (applied) {
        // What was made since, such as when a chat was read, becomes now: left as it is, it would
        // come before the newest of the rest, and what was read would be unread again
        const since = now - applied.at;
        moveAll(profileDir, (time) => (time >= applied.oldest && time < now ? Math.min(time + since, now) : time));
        applied = { at: now, oldest: applied.oldest + since };
        return;
      }
      const spans = steps.map(({ from, age }, index) => {
        const to = steps[index + 1]?.from ?? now;
        return { from, to, shift: age === 0 ? 0 : now - age - to };
      });
      const move = (time) => {
        const span = spans.find(({ from, to }) => time >= from && time < to);
        return span ? time + span.shift : time;
      };
      moveAll(profileDir, move);
      applied = { at: now, oldest: Math.min(...spans.map(({ from, shift }) => from + shift)) };
    },
  };
}

function moveAll(profileDir, move) {
  for (const name of DATABASES) moveTimes(join(profileDir, name), move);
}

function moveTimes(path, move) {
  if (!existsSync(path)) throw new Error(`Orca no longer keeps ${path}. See scripts/backdate.mjs.`);
  const database = new DatabaseSync(path);
  try {
    database.function("moved", (value) => {
      if (typeof value === "number") return move(value);
      if (typeof value !== "string" || !/^[[{]/.test(value)) return value;
      // A whole number of 13 digits that is a JSON value, not part of an id
      return value.replace(/(?<=[:,[]\s*)\d{13}(?=[\s,}\]])/g, (time) => String(move(Number(time))));
    });
    let changes = 0;
    database.exec("BEGIN");
    const tables = database.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND sql NOT LIKE 'CREATE VIRTUAL%' AND name NOT LIKE 'sqlite_%'").all();
    for (const { name: table } of tables) {
      for (const { name: column, hidden } of database.prepare(`PRAGMA table_xinfo("${table}")`).all()) {
        if (hidden) continue; // Generated from another column
        const update = `UPDATE "${table}" SET "${column}" = moved("${column}") WHERE "${column}" IS NOT moved("${column}")`;
        changes += Number(database.prepare(update).run().changes);
      }
    }
    database.exec("COMMIT");
    if (changes === 0) throw new Error(`No times to move in ${path}. See scripts/backdate.mjs.`);
  } finally {
    database.close();
  }
}
