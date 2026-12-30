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
// `as` lists scopes of the language that take the style the theme gives
// another scope, for a token Orca has another name for:
//  - Every scope of a JSX file ends in `.js.jsx` in the JSX grammar Tachi Code
//    colors, so its `variable.parameter.js` rule reaches a JSX parameter
//    there. Orca's name is `variable.parameter.jsx`, where that rule doesn't.
//  - A component's tag (`<Button>`) is `support.class.component` in the
//    grammars and `entity.name.tag.component` in Orca, in JSX and TSX files.
//    Orca doesn't read tags in a `.js` file.
// A test holds every other scope of Orca's overlay to the same style in JSX
// as in JavaScript.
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
    as: { "entity.name.tag.component.tsx": "support.class.component.tsx" },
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
    as: {
      "variable.parameter.jsx": "variable.parameter.js",
      "variable.other.constant.jsx": "variable.other.constant.js",
      "entity.name.function.jsx": "entity.name.function.js",
      "entity.name.tag.component.jsx": "support.class.component.js",
    },
    why: "Orca's JSX editor overlay reads these scopes",
  },
];
