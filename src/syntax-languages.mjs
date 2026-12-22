// The languages whose own colors the theme file carries on top of the base
// (src/syntax-base.mjs), highest priority first. For each, the build takes
// every Tachi Code rule for one of the language's scopes, those whose last
// segment is one of `suffixes`, and keeps those that color a scope
// differently from what the base already gives it.
//
// Orca reads no rule with a parent scope (`a b`). `within` restates one of
// Tachi Code's as the scope alone, where the scope appears inside that parent
// all but always: JSON's key quotes take the key's color.
//
// Orca caps a theme file at 16 KiB. The build fails rather than drop a
// language that does not fit, and prints what each language costs, so a
// change here, or in Tachi Code, that needs more room is a decision made here.
//
// What reads these scopes: from Orca 1.4.309, the JS and TS editor overlay
// reads `<scope>.ts`, `.tsx`, `.js` and `.jsx`. Orca's other highlighting,
// Markdown code blocks included, reads only the base's scopes. Every
// language's scopes are read by a TextMate engine that hands raw scopes to
// the theme, such as Orca before 1.4.307 in Markdown code blocks.

/**
 * @type {{
 *   id: string,
 *   name: string,
 *   priority: number,
 *   suffixes: string[],
 *   within?: { scope: string, parent: string }[],
 *   why: string,
 * }[]}
 */
export const languages = [
  {
    id: "java",
    name: "Java",
    priority: 1,
    suffixes: ["java"],
    why: "always covered: Armada's Java colors",
  },
  {
    id: "kotlin",
    name: "Kotlin",
    priority: 2,
    suffixes: ["kotlin"],
    why: "always covered: Armada's Kotlin colors",
  },
  {
    id: "ts",
    name: "TypeScript",
    priority: 3,
    suffixes: ["ts"],
    why: "Orca's TS editor overlay reads these scopes",
  },
  {
    id: "tsx",
    name: "TSX",
    priority: 4,
    suffixes: ["tsx"],
    why: "Orca's TSX editor overlay reads these scopes",
  },
  {
    id: "js",
    name: "JavaScript",
    priority: 5,
    suffixes: ["js"],
    why: "Orca's JS editor overlay reads these scopes",
  },
  {
    id: "jsx",
    name: "JSX",
    priority: 6,
    suffixes: ["jsx"],
    why: "Orca's JSX editor overlay reads these scopes",
  },
  {
    id: "go",
    name: "Go",
    priority: 7,
    suffixes: ["go"],
    why: "Armada's Go colors: type references blue, struct fields violet",
  },
  {
    id: "python",
    name: "Python",
    priority: 8,
    suffixes: ["python"],
    why: "widely read: decorators, self and built-ins differ from the base",
  },
  {
    id: "rust",
    name: "Rust",
    priority: 9,
    suffixes: ["rust"],
    why: "widely read: macros, lifetimes and std types differ from the base",
  },
  {
    id: "markdown",
    name: "Markdown",
    priority: 10,
    suffixes: ["markdown"],
    why: "read in Orca all day: links, lists, fences and quotes",
  },
  {
    id: "json",
    name: "JSON",
    priority: 11,
    suffixes: ["json"],
    within: [
      {
        scope: "punctuation.support.type.property-name.begin.json",
        parent: "support.type.property-name.json",
      },
      {
        scope: "punctuation.support.type.property-name.end.json",
        parent: "support.type.property-name.json",
      },
    ],
    why: "config read in Orca: keys and their quotes",
  },
  {
    id: "yaml",
    name: "YAML",
    priority: 12,
    suffixes: ["yaml"],
    why: "config read in Orca: keys, anchors and booleans",
  },
  {
    id: "shell",
    name: "Shell",
    priority: 13,
    suffixes: ["shell"],
    why: "scripts read in Orca: commands and variables",
  },
  {
    id: "css",
    name: "CSS",
    priority: 14,
    suffixes: ["css"],
    // A property's colon. A media query's `(…: light)` has the same scope
    // outside a property list, and takes the property's color with it.
    within: [
      {
        scope: "punctuation.separator.key-value.css",
        parent: "meta.property-list.css",
      },
    ],
    why: "style sheets: selectors, properties and units",
  },
  {
    id: "html",
    name: "HTML",
    priority: 15,
    suffixes: ["html"],
    why: "pages: tags, entities and the doctype",
  },
  {
    id: "scss",
    name: "SCSS",
    priority: 16,
    suffixes: ["scss"],
    why: "style sheets beside CSS",
  },
  {
    id: "toml",
    name: "TOML",
    priority: 17,
    suffixes: ["toml"],
    why: "config read in Orca: keys",
  },
  {
    id: "php",
    name: "PHP",
    priority: 18,
    suffixes: ["php"],
    why: "widely read: types, variables and calls differ from the base",
  },
  {
    id: "ruby",
    name: "Ruby",
    priority: 19,
    suffixes: ["ruby"],
    why: "widely read: symbols, hash keys and interpolation",
  },
  {
    id: "cpp",
    name: "C++",
    priority: 20,
    suffixes: ["cpp"],
    why: "operators and scope resolution differ from the base",
  },
  {
    id: "c",
    name: "C",
    priority: 21,
    suffixes: ["c"],
    why: "punctuation and functions differ from the base",
  },
  {
    id: "less",
    name: "Less",
    priority: 22,
    suffixes: ["less"],
    why: "style sheets beside CSS",
  },
  {
    id: "xml",
    name: "XML",
    priority: 23,
    suffixes: ["xml"],
    why: "tags, the doctype and namespaces",
  },
];
