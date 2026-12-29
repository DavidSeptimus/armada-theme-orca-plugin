// A second, hidden copy of Orca with this folder's themes installed, for the scripts that look
// at the themes in Orca: capture-screenshots.mjs and audit/run.mjs.
//
// That copy runs on a throwaway profile with its own home folder, so it shares nothing with the
// Orca you work in, and its window is never shown. The profile switch (ORCA_E2E_USER_DATA_DIR) is
// the one Orca's own end-to-end tests use. It is not a documented option, so an Orca update may
// break this; nothing in the plugin depends on it.
//
// macOS only. Needs Orca installed, and git.
import { spawn, execFileSync } from "node:child_process";
import { chmod, cp, mkdir, readFile, rm, writeFile, appendFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "./cdp.mjs";

export const pluginDir = dirname(dirname(fileURLToPath(import.meta.url)));

const appDir = process.env.ORCA_APP ?? "/Applications/Orca.app";
const appBinary = join(appDir, "Contents/MacOS/Orca");
const cliBinary = join(appDir, "Contents/Resources/bin/orca");

export const width = 1600;
export const height = 1000;
const scale = 2;

export const manifest = JSON.parse(await readFile(join(pluginDir, "orca-plugin.json"), "utf8"));
const pluginKey = `${manifest.publisher}.${manifest.id}`;

// Orca has a slot for a light theme and one for a dark theme, and paints the one for its mode
export const THEMES = {
  dark: { name: "dark", id: "armada-dark", slot: "Dark" },
  light: { name: "light", id: "armada-light", slot: "Light" },
};

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const elementWithText = (text) =>
  `[...document.querySelectorAll("button,[role=button],span,div")]
    .filter((element) => element.children.length === 0 || element.tagName === "BUTTON")
    .find((element) => element.innerText?.trim() === ${JSON.stringify(text)})`;

/**
 * One hidden Orca: where it keeps its files, the sample project it opens, and its debugging port.
 * Two scripts can each have one up at once if they differ in all three.
 *
 * @param {{ workDir: string, projectDir: string, debugPort: number, projectDirVariable: string }} where
 *   projectDirVariable names the environment variable that moves the sample project
 */
export function hiddenOrca({ workDir, projectDir, debugPort, projectDirVariable }) {
  const profileDir = join(workDir, "profile");
  const profileHome = join(profileDir, "home");
  const binDir = join(workDir, "bin");
  // What the second Orca installs: the themes without the pictures. The manifest names pictures
  // that may not exist yet, and Orca refuses a plugin that names a file it lacks.
  const stagedPlugin = join(workDir, "plugin");
  // Records which folder the sample project was made in, so it never removes one it did not make
  const projectMarker = join(workDir, "project-path");
  const worktree = `path:${projectDir}`;

  // Nothing of the caller's environment reaches the second Orca: run from an Orca terminal, this
  // process carries variables that point at the Orca it runs in
  const cleanEnv = {
    // binDir first: the chat's stand-in for the claude command is there
    PATH: binDir + ":/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin",
    HOME: profileHome,
    USER: process.env.USER ?? "",
    LANG: "en_US.UTF-8",
    TMPDIR: process.env.TMPDIR ?? "/tmp",
  };

  const orca = (...args) => runCli({}, args);

  // As the agent of one of the second Orca's chats would run it. A bot's items can only be written
  // from the bot's own chats.
  const orcaFromChat = (sessionId, ...args) =>
    runCli({ ORCA_STRUCTURED_SESSION: "1", ORCA_AGENT_SESSION_ID: sessionId }, args);

  function runCli(variables, args) {
    const out = execFileSync(cliBinary, [...args, "--json"], {
      env: { ...cleanEnv, ...variables, ORCA_USER_DATA_PATH: profileDir },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const reply = JSON.parse(out);
    if (!reply.ok) throw new Error(`orca ${args.join(" ")}: ${reply.error?.message}`);
    return reply.result;
  }

  const git = (...args) => gitIn(projectDir, ...args);

  // A throwaway repository: its own identity, and no signing, whatever the machine's git is set to
  const gitIdentity = ["-c", "user.name=Harbor", "-c", "user.email=harbor@example.com", "-c", "commit.gpgsign=false"];

  function gitIn(cwd, ...args) {
    return execFileSync("git", [...gitIdentity, ...args], { cwd, env: cleanEnv, encoding: "utf8" });
  }

  // The second Orca's main process is told apart by its debugging port, and every process it
  // started by the profile's path in the command line
  const processPatterns = [`${appBinary} --remote-debugging-port=${debugPort}`, profileDir];

  function matchingProcesses(pattern) {
    try {
      return execFileSync("pgrep", ["-f", pattern], { encoding: "utf8" }).trim().split("\n");
    } catch {
      return []; // pgrep exits 1 when nothing matched
    }
  }

  // Returns whether all of it is gone
  async function stop() {
    for (const signal of ["TERM", "KILL"]) {
      for (const pattern of processPatterns) {
        for (const pid of matchingProcesses(pattern)) {
          try {
            process.kill(Number(pid), `SIG${signal}`);
          } catch {
            // Already gone
          }
        }
      }
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        if (processPatterns.every((pattern) => matchingProcesses(pattern).length === 0)) return true;
        await sleep(250);
      }
    }
    return false;
  }

  // Set once this run has made the sample project, so a failed start never removes a folder of
  // the same name that someone else made
  let madeProject = false;

  async function makeSampleProject() {
    const recorded = existsSync(projectMarker) ? (await readFile(projectMarker, "utf8")).trim() : null;
    if (existsSync(projectDir) && recorded !== projectDir) {
      throw new Error(`${projectDir} exists and this script did not make it. Set ${projectDirVariable} to another path.`);
    }
    await rm(projectDir, { recursive: true, force: true });
    await cp(join(pluginDir, "scripts/sample-project"), projectDir, { recursive: true });
    await writeFile(projectMarker, projectDir);
    madeProject = true;

    git("init", "-q", "-b", "main");
    git("add", ".");
    // The status bar shows its age
    const threeDaysAgo = new Date(Date.now() - 3.1 * 24 * 60 * 60 * 1000).toISOString();
    execFileSync("git", [...gitIdentity, "commit", "-q", "-m", "Book the smallest free berth"], {
      cwd: projectDir,
      env: { ...cleanEnv, GIT_AUTHOR_DATE: threeDaysAgo, GIT_COMMITTER_DATE: threeDaysAgo },
    });

    // Changes after the commit, for the file tree's git colors and the diff
    await writeFile(join(projectDir, "src/config.ts"), 'export const API_URL = "/api/vessels";\n');
    const schedule = join(projectDir, "src/schedule.ts");
    const source = await readFile(schedule, "utf8");
    await writeFile(
      schedule,
      source
        .replace("const TURNAROUND_HOURS = 6;", "const TURNAROUND_HOURS = 8;")
        .replace(
          "    if (berth === undefined) return null;\n",
          "    if (berth === undefined) {\n      console.warn(`No berth for ${vessel.name}`);\n      return null;\n    }\n",
        ),
    );
    await appendFile(join(projectDir, "README.md"), "- [ ] Night arrivals\n");
  }

  async function stagePlugin() {
    await rm(stagedPlugin, { recursive: true, force: true });
    await mkdir(stagedPlugin, { recursive: true });
    const { cover, screenshots, ...rest } = manifest;
    await writeFile(join(stagedPlugin, "orca-plugin.json"), JSON.stringify(rest, null, 2));
    for (const folder of ["themes", "terminal"]) {
      await cp(join(pluginDir, folder), join(stagedPlugin, folder), { recursive: true });
    }
  }

  // A chat's agent: scripts/fake-claude.mjs, under the name Orca starts Claude Code by. It
  // answers the same words each time, and needs no account.
  async function installFakeClaude() {
    await mkdir(binDir, { recursive: true });
    const command = join(binDir, "claude");
    const script = join(pluginDir, "scripts/fake-claude.mjs");
    await writeFile(command, `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`);
    await chmod(command, 0o755);
  }

  async function launch() {
    await stop();
    await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 });
    await mkdir(profileHome, { recursive: true });
    return open();
  }

  // Starts Orca on the profile as it is
  async function open() {
    const child = spawn(
      appBinary,
      // The mock keychain: the throwaway home has no keychain, and macOS would ask about that on screen
      [`--remote-debugging-port=${debugPort}`, "--use-mock-keychain"],
      {
        env: {
          ...cleanEnv,
          ORCA_E2E_USER_DATA_DIR: profileDir,
          ORCA_E2E_HEADLESS: "1",
          // Without it this launch would hand over to the Orca already running and exit
          ORCA_BYPASS_SINGLE_INSTANCE_LOCK: "1",
        },
        cwd: workDir,
        detached: true,
        stdio: "ignore",
      },
    );
    child.unref();

    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      await sleep(500);
      try {
        const page = await connect(debugPort);
        await page.waitFor("!!window.api?.settings", "Orca's window");
        orca("status");
        return page;
      } catch {
        // Not up yet
      }
    }
    throw new Error("The second Orca did not start within a minute");
  }

  async function prepareWindow(page, theme, settings, ui) {
    const themeId = `plugin:${pluginKey}/${theme.id}`;
    await page.evaluate(`window.api.settings.set(${JSON.stringify({
      ...settings,
      theme: theme.name,
      [`pluginAppTheme${theme.slot}`]: themeId,
      [`terminalTheme${theme.slot}`]: themeId,
    })})`);
    // The window's own layout choices, which Orca keeps apart from its settings. An Orca that lacks
    // one ignores it, or refuses it, which is the same here.
    if (Object.keys(ui).length > 0) {
      await page.evaluate(`(() => { try { return window.api.ui?.set?.(${JSON.stringify(ui)})?.catch?.(() => {}); } catch {} })()`);
    }
    // The welcome flow, which a new profile opens over the window
    await page.evaluate(
      `window.api.onboarding.update({ closedAt: Date.now(), outcome: "dismissed", checklist: { dismissed: true } })`,
    );

    // A new profile lists the home folder as a project
    for (const repo of orca("repo", "list").repos) {
      if (repo.path !== projectDir) orca("repo", "hide", "--repo", `id:${repo.id}`);
    }

    // The window reads the onboarding state once, at load
    await page.send("Page.reload");
    page.close();
    await sleep(3000);
    const reloaded = await connect(debugPort);
    await reloaded.waitFor("!!window.api?.settings", "Orca's window after the reload");
    await reloaded.setViewport(width, height, scale);
    await reloaded.sleep(2500);

    // What a new profile advertises: a promotion dialog, the onboarding checklist, the bots card
    await reloaded.key("Escape");
    await reloaded.sleep(500);
    for (const label of ["Hide", "Bots"]) {
      const found = await reloaded.evaluate(`!!(${elementWithText(label)})`);
      if (found) await reloaded.clickOn(elementWithText(label), label);
      await reloaded.sleep(400);
    }
    return reloaded;
  }

  /**
   * Makes the files, starts a new Orca with the themes installed and the sample project added, and
   * selects the theme. Returns the window. `settings` are Orca settings to set besides the theme,
   * and `ui` the window's layout choices (window.api.ui); both are set before the window reloads,
   * so they apply to one that is read at load.
   */
  async function start(theme, settings = {}, ui = {}) {
    await mkdir(workDir, { recursive: true });
    await installFakeClaude();
    await stagePlugin();
    await makeSampleProject();
    const page = await launch();
    orca("plugin", "install", stagedPlugin);
    orca("repo", "add", "--path", projectDir);
    return prepareWindow(page, theme, settings, ui);
  }

  /**
   * Stops the second Orca, hands its profile's folder to `change`, and starts it again on what is
   * there then. Returns the new window; the one from before is gone.
   */
  async function restart(change) {
    if (!(await stop())) throw new Error("The second Orca did not stop, so its profile cannot be changed");
    await change(profileDir);
    const page = await open();
    await page.setViewport(width, height, scale);
    return page;
  }

  /** Stops the second Orca and removes its profile and the sample project. */
  async function tearDown() {
    await stop();
    if (madeProject) await rm(projectDir, { recursive: true, force: true });
    await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 });
  }

  return { orca, orcaFromChat, gitIn, start, restart, tearDown, worktree, workDir, projectDir, debugPort };
}

// Cmd in the modifiers of a key sent over the DevTools protocol
const CDP_META = 4;
// kVK_ANSI_Comma
const MAC_KEY_COMMA = 43;

// The path above a settings page, as one line of words: "Settings General". Up to Orca 1.4.304
// the steps are split by a "/" in the text, from 1.4.309 by an arrow icon, which has no text.
const pathSeparators = /\s*\/\s*|\s+/g;
const asPath = (text) => text.replace(pathSeparators, " ").trim();
const settingsPaths = `[...document.querySelectorAll("nav")].map((nav) => nav.innerText.replace(${pathSeparators}, " ").trim())`;
const settingsOpen = `${settingsPaths}.some((path) => path.startsWith("Settings "))`;
/** A check for the page, true once Settings shows the page of this name, such as Appearance. */
export const settingsPageOpen = (label) => `${settingsPaths}.includes(${JSON.stringify(asPath(`Settings ${label}`))})`;
const oldSettingsButton = `document.querySelector("[data-app-rail-item=settings]")`;

// By Orca's Open Settings shortcut, Cmd-comma on a new profile, which Orca reads before the page
// does and so works whatever has focus. The icon rail's last item changes between versions: up to
// 1.4.274 it opened Settings, from 1.4.283 it opens a menu with Settings among other items. Before
// that version the shortcut may be the menu bar's alone, which a key sent to the page does not
// reach, so the rail's old Settings button is the way back where there is one.
export async function openSettings(page) {
  await page.key(",", { modifiers: CDP_META, code: "Comma", nativeKeyCode: MAC_KEY_COMMA });
  try {
    await page.waitFor(settingsOpen, "Settings", 5000);
    return;
  } catch {
    // Slow, or not this version's way
  }
  if (await page.evaluate(`!!(${oldSettingsButton})`)) await page.clickOn(oldSettingsButton, "the Settings button");
  await page.waitFor(settingsOpen, "Settings, by Cmd-comma or, before Orca 1.4.283, the rail's Settings button");
}

export function checkPlatform() {
  if (process.platform !== "darwin") throw new Error("This script drives the macOS build of Orca");
  if (!existsSync(appBinary)) throw new Error(`Orca is not at ${appDir}. Set ORCA_APP to its path.`);
}

/** Fails unless the manifest has the theme's app and terminal themes, which the build writes. */
export function checkBuilt(theme) {
  for (const kind of ["themes", "terminalThemes"]) {
    if (!manifest.contributes[kind].some((entry) => entry.id === theme.id)) {
      throw new Error(`orca-plugin.json has no ${theme.id} under ${kind}. Run npm run build first.`);
    }
  }
}
