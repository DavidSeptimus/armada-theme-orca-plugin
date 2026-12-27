// Moves times stored in a stopped Orca's profile into the past, for the bot chat picture: its
// script makes in a minute what is to look like days of work. Only ever used on the throwaway
// profile of scripts/hidden-orca.mjs.
//
// How Orca stores this is its own business, so this knows no table or column: any number, on its
// own or in JSON, that is a time in milliseconds within a step is moved. Written against 1.4.323.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

// The bots' items, and the chats
const DATABASES = ["bot-items.sqlite", "agent-session-domain.db"];

/** Records which times belong to which step. A step lasts until the next one begins. */
export function timeline() {
  const steps = [];
  return {
    /** From here on, what is made is `age` ms old. */
    begin(age) {
      steps.push({ from: Date.now(), age });
    },

    /** Moves each step's times so that its end is its age before now. */
    apply(profileDir) {
      const now = Date.now();
      const spans = steps.map(({ from, age }, index) => {
        const to = steps[index + 1]?.from ?? now;
        return { from, to, shift: age === 0 ? 0 : now - age - to };
      });
      const move = (time) => {
        const span = spans.find(({ from, to }) => time >= from && time < to);
        return span ? time + span.shift : time;
      };
      for (const name of DATABASES) moveTimes(join(profileDir, name), move);
    },
  };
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
