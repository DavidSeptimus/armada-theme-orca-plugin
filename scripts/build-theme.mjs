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
// colors from its own source. A theme's code colors are a curated base layer
// (src/syntax-base.mjs) and the languages listed in src/syntax-languages.mjs,
// each in Tachi Code's colors; see composeTokenColors below. The build fails
// when they don't fit Orca's 16 KiB limit on a theme file.
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { appTokens } from "../src/app-tokens.mjs";
import { appTokens as lightAppTokens } from "../src/app-tokens-light.mjs";
import { grammarNames } from "../src/grammar-names.mjs";
import { baseScopes } from "../src/syntax-base.mjs";
import { languages } from "../src/syntax-languages.mjs";
import { monacoTokens } from "../src/monaco-tokens.mjs";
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

// The scopes Orca's own highlighting reads, from Orca 1.4.326
// (plugin-monaco-token-rules.ts and markdown-monaco-theme-rules.ts in
// stablyai/orca). Monaco's languages, and syntax plugins, whose TextMate
// scopes Orca folds onto Monaco's names, read the first list. Markdown files
// and the code blocks in them read the second. Each scope must come out of
// the build styled as the theme styles it, which the base sees to: a scope
// it leaves out fails the build.
export const ORCA_SCOPES = [
  // MONACO_TOKEN_SCOPES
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
  "support.variable",
  // MARKDOWN_NESTED_SCOPES, a Markdown heading's text and `#` and its rule
  "entity.name.section.markdown",
  "punctuation.definition.heading.markdown",
  "meta.separator",
  // PIERRE_TOKEN_TO_SCOPE, those not above
  "markup.bold.italic",
  "markup.strikethrough",
  "string.other.link.title.markdown",
  "punctuation.definition.list.begin.markdown",
  "variable.other.constant",
  "storage.type",
  "storage.type.class.jsdoc",
  "meta.preprocessor",
  "variable.language",
  "entity.name.label",
  "support.class.component",
  "meta.tag.sgml",
  "entity.other.attribute-name.class.css",
  "entity.other.attribute-name.id.css",
  "entity.other.attribute-name.pseudo-class.css",
  "punctuation.section.embedded",
  "markup.inserted",
  "markup.deleted",
  "support.type.primitive",
];

// Orca's own table from Monaco's token names to the scope it colors each by
// (MONACO_TOKEN_SCOPES in plugin-monaco-token-rules.ts in stablyai/orca,
// 1.4.326). Orca writes a rule for each name it can color, after a rule for
// each simple selector of the theme, so the Monaco layer below checks a name
// against both.
const MONACO_TOKEN_SCOPES = {
  comment: "comment",
  string: "string",
  "string.escape": "constant.character.escape",
  "string.key": "support.type.property-name",
  "string.link": "markup.underline.link",
  "string.raw": "markup.inline.raw",
  "keyword.heading": "markup.heading",
  regexp: "string.regexp",
  number: "constant.numeric",
  constant: "constant",
  keyword: "keyword",
  "keyword.flow": "keyword.control",
  "keyword.json": "constant.language",
  operator: "keyword.operator",
  delimiter: "punctuation",
  "delimiter.html": "punctuation.definition.tag",
  "delimiter.xml": "punctuation.definition.tag",
  type: "entity.name.type",
  identifier: "variable",
  variable: "variable",
  "variable.parameter": "variable.parameter",
  "variable.predefined": "support.variable",
  predefined: "support.function",
  function: "entity.name.function",
  tag: "entity.name.tag",
  metatag: "entity.name.tag",
  "tag.class": "entity.other.attribute-name",
  "tag.id": "entity.other.attribute-name",
  "attribute.name": "entity.other.attribute-name",
  "attribute.value": "string",
  "attribute.value.number": "constant.numeric",
  "attribute.value.hex": "constant.numeric",
  "attribute.value.unit": "keyword.other.unit",
  key: "support.type.property-name",
  annotation: "meta.decorator",
  invalid: "invalid",
  emphasis: "markup.italic",
  strong: "markup.bold",
  "keyword.md": "markup.heading",
  "string.md": "markup.inline.raw",
  "variable.md": "markup.inline.raw",
  "comment.md": "markup.quote",
};

// Monaco's names for one built-in language that Orca writes a rule of its own
// for, after the theme's, through the chain of the Monaco names above
// (BUILT_IN_SPECIFIC_TOKENS in plugin-monaco-token-rules.ts, 1.4.326)
const ORCA_SPECIFIC_TOKENS = [
  "string.key.json", "string.value.json", "keyword.json", "keyword.flow.scss",
  "delimiter.html", "delimiter.xml", "string.html", "string.sql", "string.yaml",
  "operator.sql", "operator.swift", "operator.scss", "predefined.sql", "metatag.html",
  "metatag.xml", "metatag.php", "metatag.content.html", "tag.class.pug", "tag.id.pug",
  "attribute.value.html", "attribute.value.xml", "attribute.value.number.css",
  "attribute.value.unit.css", "attribute.value.hex.css", "number.hex",
];

// The font styles of Monaco's own rules, where one sets one
const MONACO_BASE_FONT_STYLES = { emphasis: "italic", strong: "bold" };

// The token names Monaco's own vs and vs-dark themes have a rule for
// (themes.js in monaco-editor 0.55.1, which Orca 1.4.326 pins). Orca's theme
// inherits them, so where the theme sets no rule for a name, one of these
// paints it in Monaco's color.
export const MONACO_BASE_TOKENS = {
  light: [
    "annotation", "attribute.name", "attribute.value", "attribute.value.html",
    "attribute.value.number", "attribute.value.unit", "attribute.value.xml", "comment",
    "constant", "delimiter", "delimiter.html", "delimiter.xml", "emphasis", "invalid", "key",
    "keyword", "keyword.flow", "keyword.flow.scss", "keyword.json", "meta.scss", "metatag",
    "metatag.content.html", "metatag.html", "metatag.php", "metatag.xml", "number",
    "number.hex", "operator.scss", "operator.sql", "operator.swift", "predefined.sql", "regexp",
    "string", "string.html", "string.key.json", "string.sql", "string.value.json", "string.yaml",
    "strong", "tag", "tag.class.pug", "tag.id.pug", "type", "variable", "variable.predefined",
  ],
  dark: [
    "annotation", "attribute.name", "attribute.value", "attribute.value.hex.css",
    "attribute.value.number.css", "attribute.value.unit.css", "comment", "constant",
    "delimiter", "delimiter.html", "delimiter.xml", "emphasis", "invalid", "key", "keyword",
    "keyword.flow", "keyword.flow.scss", "keyword.json", "meta.scss", "meta.tag", "metatag",
    "metatag.content.html", "metatag.html", "metatag.php", "metatag.xml", "number",
    "number.hex", "operator.scss", "operator.sql", "operator.swift", "predefined.sql", "regexp",
    "string", "string.key.json", "string.sql", "string.value.json", "strong", "tag",
    "tag.class.pug", "tag.id.pug", "type", "variable", "variable.parameter",
    "variable.predefined",
  ],
};

/**
 * The style Orca 1.4.326 paints a Monaco token name in, given the code colors
 * in `kept`: per property, the rule of the longest dot-prefix of the name that
 * sets it. Orca's rule for one of its own names takes the first scope in its
 * chain the theme styles; a theme selector of that name gives its own rule.
 * Where only Monaco's own theme has a rule, the foreground is
 * `monaco:<name>`, Monaco's color.
 */
export function orcaMonacoStyle(kept, name, baseTokens) {
  const ruleFor = (token) => {
    const fromSelector = kept.has(token) ? resolveStyle(kept, token) : {};
    const fromOrca = {};
    const parts = token.split(".");
    if (Object.hasOwn(MONACO_TOKEN_SCOPES, token) || ORCA_SPECIFIC_TOKENS.includes(token)) {
      for (let length = parts.length; length > 0; length -= 1) {
        const scope = MONACO_TOKEN_SCOPES[parts.slice(0, length).join(".")];
        if (scope) {
          const resolved = resolveStyle(kept, scope);
          fromOrca.foreground ??= resolved.foreground;
          fromOrca.fontStyle ??= resolved.fontStyle;
        }
      }
    }
    // Orca's rule for its own name comes after the selector's, and wins
    return {
      foreground: fromOrca.foreground ?? fromSelector.foreground,
      fontStyle: fromOrca.fontStyle ?? fromSelector.fontStyle,
    };
  };
  const parts = name.split(".");
  const style = {};
  for (let length = parts.length; length > 0; length -= 1) {
    const token = parts.slice(0, length).join(".");
    const rule = ruleFor(token);
    style.foreground ??= rule.foreground;
    style.fontStyle ??= rule.fontStyle;
    if (baseTokens.includes(token)) {
      style.foreground ??= `monaco:${token}`;
      style.fontStyle ??= MONACO_BASE_FONT_STYLES[token];
    }
  }
  return style;
}

// A Monaco name Orca turns into a rule as written: one word or more, each
// joined by a dot, no space or comma.
const SIMPLE_SELECTOR = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/**
 * Each simple selector's own style in a `tokenColors` list: per property, the
 * last rule to set it. A selector with a parent scope (`a b`) is counted and
 * left out, as Orca does not read it.
 */
function selectorStyles(tokenColors) {
  const styles = new Map();
  let parentScope = 0;
  for (const rule of tokenColors) {
    const scopes = [rule.scope ?? []].flat().flatMap((s) => s.split(","));
    for (const selector of scopes.map((s) => s.trim()).filter(Boolean)) {
      if (/\s/.test(selector)) {
        parentScope += 1;
        continue;
      }
      const style = { ...styles.get(selector) };
      if (rule.settings.foreground !== undefined) {
        style.foreground = rule.settings.foreground.toLowerCase();
      }
      if (rule.settings.fontStyle !== undefined) {
        style.fontStyle = rule.settings.fontStyle;
      }
      styles.set(selector, style);
    }
  }
  return { styles, parentScope };
}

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

const depth = (selector) => selector.split(".").length;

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
 * Drops each selector whose style the others already give it, deepest
 * first, so a dropped selector's children resolve through the same parent
 * it did. Returns the dropped selectors.
 */
function dropRedundant(styles) {
  const dropped = [];
  const byDepth = [...styles.keys()].sort((a, b) => depth(b) - depth(a));
  for (const selector of byDepth) {
    const own = styles.get(selector);
    styles.delete(selector);
    if (sameStyle(resolveStyle(styles, selector), own)) {
      dropped.push(selector);
    } else {
      styles.set(selector, own);
    }
  }
  return dropped;
}

/**
 * Moves a color under 3:1 on the editor toward the editor text only as far as
 * it must: Orca replaces such a code color with its own. Armada's dimmest
 * colors are under it on purpose, and stay the dimmest thing on the line.
 */
function liftTo3(editorBackground, editorForeground) {
  const background = parseHex(editorBackground);
  const text = parseHex(editorForeground);
  const hex = (rgb) =>
    `#${rgb.slice(0, 3).map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  const cache = new Map();
  return (color) => {
    if (!cache.has(color)) {
      const from = over(color, editorBackground);
      let lifted = from;
      for (let step = 1; contrast(lifted, background) < CODE_CONTRAST; step += 1) {
        lifted = from.map((c, i) => Math.round(c + ((text[i] - c) * step) / 100));
      }
      cache.set(color, {
        color: hex(lifted),
        moved: hex(lifted) !== hex(from),
      });
    }
    return cache.get(color);
  };
}

/**
 * The base for one theme: an entry that names palette colors takes the one
 * for the theme's type, from the theme's own palette.
 */
export function baseForTheme(base, palette, type) {
  return base.map(({ palette: colorNames, ...entry }) =>
    colorNames ? { ...entry, color: palette[colorNames[type]] } : entry,
  );
}

/**
 * The code colors of one theme, in layers:
 *
 *  1. Orca's own: every selector of the Orca-only rules (`orcaScopes`).
 *  2. The base: each scope of `base`, styled as the theme styles the scope
 *     itself or the one its `as` names.
 *  3. Each language of `languages`, highest priority first: every selector
 *     of the theme's whose last segment is one of the language's suffixes,
 *     and each scope its `as` names, styled as the theme resolves the scope
 *     it maps to, unless the theme styles the scope itself.
 *  4. The Monaco layer, `monaco`: Monaco token names for one language, each
 *     styled as the theme styles the scope its `as` names, and written only
 *     where Orca would otherwise paint the token another way
 *     (orcaMonacoStyle, with `monacoBase` naming Monaco's theme beneath).
 *
 * Every style is the one the theme resolves for the selector, from
 * `tokenColors`, the theme's rules with the Orca-only ones last. A selector
 * is in the first layer that names it, and a selector whose style the rest
 * already give it is dropped, so an overlay holds only what differs from the
 * base. `size` measures a theme file holding the given rules; when the file
 * is over `maxBytes` this throws, naming what each layer costs.
 */
export function composeTokenColors({
  tokenColors,
  orcaScopes,
  base,
  languages,
  editorBackground,
  editorForeground,
  monaco = [],
  monacoBase = "dark",
  size,
  maxBytes,
  knownLanguages = [],
}) {
  const { styles, parentScope } = selectorStyles(tokenColors);
  const lift = liftTo3(editorBackground, editorForeground);
  const lowContrast = new Map();
  const styled = (selector, from = selector) => {
    const style = resolveStyle(styles, from);
    if (style.foreground !== undefined) {
      const { color, moved } = lift(style.foreground);
      if (moved) {
        lowContrast.set(selector, `${selector} ${style.foreground} -> ${color}`);
      }
      style.foreground = color;
    }
    return style;
  };

  const paletteStyle = (selector, color) => {
    const from = color.toLowerCase();
    const { color: lifted, moved } = lift(from);
    if (moved) {
      lowContrast.set(selector, `${selector} ${from} -> ${lifted}`);
    }
    return { foreground: lifted };
  };

  const seen = new Set();
  const layer = (name, entries) => {
    const fresh = entries.filter(([selector]) => !seen.has(selector));
    for (const [selector] of fresh) {
      seen.add(selector);
    }
    return { name, styles: new Map(fresh) };
  };
  const ofLanguage = (suffixes) =>
    [...styles.keys()]
      .filter((selector) => depth(selector) > 1)
      .filter((selector) => suffixes.includes(selector.split(".").at(-1)))
      .map((selector) => [selector, styled(selector)]);
  // The scopes of an `as` map with no rule of their own here, whose style is
  // a parent's: right for a theme, but in every theme it is a wrong name
  const unnamed = new Set();
  const borrowed = (as) =>
    Object.entries(as)
      .filter(([scope]) => !styles.has(scope))
      .map(([scope, from]) => {
        const style = styled(scope, from);
        if (style.foreground === undefined && style.fontStyle === undefined) {
          throw new Error(`The scope ${scope} takes ${from}, which has no style in the theme`);
        }
        if (!styles.has(from)) {
          unnamed.add(from);
        }
        return [scope, style];
      });

  const layers = [
    layer("Orca", [...orcaScopes].map((selector) => [selector, styled(selector)])),
    layer(
      "base",
      base.map(({ scope, as, color }) => {
        // A palette color the theme names for the scope, lifted like the rest.
        // Only for a scope the theme has no rule of its own for: one it gets
        // later is a choice to make here.
        if (color && styles.has(scope)) {
          throw new Error(
            `The base scope ${scope} names a palette color, but the theme now styles it itself`,
          );
        }
        const style = color ? paletteStyle(scope, color) : styled(scope, as);
        if (style.foreground === undefined && style.fontStyle === undefined) {
          throw new Error(`The base scope ${as ?? scope} has no style in the theme`);
        }
        return [scope, style];
      }),
    ),
    ...languages.map(({ id, suffixes, as = {} }) =>
      layer(id, [...ofLanguage(suffixes), ...borrowed(as)]),
    ),
  ];

  // Built up a layer at a time, so each layer's bytes are what it adds
  const kept = new Map();
  const redundant = [];
  let bytes = size([]);
  const report = [];
  for (const { name, styles: own } of layers) {
    for (const [selector, style] of own) {
      kept.set(selector, style);
    }
    const dropped = dropRedundant(kept);
    redundant.push(...dropped.map((selector) => `${name}: ${selector}`));
    // A selector the theme gives no font style would take its parent's here,
    // where the parent's comes from another scope (a base `as`): none it is
    for (const [selector, style] of kept) {
      if (style.fontStyle === undefined && resolveStyle(kept, selector).fontStyle) {
        kept.set(selector, { ...style, fontStyle: "" });
      }
    }
    const total = size(groupRules(kept));
    report.push({ name, own, bytes: total - bytes, total });
    bytes = total;
  }
  // Counted once every layer is in: a later layer can make an earlier one's
  // selector redundant. The bytes are what each layer added when it came in.
  for (const row of report) {
    row.selectors = [...row.own.keys()].filter((selector) => kept.has(selector)).length;
    delete row.own;
  }

  // The theme's language-agnostic selectors no layer carries and whose style
  // the file doesn't give them otherwise, by last segment: what the base's
  // curation leaves out. A language's own selectors are left out by design.
  const languageNames = new Set(knownLanguages);
  const uncarried = new Map();
  for (const [selector] of styles) {
    if (seen.has(selector) || languageNames.has(selector.split(".").at(-1))) {
      continue;
    }
    const own = resolveStyle(styles, selector);
    if (own.foreground !== undefined) {
      own.foreground = lift(own.foreground).color;
    }
    if (!sameStyle(resolveStyle(kept, selector), own)) {
      const last = selector.split(".").at(-1);
      uncarried.set(last, (uncarried.get(last) ?? 0) + 1);
    }
  }

  // Orca's own highlighting must see every scope it reads as the theme
  // styles it, which only the base and the Orca layer can give it
  const intended = new Map(styles);
  for (const { scope, as, color } of base) {
    intended.set(scope, color ? { foreground: color.toLowerCase() } : resolveStyle(styles, as ?? scope));
  }
  const unread = ORCA_SCOPES.filter((scope) => {
    const want = resolveStyle(intended, scope);
    if (want.foreground !== undefined) {
      want.foreground = lift(want.foreground).color;
    }
    return !sameStyle(resolveStyle(kept, scope), want);
  });
  if (unread.length > 0) {
    throw new Error(
      `Orca reads ${unread.join(", ")}, which the base doesn't style as the theme does`,
    );
  }

  // The Monaco layer: each entry the file needs, where Orca would otherwise
  // paint the token in another style
  const baseTokens = MONACO_BASE_TOKENS[monacoBase];
  const monacoStyles = new Map();
  const monacoCovered = [];
  for (const { token, as } of monaco) {
    const known = token
      .split(".")
      .slice(0, -1)
      .some((_, index, parts) => Object.hasOwn(MONACO_TOKEN_SCOPES, parts.slice(0, index + 1).join(".")));
    if (!SIMPLE_SELECTOR.test(token) || !known) {
      throw new Error(
        `The Monaco token ${token} is not a simple selector under a Monaco name Orca colors`,
      );
    }
    if (kept.has(token) || monacoStyles.has(token)) {
      throw new Error(`The Monaco token ${token} is named twice`);
    }
    if (!styles.has(as)) {
      throw new Error(`The Monaco token ${token} takes ${as}, which the theme doesn't style itself`);
    }
    const want = styled(token, as);
    const now = orcaMonacoStyle(kept, token, baseTokens);
    // Unset, a font style would come from the rule above the name in Monaco's
    // tree; Armada's style has none there, so it is written as none
    if (want.fontStyle === undefined && now.fontStyle) {
      want.fontStyle = "";
    }
    if (
      want.foreground === now.foreground &&
      (want.fontStyle ?? "") === (now.fontStyle ?? "")
    ) {
      monacoCovered.push(token);
    } else {
      monacoStyles.set(token, want);
    }
  }
  const written = new Map([...kept, ...monacoStyles]);
  const total = size(groupRules(written));
  report.push({ name: "Monaco", selectors: monacoStyles.size, bytes: total - bytes, total });
  bytes = total;

  const rules = groupRules(written);
  const result = {
    rules,
    kept: written.size,
    report: {
      parentScope,
      redundant,
      lowContrast: [...lowContrast]
        .filter(([selector]) => written.has(selector))
        .map(([, line]) => line),
      layers: report,
      monacoCovered,
      unnamed: [...unnamed],
      uncarried: [...uncarried]
        .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))
        .map(([last, count]) => `${last} ${count}`),
    },
  };
  if (bytes > maxBytes) {
    const lines = report.map(
      ({ name, bytes: added, total }) => `${name} +${added} (${total})`,
    );
    const error = new Error(
      `The code colors need ${bytes} of ${maxBytes} bytes. Bytes per layer, running total in brackets:\n  ${lines.join("\n  ")}\nDrop a language of src/syntax-languages.mjs, a scope of src/syntax-base.mjs or an entry of src/monaco-tokens.mjs.`,
    );
    error.result = result;
    throw error;
  }
  return result;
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

  const compose = () => composeTokenColors({
    // The Orca-only rules last, so they win over the theme's own
    tokenColors: [...theme.tokenColors, ...orcaTokenColors],
    orcaScopes: new Set(selectorStyles(orcaTokenColors).styles.keys()),
    base: baseForTheme(baseScopes, named, theme.type),
    languages: [...languages].sort((a, b) => a.priority - b.priority),
    monaco: monacoTokens,
    monacoBase: theme.type === "light" ? "light" : "dark",
    editorBackground: tokens["--editor-surface"],
    editorForeground: tokens["--foreground"],
    // One byte for the file's closing newline
    size: (rules) => Buffer.byteLength(serialize(rules)) + 1,
    maxBytes: THEME_FILE_MAX_BYTES,
    knownLanguages: [...grammarNames, "html"],
  });
  let composed;
  try {
    composed = compose();
  } catch (error) {
    error.message = `${theme.displayName} (${id}): ${error.message}`;
    throw error;
  }
  const { rules, kept, report } = composed;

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
  console.log(`  bytes per layer, running total in brackets:`);
  for (const { name, selectors, bytes, total } of report.layers) {
    console.log(`    ${name.padEnd(8)} ${String(selectors).padStart(4)} scopes  +${bytes} (${total})`);
  }
  console.log(
    `  left out: ${report.parentScope} selectors with a parent scope, ${report.redundant.length} that repeat what a parent gives`,
  );
  if (report.uncarried.length > 0) {
    console.log(
      `  selectors no layer carries, by last segment: ${report.uncarried.join(", ")}`,
    );
  }
  if (report.monacoCovered.length > 0) {
    console.log(
      `  Monaco entries the base already paints as Armada does: ${report.monacoCovered.join(", ")}`,
    );
  }
  if (report.lowContrast.length > 0) {
    console.log(
      `  moved to ${CODE_CONTRAST}:1 on the editor, under which Orca paints its own color:\n    ${report.lowContrast.join("\n    ")}`,
    );
  }
  console.log(`  ${Object.keys(terminal).length} terminal colors`);

  return {
    unnamed: report.unnamed,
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

/** The scopes an `as` of a language names that no theme has a rule for. */
export function unnamedInAll(built) {
  return built[0].unnamed.filter((scope) => built.every(({ unnamed }) => unnamed.includes(scope)));
}

// Run, not imported: the tests import composeTokenColors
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
  const unnamed = unnamedInAll(built);
  if (unnamed.length > 0) {
    throw new Error(
      `No theme has a rule for ${unnamed.join(", ")}, which an \`as\` of src/syntax-languages.mjs names`,
    );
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
