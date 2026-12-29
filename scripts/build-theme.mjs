// Builds the Orca plugin (orca-plugin.json and, for each of Armada and Armada
// Light, a file under themes/ and one under terminal/) from Tachi Code's
// Armada themes, the source of truth for the colors.
//
//   npm run build [-- <path to armada.ts> [<path to armada-light.ts>]]
//
// Tachi Code provides each theme and its named palette. What is Orca's own
// lives here: the app colors in src/app-tokens.mjs and
// src/app-tokens-light.mjs, and the code colors Orca needs on top of the
// theme's in src/token-colors.mjs and src/token-colors-light.mjs. The two
// themes are built the same way and share no colors: each takes its code
// colors from its own source. A theme's code colors are cut down to what Orca
// reads and to Orca's 16 KiB limit on a theme file; see compactTokenColors
// below.
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { appTokens } from "../src/app-tokens.mjs";
import { appTokens as lightAppTokens } from "../src/app-tokens-light.mjs";
import { grammarNames } from "../src/grammar-names.mjs";
import { tokenColors } from "../src/token-colors.mjs";
import { tokenColors as lightTokenColors } from "../src/token-colors-light.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const darkSource = resolve(
  process.argv[2] ??
    resolve(root, "../tachi-code/src/entrypoints/code/shiki/themes/armada.ts"),
);
// Each theme: the id Orca lists it under, the name of its two files, its
// source in Tachi Code and what Orca adds to it. The light source is beside
// the dark one unless it is named.
const VARIANTS = [
  {
    id: "armada-dark",
    file: "armada",
    source: darkSource,
    appTokens,
    tokenColors,
  },
  {
    id: "armada-light",
    file: "armada-light",
    source: resolve(process.argv[3] ?? resolve(dirname(darkSource), "armada-light.ts")),
    appTokens: lightAppTokens,
    tokenColors: lightTokenColors,
  },
];
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));

// Orca's limits (docs/reference/plugin-themes.md in stablyai/orca)
const THEME_FILE_MAX_BYTES = 16 * 1024;
const MAX_SCOPES_PER_RULE = 64;
const TEXT_CONTRAST = 4.5;
const CODE_CONTRAST = 3;

// ---------------------------------------------------------------- colors --

/** `#rgb`, `#rrggbb` or `#rrggbbaa` as [r, g, b, alpha]. */
function parseHex(hex) {
  const h = hex.slice(1);
  const full = h.length <= 4 ? [...h].map((c) => c + c).join("") : h;
  const n = (i) => parseInt(full.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), full.length === 8 ? n(6) / 255 : 1];
}

/** `top` painted over the opaque `under`. */
function over(top, under) {
  const [r, g, b, a] = parseHex(top);
  const [ur, ug, ub] = parseHex(under);
  const mix = (c, u) => Math.round(c * a + u * (1 - a));
  return [mix(r, ur), mix(g, ug), mix(b, ub), 1];
}

function luminance([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ------------------------------------------------------------ app tokens --

// Tokens Orca accepts translucent, with the opaque token each paints over.
// Every other token must be opaque.
const TRANSLUCENT = {
  "--border": "--background",
  "--input": "--background",
  "--sidebar-border": "--sidebar",
  "--worktree-sidebar-border": "--worktree-sidebar",
  "--worktree-sidebar-section-divider": "--worktree-sidebar",
  "--floating-border": "--popover",
  "--menu-separator": "--popover",
  "--worktree-sidebar-active": "--worktree-sidebar",
  "--worktree-sidebar-active-border": "--worktree-sidebar",
  "--host-badge": "--worktree-sidebar",
  "--split-divider": "--background",
  "--split-divider-hover": "--background",
  "--chat-user-message": "--chat-canvas",
  "--chat-inline-code": "--chat-canvas",
  "--chat-code-block": "--chat-canvas",
  "--chat-selection": "--chat-canvas",
  "--editor-selection": "--editor-surface",
  "--diff-added-background": "--editor-surface",
  "--diff-added-emphasis": "--editor-surface",
  "--diff-added-gutter": "--editor-surface",
  "--diff-removed-background": "--editor-surface",
  "--diff-removed-emphasis": "--editor-surface",
  "--diff-removed-gutter": "--editor-surface",
};

// The text and surface pairs Orca checks, as [text, surface, floor] and, for
// a surface that is over another chat surface, the surfaces beneath it. Orca
// drops a failing pair and paints its own colors, so a failure here stops
// the build. This list follows Orca's documented checks; Orca's own check at
// load time is the authority.
const PAIRS = [
  ["--foreground", "--background", TEXT_CONTRAST],
  ["--foreground", "--editor-surface", TEXT_CONTRAST],
  ["--muted-foreground", "--editor-surface", TEXT_CONTRAST],
  ["--card-foreground", "--card", TEXT_CONTRAST],
  ["--popover-foreground", "--popover", TEXT_CONTRAST],
  ["--primary-foreground", "--primary", TEXT_CONTRAST],
  ["--secondary-foreground", "--secondary", TEXT_CONTRAST],
  ["--muted-foreground", "--background", TEXT_CONTRAST],
  ["--muted-foreground", "--muted", TEXT_CONTRAST],
  ["--accent-foreground", "--accent", TEXT_CONTRAST],
  ["--sidebar-foreground", "--sidebar", TEXT_CONTRAST],
  ["--sidebar-primary-foreground", "--sidebar-primary", TEXT_CONTRAST],
  ["--sidebar-accent-foreground", "--sidebar-accent", TEXT_CONTRAST],
  ["--worktree-sidebar-foreground", "--worktree-sidebar", TEXT_CONTRAST],
  [
    "--worktree-sidebar-accent-foreground",
    "--worktree-sidebar-accent",
    TEXT_CONTRAST,
  ],
  ["--worktree-sidebar-foreground", "--worktree-sidebar-active", TEXT_CONTRAST],
  ["--host-badge-foreground", "--host-badge", TEXT_CONTRAST],
  ["--tab-active-foreground", "--tab-active", TEXT_CONTRAST],
  ["--tab-inactive-foreground", "--tab-inactive", TEXT_CONTRAST],
  ["--tab-inactive-foreground", "--tab-bar", TEXT_CONTRAST],
  // A hovered inactive tab takes the active tab's text color
  ["--tab-active-foreground", "--tab-inactive", TEXT_CONTRAST],
  // The chat, in the colors Orca mixes for it (see chatColors)
  ["--chat-foreground-strong", "--chat-user-message", TEXT_CONTRAST],
  // Links. Orca drops the bubble over the first, and the inline code over the
  // others.
  ["--chat-link", "--chat-user-message", TEXT_CONTRAST, ["--chat-canvas"]],
  ["--chat-link", "--chat-inline-code", TEXT_CONTRAST, ["--chat-canvas"]],
  [
    "--chat-link",
    "--chat-inline-code",
    TEXT_CONTRAST,
    ["--chat-user-message", "--chat-canvas"],
  ],
  ["--chat-bold-foreground", "--chat-canvas", TEXT_CONTRAST],
  ["--chat-bold-foreground", "--chat-user-message", TEXT_CONTRAST],
  ["--chat-muted-foreground", "--chat-canvas", TEXT_CONTRAST],
  ["--chat-muted-foreground", "--chat-code-block", TEXT_CONTRAST],
  // Orca also checks bold text on inline code, but only in a theme without
  // --chat-inline-code-foreground, which both themes set
  ["--chat-inline-code-foreground", "--chat-inline-code", TEXT_CONTRAST],
  // Inline code in a message of the user's
  [
    "--chat-inline-code-foreground",
    "--chat-inline-code",
    TEXT_CONTRAST,
    ["--chat-user-message", "--chat-canvas"],
  ],
  ["--chat-code-foreground", "--chat-code-block", TEXT_CONTRAST],
  ["--chat-foreground", "--chat-code-block", TEXT_CONTRAST],
  // A diff's lines, on the chat and in a code block
  ...["added", "removed"].flatMap((side) =>
    [["--chat-canvas"], ["--chat-code-block", "--chat-canvas"]].map((beneath) => [
      `--chat-diff-${side}`,
      `--diff-${side}-background`,
      TEXT_CONTRAST,
      beneath,
    ]),
  ),
  ["--text-link", "--editor-surface", TEXT_CONTRAST],
  ["--foreground", "--editor-selection", TEXT_CONTRAST],
  // A translucent selection shows the chat surface it is over
  ...[
    [],
    ["--chat-user-message", "--chat-canvas"],
    ["--chat-code-block", "--chat-canvas"],
    ["--chat-inline-code", "--chat-canvas"],
    ["--chat-inline-code", "--chat-user-message", "--chat-canvas"],
  ].map((beneath) => [
    "--chat-selection-foreground",
    "--chat-selection",
    TEXT_CONTRAST,
    beneath,
  ]),
  ["--foreground", "--diff-added-background", TEXT_CONTRAST],
  ["--foreground", "--diff-added-emphasis", TEXT_CONTRAST],
  ["--foreground", "--diff-removed-background", TEXT_CONTRAST],
  ["--foreground", "--diff-removed-emphasis", TEXT_CONTRAST],
  ...[
    "added",
    "modified",
    "deleted",
    "renamed",
    "untracked",
    "copied",
    "ignored",
  ].map((kind) => [`--git-decoration-${kind}`, "--sidebar", CODE_CONTRAST]),
  // Not Orca's checks but Armada's: what a hovered row shows on --accent.
  // Muted text, and the explorer's file names in their git colors, except a
  // deleted file's gray, which is under 4.5:1 on any hover gray.
  ["--muted-foreground", "--accent", TEXT_CONTRAST],
  ...["added", "modified", "renamed", "untracked", "copied"].map((kind) => [
    `--git-decoration-${kind}`,
    "--accent",
    TEXT_CONTRAST,
  ]),
];

/**
 * The opaque color a token paints: itself, or its tint over what is under it.
 * `beneath` names the surfaces under it, topmost first, where that is not the
 * one in TRANSLUCENT: inline code in a message of the user's is over the
 * message, which is over the chat.
 */
function painted(tokens, token, beneath = []) {
  const value = tokens[token];
  const [r, g, b, alpha] = Array.isArray(value) ? value : parseHex(value);
  if (alpha === 1) {
    return [r, g, b, 1];
  }
  const [next = TRANSLUCENT[token], ...rest] = beneath;
  if (!next) {
    throw new Error(`${token} (${value}) must be opaque`);
  }
  const [ur, ug, ub] = painted(tokens, next, rest);
  // Not rounded, as Orca's check does not round
  const mix = (c, u) => c * alpha + u * (1 - alpha);
  return [mix(r, ur), mix(g, ug), mix(b, ub), 1];
}

// Orca's other checks (plugin-theme-contrast-rules.ts in stablyai/orca). A
// ring or line under 2:1 on what it marks is dropped, and so is a border too
// faint to see.
const RINGS = [
  ["--ring", "--background"],
  ["--sidebar-ring", "--sidebar"],
  ["--worktree-sidebar-ring", "--worktree-sidebar"],
  ["--tab-active-indicator", "--tab-active"],
  // The same line marks the active tool of the right sidebar
  ["--tab-active-indicator", "--sidebar"],
];
const RING_CONTRAST = 2;
const BORDERS = [
  "--border",
  "--input",
  "--sidebar-border",
  "--worktree-sidebar-border",
  "--worktree-sidebar-active-border",
  "--split-divider",
  "--split-divider-hover",
  "--floating-border",
  "--menu-separator",
  "--worktree-sidebar-section-divider",
];
const BORDER_MIN_ALPHA = 0.05;

/**
 * The colors Orca mixes for its chat, which no theme sets (main.css and
 * plugin-theme-css-fallbacks.ts in stablyai/orca), at its default chat
 * contrast, as parseHex gives them. The chat's background takes 5% of the
 * text color in a dark theme.
 */
function chatColors(base, tokens) {
  const mix = (from, into, share) =>
    from.map((channel, i) => channel * share + into[i] * (1 - share));
  const text = parseHex(tokens["--foreground"]);
  const canvas = mix(text, parseHex(tokens["--background"]), base === "dark" ? 0.05 : 0);
  const colors = {
    "--chat-canvas": canvas,
    "--chat-foreground": mix(text, canvas, 0.88),
    "--chat-foreground-strong": mix(text, canvas, 0.98),
    "--chat-code-foreground": mix(text, canvas, 0.85),
  };
  for (const [color, source] of [
    ["--chat-link", tokens["--text-link"]],
    ["--chat-diff-added", tokens["--diff-added"] ?? tokens["--git-decoration-added"]],
    ["--chat-diff-removed", tokens["--diff-removed"] ?? tokens["--git-decoration-deleted"]],
  ]) {
    if (source) {
      colors[color] = mix(text, parseHex(source), 0.3);
    }
  }
  return colors;
}

/**
 * The app tokens of a theme for `base` ("dark" or "light") in lower case,
 * checked. Throws on a pair Orca would drop.
 */
export function checkedTokens(name, base, appTokens) {
  const tokens = Object.fromEntries(
    Object.entries(appTokens).map(([token, value]) => [
      token,
      value.toLowerCase(),
    ]),
  );
  const colors = { ...tokens, ...chatColors(base, tokens) };
  const failures = [];
  for (const token of Object.keys(tokens)) {
    try {
      painted(colors, token);
    } catch (error) {
      throw new Error(`${name}: ${error.message}`);
    }
  }
  for (const [text, surface, floor, beneath = []] of PAIRS) {
    if (![text, surface, ...beneath].every((token) => colors[token])) {
      continue;
    }
    // An opaque surface hides another one beneath it, so the pair without
    // that one has already checked it
    if (beneath.length > 1 && parseHex(tokens[surface])[3] === 1) {
      continue;
    }
    const ratio = contrast(
      painted(colors, text),
      painted(colors, surface, beneath),
    );
    if (ratio < floor) {
      const where = beneath.map((token) => ` over ${token}`).join("");
      failures.push(
        `${text} on ${surface}${where} is ${ratio.toFixed(2)}:1, under ${floor}:1`,
      );
    }
  }
  for (const [ring, surface] of RINGS) {
    if (!tokens[ring] || !tokens[surface]) {
      continue;
    }
    const ratio = contrast(painted(tokens, ring), painted(tokens, surface));
    if (ratio < RING_CONTRAST) {
      failures.push(
        `${ring} on ${surface} is ${ratio.toFixed(2)}:1, under ${RING_CONTRAST}:1`,
      );
    }
  }
  for (const border of BORDERS) {
    if (tokens[border] && parseHex(tokens[border])[3] < BORDER_MIN_ALPHA) {
      failures.push(`${border} is under ${BORDER_MIN_ALPHA} opacity`);
    }
  }
  if (failures.length > 0) {
    throw new Error(`${name}, contrast:\n  ${failures.join("\n  ")}`);
  }
  return tokens;
}

// ----------------------------------------------------------- code colors --

// Orca's editor is Monaco. Its built-in languages report Monaco's token
// names, and Orca colors each by one TextMate scope from a fixed table
// (MONACO_TOKEN_SCOPES in plugin-monaco-token-rules.ts in stablyai/orca).
// Only a scope that reaches one of these colors a built-in language. Any
// other scope is read only by a syntax plugin that hands Monaco raw TextMate
// scopes.
const BUILT_IN_SCOPES = [
  "comment",
  "string",
  "constant.character.escape",
  "support.type.property-name",
  "markup.underline.link",
  "markup.inline.raw",
  "markup.heading",
  "string.regexp",
  "constant.numeric",
  "constant",
  "keyword",
  "keyword.control",
  "constant.language",
  "keyword.operator",
  "punctuation",
  "punctuation.definition.tag",
  "entity.name.type",
  "variable",
  "variable.parameter",
  "support.variable",
  "support.function",
  "entity.name.function",
  "entity.name.tag",
  "entity.other.attribute-name",
  "keyword.other.unit",
  "meta.decorator",
  "invalid",
  "markup.italic",
  "markup.bold",
  "markup.quote",
  "meta.separator",
  "entity.name.section.markdown",
  "punctuation.definition.heading.markdown",
];

// Languages whose own scopes are kept while the file has room, first to
// last. Java and Kotlin come last: Armada colors them through semantic
// tokens and parent-scope selectors, neither of which Orca reads.
const LANGUAGE_ORDER = [
  "markdown",
  "ts",
  "tsx",
  "js",
  "jsx",
  "json",
  "html",
  "css",
  "scss",
  "less",
  "yaml",
  "toml",
  "python",
  "rust",
  "go",
  "shell",
  "diff",
  "sql",
  "xml",
  "c",
  "cpp",
  "cs",
  "ruby",
  "php",
  // A handful of scopes each, which Orca shows in a Markdown file's code
  // blocks. Unnamed, they would come after Java and Kotlin, which it doesn't.
  "elixir",
  "swift",
  "java",
  "kotlin",
];

const isWithin = (scope, selector) =>
  scope === selector || scope.startsWith(`${selector}.`);

/** The style Orca resolves for `scope`: per property, the longest selector
 *  that is a dot-prefix of it. */
function resolveStyle(styles, scope) {
  const parts = scope.split(".");
  const out = {};
  for (let length = 1; length <= parts.length; length += 1) {
    Object.assign(out, styles.get(parts.slice(0, length).join(".")));
  }
  return out;
}

const sameStyle = (a, b) =>
  a.foreground === b.foreground && a.fontStyle === b.fontStyle;

/** One rule per style, each split to Orca's scopes-per-rule limit. */
function groupRules(styles) {
  const groups = new Map();
  for (const [selector, style] of styles) {
    const key = JSON.stringify([style.foreground, style.fontStyle]);
    if (!groups.has(key)) {
      groups.set(key, { style, selectors: [] });
    }
    groups.get(key).selectors.push(selector);
  }
  return [...groups.values()].flatMap(({ style, selectors }) => {
    const rules = [];
    for (let i = 0; i < selectors.length; i += MAX_SCOPES_PER_RULE) {
      rules.push({
        scope: selectors.slice(i, i + MAX_SCOPES_PER_RULE),
        settings: style,
      });
    }
    return rules;
  });
}

/**
 * Cuts a VS Code `tokenColors` list down to what Orca reads and what fits.
 *
 *  1. Selectors with a parent scope (`a b`) are dropped: Orca does not read
 *     them.
 *  2. Each selector keeps the style VS Code would resolve for it, the later
 *     rule winning per property.
 *  3. A selector that resolves to the same style without its own rule is
 *     dropped: its parent scope already colors it.
 *  4. What is left is added in order of what it reaches until the file is
 *     full: the theme's Orca-only rules, the scopes Orca's built-in languages
 *     read, then the scopes that belong to no one language, then each
 *     language in LANGUAGE_ORDER, then each other language, fewest selectors
 *     first. A language is added whole or not at all.
 */
export function compactTokenColors(
  tokenColors,
  alwaysKept,
  editorBackground,
  editorForeground,
  fits,
) {
  const report = { parentScope: 0, redundant: 0, lowContrast: [], cut: [] };
  const styles = new Map();
  for (const rule of tokenColors) {
    const scopes = [rule.scope ?? []].flat().flatMap((s) => s.split(","));
    for (const selector of scopes.map((s) => s.trim()).filter(Boolean)) {
      if (/\s/.test(selector)) {
        report.parentScope += 1;
        continue;
      }
      const style = { ...styles.get(selector) };
      if (rule.settings.foreground !== undefined) {
        style.foreground = rule.settings.foreground.toLowerCase();
      }
      if (rule.settings.fontStyle !== undefined) {
        style.fontStyle = rule.settings.fontStyle;
      }
      // Re-set, so the map keeps the order of each selector's last rule
      styles.delete(selector);
      styles.set(selector, style);
    }
  }

  // Every segment that comes before another in a selector of the theme's,
  // taken before redundant selectors are dropped: see knownSuffix below
  const inner = new Set(
    [...styles.keys()].flatMap((selector) => selector.split(".").slice(0, -1)),
  );

  // Deepest first: a dropped selector's children then resolve through the
  // same parent it did.
  const byDepth = [...styles.keys()].sort(
    (a, b) => b.split(".").length - a.split(".").length,
  );
  for (const selector of byDepth) {
    const own = styles.get(selector);
    styles.delete(selector);
    if (sameStyle(resolveStyle(styles, selector), resolveStyle(new Map([...styles, [selector, own]]), selector))) {
      report.redundant += 1;
    } else {
      styles.set(selector, own);
    }
  }

  // Orca replaces a code color under 3:1 on the editor with its own. Armada's
  // dimmest colors are under it on purpose, so each moves toward the editor
  // text only as far as it must, and stays the dimmest thing on the line.
  const background = parseHex(editorBackground);
  const text = parseHex(editorForeground);
  const hex = (rgb) =>
    `#${rgb.slice(0, 3).map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  const readable = new Map();
  for (const [selector, style] of styles) {
    if (!style.foreground) {
      continue;
    }
    if (!readable.has(style.foreground)) {
      const from = over(style.foreground, editorBackground);
      let color = from;
      for (let step = 1; contrast(color, background) < CODE_CONTRAST; step += 1) {
        color = from.map((c, i) => Math.round(c + ((text[i] - c) * step) / 100));
      }
      readable.set(style.foreground, hex(color));
    }
    const lifted = readable.get(style.foreground);
    if (lifted !== hex(over(style.foreground, editorBackground))) {
      report.lowContrast.push(`${selector} ${style.foreground} -> ${lifted}`);
      style.foreground = lifted;
    }
  }

  // A last segment that is a language's own: one named in LANGUAGE_ORDER or
  // in src/grammar-names.mjs, or, for a language Shiki lacks, one that ends at
  // least three selectors and never comes before another segment. A grammar's
  // name is the last segment of its scopes, so a word such as `begin` in
  // `punctuation.definition.parameters.begin.bracket.round.php` names a part
  // of the code, and a selector it ends is a shared one.
  const knownSuffix = new Set([...LANGUAGE_ORDER, ...grammarNames]);
  for (const selector of styles.keys()) {
    const parts = selector.split(".");
    if (parts.length > 2) {
      const last = parts.at(-1);
      const count = [...styles.keys()].filter((s) => s.endsWith(`.${last}`)).length;
      if (
        count >= 3 &&
        !inner.has(last) &&
        !BUILT_IN_SCOPES.some((scope) => scope.endsWith(`.${last}`) || scope === last)
      ) {
        knownSuffix.add(last);
      }
    }
  }
  const languageOf = (selector) => {
    const last = selector.split(".").at(-1);
    return knownSuffix.has(last) ? last : undefined;
  };
  // The languages LANGUAGE_ORDER doesn't name come after it, each a tier of
  // its own, fewest selectors first, so the room left keeps as many as it can
  const unlisted = new Map();
  for (const selector of styles.keys()) {
    const language = languageOf(selector);
    if (language && !LANGUAGE_ORDER.includes(language)) {
      unlisted.set(language, (unlisted.get(language) ?? 0) + 1);
    }
  }
  const otherLanguages = [...unlisted]
    .sort(([a, m], [b, n]) => m - n || (a < b ? -1 : a > b ? 1 : 0))
    .map(([language]) => language);
  const reachesBuiltIn = (selector) =>
    BUILT_IN_SCOPES.some((scope) => isWithin(scope, selector));
  const tiers = [
    ["Orca's own rules", (s) => alwaysKept.has(s)],
    ["built-in languages", (s) => reachesBuiltIn(s)],
    ["shared scopes", (s) => languageOf(s) === undefined],
    ...[...LANGUAGE_ORDER, ...otherLanguages].map((language) => [
      language,
      (s) => languageOf(s) === language,
    ]),
  ];

  const kept = new Map();
  const remaining = new Map(styles);
  for (const [name, belongs] of tiers) {
    const tier = [...remaining].filter(([selector]) => belongs(selector));
    if (tier.length === 0) {
      continue;
    }
    for (const [selector] of tier) {
      remaining.delete(selector);
    }
    const candidate = new Map([...kept, ...tier]);
    if (fits(groupRules(candidate))) {
      for (const [selector, style] of tier) {
        kept.set(selector, style);
      }
    } else {
      report.cut.push(`${name} (${tier.length})`);
    }
  }
  return { rules: groupRules(kept), kept: kept.size, report };
}

// --------------------------------------------------------- terminal theme --

const TERMINAL = {
  background: ["terminal.background", "editor.background"],
  foreground: ["terminal.foreground", "editor.foreground"],
  cursor: ["terminalCursor.foreground", "editorCursor.foreground"],
  cursorAccent: ["terminalCursor.background"],
  selectionBackground: ["terminal.selectionBackground"],
  selectionForeground: ["terminal.selectionForeground"],
  ...Object.fromEntries(
    ["Black", "Red", "Green", "Yellow", "Blue", "Magenta", "Cyan", "White"].flatMap(
      (name) => [
        [name.toLowerCase(), [`terminal.ansi${name}`]],
        [`bright${name}`, [`terminal.ansiBright${name}`]],
      ],
    ),
  ),
};

// ----------------------------------------------------------------- output --

// The pictures on the plugin's page. scripts/capture-screenshots.mjs takes the screenshots and
// scripts/compose-cover.mjs makes the cover from two of them. Orca shows its own drawing of the
// theme in place of a cover the manifest does not name.
//
// Orca takes at most 6 screenshots, so these are 3 subjects, each in both themes. `theme` marks
// a picture as for people whose Orca is light or dark. Orca 1.4.274 shows every picture whatever
// its mode, so each dark picture is followed by its light one and the captions name the theme.
const cover = {
  path: "screenshots/cover-both.webp",
  alt: "Armada and Armada Light in Orca: a TypeScript file above a terminal showing git status and the 16 terminal colors, in each theme",
};
const SUBJECTS = [
  ["chat", "A chat with an agent", "A chat"],
  ["bot-chat", "A chat with a bot, beside its tasks and a list of bots and projects,", "A chat with a bot"],
  ["diff", "A diff of a TypeScript file", "A diff"],
];
const screenshots = SUBJECTS.flatMap(([name, what, caption]) => [
  {
    path: `screenshots/${name}.png`,
    alt: `${what} in Orca with the Armada theme`,
    caption: `${caption}, Armada`,
    theme: "dark",
  },
  {
    path: `screenshots/light/${name}.png`,
    alt: `${what} in Orca with the Armada Light theme`,
    caption: `${caption}, Armada Light`,
    theme: "light",
  },
]);

/**
 * Builds one theme. Returns its two files and its manifest entries. Nothing
 * is written here: a theme that fails must not leave the other's files, or
 * the manifest, out of step with it.
 */
async function build({ id, file, source, appTokens, tokenColors }) {
  const { default: theme, palette } = await import(pathToFileURL(source).href);
  if (!palette) {
    throw new Error(`${source} has no palette export`);
  }
  // A name the palette lacks would otherwise reach the theme as `undefined`
  const named = new Proxy(palette, {
    get(colors, name) {
      if (!(name in colors)) {
        throw new Error(`${source}: the palette has no color named ${String(name)}`);
      }
      return colors[name];
    },
  });
  const tokens = checkedTokens(theme.displayName, theme.type, appTokens(named));
  const orcaTokenColors = tokenColors(named);

  const serialize = (tokenColors) =>
    JSON.stringify({ schemaVersion: 1, base: theme.type, tokens, tokenColors });

  const { rules, kept, report } = compactTokenColors(
    // The Orca-only rules last, so they win over the theme's own
    [...theme.tokenColors, ...orcaTokenColors],
    new Set(orcaTokenColors.flatMap((rule) => rule.scope)),
    tokens["--editor-surface"],
    tokens["--foreground"],
    // One byte for the file's closing newline
    (candidate) =>
      Buffer.byteLength(serialize(candidate)) + 1 <= THEME_FILE_MAX_BYTES,
  );

  const terminal = {};
  for (const [slot, keys] of Object.entries(TERMINAL)) {
    const value = keys.map((key) => theme.colors[key]).find(Boolean);
    if (value) {
      terminal[slot] = value.toLowerCase();
    }
  }

  const themeFile = serialize(rules);

  console.log(`${theme.displayName} (${id})`);
  console.log(`  ${Object.keys(tokens).length} app tokens, all pairs readable`);
  console.log(
    `  ${kept} code scopes in ${rules.length} rules; theme file ${Buffer.byteLength(themeFile) + 1} of ${THEME_FILE_MAX_BYTES} bytes`,
  );
  console.log(
    `  dropped: ${report.parentScope} selectors with a parent scope, ${report.redundant} that repeat their parent's style`,
  );
  if (report.cut.length > 0) {
    console.log(`  cut to fit: ${report.cut.join(", ")}`);
  }
  if (report.lowContrast.length > 0) {
    console.log(
      `  moved to ${CODE_CONTRAST}:1 on the editor, under which Orca paints its own color:\n    ${report.lowContrast.join("\n    ")}`,
    );
  }
  console.log(`  ${Object.keys(terminal).length} terminal colors`);

  return {
    theme: { id, title: theme.displayName, path: `themes/${file}.json` },
    terminalTheme: { id, title: theme.displayName, path: `terminal/${file}.json` },
    files: {
      // Minified: Orca caps the file and the code colors are most of it
      [`themes/${file}.json`]: themeFile + "\n",
      [`terminal/${file}.json`]:
        JSON.stringify({ schemaVersion: 1, mode: theme.type, terminal }, null, 2) +
        "\n",
    },
  };
}

// Run, not imported: the tests import compactTokenColors
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  await main();
}

async function main() {
  const built = [];
  for (const variant of VARIANTS) {
    built.push(await build(variant));
  }

  const manifest = {
    manifestVersion: 2,
    id: pkg.name,
    publisher: pkg.publisher,
    name: pkg.displayName,
    version: pkg.version,
    execution: "data",
    description: pkg.description,
    license: pkg.license,
    repository: pkg.repository.url.replace(/\.git$/, ""),
    engines: { orca: pkg.engines.orca },
    cover,
    screenshots,
    contributes: {
      themes: built.map((entry) => entry.theme),
      terminalThemes: built.map((entry) => entry.terminalTheme),
    },
    capabilities: [],
  };

  mkdirSync(resolve(root, "themes"), { recursive: true });
  mkdirSync(resolve(root, "terminal"), { recursive: true });
  const files = {
    ...Object.assign({}, ...built.map((entry) => entry.files)),
    "orca-plugin.json": JSON.stringify(manifest, null, 2) + "\n",
  };
  for (const [path, content] of Object.entries(files)) {
    writeFileSync(resolve(root, path), content);
  }
}
