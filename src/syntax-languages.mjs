// The languages whose own TextMate colors the theme file carries on top of the
// base (src/syntax-base.mjs). For each, the build takes every Tachi Code rule
// for one of the language's scopes, those whose last segment is one of
// `suffixes`, and keeps those that color a scope differently from what the
// base already gives it.
//
// Only these four: Orca's JS and TS editor overlay (from Orca 1.4.309) reads
// `<scope>.ts`, `.tsx`, `.js` and `.jsx`, and nothing in current Orca reads
// another language's TextMate scopes. Its Markdown, its other languages and
// syntax plugins read the base's scopes, or Monaco's names for one language,
// which src/monaco-tokens.mjs colors.
//
// `as` lists scopes of the language that take the style of another scope, for
// a rule Tachi Code writes for JavaScript alone and Orca looks for under
// another name: a JSX file's parameter is `variable.parameter.js.jsx` in the
// JSX grammar Tachi Code colors, so its `variable.parameter.js` rule reaches
// it, but `variable.parameter.jsx` in Orca, where that rule doesn't.
//
// Orca caps a theme file at 16 KiB. The build fails rather than drop a
// language that does not fit, and prints what each layer costs.

/**
 * @type {{ id: string, name: string, priority: number, suffixes: string[], as?: Record<string, string>, why: string }[]}
 */
export const languages = [
  {
    id: "ts",
    name: "TypeScript",
    priority: 1,
    suffixes: ["ts"],
    why: "Orca's TS editor overlay reads these scopes",
  },
  {
    id: "tsx",
    name: "TSX",
    priority: 2,
    suffixes: ["tsx"],
    why: "Orca's TSX editor overlay reads these scopes",
  },
  {
    id: "js",
    name: "JavaScript",
    priority: 3,
    suffixes: ["js"],
    why: "Orca's JS editor overlay reads these scopes",
  },
  {
    id: "jsx",
    name: "JSX",
    priority: 4,
    suffixes: ["jsx"],
    as: { "variable.parameter.jsx": "variable.parameter.js" },
    why: "Orca's JSX editor overlay reads these scopes",
  },
];
