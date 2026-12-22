import assert from "node:assert/strict";
import { test } from "node:test";
import { compactTokenColors } from "./build-theme.mjs";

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

test("Java and Kotlin are kept before Ruby and PHP when the file is short of room", () => {
  const java = ["storage.type.java", "variable.language.this.java", "meta.method.java"];
  const kotlin = ["entity.name.function.kotlin", "meta.annotation.kotlin"];
  const ruby = ["variable.other.readwrite.instance.ruby", "keyword.other.special-method.ruby"];
  const php = ["support.function.construct.php", "variable.language.this.php"];
  const tokenColors = [
    rule("comment", "#909194"),
    rule(java, "#e09b70"),
    rule(kotlin, "#a8cc7c"),
    rule(ruby, "#af9cff"),
    rule(php, "#82d2ce"),
  ];
  // Room for Java and Kotlin, not for Ruby or PHP
  const budget = 1 + java.length + kotlin.length;
  const kept = keptScopes(
    tokenColors,
    (rules) => rules.flatMap((r) => r.scope).length <= budget,
  );

  assert.deepEqual(kept, ["comment", ...java, ...kotlin].sort());
});

test("the import.meta and new.target scopes are left out", () => {
  const meta = [
    "support.variable.property.importmeta.ts",
    "support.variable.property.importmeta.tsx",
    "support.variable.property.importmeta.js",
    "support.variable.property.target.ts",
    "support.variable.property.target.tsx",
    "support.variable.property.target.js",
  ];
  const tokenColors = [
    rule("support.variable.property", "#e0e1e4"),
    rule(meta, "#af9cff"),
    rule("variable.parameter.ts", "#a8cc7c"),
  ];

  assert.deepEqual(keptScopes(tokenColors, () => true), [
    "support.variable.property",
    "variable.parameter.ts",
  ]);
});
