// The states `npm run audit` measures: each hover, selection, focus and quiet fill, the surface it
// sits on, and how to bring it about in the hidden Orca. Data only; scripts/audit/run.mjs reads it.
// README.md, "State audit", says how to add one.
//
// LOCATORS name an element in Orca's window:
//   "css selector"                   the first match that has a size
//   { css, text, index }             of the matches whose text (its first line, trimmed) is
//                                    `text`, the `index`th (default 0); either may be left out
//   { js: "expression" }             what the expression returns, for anything else
//
// REGIONS are where a color is read, in the window's CSS pixels. A region is a locator plus:
//   inset: n                         the element's box less n pixels on each side (default 3),
//                                    which keeps rounded corners and outlines out
//   side, gap, size                  a strip outside the element instead: `size` pixels deep,
//                                    `gap` pixels from its "left", "right", "above" or "below"
//                                    edge, as long as that edge less the inset
// The color read is the one most of the region's pixels have, so text and icons on a fill do not
// count, as long as they cover less of it than the fill does.
//
// A STATE is:
//   name, kind                       kind is hover, selected, focused or quiet (a fill at rest)
//   scene                            the name of a scene below, set up before the state is read
//   on                               what the surface is, in words: frame, editor, card...
//   recipe                           how Orca paints it, where known (for the report)
//   fill, base                       the regions of the state's fill and of the surface under it
//   hover                            true to hover the fill's element, or a locator to hover
//   steps                            steps to run before it is read (see SCENES)
//   probe                            for a state a fresh profile cannot show: an element Orca's
//                                    CSS paints on the real surface; see PROBES
//   orca                             { from, before }: the Orca versions that have it, for a
//                                    state Orca added or took away; in another it is skipped
// The pointer is parked where it hovers nothing before each state, unless the state hovers.
//
// SCENES set the window up for the states that name them. When the next state names another
// scene, the runner runs this one's `leave` steps and then the other's `setup`. A step is one of:
//   { click: locator }               a click with the pointer, at the element's center
//   { press: locator }               element.click() in the page, which does not need the
//                                    element to be in view or still
//   { rightClick: locator }
//   { key: "Escape" }                a key, by its DevTools name
//   { openSettings: true }           Orca's Settings, as scripts/hidden-orca.mjs opens them
//   { scroll: locator }              scrolls the element to the middle of its scroller
//   { blur: true }                   takes the keyboard focus off whatever has it
//   { waitFor: locator }             waits until it is there
//   { sleep: ms }
// Any step can carry `if: locator` (run only when that element is there) or `unless: locator`.
//
// PROBES: { into, at: [x, y], width, html } puts `html` in a box at [x, y] from the top left of
// the `into` element, fixed in place over it and inside it in the page, so Orca's CSS and the
// surface under it are the real ones. `clone: locator` in place of `html` copies an element of
// Orca's own. The probe's element is "[data-audit-probe] > *". Each probe is removed after its state.

const cardsHint = `[...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.innerText?.includes("Customize cards anytime"))`;

/** What every theme's window starts as, after scripts/hidden-orca.mjs has set it up. */
export const start = {
  // The floating workspace's button, which Orca 1.4.283 hides unless this is on
  settings: { floatingTerminalEnabled: true },
  // Agent rows on the workspace card, which Orca 1.4.309 draws as a stack of marks by default
  ui: { agentActivityDisplayMode: "full" },
  // Two tabs: a file, and a chat with scripts/fake-claude.mjs in front
  orca: [
    ["file", "open", "src/schedule.ts", "--focus"],
    ["agent", "launch", "--agent", "claude", "--surface", "chat", "--prompt", "How does `book` pick a berth?", "--focus"],
  ],
  // The fake agent's answer ends with these words
  waitForText: "for the rest",
  steps: [
    // Orca asks for a GitHub star a moment after an agent has answered
    { sleep: 4000 },
    { press: { css: "button", text: "Later" }, if: { css: "button", text: "Later" } },
    // Orca 1.4.299 opens a tip on what the workspace cards show once an agent has run. Closing it
    // opens a hint beside the sidebar's options, which closes itself in 8 s.
    { press: { css: "button", text: "Got it" }, if: { css: "button", text: "Got it" } },
    { sleep: 800 },
    { sleep: 9000, if: { js: cardsHint } },
    // And a card that offers to save the project's setup script, over the left sidebar
    { press: 'button[aria-label="Dismiss setup scripts"]', if: 'button[aria-label="Dismiss setup scripts"]' },
  ],
};

const explorerRow = (text) => ({ css: "[data-file-explorer-row]", text });
const navItem = (text) => ({ css: "button", text });
// The chip on a Settings nav item: OPTIONAL on AI Provider Accounts up to Orca 1.4.304, then Beta
// on Artifacts. Orca's CSS sets the first in capitals, so its text reads OPTIONAL.
const navChip = `(() => {
  const nav = document.querySelector("[data-settings-sidebar]") ?? document;
  const chips = [...nav.querySelectorAll("button span")].filter((e) => {
    const box = e.getBoundingClientRect();
    return e.children.length === 0 && box.width > 0 && box.height > 0;
  });
  return chips.find((e) => e.innerText.trim() === "OPTIONAL") ?? chips.find((e) => e.innerText.trim() === "Beta");
})()`;
const navChipRow = `${navChip}?.closest("button")`;
// From Orca 1.4.291 the Explorer has one search field, under its Search files button, with Match
// Case and other options in it; before, a Files/Content switch above an open field
const searchField = 'div:has(> input[data-explorer-query-input="files"])';
const chatTab = "[data-tab-id][data-active=true]";
// The chat's tab by its name, which starts with How in every Orca: the agent's title (How booking
// picks a berth) up to about Orca 1.4.304, the prompt (How does `book` pick a berth?) in 1.4.309
const chatTabByName = {
  js: '[...document.querySelectorAll("[data-tab-id]")].find((tab) => tab.getBoundingClientRect().width > 0 && tab.innerText.trim().startsWith("How "))',
};

export const scenes = {
  // The chat in front, the workspaces in the left sidebar and the Explorer in the right
  chat: {
    setup: [
      { press: "[data-app-rail-item=workspaces]", unless: "#workspace-list-region" },
      { press: 'button[aria-label^="Explorer"]', unless: "[data-orca-explorer-shell]" },
      { sleep: 800 },
      { press: 'button[aria-label="Search files"]', if: 'button[aria-label="Search files"]', unless: "input[data-explorer-query-input]" },
      { sleep: 500 },
      // Opening the search puts the caret in its field, which rings it
      { blur: true },
    ],
  },
  // The file's tab in front: the chat's agent row in the left sidebar is no longer the focused one
  file: {
    setup: [{ click: { css: "[data-tab-id]", text: "schedule.ts" } }, { sleep: 1000 }],
    leave: [{ click: chatTabByName }, { sleep: 800 }],
  },
  // The chat tab's menu
  menu: {
    setup: [{ rightClick: chatTab }, { waitFor: "[role=menu]" }, { sleep: 500 }],
    leave: [{ key: "Escape" }, { sleep: 400 }],
  },
  // The right sidebar's Agents panel
  agents: {
    setup: [
      { press: 'button[aria-label="Agents"]' },
      { sleep: 1200 },
      // Orca advertises session search in a dialog the first time
      { key: "Escape", if: "[role=dialog]" },
      { sleep: 400 },
    ],
    leave: [{ press: 'button[aria-label^="Explorer"]' }, { sleep: 800 }],
  },
  // Settings, on the Appearance page
  settings: {
    setup: [
      { openSettings: true },
      { sleep: 800 },
      { key: "Escape", if: "[role=dialog]" },
      { press: navItem("Appearance") },
      { sleep: 1200 },
    ],
    leave: [{ press: { css: "button", text: "Back to app" } }, { sleep: 1000 }],
  },
};

// The workspace card under an agent row, read below the row: from Orca 1.4.309 the row reaches
// nearly to the card's sides, so a strip beside it lands on the frame
const cardBelowRow = { side: "below", gap: 2, size: 3 };

const frameLeftOf = (locator) => ({ ...(typeof locator === "string" ? { css: locator } : locator), side: "left", gap: 2, size: 4 });

export const states = [
  // -- The icon rail ---------------------------------------------------------------------------
  {
    name: "Icon rail: current item",
    kind: "selected",
    scene: "chat",
    on: "frame",
    recipe: "10% of the text color",
    fill: { css: "[data-app-rail-item=workspaces]" },
    base: { css: "[data-app-rail-item=workspaces]", side: "below", gap: 2, size: 4 },
  },
  {
    name: "Icon rail: hovered item",
    kind: "hover",
    scene: "chat",
    on: "frame",
    recipe: "6% of the text color",
    fill: { css: "[data-app-rail-item=tasks]" },
    base: { css: "[data-app-rail-item=tasks]", side: "below", gap: 2, size: 4 },
    hover: true,
  },

  // -- The left sidebar ------------------------------------------------------------------------
  {
    name: "Left sidebar: search box",
    kind: "quiet",
    scene: "chat",
    on: "frame",
    recipe: "5% of the text color",
    fill: { css: 'button[aria-label^="Search bots"]' },
    base: { css: 'button[aria-label^="Search bots"]', side: "below", gap: 2, size: 4 },
  },
  {
    name: "Left sidebar: search box hovered",
    kind: "hover",
    scene: "chat",
    on: "frame",
    recipe: "8% of the text color",
    fill: { css: 'button[aria-label^="Search bots"]' },
    base: { css: 'button[aria-label^="Search bots"]', side: "below", gap: 2, size: 4 },
    hover: true,
  },
  {
    name: "Left sidebar: current workspace",
    kind: "selected",
    scene: "chat",
    on: "frame",
    recipe: "--worktree-sidebar-active",
    fill: { css: "[data-worktree-card-active=primary]", inset: 4 },
    base: { css: "[data-worktree-card-active=primary]", side: "below", gap: 8, size: 6 },
  },
  {
    name: "Left sidebar: focused agent row",
    kind: "focused",
    scene: "chat",
    on: "current workspace",
    recipe: "light: 12% of the text color into --sidebar-accent; dark: --accent at 70%",
    fill: { css: "[data-focused-agent-pane=true]" },
    base: { css: "[data-focused-agent-pane=true]", ...cardBelowRow },
  },
  {
    name: "Left sidebar: focused agent row, hovered",
    kind: "hover",
    scene: "chat",
    on: "current workspace",
    recipe: "as the focused row",
    fill: { css: "[data-focused-agent-pane=true]" },
    base: { css: "[data-focused-agent-pane=true]", ...cardBelowRow },
    hover: true,
  },
  // Probes on the frame of the left sidebar: a fresh profile has no bot, no workspace being made
  // and no workspace in a second pane
  {
    name: "Left sidebar: focused agent row, out of a workspace row",
    kind: "focused",
    scene: "chat",
    on: "frame",
    recipe: "as the focused row",
    probe: { into: "#workspace-list-region", at: [12, 420], width: 228, clone: "[data-focused-agent-pane=true]" },
    fill: { css: "[data-audit-probe] > *" },
    base: frameLeftOf("[data-audit-probe] > *"),
  },
  {
    name: "Left sidebar: bot chat, selected",
    kind: "selected",
    scene: "chat",
    on: "frame",
    recipe: "--sidebar-accent",
    probe: {
      into: "#workspace-list-region",
      at: [12, 420],
      width: 228,
      html: '<div class="group/bot-chat flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded-md pr-0.5 pl-1 text-xs text-muted-foreground outline-none hover:bg-sidebar-accent bg-sidebar-accent">Harbor bot</div>',
    },
    fill: { css: "[data-audit-probe] > *" },
    base: frameLeftOf("[data-audit-probe] > *"),
  },
  {
    name: "Left sidebar: bot chat, hovered",
    kind: "hover",
    scene: "chat",
    on: "frame",
    recipe: "--sidebar-accent",
    probe: {
      into: "#workspace-list-region",
      at: [12, 420],
      width: 228,
      html: '<div class="group/bot-chat flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded-md pr-0.5 pl-1 text-xs text-muted-foreground outline-none hover:bg-sidebar-accent">Harbor bot</div>',
    },
    fill: { css: "[data-audit-probe] > *" },
    base: frameLeftOf("[data-audit-probe] > *"),
    hover: true,
  },
  {
    name: "Left sidebar: workspace being made, the active one",
    kind: "selected",
    scene: "chat",
    on: "frame",
    recipe: "--sidebar-accent at 70%",
    probe: {
      into: "#workspace-list-region",
      at: [12, 420],
      width: 228,
      html: '<div class="group flex w-full items-center gap-1 rounded-md transition-colors border border-sidebar-ring/35 bg-sidebar-accent/70 ring-1 ring-sidebar-ring/30" style="height:24px">new-berths</div>',
    },
    fill: { css: "[data-audit-probe] > *" },
    base: frameLeftOf("[data-audit-probe] > *"),
  },
  {
    name: "Left sidebar: workspace being made, another, hovered",
    kind: "hover",
    scene: "chat",
    on: "frame",
    recipe: "--sidebar-accent at 60%",
    probe: {
      into: "#workspace-list-region",
      at: [12, 420],
      width: 228,
      html: '<div class="group flex w-full items-center gap-1 rounded-md transition-colors border border-transparent hover:bg-sidebar-accent/60" style="height:24px">new-berths</div>',
    },
    fill: { css: "[data-audit-probe] > *" },
    base: frameLeftOf("[data-audit-probe] > *"),
    hover: true,
  },
  {
    name: "Left sidebar: workspace in a second pane",
    kind: "selected",
    scene: "chat",
    on: "frame",
    recipe: "--sidebar-accent at 45%",
    probe: {
      into: "#workspace-list-region",
      at: [12, 420],
      width: 228,
      html: '<div class="rounded-lg border" data-worktree-card-surface="" data-worktree-card-active="secondary" style="height:24px"></div>',
    },
    fill: { css: "[data-audit-probe] > *" },
    base: frameLeftOf("[data-audit-probe] > *"),
  },

  // -- The strip of tabs -----------------------------------------------------------------------
  {
    name: "Tab strip: inactive tab",
    kind: "quiet",
    scene: "chat",
    on: "tab strip",
    recipe: "--tab-inactive",
    fill: { css: "[data-tab-id][data-active=false]", inset: 5 },
    base: { css: 'button[aria-label="New tab"]', side: "right", gap: 12, size: 6 },
  },
  {
    name: "Tab strip: hovered inactive tab",
    kind: "hover",
    scene: "chat",
    on: "tab strip",
    recipe: "no fill; the text darkens",
    fill: { css: "[data-tab-id][data-active=false]", inset: 5 },
    base: { css: 'button[aria-label="New tab"]', side: "right", gap: 12, size: 6 },
    hover: true,
  },
  {
    name: "Tab strip: active tab",
    kind: "selected",
    scene: "chat",
    on: "tab strip",
    recipe: "--tab-active",
    fill: { css: chatTab, inset: 5 },
    base: { css: 'button[aria-label="New tab"]', side: "right", gap: 12, size: 6 },
  },

  // -- The right sidebar: the Explorer ---------------------------------------------------------
  {
    name: "Right sidebar: switch track",
    kind: "quiet",
    scene: "chat",
    on: "frame",
    recipe: "--muted",
    orca: { before: "1.4.291" },
    // The segment that is not chosen shows the track
    fill: { css: '[aria-label="Explorer search mode"] [data-state=off]', inset: 4 },
    base: frameLeftOf('[aria-label="Explorer search mode"]'),
  },
  {
    name: "Right sidebar: chosen segment",
    kind: "selected",
    scene: "chat",
    on: "switch track",
    recipe: "12% of the text color",
    orca: { before: "1.4.291" },
    fill: { css: '[aria-label="Explorer search mode"] [data-state=on]', inset: 4 },
    base: { css: '[aria-label="Explorer search mode"] [data-state=off]', inset: 4 },
  },
  {
    name: "Right sidebar: search option on",
    kind: "selected",
    scene: "chat",
    on: "search field",
    recipe: "15% of the text color",
    orca: { from: "1.4.291" },
    steps: [
      { press: 'button[aria-label="Match Case"]', unless: 'button[aria-label="Match Case"][aria-pressed=true]' },
      { blur: true },
    ],
    fill: { css: 'button[aria-label="Match Case"][aria-pressed=true]', inset: 4 },
    // The field, through its input, which paints nothing of its own
    base: { css: 'input[data-explorer-query-input="files"]' },
  },
  {
    name: "Right sidebar: Find files field",
    kind: "quiet",
    scene: "chat",
    on: "frame",
    recipe: "--muted at 60%; from Orca 1.4.291 --background (dark: --input at 30%) inside a --border outline",
    // The search option the state before turned on, off again
    steps: [
      { press: 'button[aria-label="Match Case"][aria-pressed=true]', if: 'button[aria-label="Match Case"][aria-pressed=true]' },
      { blur: true },
    ],
    fill: { css: searchField },
    base: frameLeftOf(searchField),
  },
  {
    name: "Right sidebar: hovered file",
    kind: "hover",
    scene: "chat",
    on: "frame",
    recipe: "--accent",
    fill: explorerRow("index.html"),
    base: { ...explorerRow("README.md"), side: "below", gap: 24, size: 8 },
    hover: true,
  },
  {
    name: "Right sidebar: selected file",
    kind: "selected",
    scene: "chat",
    on: "frame",
    recipe: "light: 8% of the text color into --accent; dark: --accent at 70%",
    fill: { css: "[data-file-explorer-row][data-selected=true]" },
    base: { ...explorerRow("README.md"), side: "below", gap: 24, size: 8 },
  },
  {
    name: "Right sidebar: selected file hovered",
    kind: "hover",
    scene: "chat",
    on: "frame",
    recipe: "light: 10% of the text color into --accent; dark: --accent at 80%",
    fill: { css: "[data-file-explorer-row][data-selected=true]" },
    base: { ...explorerRow("README.md"), side: "below", gap: 24, size: 8 },
    hover: true,
  },
  {
    name: "Right sidebar: hovered tool",
    kind: "hover",
    scene: "chat",
    on: "frame",
    recipe: "no fill; the icon brightens",
    fill: { css: 'button[aria-label^="Source Control"]', inset: 4 },
    base: { css: 'button[aria-label="Checks"]', side: "right", gap: 12, size: 6 },
    hover: true,
  },

  // -- The chat --------------------------------------------------------------------------------
  {
    name: "Chat: your message",
    kind: "quiet",
    scene: "chat",
    on: "chat",
    recipe: "--chat-user-message",
    fill: { css: '[class~="bg-chat-user-surface"]', inset: 4 },
    base: { css: '[class~="bg-chat-user-surface"]', side: "left", gap: 8, size: 6 },
  },
  {
    name: "Chat: inline code",
    kind: "quiet",
    scene: "chat",
    on: "chat",
    recipe: "Orca's, outlined",
    fill: { css: '[data-native-chat-message-id^="claude"] code[class~="bg-accent"]', inset: 2 },
    base: { css: '[data-native-chat-message-id^="claude"] code[class~="bg-accent"]', side: "above", gap: 6, size: 4 },
  },
  {
    name: "Chat: code block",
    kind: "quiet",
    scene: "chat",
    on: "chat",
    recipe: "Orca's, outlined",
    fill: { css: "[data-native-chat-code-block]", inset: 4 },
    base: { css: "[data-native-chat-code-block]", side: "left", gap: 4, size: 4 },
  },
  {
    name: "Chat: table header",
    kind: "quiet",
    scene: "chat",
    on: "chat",
    recipe: "--muted at 60%",
    fill: { css: ".native-chat-markdown th" },
    base: { css: ".native-chat-markdown table", side: "left", gap: 5, size: 4 },
  },
  {
    name: "Chat: message box",
    kind: "quiet",
    scene: "chat",
    on: "chat",
    recipe: "Orca's, outlined",
    fill: { css: "[data-native-chat-dock-pinned]", inset: 6 },
    base: { css: "[data-native-chat-dock-pinned]", side: "left", gap: 6, size: 6 },
  },

  // -- Floating and status bar -----------------------------------------------------------------
  {
    name: "Floating button",
    kind: "quiet",
    scene: "chat",
    on: "frame",
    recipe: "Orca's",
    fill: { css: 'button[aria-label="Show floating workspace"]', inset: 4 },
    // Clear of the button's shadow, and of its tooltip, which opens to its left on hover
    base: { css: 'button[aria-label="Show floating workspace"]', side: "above", gap: 24, size: 6 },
  },
  {
    name: "Floating button hovered",
    kind: "hover",
    scene: "chat",
    on: "frame",
    recipe: "light: --accent; dark: --accent mixed toward white",
    fill: { css: 'button[aria-label="Show floating workspace"]', inset: 4 },
    // Clear of the button's shadow, and of its tooltip, which opens to its left on hover
    base: { css: 'button[aria-label="Show floating workspace"]', side: "above", gap: 24, size: 6 },
    hover: true,
  },
  {
    name: "Status bar: hovered item",
    kind: "hover",
    scene: "chat",
    on: "frame",
    recipe: "--accent at 70%",
    fill: { css: 'button[aria-label^="Ports"]', inset: 2 },
    base: { css: 'button[aria-label^="Ports"]', side: "left", gap: 3, size: 3 },
    hover: true,
  },

  // -- The left sidebar with the file in front -------------------------------------------------
  {
    name: "Left sidebar: agent row hovered, not focused",
    kind: "hover",
    scene: "file",
    on: "current workspace",
    recipe: "--worktree-sidebar-accent",
    fill: { css: "[data-workspace-agent-row]" },
    base: { css: "[data-workspace-agent-row]", ...cardBelowRow },
    hover: true,
  },

  // -- A menu ----------------------------------------------------------------------------------
  {
    name: "Menu",
    kind: "quiet",
    scene: "menu",
    on: "chat",
    recipe: "--popover",
    fill: { css: "[role=menu]", inset: 6 },
    // Clear of the menu's shadow
    base: { css: "[role=menu]", side: "left", gap: 40, size: 6 },
  },
  {
    name: "Menu: item under the pointer",
    kind: "hover",
    scene: "menu",
    on: "menu",
    recipe: "light: black at 8%; dark: Orca's",
    fill: { css: "[role=menuitem]", text: "Pin Tab" },
    // The menu around it, most of which is not hovered
    base: { css: "[role=menu]", inset: 6 },
    hover: true,
  },

  // -- The right sidebar: the Agents panel -----------------------------------------------------
  {
    name: "Agents panel: switch track",
    kind: "quiet",
    scene: "agents",
    on: "frame",
    recipe: "--sidebar-accent at 35%",
    fill: { css: '[aria-label^="Session History scope"] [role=radio][title="All"]', inset: 5 },
    base: frameLeftOf('[aria-label^="Session History scope"]'),
  },
  {
    name: "Agents panel: chosen segment",
    kind: "selected",
    scene: "agents",
    on: "switch track",
    recipe: "Orca's",
    fill: { css: '[aria-label^="Session History scope"] [role=radio][aria-checked=true]', inset: 5 },
    base: { css: '[aria-label^="Session History scope"] [role=radio][title="All"]', inset: 5 },
  },
  {
    name: "Agents panel: hovered segment",
    kind: "hover",
    scene: "agents",
    on: "switch track",
    recipe: "--sidebar-accent",
    fill: { css: '[aria-label^="Session History scope"] [role=radio][title="Project"]', inset: 5 },
    base: { css: '[aria-label^="Session History scope"] [role=radio][title="All"]', inset: 5 },
    hover: true,
  },
  {
    name: "Agents panel: hovered row",
    kind: "hover",
    scene: "agents",
    on: "frame",
    recipe: "--sidebar-accent at 50%",
    fill: { css: '[data-right-sidebar-panel] [class~="hover:bg-sidebar-accent/50"]' },
    base: { css: '[data-right-sidebar-panel] [class~="hover:bg-sidebar-accent/50"]', side: "below", gap: 8, size: 6 },
    hover: true,
  },
  {
    name: "Agents panel: hovered button",
    kind: "hover",
    scene: "agents",
    on: "frame",
    recipe: "--sidebar-accent",
    fill: { css: 'button[aria-label^="Session History host"]', inset: 4 },
    base: { css: 'button[aria-label^="Session History host"]', side: "left", gap: 8, size: 4 },
    hover: true,
  },
  {
    name: "Agents panel: search hit",
    kind: "selected",
    scene: "agents",
    on: "frame",
    recipe: "--sidebar-accent",
    probe: {
      into: "[data-right-sidebar-panel]",
      at: [16, 300],
      width: 300,
      html: '<mark class="rounded-sm bg-sidebar-accent px-0.5 font-medium text-sidebar-accent-foreground" style="font-size:24px">berth berth berth</mark>',
    },
    fill: { css: "[data-audit-probe] > *", inset: 1 },
    base: { css: "[data-audit-probe] > *", side: "left", gap: 6, size: 4 },
  },

  // -- Settings --------------------------------------------------------------------------------
  {
    name: "Settings nav: hovered item",
    kind: "hover",
    scene: "settings",
    on: "frame",
    recipe: "--worktree-sidebar-accent at 60%",
    fill: { ...navItem("Orchestration"), inset: 4 },
    base: { ...navItem("Orchestration"), side: "left", gap: 3, size: 4 },
    hover: true,
  },
  {
    name: "Settings nav: chip",
    kind: "quiet",
    scene: "settings",
    on: "frame",
    recipe: "--muted; from Orca 1.4.309 5% of the sidebar's text color",
    steps: [{ scroll: { js: navChipRow } }],
    fill: { js: navChip, inset: 2 },
    base: { js: navChip, side: "left", gap: 6, size: 4 },
  },
  {
    name: "Settings nav: chip, its row hovered",
    kind: "quiet",
    scene: "settings",
    on: "hovered row",
    recipe: "--muted on --worktree-sidebar-accent at 60%; from Orca 1.4.309 5% of the sidebar's text color on it at 70%",
    fill: { js: navChip, inset: 2 },
    base: { js: navChip, side: "left", gap: 6, size: 4 },
    hover: { js: navChipRow },
  },
  {
    name: "Settings nav: selected item",
    kind: "selected",
    scene: "settings",
    on: "frame",
    recipe: "--worktree-sidebar-accent",
    // The navigation is longer than the window, and Appearance is below its fold
    steps: [{ scroll: navItem("Appearance") }, { sleep: 600 }],
    fill: { ...navItem("Appearance"), inset: 4 },
    base: { ...navItem("Appearance"), side: "left", gap: 3, size: 4 },
  },
  {
    name: "Settings: card",
    kind: "quiet",
    scene: "settings",
    on: "page",
    recipe: "--card at 50%",
    fill: { css: "[data-settings-group-card]", inset: 4 },
    base: { css: "[data-settings-group-card]", side: "left", gap: 40, size: 8 },
  },
  {
    name: "Settings: chosen segment of a switch",
    kind: "selected",
    scene: "settings",
    on: "card",
    recipe: "--accent",
    fill: { css: '[role=radiogroup][aria-label="Theme"] [role=radio][aria-checked=true]', inset: 4 },
    base: { css: '[role=radiogroup][aria-label="Theme"]', side: "below", gap: 4, size: 4 },
  },
  {
    name: "Settings: hovered segment of a switch",
    kind: "hover",
    scene: "settings",
    on: "card",
    recipe: "no fill; the text darkens",
    fill: { css: '[role=radiogroup][aria-label="Theme"] [role=radio]', text: "System", inset: 4 },
    base: { css: '[role=radiogroup][aria-label="Theme"]', side: "below", gap: 4, size: 4 },
    hover: true,
  },
  {
    name: "Settings: button",
    kind: "quiet",
    scene: "settings",
    on: "card",
    recipe: "--input at 30% (dark) / --background",
    fill: { css: "button[data-slot=button]", text: "Browse themes", inset: 4 },
    base: { css: "button[data-slot=button]", text: "Browse themes", side: "below", gap: 4, size: 4 },
  },
  {
    name: "Settings: button hovered",
    kind: "hover",
    scene: "settings",
    on: "card",
    recipe: "light: --accent; dark: half of --input",
    fill: { css: "button[data-slot=button]", text: "Browse themes", inset: 4 },
    base: { css: "button[data-slot=button]", text: "Browse themes", side: "below", gap: 4, size: 4 },
    hover: true,
  },
  {
    name: "Settings: select",
    kind: "quiet",
    scene: "settings",
    on: "card",
    recipe: "--input at 30% (dark) / --background",
    fill: { css: 'button[role=combobox][aria-label="Language"]', inset: 4 },
    base: { css: 'button[role=combobox][aria-label="Language"]', side: "below", gap: 4, size: 4 },
  },
  {
    name: "Settings: select hovered",
    kind: "hover",
    scene: "settings",
    on: "card",
    recipe: "light: --accent; dark: half of --input",
    fill: { css: 'button[role=combobox][aria-label="Language"]', inset: 4 },
    base: { css: 'button[role=combobox][aria-label="Language"]', side: "below", gap: 4, size: 4 },
    hover: true,
  },
  // Further down the page
  {
    name: "Settings: chosen segment of a small switch",
    kind: "selected",
    scene: "settings",
    on: "card",
    recipe: "--accent",
    steps: [{ scroll: '[role=radiogroup][aria-label="Left sidebar appearance"]' }, { sleep: 600 }],
    fill: { css: '[role=radiogroup][aria-label="Left sidebar appearance"] [role=radio][aria-checked=true]', inset: 3 },
    base: { css: '[role=radiogroup][aria-label="Left sidebar appearance"]', side: "below", gap: 4, size: 4 },
  },
  {
    name: "Settings: hovered segment of a small switch",
    kind: "hover",
    scene: "settings",
    on: "card",
    recipe: "no fill; the text darkens",
    fill: { css: '[role=radiogroup][aria-label="Left sidebar appearance"] [role=radio][aria-checked=false]', inset: 3 },
    base: { css: '[role=radiogroup][aria-label="Left sidebar appearance"]', side: "below", gap: 4, size: 4 },
    hover: true,
  },
  // Last in Settings: it leaves the chip's page open
  {
    name: "Settings nav: chip, its row selected",
    kind: "quiet",
    scene: "settings",
    on: "selected row",
    recipe: "--muted on --worktree-sidebar-accent; from Orca 1.4.309 5% of the sidebar's text color on it",
    steps: [{ press: { js: navChipRow } }, { scroll: { js: navChipRow } }, { sleep: 1000 }],
    fill: { js: navChip, inset: 2 },
    base: { js: navChip, side: "left", gap: 6, size: 4 },
  },
];
