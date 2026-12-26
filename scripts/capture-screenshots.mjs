// Captures the screenshots under screenshots/ from a second, hidden copy of Orca.
//
// That copy runs on a throwaway profile with its own home folder, so it shares nothing with the
// Orca you work in, and its window is never shown. The profile switch (ORCA_E2E_USER_DATA_DIR) is
// the one Orca's own end-to-end tests use. It is not a documented option, so an Orca update may
// break this script; nothing else in the plugin depends on it.
//
//   npm run screenshots [-- dark|light]
//
// Armada's pictures go to screenshots/ and Armada Light's to screenshots/light/, under the same
// names. Each theme gets a second Orca of its own, started from an empty profile, so the two sets
// show the same window. With a name, only that theme is captured.
//
// macOS only. Needs Orca installed, and git. The second Orca is scripts/hidden-orca.mjs.
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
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
  settingsPageOpen,
  THEMES,
  width,
} from "./hidden-orca.mjs";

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
const { orca, worktree, workDir } = second;

const requested = [...new Set(process.argv.slice(2))];
for (const name of requested) {
  if (!Object.hasOwn(THEMES, name)) throw new Error(`No theme named ${name}. Name dark or light, or neither for both.`);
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
    // Orca's notices in the corner of the window: an update that is ready, a tip. They depend on
    // the day the pictures are taken, not on the theme.
    ".notification-card-stack, [data-sonner-toaster] { display: none !important; }",
  ].join(" ");
  document.head.append(style);
})()`;

// Where the pictures of the theme being captured go
let outDir;

async function shoot(page, name) {
  await page.evaluate(hideCursorMarks);
  // Park the pointer where it hovers nothing
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: width / 2, y: height - 2 });
  await page.sleep(1200);
  const path = join(outDir, `${name}.png`);
  await page.screenshot(path);
  console.log(`  ${name}.png`);
}

async function shootFile(page, name, file) {
  orca("file", "open", file, "--worktree", worktree, "--focus");
  await page.waitFor(`document.body.innerText.includes(${JSON.stringify(file.split("/").pop())})`, file);
  await shoot(page, name);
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
  await shoot(page, "cover");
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

async function shootChat(page) {
  // The cover's terminal, and the split it is in, would take the lower third
  await tabMenu(page, tabNamed("zsh"), "Close");
  orca("agent", "launch", "--agent", "claude", "--surface", "chat", "--worktree", worktree, "--prompt", chatQuestion, "--focus");
  await page.waitFor(`document.body.innerText.includes("for the rest")`, "the reply in the chat");
  // Orca asks for a GitHub star a moment after an agent has answered
  await page.sleep(4000);
  if (await page.evaluate(`!!(${elementWithText("Later")})`)) await page.clickOn(elementWithText("Later"), "Later");
  // Orca 1.4.299 also opens a tip on what the workspace cards show, over the chat, once an agent
  // has run. Closing it opens a hint beside the sidebar's options, which closes itself in 8 s.
  // Neither opens at a set time, so each is waited for; an Orca without the tip costs the wait.
  const tipOpened = await page.waitFor(`!!(${elementWithText("Got it")})`, "the cards tip", 10000).then(
    () => true,
    () => false,
  );
  if (tipOpened) {
    await page.clickOn(elementWithText("Got it"), "Got it");
    const hint = `document.body.innerText.includes("Customize cards anytime")`;
    await page.waitFor(hint, "the cards hint", 5000).catch(() => {});
    await page.waitFor(`!(${hint})`, "the cards hint to close", 15000);
  }
  // Under the message box Orca names the machine the agent runs on
  await page.evaluate(`(() => {
    const names = ${JSON.stringify(machineNames())};
    for (const element of document.querySelectorAll("button, span, div")) {
      if (element.children.length <= 1 && names.includes(element.innerText?.trim())) {
        // With its icon, which is beside the name
        (element.closest("button") ?? element.parentElement).style.visibility = "hidden";
      }
    }
  })()`);
  await shoot(page, "chat");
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

async function capture(variant) {
  outDir = variant.outDir;
  await mkdir(outDir, { recursive: true });

  let page;
  try {
    console.log(`${variant.name}: starting a second, hidden Orca`);
    page = await second.start(variant);

    console.log(`Capturing to ${outDir}`);
    await shootFile(page, "typescript", "src/schedule.ts");
    await shootFile(page, "html", "src/index.html");
    await shootFile(page, "css", "src/styles.css");
    await shootFile(page, "json", "package.json");
    await shootFile(page, "python", "scripts/tides.py");
    await shootFile(page, "markdown", "README.md");

    orca("file", "diff", "src/schedule.ts", "--worktree", worktree, "--focus");
    await page.sleep(1500);
    await scrollDiffToTop(page);
    await shoot(page, "diff");

    await writeFile(join(workDir, "terminal-demo.sh"), terminalDemo);
    openTerminal();
    await page.sleep(4000);
    await shoot(page, "terminal");
    await shootCover(page);
    await shootChat(page);
    await shootSettings(page);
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
  }
}

for (const variant of variants) {
  await capture(variant);
}

// The cover of the plugin's page is made from both themes' cover.png, so it is stale as soon as
// either is retaken
if (variants.length === Object.keys(THEMES).length) {
  execFileSync(process.execPath, [join(pluginDir, "scripts/compose-cover.mjs")], { stdio: "inherit" });
} else {
  console.log("One theme captured: run `npm run cover` to remake the cover of the plugin's page.");
}
