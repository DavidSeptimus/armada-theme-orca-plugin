import assert from "node:assert/strict";
import { test } from "node:test";
import { composeTokenColors } from "./build-theme.mjs";
import { baseScopes } from "../src/syntax-base.mjs";
import { languages } from "../src/syntax-languages.mjs";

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
      for (const name of ["Orca", "base", "go", "rust"]) {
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
    ],
  );
});

test("no overlay selector of the real lists repeats what the base gives it", () => {
  // A theme where every language rule repeats the base: no overlay keeps any
  const tokenColors = [
    rule("comment", "#909194"),
    rule("string", "#e394dc"),
    rule("keyword", "#82d2ce"),
    ...languages.map(({ suffixes }) => rule(`string.quoted.${suffixes[0]}`, "#e394dc")),
    ...languages.map(({ suffixes }) => rule(`keyword.control.${suffixes[0]}`, "#82d2ce")),
  ];
  const { report } = composeTokenColors({
    tokenColors,
    orcaScopes: new Set(),
    base: baseScopes.filter(({ scope }) => ["comment", "string", "keyword"].includes(scope)),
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

test("`within` restates a rule with a parent scope as the scope alone", () => {
  const tokenColors = [
    ...THEME,
    rule("punctuation", "#e0e1e4"),
    rule("support.type.property-name.json", "#af9cff"),
    rule("support.type.property-name.json punctuation", "#af9cff"),
  ];
  const json = {
    id: "json",
    priority: 3,
    suffixes: ["json"],
    within: [
      {
        scope: "punctuation.support.type.property-name.begin.json",
        parent: "support.type.property-name.json",
      },
    ],
  };
  const { rules } = compose({
    tokenColors,
    base: [...BASE, { scope: "punctuation" }],
    languages: [GO, RUST, json],
  });
  assert.deepEqual(styleOf(rules, "punctuation.support.type.property-name.begin.json"), {
    foreground: "#af9cff",
  });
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
  for (const required of ["java", "kotlin"]) {
    assert.ok(suffixes.includes(required), `${required} is listed`);
  }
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
