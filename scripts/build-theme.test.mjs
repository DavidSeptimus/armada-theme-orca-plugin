import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { baseForTheme, checkedTokens, composeTokenColors, ORCA_SCOPES, unnamedInAll } from "./build-theme.mjs";
import { appTokens } from "../src/app-tokens.mjs";
import { appTokens as lightAppTokens } from "../src/app-tokens-light.mjs";
import { baseScopes } from "../src/syntax-base.mjs";
import { languages } from "../src/syntax-languages.mjs";
import { monacoTokens } from "../src/monaco-tokens.mjs";

const rule = (scope, foreground, fontStyle) => ({
  scope,
  settings: { foreground, ...(fontStyle !== undefined ? { fontStyle } : {}) },
});

const THEME = [
  rule("comment", "#909194"),
  rule("keyword", "#82d2ce"),
  rule("entity.name.type", "#87c3ff"),
  rule("variable", "#e0e1e4"),
  rule("variable.other.property", "#af9cff"),
  // Go: the same blue as the base, and a field color of its own
  rule("entity.name.type.go", "#87c3ff"),
  rule("variable.other.property.go", "#ebc88d"),
  // Rust: one rule
  rule("entity.name.function.macro.rust", "#a8cc7c"),
];
const BASE = [
  { scope: "comment" },
  { scope: "keyword" },
  { scope: "entity.name.type" },
  { scope: "variable" },
  { scope: "variable.other.property" },
];
const GO = { id: "go", priority: 1, suffixes: ["go"] };
const RUST = { id: "rust", priority: 2, suffixes: ["rust"] };

const compose = (options) =>
  composeTokenColors({
    tokenColors: THEME,
    orcaScopes: new Set(),
    base: BASE,
    languages: [GO, RUST],
    editorBackground: "#18191b",
    editorForeground: "#e0e1e4",
    size: (rules) => JSON.stringify(rules).length,
    maxBytes: Infinity,
    ...options,
  });

const scopes = (rules) => rules.flatMap((r) => r.scope).sort();
const styleOf = (rules, scope) => rules.find((r) => r.scope.includes(scope))?.settings;

test("the build fails, rather than drop a language, when the file is over the limit", () => {
  const { report } = compose();
  const total = report.layers.at(-1).total;
  assert.doesNotThrow(() => compose({ maxBytes: total }));
  assert.throws(
    () => compose({ maxBytes: total - 1 }),
    (error) => {
      assert.match(error.message, new RegExp(`need ${total} of ${total - 1} bytes`));
      // Every layer is named with what it costs, the last language too
      for (const name of ["Orca", "base", "go", "rust", "Monaco"]) {
        assert.match(error.message, new RegExp(`\\n  ${name} \\+\\d+`));
      }
      return true;
    },
  );
});

test("each layer's bytes are what it adds to the file", () => {
  const { rules, report } = compose();
  const empty = JSON.stringify([]).length;
  const sum = report.layers.reduce((bytes, layer) => bytes + layer.bytes, empty);
  assert.equal(sum, JSON.stringify(rules).length);
  assert.equal(report.layers.at(-1).total, JSON.stringify(rules).length);
});

test("an overlay holds only what differs from the base", () => {
  const { rules, report } = compose();
  // Go's type color is the base's, so only its field color is kept
  assert.ok(!scopes(rules).includes("entity.name.type.go"));
  assert.deepEqual(styleOf(rules, "variable.other.property.go"), { foreground: "#ebc88d" });
  assert.deepEqual(
    report.layers.map(({ name, selectors }) => [name, selectors]),
    [
      ["Orca", 0],
      ["base", 5],
      ["go", 1],
      ["rust", 1],
      ["Monaco", 0],
    ],
  );
});

test("no overlay selector of the real lists repeats what the base gives it", () => {
  // A theme where every language rule repeats the base: no overlay keeps any
  const tokenColors = [
    rule("comment", "#909194"),
    rule("string", "#e394dc"),
    rule("keyword", "#82d2ce"),
    rule("variable.parameter", "#e0e1e4"),
    rule("variable.parameter.js", "#e0e1e4"),
    // What JSX and TSX take the style of under another name
    ...["variable.other.constant", "entity.name.function", "entity.name.tag", "support.class.component"].map((scope) =>
      rule(scope, "#87c3ff"),
    ),
    ...languages.map(({ suffixes }) => rule(`string.quoted.${suffixes[0]}`, "#e394dc")),
    ...languages.map(({ suffixes }) => rule(`keyword.control.${suffixes[0]}`, "#82d2ce")),
  ];
  const { report } = composeTokenColors({
    tokenColors,
    orcaScopes: new Set(),
    base: baseScopes.filter(({ scope }) => tokenColors.some((own) => own.scope === scope)),
    languages,
    editorBackground: "#18191b",
    editorForeground: "#e0e1e4",
    size: (rules) => JSON.stringify(rules).length,
    maxBytes: Infinity,
  });
  for (const layer of report.layers.slice(2)) {
    assert.equal(layer.selectors, 0, `${layer.name} repeats the base`);
    assert.equal(layer.bytes, 0, `${layer.name} costs bytes`);
  }
});

test("a language rule the base would resolve differently is kept, with its whole style", () => {
  const { rules } = compose({
    tokenColors: [...THEME, rule("variable.parameter", "#e0e1e4", "italic"), rule("variable.parameter.go", undefined, "")],
    base: [...BASE, { scope: "variable.parameter" }],
  });
  // The explicit "" undoes the base's italic, as Orca reads it
  assert.deepEqual(styleOf(rules, "variable.parameter.go"), {
    foreground: "#e0e1e4",
    fontStyle: "",
  });
});

test("a language's scope can take the style of the scope its `as` names, unless the theme styles it", () => {
  const JSX = { id: "jsx", priority: 1, suffixes: ["jsx"], as: { "variable.parameter.jsx": "variable.parameter.js" } };
  const js = rule("variable.parameter.js", "#a8cc7c", "");
  const withRules = (...rules) =>
    compose({
      tokenColors: [...THEME, rule("variable.parameter", "#e0e1e4", "italic"), ...rules],
      base: [...BASE, { scope: "variable.parameter" }],
      languages: [JSX],
    });
  assert.deepEqual(styleOf(withRules(js).rules, "variable.parameter.jsx"), {
    foreground: "#a8cc7c",
    fontStyle: "",
  });
  assert.deepEqual(styleOf(withRules(js, rule("variable.parameter.jsx", "#87c3ff")).rules, "variable.parameter.jsx"), {
    foreground: "#87c3ff",
    fontStyle: "italic",
  });
  // With no rule of its own, the other scope takes its parent's, and so does this one
  const parents = withRules();
  assert.equal(styleOf(parents.rules, "variable.parameter.jsx"), undefined);
  // Which the build takes for a wrong name only when no theme has the rule
  assert.deepEqual(unnamedInAll([parents.report, parents.report]), ["variable.parameter.js"]);
  assert.deepEqual(unnamedInAll([parents.report, withRules(js).report]), []);
  assert.throws(
    () => compose({ languages: [{ ...JSX, as: { "entity.name.tag.component.jsx": "support.class.component.js" } }] }),
    /entity\.name\.tag\.component\.jsx takes support\.class\.component\.js, which has no style/,
  );
});

// The style a shipped theme gives a scope: per property, its longest dot-prefix with a rule
const shippedStyle = (file) => {
  const { tokenColors } = JSON.parse(readFileSync(new URL(`../themes/${file}.json`, import.meta.url), "utf8"));
  return (scope) => {
    const parts = scope.split(".");
    return parts.reduce(
      (style, _, index) => ({ ...style, ...styleOf(tokenColors, parts.slice(0, index + 1).join(".")) }),
      { fontStyle: "" },
    );
  };
};

// The scopes only Orca's JS and TS editor overlay reads, from Orca 1.4.327
// (pierre-range-legend.ts in stablyai/orca). Left out: entity.name.tag.component,
// which Orca reads in JSX and TSX only, as it finds no tags in a `.js` file.
const OVERLAY_SCOPES = [
  "variable.other.property", "variable.other.readwrite", "constant.language.boolean",
  ...["import", "export", "from", "as", "default", "satisfies", "flow", "conditional", "loop", "switch", "trycatch"].map(
    (word) => `keyword.control.${word}`,
  ),
  ...["function", "class", "type", "enum", "interface", "namespace", "function.arrow"].map((word) => `storage.type.${word}`),
];

test("the shipped themes color every scope Orca reads the same in JSX as in JavaScript", () => {
  for (const file of ["armada", "armada-light"]) {
    const style = shippedStyle(file);
    // Not meta.decorator: Monaco's other languages read it, and the overlay
    // reads a decorator as an attribute
    for (const scope of [...ORCA_SCOPES, ...OVERLAY_SCOPES].filter((name) => name !== "meta.decorator")) {
      assert.deepEqual(style(`${scope}.jsx`), style(`${scope}.js`), `${file}: ${scope}`);
    }
  }
});

test("the shipped themes color a component's tag apart from an HTML tag, in JSX and TSX", () => {
  for (const [file, component] of [["armada", "#e09b70"], ["armada-light", "#664229"]]) {
    const style = shippedStyle(file);
    for (const suffix of ["jsx", "tsx"]) {
      assert.deepEqual(style(`entity.name.tag.component.${suffix}`), { foreground: component, fontStyle: "" }, file);
      assert.notEqual(style(`entity.name.tag.${suffix}`).foreground, component, file);
    }
  }
});

test("a base scope can take a palette color in place of a token rule", () => {
  // Under 3:1 on the editor, so the color moves as every other code color does
  const { rules, report } = compose({
    tokenColors: [...THEME, rule("markup.inserted.diff", "#e394dc")],
    base: [
      ...BASE,
      { scope: "markup.inserted", color: "#69B090" },
      { scope: "markup.deleted", color: "#3a1f24" },
    ],
  });
  assert.deepEqual(styleOf(rules, "markup.inserted"), { foreground: "#69b090" });
  assert.notEqual(styleOf(rules, "markup.deleted").foreground, "#3a1f24");
  assert.match(report.lowContrast.join("\n"), /^markup\.deleted #3a1f24 -> #/m);
});

test("a palette color for a scope the theme styles itself fails the build", () => {
  assert.throws(
    () =>
      compose({
        tokenColors: [...THEME, rule("markup.inserted", "#e394dc")],
        base: [...BASE, { scope: "markup.inserted", color: "#69B090" }],
      }),
    /The base scope markup.inserted names a palette color, but the theme now styles it itself/,
  );
});

test("each theme's diff colors are its own palette's, the ones of its diff tokens", () => {
  // A palette that answers a color's name with the name
  const names = new Proxy({}, { get: (_, name) => name });
  for (const [type, tokens] of [
    ["dark", appTokens(names)],
    ["light", lightAppTokens(names)],
  ]) {
    const base = baseForTheme(baseScopes, names, type);
    const colorOf = (scope) => base.find((entry) => entry.scope === scope)?.color;
    assert.equal(colorOf("markup.inserted"), tokens["--diff-added"], `${type} added`);
    assert.equal(colorOf("markup.deleted"), tokens["--diff-removed"], `${type} removed`);
  }
});

test("a base scope can take its style from the scope its `as` names", () => {
  const { rules } = compose({
    tokenColors: [...THEME, rule("markup.inline.raw.markdown", "#e394dc")],
    base: [...BASE, { scope: "markup.inline.raw", as: "markup.inline.raw.markdown" }],
  });
  assert.deepEqual(styleOf(rules, "markup.inline.raw"), { foreground: "#e394dc" });
});

test("a base scope the theme doesn't style fails the build", () => {
  assert.throws(
    () => compose({ base: [...BASE, { scope: "markup.quote" }] }),
    /The base scope markup.quote has no style in the theme/,
  );
});

test("a scope Orca reads that the base leaves out fails the build", () => {
  assert.throws(
    () => compose({ base: BASE.filter(({ scope }) => scope !== "keyword") }),
    /Orca reads keyword, /,
  );
});

test("a color under 3:1 on the editor moves toward the editor text", () => {
  const { rules, report } = compose({
    tokenColors: [...THEME, rule("punctuation.definition.tag", "#555558")],
    base: [...BASE, { scope: "punctuation.definition.tag" }],
  });
  assert.deepEqual(styleOf(rules, "punctuation.definition.tag"), { foreground: "#666669" });
  assert.deepEqual(report.lowContrast, ["punctuation.definition.tag #555558 -> #666669"]);
});

test("the languages are listed in order of priority, each once", () => {
  assert.deepEqual(
    languages.map(({ priority }) => priority),
    languages.map((_, index) => index + 1),
  );
  const suffixes = languages.flatMap(({ suffixes }) => suffixes);
  assert.equal(new Set(suffixes).size, suffixes.length);
});

// The Monaco layer
const KOTLIN_TYPE = {
  language: "kotlin",
  token: "type.identifier.kt",
  as: "entity.name.type.kotlin",
};
const PYTHON_SELF = {
  language: "python",
  token: "variable.predefined.python",
  as: "variable.language.special.self.python",
};
const MONACO_THEME = [
  ...THEME,
  rule("entity.name.type.kotlin", "#87c3ff"),
  rule("variable.language.special.self.python", "#cc7c8a"),
];

test("a Monaco entry is written only where Orca would paint the token another way", () => {
  const { rules, report } = compose({
    tokenColors: MONACO_THEME,
    monaco: [KOTLIN_TYPE, PYTHON_SELF],
  });
  // Orca's rule for `type` paints a Kotlin type the base's blue already
  assert.ok(!scopes(rules).includes("type.identifier.kt"));
  assert.deepEqual(report.monacoCovered, ["type.identifier.kt"]);
  // `self` would take Monaco's own variable.predefined color
  assert.deepEqual(styleOf(rules, "variable.predefined.python"), { foreground: "#cc7c8a" });
  assert.deepEqual(report.layers.at(-1), {
    name: "Monaco",
    selectors: 1,
    bytes: report.layers.at(-1).total - report.layers.at(-2).total,
    total: JSON.stringify(rules).length,
  });
});

test("a Monaco entry the theme would color through a selector of its own is written", () => {
  // The base's `keyword` is cyan; Armada's Kotlin `null` is a literal's yellow
  const { rules, report } = compose({
    tokenColors: [...MONACO_THEME, rule("constant.language.null.kotlin", "#ebc88d")],
    monaco: [{ language: "kotlin", token: "keyword.null.kt", as: "constant.language.null.kotlin" }],
  });
  assert.deepEqual(styleOf(rules, "keyword.null.kt"), { foreground: "#ebc88d" });
  assert.deepEqual(report.monacoCovered, []);
});

test("a Monaco entry Orca colors through a rule of its own for that name is covered", () => {
  // Orca writes string.key.json's rule itself, through support.type.property-name
  const { rules, report } = compose({
    tokenColors: [...MONACO_THEME, rule("support.type.property-name", "#af9cff"), rule("string.key.json", "#af9cff")],
    base: [...BASE, { scope: "support.type.property-name" }],
    monaco: [{ language: "json", token: "string.key.json", as: "string.key.json" }],
  });
  assert.ok(!scopes(rules).includes("string.key.json"));
  assert.deepEqual(report.monacoCovered, ["string.key.json"]);
});

test("a Monaco entry with no font style undoes one it would take from above", () => {
  // The base's parameter is italic. The style the entry takes comes from a
  // selector with no font style anywhere above it in the theme.
  const { rules } = compose({
    tokenColors: [
      ...MONACO_THEME,
      rule("variable.parameter", "#e0e1e4", "italic"),
      rule("support.variable.python", "#a8cc7c"),
    ],
    base: [...BASE, { scope: "variable.parameter" }],
    monaco: [{ language: "python", token: "variable.parameter.python", as: "support.variable.python" }],
  });
  assert.deepEqual(styleOf(rules, "variable.parameter.python"), { foreground: "#a8cc7c", fontStyle: "" });
});

test("a Monaco entry must be a simple selector under a name Orca colors, with a style", () => {
  for (const token of ["keyword true.java", "keyword.true.java,keyword", "entity.name.type.kt", "keyword"]) {
    assert.throws(
      () => compose({ tokenColors: MONACO_THEME, monaco: [{ ...KOTLIN_TYPE, token }] }),
      /is not a simple selector under a Monaco name Orca colors/,
      token,
    );
  }
  assert.throws(
    () => compose({ tokenColors: MONACO_THEME, monaco: [{ ...KOTLIN_TYPE, as: "storage.type.kotlin" }] }),
    /takes storage.type.kotlin, which the theme doesn't style itself/,
  );
});

test("the Monaco layer's source covers Java and Kotlin, each entry under its language's Monaco name", () => {
  // The source list only: an entry the base already paints writes nothing
  // Monaco's tokenPostfix for each language, and Orca's for Python's tree-sitter
  const postfix = { java: ".java", kotlin: ".kt", go: ".go", rust: ".rust", python: ".python" };
  for (const required of ["java", "kotlin"]) {
    assert.ok(
      monacoTokens.some(({ language }) => language === required),
      `the Monaco layer has no ${required} entry`,
    );
  }
  for (const { language, token, as, why } of monacoTokens) {
    assert.ok(token.endsWith(postfix[language]), `${token} is not a ${language} name`);
    assert.ok(as && why, `${token} names its scope and why`);
  }
  assert.equal(new Set(monacoTokens.map(({ token }) => token)).size, monacoTokens.length);
});

test("the shipped theme files carry no selector a parent already styles the same way", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const file of ["themes/armada.json", "themes/armada-light.json"]) {
    const { tokenColors } = JSON.parse(
      await readFile(new URL(`../${file}`, import.meta.url), "utf8"),
    );
    const styles = new Map(
      tokenColors.flatMap(({ scope, settings }) => scope.map((selector) => [selector, settings])),
    );
    assert.equal(styles.size, tokenColors.flatMap((r) => r.scope).length, `${file} names a selector twice`);
    for (const [selector, own] of styles) {
      const parts = selector.split(".");
      const inherited = {};
      for (let length = 1; length < parts.length; length += 1) {
        Object.assign(inherited, styles.get(parts.slice(0, length).join(".")));
      }
      assert.ok(
        inherited.foreground !== own.foreground || inherited.fontStyle !== own.fontStyle,
        `${file}: ${selector} repeats what a parent gives it`,
      );
    }
  }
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
