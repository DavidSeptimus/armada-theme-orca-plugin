// Captures the screenshots under screenshots/ from a second, hidden copy of Orca.
//
// That copy runs on a throwaway profile with its own home folder, so it shares nothing with the
// Orca you work in, and its window is never shown. The profile switch (ORCA_E2E_USER_DATA_DIR) is
// the one Orca's own end-to-end tests use. It is not a documented option, so an Orca update may
// break this script; nothing else in the plugin depends on it.
//
//   npm run screenshots [-- dark|light] [bot-chat]
//
// Armada's pictures go to screenshots/ and Armada Light's to screenshots/light/, under the same
// names. Each theme gets a second Orca of its own, started from an empty profile, so the two sets
// show the same window. With a name, only that theme is captured.
// With bot-chat, only that picture is taken; it needs nothing the others leave behind.
//
// macOS only. Needs Orca installed, and git. The second Orca is scripts/hidden-orca.mjs.
import { execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
import {
  checkBuilt,
  checkPlatform,
  elementWithText,
  height,
  hiddenOrca,
  openSettings,
  pluginDir,
  sleep,
  settingsPageOpen,
  THEMES,
  width,
} from "./hidden-orca.mjs";
import { timeline } from "./backdate.mjs";
import { AGES_HOLD, BOTS, CONVERSATION, HARBOR_CHAT_AGE, PROJECTS } from "./sample-bots.mjs";

const screenshotsDir = join(pluginDir, "screenshots");
const OUT_DIRS = { dark: screenshotsDir, light: join(screenshotsDir, "light") };

const second = hiddenOrca({
  // Kept outside the plugin folder: installing the plugin copies the whole folder
  workDir: join(homedir(), ".cache/armada-orca-capture"),
  // The sample project's path shows in the editor's breadcrumb, so it is one without a user name
  projectDir: process.env.CAPTURE_PROJECT_DIR ?? "/Users/Shared/harbor",
  projectDirVariable: "CAPTURE_PROJECT_DIR",
  debugPort: Number(process.env.CAPTURE_DEBUG_PORT ?? 9333),
});
const { orca, orcaFromChat, gitIn, restart, worktree, workDir, projectDir } = second;

const args = new Set(process.argv.slice(2));
const botChatOnly = args.delete("bot-chat");
const requested = [...args];
for (const name of requested) {
  if (!Object.hasOwn(THEMES, name)) throw new Error(`No theme named ${name}. Name dark or light, or neither for both, and bot-chat for that picture alone.`);
}
// CAPTURE_KEEP leaves the second Orca up after a theme, so there is no starting one for the next
if (process.env.CAPTURE_KEEP && requested.length !== 1) {
  throw new Error("CAPTURE_KEEP keeps one theme's Orca up. Name dark or light.");
}
const variants = (requested.length > 0 ? requested : Object.keys(THEMES)).map((name) => ({
  ...THEMES[name],
  outDir: OUT_DIRS[name],
}));
for (const variant of variants) checkBuilt(variant);

// Takes the text cursor's marks out of the editors: the current-line band, the caret, the
// outlined bracket pair, the boxes around other uses of the word under the caret, its tick beside
// the scrollbar, and the diff editor's revert arrow beside the caret's line. They follow wherever the caret happens to be.
const hideCursorMarks = `(() => {
  document.activeElement?.blur?.();
  if (document.getElementById("capture-tidy")) return;
  const plain = document.querySelector(".monaco-editor .line-numbers:not(.active-line-number)");
  const lineNumber = plain ? getComputedStyle(plain).color : "inherit";
  const style = document.createElement("style");
  style.id = "capture-tidy";
  style.textContent = [
    ".monaco-editor .current-line, .monaco-editor .current-line-margin, .monaco-editor .current-line-exact",
    "{ background: transparent !important; border-color: transparent !important; }",
    ".monaco-editor .bracket-match, .monaco-editor .wordHighlight, .monaco-editor .wordHighlightStrong,",
    ".monaco-editor .wordHighlightText, .monaco-editor .selectionHighlight",
    "{ background: transparent !important; border-color: transparent !important; box-shadow: none !important; }",
    // The overview ruler is where the caret's line is ticked beside the scrollbar
    ".monaco-editor .cursors-layer, .monaco-editor .decorationsOverviewRuler, .monaco-diff-editor .gutterItem",
    "{ visibility: hidden !important; }",
    ".monaco-editor .line-numbers.active-line-number { color: " + lineNumber + " !important; }",
    ".ProseMirror { caret-color: transparent !important; }",
    // Orca's notices: an update that is ready, a tip, the count of updates in the status bar.
    // They depend on the day the pictures are taken, not on the theme.
    ".notification-card-stack, [data-sonner-toaster], [data-sidebar-update-pill], [data-status-bar-attention] { display: none !important; }",
  ].join(" ");
  document.head.append(style);
})()`;

// Where the pictures of the theme being captured go
let outDir;

// Where it hovers nothing
const parkPointer = (page) =>
  page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: width / 2, y: height - 2 });

async function shoot(page, name, { withoutChatTab = false } = {}) {
  await page.evaluate(hideCursorMarks);
  if (withoutChatTab) await placeChatTab(page, false);
  await parkPointer(page);
  await page.sleep(1200);
  // One that opened since the group began
  if (await page.evaluate(`!!(${elementWithText("Later")} ?? ${elementWithText("Got it")})`)) {
    await closePrompts(page, 1000);
    await parkPointer(page);
    await page.sleep(500);
  }
  // Before the file is written, so a late picture does not replace a good one
  const taken = Date.now() - agesSetAt;
  if (!name.startsWith("settings-") && taken > AGES_HOLD) {
    throw new Error(`${name}.png was taken ${Math.round(taken / 1000)} s after its ages were set, so they may be off. Run it again.`);
  }
  await page.screenshot(join(outDir, `${name}.png`));
  console.log(`  ${name}.png, ${Math.round(taken / 1000)} s after its ages were set`);
}

async function shootFile(page, name, file) {
  orca("file", "open", file, "--worktree", worktree, "--focus");
  await page.waitFor(`document.body.innerText.includes(${JSON.stringify(file.split("/").pop())})`, file);
  await shoot(page, name, { withoutChatTab: true });
}

// Orca may scroll a diff to a change, some time after it opens. Both themes' pictures start at the
// first line, so this scrolls up until the diff has stayed there for a second.
async function scrollDiffToTop(page) {
  const atTop = `(() => {
    const editor = document.querySelector(".monaco-diff-editor .editor.modified");
    const top = editor?.getBoundingClientRect().top;
    return [...(editor?.querySelectorAll(".line-numbers") ?? [])].some(
      (line) => line.innerText.trim() === "1" && line.getBoundingClientRect().top >= top,
    );
  })()`;
  await page.waitFor(`!!document.querySelector(".monaco-diff-editor .editor.modified .line-numbers")`, "the diff editor");
  for (let checks = 0, stayed = 0; stayed < 4; checks++) {
    if (checks === 40) throw new Error("The diff does not stay at its first line");
    if (await page.evaluate(atTop)) {
      stayed++;
    } else {
      stayed = 0;
      await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: width / 2, y: height / 2, deltaX: 0, deltaY: -2000 });
    }
    await page.sleep(250);
  }
}

// What the terminal shows: git output, then the 16 terminal colors as text and as backgrounds.
// The same test the pictures of Orca's own themes use.
const terminalDemo = `
git -c color.ui=always --no-pager diff --stat
git -c color.ui=always status -sb
echo
names="black red green yellow blue magenta cyan white"
index=0
for name in $names; do printf '\\033[3%sm%-8s\\033[0m' "$index" "$name"; index=$((index + 1)); done; echo
for index in 0 1 2 3 4 5 6 7; do printf '\\033[9%sm%-8s\\033[0m' "$index" "bright$index"; done; echo
for index in 0 1 2 3 4 5 6 7; do printf '\\033[4%sm        \\033[0m' "$index"; done; echo
for index in 0 1 2 3 4 5 6 7; do printf '\\033[10%sm        \\033[0m' "$index"; done; echo
`;

function openTerminal() {
  // The stock prompt names the machine
  const command = `PS1='harbor (main) $ '; clear; sh ${join(workDir, "terminal-demo.sh")}`;
  orca("terminal", "create", "--worktree", worktree, "--title", "zsh", "--command", command, "--focus");
}

// A tab in the tab bars, by a test on its text (t)
const tab = (test) =>
  `[...document.querySelectorAll("div[role=button]")]
    .find((element) => { const t = element.innerText.trim(); return ${test}; })`;
const tabNamed = (name) => tab(`t.startsWith(${JSON.stringify(name)}) && !t.includes("(diff)")`);
const diffTab = tab(`t.includes("(diff)")`);

const menuItem = (label) =>
  `[...document.querySelectorAll("[role=menuitem]")]
    .find((element) => element.innerText.trim().split("\\n")[0] === ${JSON.stringify(label)})`;

async function tabMenu(page, tabExpression, ...labels) {
  // The first call scrolls the tab into view, and the tab bar animates that
  if (!(await page.centerOf(tabExpression))) throw new Error(`No tab matches ${tabExpression}`);
  await page.sleep(600);
  const center = await page.centerOf(tabExpression);
  for (const type of ["mousePressed", "mouseReleased"]) {
    await page.send("Input.dispatchMouseEvent", { type, ...center, button: "right", clickCount: 1 });
  }
  for (const label of labels) {
    await page.sleep(500);
    await page.clickOn(menuItem(label), label);
  }
  await page.sleep(800);
}

// The picture the listing's cover is made from (scripts/compose-cover.mjs): a file with a
// terminal below. Orca's own themes add the file's diff beside it.
async function shootCover(page) {
  await tabMenu(page, diffTab, "Close");
  await tabMenu(page, tabNamed("zsh"), "Move Tab to Split", "Down");
  orca("file", "open", "src/schedule.ts", "--worktree", worktree, "--focus");
  await page.sleep(1000);

  // The split is half and half; give the code more of the height
  const handle = await page.centerOf(`document.querySelector(".tab-group-split-resize-handle.is-horizontal")`);
  await page.drag(handle, { x: handle.x, y: Math.round(height * 0.66) });
  await shoot(page, "cover", { withoutChatTab: true });
}

// A chat with an agent. The agent is scripts/fake-claude.mjs, under the name Orca starts Claude
// Code by: it answers the question below with the same words each time, and needs no account.
const chatQuestion = "How does `book` pick a berth?";

function machineNames() {
  const names = [hostname(), hostname().split(".")[0]];
  try {
    names.push(execFileSync("scutil", ["--get", "ComputerName"], { encoding: "utf8" }).trim());
  } catch {
    // No such name set
  }
  return names;
}

// Asked while the sample data is made: the chat keeps the open workspace's card awake, so the card
// looks the same in every picture. A workspace with no chat and no terminal is dimmed, with a moon.
async function askInHarbor(times) {
  times.begin(HARBOR_CHAT_AGE);
  orca("agent", "launch", "--agent", "claude", "--surface", "chat", "--worktree", worktree, "--prompt", chatQuestion);
  await waitForAgent(orca("worktree", "show", "--worktree", worktree).worktree.id);
}

const chatSlot = `document.querySelector('[data-tab-strip-slot^="structured-agent-session"]')`;

// The chat's tab is in the tab bar only in its own picture. It is moved to the end first: Orca
// draws the lines between tabs by their order, whether one is hidden or not. New tabs open after it.
async function placeChatTab(page, shown) {
  await page.waitFor(`!!(${chatSlot})`, "the chat's tab");
  await page.evaluate(`${chatSlot}.style.display = ""`);
  const isLast = `!${chatSlot}.nextElementSibling`;
  if (!(await page.evaluate(isLast))) {
    const from = await page.centerOf(chatSlot);
    const end = await page.evaluate(`${chatSlot}.parentElement.lastElementChild.getBoundingClientRect().right`);
    await page.drag(from, { x: end - 10, y: from.y });
    await page.waitFor(isLast, "the chat's tab at the end of the tab bar", 3000);
    // The tabs slide into place
    await page.sleep(300);
  }
  if (!shown) await page.evaluate(`${chatSlot}.style.display = "none"`);
}

async function shootChat(page) {
  // The cover's terminal, and the split it is in, would take the lower third
  await tabMenu(page, tabNamed("zsh"), "Close");
  await placeChatTab(page, true);
  await page.clickOn(chatSlot, "the chat's tab");
  await page.waitFor(`document.body.innerText.includes("for the rest")`, "the reply in the chat");
  await page.waitFor(`[...document.querySelectorAll("svg")].some((svg) => svg.textContent.includes("Book it"))`, "the chart in the chat");
  await hideMachineName(page);
  await shoot(page, "chat");
}

// Closes what Orca opens over the window once an agent has answered
async function closePrompts(page, tipWait) {
  // Orca asks for a GitHub star a moment after an agent has answered
  if (await page.evaluate(`!!(${elementWithText("Later")})`)) await page.clickOn(elementWithText("Later"), "Later");
  // Orca 1.4.299 also opens a tip on what the workspace cards show, over the chat, once an agent
  // has run. Closing it opens a hint beside the sidebar's options, which closes itself in 8 s.
  // Neither opens at a set time, so each is waited for, the tip for `tipWait` ms; an Orca without it costs the wait.
  const tipOpened = await page.waitFor(`!!(${elementWithText("Got it")})`, "the cards tip", tipWait).then(
    () => true,
    () => false,
  );
  if (tipOpened) {
    await page.clickOn(elementWithText("Got it"), "Got it");
    const hint = `document.body.innerText.includes("Customize cards anytime")`;
    await page.waitFor(hint, "the cards hint", 5000).catch(() => {});
    await page.waitFor(`!(${hint})`, "the cards hint to close", 15000);
  }
}

// Under the message box Orca names the machine the agent runs on
async function hideMachineName(page) {
  await page.evaluate(`(() => {
    const names = ${JSON.stringify(machineNames())};
    for (const element of document.querySelectorAll("button, span, div")) {
      if (element.children.length <= 1 && names.includes(element.innerText?.trim())) {
        // With its icon, which is beside the name
        (element.closest("button") ?? element.parentElement).style.visibility = "hidden";
      }
    }
  })()`);
}

// ---- The chat with a bot, among the bots and projects of an invented team (sample-bots.mjs) ----

// The two ways the pictures divide the left sidebar: where its bots end and its projects begin, and
// whether harbor's own checkout has a card. The bot chat has room for every bot. The others have
// harbor's checkout open, and give its card the room of the last bot's chats.
const BOT_CHAT_SIDEBAR = { botsEnd: 630, showMain: false };
const HARBOR_SIDEBAR = { botsEnd: 566, showMain: true };

// When the ages in the second Orca were last set
let agesSetAt;

// A call to the second Orca's runtime through its own window, for what its CLI has no command for
async function rpc(page, method, params) {
  const call = `window.api.runtime.call(${JSON.stringify({ method, params })})`;
  const reply = await page.evaluate(call);
  if (!reply.ok) throw new Error(`${method}: ${reply.error?.message}`);
  return reply;
}

// The CLI and the window must both be the second Orca before anything is created in it
async function checkSecondOrca(page) {
  const { runtimeId } = orca("status").runtime;
  const { _meta: window } = await rpc(page, "status.get", {});
  if (!runtimeId || window.runtimeId !== runtimeId) throw new Error("The CLI and the window are not the same Orca");
}

// Orca shows only these projects' names, so they need no path without a user name
const projectsDir = join(workDir, "projects");

async function addProjects(page, times) {
  workspaceAges.clear();
  quietWorkspaces.length = 0;
  const harbor = orca("worktree", "show", "--worktree", worktree).worktree;
  workspaceAges.set(harbor.id, HARBOR_CHAT_AGE);
  await rm(projectsDir, { recursive: true, force: true });
  for (const { name, workspaces } of PROJECTS) {
    let path = projectDir;
    if (name !== "harbor") {
      path = join(projectsDir, name);
      await mkdir(path, { recursive: true });
      gitIn(path, "init", "-q", "-b", "main");
      gitIn(path, "commit", "-q", "--allow-empty", "-m", `Start ${name}`);
      orca("repo", "add", "--path", path);
    }
    for (const { name: workspace, status, agent, age } of workspaces) {
      times.begin(age);
      const created = orca("worktree", "create", "--repo", `path:${path}`, "--name", workspace, "--no-parent");
      const selector = `path:${created.worktree.path}`;
      orca("worktree", "set", "--worktree", selector, "--workspace-status", status, "--read");
      if (agent) {
        orca("agent", "launch", "--agent", "claude", "--surface", "chat", "--worktree", selector, "--prompt", agent);
        await waitForAgent(created.worktree.id);
      }
      workspaceAges.set(created.worktree.id, age);
      if (!agent) quietWorkspaces.push(selector);
    }
    // Orca can hide a checkout that is on no branch, and so these projects' own beside harbor's
    if (name !== "harbor") gitIn(path, "checkout", "-q", "--detach");
  }
}

const workspaceAges = new Map();
// Those with no agent
const quietWorkspaces = [];

// Orca's store of workspaces is checksummed, but its window may set when one was last active
async function setWorkspaceAges(page) {
  for (const [worktreeId, age] of workspaceAges) {
    const updates = { lastActivityAt: Date.now() - age, sortOrder: Date.now() - age };
    await page.evaluate(`window.api.worktrees.updateMeta(${JSON.stringify({ worktreeId, updates })})`);
  }
}

async function waitForAgent(worktreeId) {
  for (const deadline = Date.now() + 20000; Date.now() < deadline; await sleep(300)) {
    const agent = orca("agent", "list").agents.find((one) => one.worktreeId === worktreeId);
    if (agent?.state === "done" && agent.lastAssistantMessage) return;
  }
  throw new Error(`The agent in ${worktreeId} did not answer`);
}

// Sends a message and waits for its answer
function say(sessionId, message) {
  const sent = orca("agent", "send", `orca_session_id:${sessionId}`, message);
  orca("agent", "wait", sent.receipt.requestId);
}

// Adds a chat's items, then gives each its status. The questions come last, so the chat ends with
// what it asks.
function addItems(sessionId, items, times) {
  const oldest = Math.max(...items.map(({ age }) => age));
  const numbered = items.map((item) => {
    // One whose status changes below was there before that
    times.begin(item.status === "planned" || item.status === "in-progress" ? item.age : oldest);
    const status = item.status === "planned" ? "planned" : "in-progress";
    const { number } = orcaFromChat(sessionId, "bot", "item", "add", "--title", item.title, "--status", status).item;
    return { ...item, number };
  });
  for (const { number, status, note, comment, ask, options, age } of numbered.sort((a, b) => !!a.ask - !!b.ask)) {
    if (status === "planned" || status === "in-progress") continue;
    times.begin(age);
    const change = ["bot", "item", "set", String(number), "--status", status];
    if (note) change.push("--note", note);
    if (ask) change.push("--comment", comment, "--ask", ask, ...options.flatMap((option) => ["--option", option]));
    orcaFromChat(sessionId, ...change);
  }
}

// Creates a bot with its automations, chats and items. Returns the bot's id and its chats', the
// first chat last.
async function addBot(page, { name, avatar, color, homeAge, chats, items = [], automations = [] }, times) {
  times.begin(homeAge ?? chats.at(-1)[3]);
  // takingOver leaves out the first message Orca sends a new bot. Claude is the stand-in here, so
  // no bot runs a real agent.
  const created = await rpc(page, "bots.create", { name, agent: "claude", avatar, avatarColor: color, takingOver: true });
  const botId = created.result.bot.id;
  // The two things a new bot does by itself on a schedule
  await rpc(page, "bots.lookAround.set", { botId, on: false });
  await rpc(page, "bots.update", { botId, updates: { tidyUp: { on: false } } });
  for (const [title, time, prompt] of automations) {
    orca("automations", "create", "--bot", name, "--name", title, "--trigger", "daily", "--time", time, "--prompt", prompt, "--disabled");
  }

  const chatIds = [];
  // Orca lists the newest chat first
  for (const [title, message, reply, age] of [...chats].reverse()) {
    // What there was before the newest chat counts as read
    await rpc(page, "bots.items.owner.opened", { botId });
    const turns = message ? [[message, reply, age]] : CONVERSATION;
    const chatItems = items.filter((item) => item.in === title);
    // A chat is as old as the oldest thing in it
    times.begin(Math.max(...[...turns.map(([, , turnAge]) => turnAge), ...chatItems.map((item) => item.age)]));
    const { sessionId } = (await rpc(page, "bots.session.start", { botId })).result;
    chatIds.push(sessionId);
    for (const [asked, , turnAge] of turns) {
      times.begin(turnAge);
      say(sessionId, asked);
    }
    orca("chat", "rename", "--session", sessionId, "--name", title);
    if (chatItems.length > 0) addItems(sessionId, chatItems, times);
    if (homeAge && chatIds.length === chats.length - 1) {
      times.begin(homeAge);
      await lookAt(page, botId, chatIds);
    }
  }
  return { botId, chatIds };
}

// Opens a chat and stays on it long enough for Orca to count it as read
async function openChat(page, botId, chatId) {
  await rpc(page, "bots.chats.open", { botId, chatId, focus: true });
  await page.sleep(1500);
}

// Reads a bot's chats, which also makes its Home Chat: Orca does when the bot is first looked at.
// Looks away again after, so what the bot does next is new when the picture is taken.
async function lookAt(page, botId, chatIds) {
  for (const chatId of chatIds) await openChat(page, botId, chatId);
  for (const deadline = Date.now() + 20000; ; await sleep(300)) {
    const { chats } = (await rpc(page, "bots.chats", { botId })).result;
    if (chats.some(({ home }) => home)) break;
    if (Date.now() > deadline) throw new Error("The bot's Home Chat did not open");
  }
  orca("worktree", "activate", "--worktree", worktree);
  await page.sleep(1500);
}

// A section of the bot's Home tab, by its heading
const homeSection = (name) =>
  `[...document.querySelectorAll("h3")].find((element) => element.textContent.trim() === ${JSON.stringify(name)})`;

// Makes the bots, the projects and the chats every picture's sidebar shows. Returns when each of
// them is from, and the chats of the bot in the bot chat picture.
async function makeSampleData(page) {
  await checkSecondOrca(page);
  // The home folder, which is hidden but counted under the projects
  for (const repo of orca("repo", "list").repos) {
    if (repo.path !== projectDir) await page.evaluate(`window.api.repos.removeForHost({ repoId: ${JSON.stringify(repo.id)}, hostId: "local" })`);
  }
  const times = timeline();
  await askInHarbor(times);
  await addProjects(page, times);
  let open;
  // The newest bot is listed first
  for (const bot of [...BOTS].reverse()) open = await addBot(page, bot, times);
  return { times, open };
}

// Restarts Orca with every age as sample-bots.mjs has it, and gives the bots the sidebar down to
// `botsEnd`. The ages are right for AGES_HOLD from here, so each group of pictures starts with
// this. Returns the new window.
async function startGroup(page, times, { botsEnd, showMain }) {
  // All read when the window opens. Orca offers to set up a project it knows how to, over the
  // projects, until that is dismissed.
  const ui = {
    hideDefaultBranchWorkspace: !showMain,
    alwaysShowDefaultBranchWorkspace: false,
    hideDetachedHeadWorkspaces: true,
    setupScriptPromptDismissedRepoIds: orca("repo", "list").repos.map(({ id }) => `generation-v1:local\0${id}`),
  };
  await page.evaluate(`window.api.ui.set(${JSON.stringify(ui)})`);
  await setWorkspaceAges(page);
  page.close();
  page = await restart((profileDir) => {
    agesSetAt = Date.now();
    times.apply(profileDir);
  });
  await checkSecondOrca(page);
  // Terminals do not outlive a restart, and a workspace with none running is dimmed, with a moon
  for (const workspace of quietWorkspaces) orca("terminal", "create", "--worktree", workspace);
  // The window takes a moment to list the bots, and opens no chat before
  await page.waitFor(`document.body.innerText.includes(${JSON.stringify(BOTS[0].name)})`, "the bots in the sidebar");
  const dividerElement = `document.querySelector("[aria-label='Resize bots and projects']")`;
  await page.waitFor(`!!(${dividerElement})`, "the divider under the bots");
  const divider = await page.centerOf(dividerElement);
  await page.drag(divider, { x: divider.x, y: botsEnd });
  return page;
}

async function shootBotChat(page, open) {
  // A chat that has not been looked at since its answer has a bell on its tab
  for (const chatId of open.chatIds) await openChat(page, open.botId, chatId);
  // The last reply, so a message the stand-in did not know is not in the picture unnoticed
  await page.waitFor(`document.body.innerText.includes("found no clash")`, "the bot's last reply");
  await closePrompts(page, 1000);
  for (const name of ["Planned", "Closed"]) await page.clickOn(homeSection(name), name);
  // One that opened in the meantime
  await closePrompts(page, 1000);
  await hideMachineName(page);
  // The chat opens at its end, with the first message cut off by a few pixels
  const firstMessage = `[...document.querySelectorAll("p")].find((element) => element.innerText.startsWith(${JSON.stringify(CONVERSATION[0][0].replaceAll("*", ""))}))`;
  await page.waitFor(`!!(${firstMessage})`, "the bot chat's first message");
  await page.evaluate(`(() => {
    const message = ${firstMessage};
    let scroller = message.parentElement;
    while (scroller && (scroller.scrollHeight <= scroller.clientHeight || getComputedStyle(scroller).overflowY === "visible")) scroller = scroller.parentElement;
    if (!scroller) return; // All of the chat fits
    scroller.scrollTop -= scroller.getBoundingClientRect().top + 18 - message.getBoundingClientRect().top;
  })()`);
  await shoot(page, "bot-chat");
}

// Settings pages: cards, selects, steppers, switches and sliders. Two whose first screen shows no
// path under the profile's folder.
const settingsPages = [
  ["settings-appearance", "Appearance"],
  ["settings-terminal", "Terminal"],
];

const settingsItem = (label) =>
  `[...document.querySelectorAll("button")].find((element) => element.innerText.trim() === ${JSON.stringify(label)})`;

async function shootSettings(page) {
  await openSettings(page);
  for (const [name, label] of settingsPages) {
    // The navigation scrolls to the item with an animation, so a click by position can land on
    // the item that was there before
    await page.waitFor(`!!(${settingsItem(label)})`, label);
    await page.evaluate(`(${settingsItem(label)}).click()`);
    // The page is named in the path above it
    await page.waitFor(settingsPageOpen(label), `the ${label} page`);
    await shoot(page, name);
  }
}

checkPlatform();

async function shootSampleProject(page) {
  orca("worktree", "activate", "--worktree", worktree);
  await closePrompts(page, 1000);
  await shootFile(page, "typescript", "src/schedule.ts");
  await shootFile(page, "html", "src/index.html");
  await shootFile(page, "css", "src/styles.css");
  await shootFile(page, "json", "package.json");
  // In the row of tabs the next pictures show
  orca("file", "open", "scripts/tides.py", "--worktree", worktree, "--focus");
  await shootFile(page, "markdown", "README.md");

  orca("file", "diff", "src/schedule.ts", "--worktree", worktree, "--focus");
  await page.sleep(1500);
  await scrollDiffToTop(page);
  await shoot(page, "diff", { withoutChatTab: true });

  await writeFile(join(workDir, "terminal-demo.sh"), terminalDemo);
  openTerminal();
  await page.sleep(4000);
  await shoot(page, "terminal", { withoutChatTab: true });
  await shootCover(page);
  await shootChat(page);
  await shootSettings(page);
}

async function capture(variant) {
  outDir = variant.outDir;
  await mkdir(outDir, { recursive: true });

  let page;
  try {
    console.log(`${variant.name}: starting a second, hidden Orca`);
    page = await second.start(variant);

    console.log(`Capturing to ${outDir}`);
    const { times, open } = await makeSampleData(page);
    page = await startGroup(page, times, BOT_CHAT_SIDEBAR);
    await shootBotChat(page, open);
    if (!botChatOnly) {
      page = await startGroup(page, times, HARBOR_SIDEBAR);
      await shootSampleProject(page);
    }
  } catch (error) {
    // CAPTURE_KEEP exits below, before the error would be printed
    if (process.env.CAPTURE_KEEP) {
      console.error(error);
      process.exitCode = 1;
    }
    throw error;
  } finally {
    page?.close();
    // For working on this script: leaves the second Orca up to poke at over the debugging port
    if (process.env.CAPTURE_KEEP) process.exit(process.exitCode ?? 0);
    await second.tearDown();
    await rm(projectsDir, { recursive: true, force: true });
  }
}

for (const variant of variants) {
  await capture(variant);
}

// The cover of the plugin's page is made from both themes' cover.png, so it is stale as soon as
// either is retaken
if (botChatOnly) {
  // The cover's pictures are as they were
} else if (variants.length === Object.keys(THEMES).length) {
  execFileSync(process.execPath, [join(pluginDir, "scripts/compose-cover.mjs")], { stdio: "inherit" });
} else {
  console.log("One theme captured: run `npm run cover` to remake the cover of the plugin's page.");
}
