// Writes src/grammar-names.mjs: the names languages give the last segment of
// their TextMate scopes, from the grammars Tachi Code's Shiki bundles.
//
//   npm run grammar-names [-- <path to tachi-code>]
//
// A name is the last segment of a grammar's scope name that the grammar's
// own rules also end their scopes with: `swift` (source.swift, whose rules
// name `support.type.swift` and the like) is listed. `r` (source.r) is not,
// as R's rules don't end their scopes with it, so no theme selector would.
// Run it when Tachi Code moves to a new Shiki.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tachiCode = resolve(process.argv[2] ?? resolve(root, "../tachi-code"));
const shikiDir = resolve(tachiCode, "node_modules/shiki");
if (!existsSync(shikiDir)) {
  console.error(`No Shiki at ${shikiDir}. Name the Tachi Code checkout: npm run grammar-names -- <path to tachi-code>`);
  process.exit(1);
}
const { version } = JSON.parse(readFileSync(resolve(shikiDir, "package.json"), "utf8"));
const { bundledLanguagesInfo } = await import(
  pathToFileURL(resolve(shikiDir, "dist/index.mjs")).href
);

/** Every scope a grammar's rules name, captures and repository included. */
function scopesNamed(node, out = new Set()) {
  if (Array.isArray(node)) {
    for (const item of node) {
      scopesNamed(item, out);
    }
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if ((key === "name" || key === "contentName") && typeof value === "string") {
        for (const scope of value.split(/\s+/).filter(Boolean)) {
          out.add(scope);
        }
      } else {
        scopesNamed(value, out);
      }
    }
  }
  return out;
}

const grammars = new Map();
for (const language of bundledLanguagesInfo) {
  const { default: loaded } = await language.import();
  for (const grammar of loaded) {
    grammars.set(grammar.scopeName, grammar);
  }
}
const names = new Set();
for (const [rootScope, grammar] of grammars) {
  const last = rootScope.split(".").at(-1);
  const { name, scopeName, ...rules } = grammar;
  // A rule may name another grammar's root (`text.html.basic` around
  // embedded HTML), which says nothing of this grammar's own scopes
  const own = [...scopesNamed(rules)].filter((scope) => !grammars.has(scope));
  if (own.some((scope) => scope.endsWith(`.${last}`))) {
    names.add(last);
  }
}
const listed = [...names].sort();

const lines = [];
let line = " ";
for (const name of listed) {
  const word = ` ${JSON.stringify(name)},`;
  if (line.length + word.length > 80) {
    lines.push(line);
    line = " ";
  }
  line += word;
}
lines.push(line);

writeFileSync(
  resolve(root, "src/grammar-names.mjs"),
  `// The names languages give the last segment of their TextMate scopes, from
// the grammars Shiki ${version} bundles. Written by scripts/list-grammar-names.mjs.
export const grammarNames = [
${lines.join("\n")}
];
`,
);
console.log(`${listed.length} names from Shiki ${version}`);
