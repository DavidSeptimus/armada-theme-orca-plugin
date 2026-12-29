// The invented port team in the left sidebar of the pictures: its bots with their chats and items,
// and the projects below them. capture-screenshots.mjs creates all of it in the second Orca, and
// fake-claude.mjs answers each chat's messages with the replies here. Nothing in it is real.
//
// Each `age` is how long ago the thing last changed, when a picture is taken. A picture comes up
// to AGES_HOLD after the ages are set, and none of the times it shows changes within that.
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
export const AGES_HOLD = 45_000;

const berthReply = `Not at 14:00: *Juniper Bay* has berth 3 until 17:00. **Berth 4** is free, and long enough for her 210 m:

| Berth | Longest vessel | Free from | At 14:00 on Thursday |
| ----- | -------------- | --------- | -------------------- |
| 3     | 240 m          | 17:00     | Taken                |
| 4     | 320 m          | 12:00     | **Free**             |
`;

const movedReply = `Moved, and \`schedule.move\` found no clash:

\`\`\`ts
schedule.move("Northern Tern", { berth: 4, arrival: "Thu 14:00" });
// { ok: true, berth: 4, heldUntil: "Thu 22:00" }
\`\`\`

- **Pilot:** boards at 13:15, no longer 08:15
- **Cranes:** the first gang starts at 14:30
- **Tide:** high water is at 15:40, with \`1.2 m\` to spare under the keel

The new times are in the [Thursday plan](plans/thursday.md).
`;

/** The open chat, as a message, its reply and its age. The items below agree with it. */
export const CONVERSATION = [
  ["*Northern Tern* is now due Thursday at 14:00, not 09:00. Can she keep berth 3?", berthReply, 6 * MINUTE],
  ["Good, move her to berth 4. What should I tell the crew?", movedReply, 2.1 * MINUTE],
];

// Each chat is [title, message, reply, age]; the sidebar shows a bot's latest reply. The first chat of the first bot is the open one, and its messages
// are CONVERSATION. An item's `status` is one Orca's CLI takes; `in` is the title of its chat.
// Automations are made paused, so none of them ever runs. A bot with a `homeAge` was
// first opened that long ago, and all but its newest chat are read; the others' Home Chats have no
// time in Orca either.
export const BOTS = [
  {
    name: "Berth planner",
    avatar: "mascot:E1",
    color: "#3b82f6",
    homeAge: 5 * DAY,
    chats: [
      ["Northern Tern"],
      ["Winter timetable", "Draft the January berth timetable.", "The first draft is ready.", 2.2 * HOUR],
      ["Berth 2 repairs", "Which bookings does the fender repair at berth 2 touch?", "Only one, on Tuesday.", 1.1 * DAY],
    ],
    automations: [
      ["Morning berth list", "07:00", "Send the day's berth list."],
      ["Evening tide check", "18:00", "Check tomorrow's arrivals against the tide."],
    ],
    items: [
      { title: "Send the Wednesday berth list", status: "done", age: 1 * DAY, in: "Winter timetable" },
      { title: "Book Juniper Bay at berth 3", status: "done", age: 21 * HOUR, in: "Winter timetable" },
      { title: "Move Calla Rose to berth 1", status: "done", age: 9 * HOUR, in: "Winter timetable" },
      { title: "Share the December plan", status: "done", age: 6 * HOUR, in: "Winter timetable" },
      { title: "Check the berth 4 cranes", status: "in-progress", age: 5 * HOUR, in: "Winter timetable" },
      { title: "Holiday cover for the desk", status: "planned", age: 4 * HOUR, in: "Winter timetable" },
      { title: "Compare December delays", status: "planned", age: 4 * HOUR, in: "Winter timetable" },
      { title: "Add night arrivals", status: "planned", age: 3 * HOUR, in: "Winter timetable" },
      { title: "Fender parts for berth 2", status: "waiting", age: 2 * DAY, note: "The supplier's delivery date", in: "Berth 2 repairs" },
      { title: "Draft the January timetable", status: "in-progress", age: 2 * HOUR, in: "Winter timetable" },
      {
        title: "Close berth 2 for repairs",
        status: "needs-you",
        age: 1 * DAY,
        comment: "The fender repair takes two days and touches one booking.",
        ask: "Close berth 2 on Monday or on Wednesday?",
        options: ["Monday", "Wednesday"],
        in: "Berth 2 repairs",
      },
      { title: "Move Northern Tern to berth 4", status: "done", age: 2 * MINUTE, in: "Northern Tern" },
      { title: "Confirm the 13:15 pilot", status: "waiting", age: 1 * MINUTE, note: "The pilot office's answer", in: "Northern Tern" },
      { title: "Update the Thursday plan", status: "in-progress", age: 1.2 * MINUTE, in: "Northern Tern" },
      {
        title: "Second crane gang, Thursday",
        status: "needs-you",
        age: 0,
        comment: "It would have Northern Tern unloaded by 20:00.",
        ask: "Book a second crane gang for Thursday?",
        options: ["Book it", "One gang is enough"],
        in: "Northern Tern",
      },
    ],
  },
  {
    name: "Tide watch",
    avatar: "mascot:H1",
    color: "#14b8a6",
    chats: [
      ["January tide tables", "Check the January tide tables.", "January has no gaps.", 5 * HOUR],
    ],
  },
  {
    name: "Release desk",
    avatar: "mascot:M1",
    color: "#a855f7",
    chats: [
      ["Harbor 2.4 notes", "Write the release notes for Harbor 2.4.", "The notes are ready to read.", 20 * HOUR],
    ],
  },
  {
    name: "Port billing",
    avatar: "mascot:Q1",
    color: "#f59e0b",
    chats: [["December invoices", "Prepare the December invoices.", "One late fee is open.", 3.1 * DAY]],
    items: [
      {
        title: "Late fee for Calla Rose",
        status: "needs-you",
        age: 3 * DAY,
        comment: "She left berth 1 three hours late.",
        ask: "Charge Calla Rose the late fee?",
        options: ["Charge it", "Waive it"],
        in: "December invoices",
      },
    ],
  },
];

/** The agent chat in harbor's own checkout, the workspace open in every picture but the bot chat. */
export const HARBOR_CHAT_AGE = 12 * MINUTE;

const TIDE_TASK = "Take the tide into account when booking a berth.";

// The sample project is in the sidebar already; these workspaces are added to it. The others are
// empty repositories. `status` is a column of Orca's workspace board, and `agent` a chat to start.
export const PROJECTS = [
  {
    name: "harbor",
    workspaces: [
      { name: "tide-windows", status: "in-progress", agent: TIDE_TASK, age: 3 * HOUR },
      { name: "night-arrivals", status: "in-review", age: 40 * MINUTE },
    ],
  },
  { name: "tide-tables", workspaces: [{ name: "january-data", status: "in-review", age: 6 * HOUR }] },
  { name: "port-billing", workspaces: [{ name: "late-fees", status: "in-progress", age: 2 * DAY }] },
];

const REPLIES = [
  ...CONVERSATION,
  ...BOTS.flatMap((bot) => bot.chats.filter(([, message]) => message).map(([, message, reply]) => [message, reply])),
  [TIDE_TASK, "Booking now waits for enough water."],
];

/**
 * The reply to a message to one of the bots or workspaces here, or undefined for any other. Orca
 * may put notes of its own around what was typed.
 */
export const replyTo = (message) => REPLIES.find(([asked]) => message.includes(asked))?.[1];
