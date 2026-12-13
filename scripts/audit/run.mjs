// Measures how strong each hover, selection, focus and quiet fill is against the surface under it,
// in a hidden Orca with the themes of this folder, and writes a report.
//
//   npm run audit [-- dark|light] [-- <path to armada.ts> [<path to armada-light.ts>]]
//
// It builds the plugin first (paths as for npm run build), then for each theme starts a second,
// hidden Orca on a throwaway profile (scripts/hidden-orca.mjs, as npm run screenshots does), goes
// through the states of scripts/audit/states.mjs, and reads the painted colors off screenshots.
// The report and the screenshots go to build/audit/. With a theme's name, only that theme is
// measured, and the comparison takes the other theme from the last run that measured it.
//
// macOS only. Needs Orca installed, and git.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, dominantColor } from "./png.mjs";
import { readPalette, stepThreshold, writeReport } from "./report.mjs";
import { scenes, start, states } from "./states.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = join(root, "build/audit");
const THEME_NAMES = ["dark", "light"];

const args = process.argv.slice(2);
const requested = [...new Set(args.filter((arg) => THEME_NAMES.includes(arg)))];
const buildArgs = args.filter((arg) => !THEME_NAMES.includes(arg));
// Anything else is a theme source for the build, so a mistyped theme name would reach it as a path
for (const arg of buildArgs) {
  if (!existsSync(arg)) throw new Error(`${arg} is neither dark, light nor a file. Name a theme, or the path to armada.ts.`);
}
// Before the build, which would otherwise rewrite the plugin for nothing
if (process.platform !== "darwin") throw new Error("This script drives the macOS build of Orca");
const themeNames = requested.length > 0 ? requested : THEME_NAMES;
// AUDIT_KEEP leaves the second Orca up after a theme, so there is no starting one for the next
if (process.env.AUDIT_KEEP && requested.length !== 1) {
  throw new Error("AUDIT_KEEP keeps one theme's Orca up. Name dark or light.");
}

checkStates();
stepThreshold();

// The build, so the themes measured are the ones the sources give now
execFileSync(
  process.execPath,
  ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", join(root, "scripts/build-theme.mjs"), ...buildArgs],
  { cwd: root, stdio: "inherit" },
);
// Imported after the build, which writes the manifest it reads
const { checkBuilt, checkPlatform, height, hiddenOrca, openSettings, THEMES, width } = await import("../hidden-orca.mjs");
checkPlatform();

const workDir = join(homedir(), ".cache/armada-orca-audit");
const second = hiddenOrca({
  workDir,
  projectDir: process.env.AUDIT_PROJECT_DIR ?? join(workDir, "harbor"),
  projectDirVariable: "AUDIT_PROJECT_DIR",
  // Not the screenshots' port, so the two can run at once
  debugPort: Number(process.env.AUDIT_DEBUG_PORT ?? 9334),
});

const J = JSON.stringify;

// In the page: the element a locator names (see states.mjs)
const find = `((locator) => {
  if (typeof locator === "string") locator = { css: locator };
  if (locator.js) return (0, eval)(locator.js);
  const shown = [...document.querySelectorAll(locator.css ?? "*")].filter((element) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  });
  const named = locator.text === undefined
    ? shown
    : shown.filter((element) => (element.innerText ?? element.textContent ?? "").trim().split("\\n")[0].trim() === locator.text);
  return named[locator.index ?? 0] ?? null;
})`;

// In the page: a region's rectangle (see states.mjs), or null when its element is not there
const regionOf = `((region) => {
  const element = ${find}(region);
  if (!element) return null;
  const box = element.getBoundingClientRect();
  const inset = region.inset ?? 3;
  const gap = region.gap ?? 2;
  const size = region.size ?? 4;
  switch (region.side) {
    case undefined: return [box.left + inset, box.top + inset, box.width - 2 * inset, box.height - 2 * inset];
    case "left": return [box.left - gap - size, box.top + inset, size, box.height - 2 * inset];
    case "right": return [box.right + gap, box.top + inset, size, box.height - 2 * inset];
    case "above": return [box.left + inset, box.top - gap - size, box.width - 2 * inset, size];
    case "below": return [box.left + inset, box.bottom + gap, box.width - 2 * inset, size];
    default: throw new Error("No side named " + region.side);
  }
})`;

const describe = (locator) => (typeof locator === "string" ? locator : J(locator));

async function exists(page, locator) {
  return page.evaluate(`!!${find}(${J(locator)})`);
}

async function centerOf(page, locator) {
  const center = await page.evaluate(`(() => {
    const element = ${find}(${J(locator)});
    if (!element) return null;
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  })()`);
  if (!center) throw new Error(`Nothing matches ${describe(locator)}`);
  return center;
}

async function runSteps(page, steps = []) {
  for (const step of steps) {
    if (step.if && !(await exists(page, step.if))) continue;
    if (step.unless && (await exists(page, step.unless))) continue;
    if (step.click) {
      const { x, y } = await centerOf(page, step.click);
      await page.click(x, y);
    } else if (step.press) {
      const found = await page.evaluate(`(() => { const element = ${find}(${J(step.press)}); element?.click(); return !!element; })()`);
      if (!found) throw new Error(`Nothing to press matches ${describe(step.press)}`);
    } else if (step.rightClick) {
      const center = await centerOf(page, step.rightClick);
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...center });
      for (const type of ["mousePressed", "mouseReleased"]) {
        await page.send("Input.dispatchMouseEvent", { type, ...center, button: "right", clickCount: 1 });
      }
    } else if (step.key) {
      await page.key(step.key);
    } else if (step.openSettings) {
      await openSettings(page);
    } else if (step.scroll) {
      const found = await page.evaluate(`(() => { const element = ${find}(${J(step.scroll)}); element?.scrollIntoView({ block: "center" }); return !!element; })()`);
      if (!found) throw new Error(`Nothing to scroll to matches ${describe(step.scroll)}`);
    } else if (step.waitFor) {
      await page.waitFor(`!!${find}(${J(step.waitFor)})`, describe(step.waitFor));
    } else if (step.blur) {
      await page.evaluate(`document.activeElement?.blur?.()`);
    } else if (step.sleep) {
      await page.sleep(step.sleep);
    } else {
      throw new Error(`Unknown step ${J(step)}`);
    }
  }
}

// A box over the `into` element, fixed in place and inside it in the page (see states.mjs)
async function addProbe(page, probe) {
  await page.evaluate(`(() => {
    const into = ${find}(${J(probe.into)});
    if (!into) throw new Error("No element for the probe to go into: " + ${J(describe(probe.into))});
    const target = into.getBoundingClientRect();
    const box = document.createElement("div");
    box.setAttribute("data-audit-probe", "");
    box.style.cssText = "position: fixed; z-index: 50; left: 0; top: 0; width: ${probe.width ?? 228}px";
    if (${J(probe.clone ?? null)}) {
      const original = ${find}(${J(probe.clone ?? null)});
      if (!original) throw new Error("Nothing to clone matches " + ${J(describe(probe.clone ?? ""))});
      const copy = original.cloneNode(true);
      copy.style.width = "100%";
      box.append(copy);
    } else {
      box.innerHTML = ${J(probe.html ?? "")};
    }
    into.append(box);
    // A transformed or contained ancestor moves what "fixed" is fixed to; place it by where it landed
    const landed = box.getBoundingClientRect();
    box.style.left = (target.left + ${probe.at[0]} - landed.left) + "px";
    box.style.top = (target.top + ${probe.at[1]} - landed.top) + "px";
  })()`);
  await page.sleep(300);
}

const removeProbes = `document.querySelectorAll("[data-audit-probe]").forEach((element) => element.remove())`;

// What would otherwise sit over the states or change from run to run: Orca's notices in the corner
// (an update that is ready, a tip) and the caret
const tidy = `(() => {
  if (document.getElementById("audit-tidy")) return;
  const style = document.createElement("style");
  style.id = "audit-tidy";
  style.textContent = ".notification-card-stack, [data-sonner-toaster] { display: none !important; } .monaco-editor .cursors-layer { visibility: hidden !important; } .ProseMirror { caret-color: transparent !important; }";
  document.head.append(style);
})()`;

async function park(page) {
  // The middle of the status bar, where nothing is
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: width / 2, y: height - 2 });
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function measure(page, themeName) {
  const shotsDir = join(outDir, themeName);
  await rm(shotsDir, { recursive: true, force: true });
  await mkdir(shotsDir, { recursive: true });
  const results = [];
  let scene = null;
  for (const [index, state] of states.entries()) {
    const shot = `${themeName}/${String(index + 1).padStart(2, "0")}-${slug(state.name)}.png`;
    const result = { name: state.name, kind: state.kind, on: state.on, recipe: state.recipe ?? null };
    const absent = notInThisOrca(state.orca);
    if (absent) {
      Object.assign(result, { error: absent, skipped: true });
      console.log(`  skipped: ${state.name}: ${absent}`);
      results.push(result);
      continue;
    }
    try {
      if (state.scene !== scene) {
        if (scene) await runSteps(page, scenes[scene].leave);
        scene = null;
        await runSteps(page, scenes[state.scene].setup);
        scene = state.scene;
      }
      await page.evaluate(tidy);
      await runSteps(page, state.steps);
      if (state.probe) await addProbe(page, state.probe);
      if (state.hover) {
        const { x, y } = await centerOf(page, state.hover === true ? state.fill : state.hover);
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      } else {
        await park(page);
      }
      // Orca's transitions on hover take up to about 200 ms
      await page.sleep(700);
      const fillRect = await page.evaluate(`${regionOf}(${J(state.fill)})`);
      const baseRect = await page.evaluate(`${regionOf}(${J(state.base)})`);
      if (!fillRect) throw new Error(`Nothing matches the fill, ${describe(state.fill)}`);
      if (!baseRect) throw new Error(`Nothing matches the surface, ${describe(state.base)}`);
      const path = join(outDir, shot);
      await page.screenshot(path);
      result.shot = shot;
      const image = decodePng(await readFile(path));
      const scale = image.width / width;
      const read = (rect) => {
        const found = dominantColor(image, rect.map((value) => value * scale));
        if (!found) throw new Error(`The region ${J(rect.map(Math.round))} is empty or off the window`);
        return found;
      };
      const fill = read(fillRect);
      const base = read(baseRect);
      Object.assign(result, {
        fill: fill.hex,
        fillShare: round(fill.share),
        base: base.hex,
        baseShare: round(base.share),
        fillRect: fillRect.map(Math.round),
        baseRect: baseRect.map(Math.round),
      });
      console.log(`  ${fill.hex} on ${base.hex}  ${state.name}`);
    } catch (error) {
      result.error = error.message.split("\n")[0];
      console.log(`  not measured: ${state.name}: ${result.error}`);
      // Back out of the scene as it would be left, and set it up again for the next state
      if (scene) await runSteps(page, scenes[scene].leave).catch(() => {});
      scene = null;
      await page.key("Escape").catch(() => {});
    } finally {
      await page.evaluate(removeProbes).catch(() => {});
    }
    results.push(result);
  }
  return results;
}

const round = (value) => Math.round(value * 100) / 100;

function checkStates() {
  const kinds = ["hover", "selected", "focused", "quiet"];
  const names = new Set();
  for (const state of states) {
    const problems = [];
    if (!state.name) problems.push("no name");
    if (names.has(state.name)) problems.push("a name another state has");
    if (!kinds.includes(state.kind)) problems.push(`kind ${state.kind}, not one of ${kinds.join(", ")}`);
    if (!Object.hasOwn(scenes, state.scene)) problems.push(`no scene named ${state.scene}`);
    if (!state.fill || !state.base) problems.push("no fill or no base");
    if (!state.on) problems.push("no surface (on)");
    for (const [key, value] of Object.entries(state.orca ?? {})) {
      if (!["from", "before"].includes(key) || typeof value !== "string" || !/^\d+(\.\d+)*$/.test(value)) {
        problems.push(`orca ${key}: ${JSON.stringify(value)}, not from or before a version such as "1.4.291"`);
      }
    }
    if (state.orca?.from && state.orca?.before && state.orca.from.localeCompare(state.orca.before, undefined, { numeric: true }) >= 0) {
      problems.push(`orca from ${state.orca.from} is not before ${state.orca.before}`);
    }
    if (problems.length > 0) throw new Error(`scripts/audit/states.mjs, ${state.name ?? "a state"}: ${problems.join("; ")}`);
    names.add(state.name);
  }
}

// Why a state is not in the Orca measured, from its `orca` range, or null when it is (or when the
// Orca's version is unknown)
function notInThisOrca(range) {
  // The version's numbers, without a suffix such as -beta.2; null when it has none
  const release = /^\d+(\.\d+)*/.exec(runInfo.orca)?.[0];
  if (!range || !release) return null;
  const parts = (version) => version.split(".").map(Number);
  const compare = (a, b) => {
    const [x, y] = [parts(a), parts(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
    }
    return 0;
  };
  if (range.from && compare(release, range.from) < 0) return `not in Orca ${runInfo.orca}: from ${range.from} on`;
  if (range.before && compare(release, range.before) >= 0) return `not in Orca ${runInfo.orca}: before ${range.before} only`;
  return null;
}

function orcaVersion() {
  const app = process.env.ORCA_APP ?? "/Applications/Orca.app";
  try {
    return execFileSync("plutil", ["-extract", "CFBundleShortVersionString", "raw", join(app, "Contents/Info.plist")], {
      encoding: "utf8",
    }).trim();
  } catch {
    return "unknown";
  }
}

function sourceState() {
  try {
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain", "--", "themes", "terminal", "src"], { cwd: root, encoding: "utf8" }).trim();
    return dirty ? `${commit}, with uncommitted changes to the themes` : commit;
  } catch {
    return "unknown";
  }
}

await mkdir(outDir, { recursive: true });
const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const runInfo = { date: new Date().toISOString(), orca: orcaVersion(), plugin: pkg.version, commit: sourceState() };

for (const name of themeNames) {
  const theme = THEMES[name];
  checkBuilt(theme);
  let page;
  try {
    console.log(`${name}: starting a second, hidden Orca`);
    page = await second.start(theme, start.settings, start.ui);
    for (const command of start.orca) second.orca(...command, "--worktree", second.worktree);
    await page.waitFor(`document.body.innerText.includes(${J(start.waitForText)})`, `"${start.waitForText}"`);
    await runSteps(page, start.steps);
    console.log(`${name}: measuring ${states.length} states`);
    const results = await measure(page, name);
    // The palette as it was measured: a later run of the other theme alone reads this one with it
    const palette = await readPalette(root, buildArgs, name);
    await writeFile(join(outDir, `${name}.json`), JSON.stringify({ ...runInfo, theme: name, palette, results }, null, 1) + "\n");
  } finally {
    page?.close();
    if (process.env.AUDIT_KEEP) {
      console.log(`AUDIT_KEEP: the second Orca is up on port ${second.debugPort}`);
    } else {
      await second.tearDown();
    }
  }
}

const runs = {};
for (const name of THEME_NAMES) {
  const file = join(outDir, `${name}.json`);
  if (existsSync(file)) runs[name] = JSON.parse(await readFile(file, "utf8"));
}
const reportPath = await writeReport({ root, outDir, runs, measured: themeNames, buildArgs });
console.log(`Report: ${reportPath}`);
