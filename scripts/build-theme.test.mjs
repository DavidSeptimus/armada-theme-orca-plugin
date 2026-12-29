import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkedTokens, compactTokenColors } from "./build-theme.mjs";

const rule = (scope, foreground) => ({ scope, settings: { foreground } });

const keptScopes = (tokenColors, fits) =>
  compactTokenColors(tokenColors, new Set(), "#1e1e1e", "#e0e1e4", fits)
    .rules.flatMap((r) => r.scope)
    .sort();

test("a `.begin`/`.end` scope that names no language is kept with the shared scopes", () => {
  const delimiters = [
    "punctuation.section.embedded.begin",
    "punctuation.section.embedded.end",
    "punctuation.definition.string.begin",
    "punctuation.definition.string.end",
    "keyword.other.template.begin",
    "keyword.other.template.end",
  ];
  // Clojure is not in LANGUAGE_ORDER, so its tier comes after every listed one
  const clojure = [
    "entity.global.clojure",
    "meta.symbol.clojure",
    "constant.keyword.clojure",
  ];
  const tokenColors = [
    rule("comment", "#909194"),
    rule("string", "#a8cc7c"),
    rule("punctuation", "#e0e1e4"),
    rule(delimiters, "#82d2ce"),
    // `begin` and `end` sit inside a PHP scope, before its language
    rule(
      [
        "punctuation.definition.parameters.begin.bracket.round.php",
        "punctuation.definition.parameters.end.bracket.round.php",
      ],
      "#e09b70",
    ),
    rule(clojure, "#af9cff"),
  ];
  // Room for every scope but Clojure's
  const all = keptScopes(tokenColors, () => true);
  const budget = all.length - clojure.length;
  const kept = keptScopes(
    tokenColors,
    (rules) => rules.flatMap((r) => r.scope).length <= budget,
  );

  for (const scope of delimiters) {
    assert.ok(kept.includes(scope), `${scope} is kept`);
  }
  // Clojure is still a language: its tier, and only it, is cut
  assert.deepEqual(
    kept,
    all.filter((scope) => !clojure.includes(scope)),
  );
});

test("a word seen before another segment only in a redundant selector is still no language", () => {
  const properties = [
    "support.variable.property",
    "variable.other.property",
    "variable.object.property",
  ];
  const clojure = [
    "entity.global.clojure",
    "meta.symbol.clojure",
    "constant.keyword.clojure",
  ];
  const tokenColors = [
    rule("comment", "#909194"),
    rule("variable", "#e0e1e4"),
    rule(properties, "#af9cff"),
    // The one place `property` comes before another segment. Its color is
    // its parent's, so the build drops it as redundant.
    rule("support.variable.property.process", "#af9cff"),
    rule(clojure, "#ebc88d"),
  ];
  const all = keptScopes(tokenColors, () => true);
  assert.ok(!all.includes("support.variable.property.process"), "the inner selector is dropped");
  const budget = all.length - clojure.length;
  const kept = keptScopes(
    tokenColors,
    (rules) => rules.flatMap((r) => r.scope).length <= budget,
  );

  assert.deepEqual(
    kept,
    all.filter((scope) => !clojure.includes(scope)),
  );
});

test("a language with fewer than three selectors ranks below the listed languages", () => {
  const kotlin = [
    "entity.name.function.kotlin",
    "meta.annotation.kotlin",
    "variable.language.this.kotlin",
  ];
  // Haskell ends only two selectors, too few to be found by count: only its
  // name in src/grammar-names.mjs marks them as Haskell's
  const haskell = ["storage.type.haskell", "variable.other.generic-type.haskell"];
  const tokenColors = [
    rule("comment", "#909194"),
    rule("punctuation", "#e0e1e4"),
    rule("punctuation.section.embedded", "#82d2ce"),
    rule(kotlin, "#a8cc7c"),
    rule(haskell, "#e09b70"),
  ];
  // Room for every scope but Haskell's
  const all = keptScopes(tokenColors, () => true);
  const budget = all.length - haskell.length;
  const kept = keptScopes(
    tokenColors,
    (rules) => rules.flatMap((r) => r.scope).length <= budget,
  );

  assert.deepEqual(
    kept,
    all.filter((scope) => !haskell.includes(scope)),
  );
});

const themeTokens = (file) =>
  JSON.parse(readFileSync(new URL(`../themes/${file}.json`, import.meta.url), "utf8")).tokens;
const checked = (base, tokens) => () => checkedTokens("Test", base, tokens);

test("a chat link is checked in the color Orca mixes for it, on the chat's own background", () => {
  const dark = themeTokens("armada");
  const bubble = (alpha) => ({ ...dark, "--chat-user-message": `#e0e1e4${alpha}` });
  // 10%: the unmixed link color is under 4.5:1 on inline code in the bubble
  assert.doesNotThrow(checked("dark", bubble("1a")));
  // 14%: too low on the chat's background, though not on --background
  assert.throws(
    checked("dark", bubble("24")),
    /--chat-link on --chat-inline-code over --chat-user-message over --chat-canvas is/,
  );
  // A bubble too light for the link itself, with no inline code
  const { "--chat-inline-code": _, ...noCode } = bubble("40");
  assert.throws(checked("dark", noCode), /--chat-link on --chat-user-message over --chat-canvas is/);
});

test("a link outside the chat is still checked in its own color", () => {
  // Its chat mix is readable; the color itself is not, on the editor
  const tokens = { ...themeTokens("armada"), "--text-link": "#3a72c4" };
  assert.throws(checked("dark", tokens), /--text-link on --editor-surface is/);
});

test("a chat link is checked on an opaque bubble in a light theme", () => {
  const light = themeTokens("armada-light");
  assert.doesNotThrow(checked("light", light));
  assert.throws(
    checked("light", { ...light, "--chat-user-message": "#a0a0a0" }),
    /--chat-link on --chat-user-message over --chat-canvas is/,
  );
});

test("chat text is checked in Orca's colors, on the chat's own background", () => {
  const themes = { dark: themeTokens("armada"), light: themeTokens("armada-light") };
  assert.doesNotThrow(checked("dark", themes.dark));
  assert.doesNotThrow(checked("light", themes.light));
  // Each is under 4.5:1 as Orca paints it, which --background and the unmixed
  // text color would not show. The other changes keep other pairs readable.
  const opaqueSelection = { "--chat-selection": "#26466f" };
  const bold = "--chat-bold-foreground";
  const muted = "--chat-muted-foreground";
  const code = "--chat-inline-code";
  for (const [base, changes, pair] of [
    ["dark", { [bold]: "#787878", "--chat-user-message": "#090909" }, `${bold} on --chat-canvas`],
    ["dark", { [bold]: "#8a8a8a" }, `${bold} on --chat-user-message`],
    ["dark", { [muted]: "#787878", "--chat-code-block": "#090909" }, `${muted} on --chat-canvas`],
    [
      "dark",
      { [`${code}-foreground`]: "#9b9b9b" },
      `${code}-foreground on ${code} over --chat-user-message over --chat-canvas`,
    ],
    [
      "dark",
      { "--chat-user-message": "#646464", "--text-link": "#ffffff", [code]: "#090909", ...opaqueSelection },
      "--chat-foreground-strong on --chat-user-message",
    ],
    [
      "dark",
      { "--chat-code-block": "#606060", [muted]: "#ffffff", ...opaqueSelection },
      "--chat-code-foreground on --chat-code-block",
    ],
    [
      "dark",
      { "--chat-code-block": "#606060", [muted]: "#ffffff", ...opaqueSelection },
      "--chat-foreground on --chat-code-block",
    ],
    [
      "dark",
      { [`${code}-foreground`]: "#858585", "--chat-user-message": "#090909" },
      `${code}-foreground on ${code}`,
    ],
    [
      "dark",
      { "--chat-selection": "#4b8decac", "--chat-user-message": "#090909", [code]: "#090909", "--chat-code-block": "#090909" },
      "--chat-selection-foreground on --chat-selection",
    ],
    [
      "dark",
      { "--chat-selection": "#4b8dec9c", [code]: "#090909" },
      "--chat-selection-foreground on --chat-selection over --chat-user-message over --chat-canvas",
    ],
    [
      "dark",
      { "--chat-selection": "#4b8deca2", "--chat-user-message": "#090909" },
      `--chat-selection-foreground on --chat-selection over ${code} over --chat-canvas`,
    ],
    [
      "dark",
      { "--chat-selection": "#4b8deca2", "--chat-code-block": "#e0e1e414", "--chat-user-message": "#090909", [code]: "#090909" },
      "--chat-selection-foreground on --chat-selection over --chat-code-block over --chat-canvas",
    ],
    [
      "dark",
      { "--chat-selection": "#4b8dec90" },
      `--chat-selection-foreground on --chat-selection over ${code} over --chat-user-message over --chat-canvas`,
    ],
    [
      "dark",
      { "--diff-added-background": "#57965c99" },
      "--chat-diff-added on --diff-added-background over --chat-canvas",
    ],
    // 4.47:1, but 4.5:1 with each layer rounded to whole channels
    [
      "dark",
      { "--diff-added-background": "#57965c6b" },
      "--chat-diff-added on --diff-added-background over --chat-code-block over --chat-canvas",
    ],
    [
      "dark",
      { "--chat-code-block": "#505050", [muted]: "#ffffff", ...opaqueSelection },
      "--chat-diff-removed on --diff-removed-background over --chat-code-block over --chat-canvas",
    ],
    [
      "light",
      { "--diff-removed-background": "#c08080" },
      "--chat-diff-removed on --diff-removed-background over --chat-canvas",
    ],
    [
      "light",
      { "--chat-code-block": "#808080", [muted]: "#000000" },
      "--chat-code-foreground on --chat-code-block",
    ],
  ]) {
    assert.throws(
      checked(base, { ...themes[base], ...changes }),
      ({ message }) => message.includes(`\n  ${pair} is `),
      pair,
    );
  }
  // Without --diff-added Orca takes the git color
  const { "--diff-added": _, ...noDiff } = themes.dark;
  assert.throws(
    checked("dark", { ...noDiff, "--diff-added-background": "#57965c99" }),
    /--chat-diff-added on --diff-added-background over --chat-canvas is/,
  );
  // Muted text on a code block, which hides the chat's background
  assert.throws(
    checked("dark", { ...themes.dark, "--chat-code-block": "#444444" }),
    /--chat-muted-foreground on --chat-code-block is/,
  );
});
