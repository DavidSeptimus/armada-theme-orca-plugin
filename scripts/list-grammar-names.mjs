// Writes src/grammar-names.mjs: the names languages give the last segment of
// their TextMate scopes, from the grammars Tachi Code's Shiki bundles.
//
//   npm run grammar-names [-- <path to tachi-code>]
//
// A name is listed when it is both a language's id or alias and the last
// segment of one of its grammars' scope names, so `swift` (source.swift) is
// listed. `basic` (text.html.basic) is not a language's name, and `regexp`
// (source.regexp.python) is not the end of its grammar's scope name: neither
// is listed. Run it when Tachi Code moves to a new Shiki.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tachiCode = resolve(process.argv[2] ?? resolve(root, "../tachi-code"));
const shikiDir = resolve(tachiCode, "node_modules/shiki");
const { version } = JSON.parse(readFileSync(resolve(shikiDir, "package.json"), "utf8"));
const { bundledLanguagesInfo } = await import(
  pathToFileURL(resolve(shikiDir, "dist/index.mjs")).href
);

const names = new Set();
const scopeEnds = new Set();
for (const language of bundledLanguagesInfo) {
  names.add(language.id);
  for (const alias of language.aliases ?? []) {
    names.add(alias);
  }
  const { default: grammars } = await language.import();
  for (const grammar of grammars) {
    scopeEnds.add(grammar.scopeName.split(".").at(-1));
  }
}
const listed = [...names].filter((name) => scopeEnds.has(name)).sort();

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
