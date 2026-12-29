// The Monaco layer: Armada's colors for one language, written against the
// token names Orca's own tokenizers report, not TextMate scopes.
//
// Orca colors Java, Kotlin, Go, Rust, Python and its other built-in languages
// with Monaco's tokenizers (Python with tree-sitter), whose tokens are
// Monaco names with the language appended: `keyword.true.java`,
// `type.identifier.kt`, `variable.predefined.python`. Orca turns every simple
// selector of a theme's tokenColors into a Monaco rule of that name
// (scopeTokenRules in plugin-monaco-token-rules.ts in stablyai/orca), so such
// a name in tokenColors colors that one language's tokens. No TextMate
// overlay reaches these languages in current Orca.
//
// Each entry names a Monaco token and the Tachi Code selector whose style it
// takes (`as`), one the theme styles itself, so each theme takes the color
// from its own source. The build
// writes an entry only where Orca would otherwise paint the token in another
// style: through the base's rule for the Monaco name, or through Monaco's own
// color where the theme sets none. An entry the base already covers costs
// nothing and is listed by the build. It stays here as the record of the
// decision, and comes into the file if Tachi Code moves the color.
//
// Monaco's names are coarse, so an entry is here only where one name covers
// exactly what Armada colors one way:
// - Java names every identifier `identifier.java`, so types, fields, calls
//   and `null` can't be told apart. `true`, `false` and Kotlin's `null` are
//   keywords to Monaco, and Armada colors them as it colors keywords, so
//   they need no entry.
// - Go names every identifier `identifier.go`. Its built-in types and
//   constants are `keyword.<word>.go`, which Armada colors as keywords too.
// - Rust's `keyword.type.rust` holds the primitive types, which Armada
//   colors as types, and `Self`, which it colors as a keyword. Its
//   `keyword.rust` holds `self` and `Some` with the keywords.
// - Python's tree-sitter names fold functions, methods and classes into
//   `type.python`, and properties into `variable.python`. Its
//   `keyword.flow.python` holds the flow keywords, which Armada makes italic,
//   and `lambda`, which it doesn't.

/**
 * @type {{ language: string, token: string, as: string, why: string }[]}
 */
export const monacoTokens = [
  // Java: Monaco's java.ts, tokenPostfix `.java`
  {
    language: "java",
    token: "annotation.java",
    as: "storage.type.annotation",
    why: "an annotation in the metadata color",
  },
  {
    language: "java",
    token: "keyword.this.java",
    as: "variable.language.this.java",
    why: "`this` in a keyword's color, as IntelliJ colors it in Java",
  },

  // Kotlin: Monaco's kotlin.ts, tokenPostfix `.kt`
  {
    language: "kotlin",
    token: "type.identifier.kt",
    as: "entity.name.type",
    why: "a capitalized name, a type, in the type color",
  },
  {
    language: "kotlin",
    token: "annotation.kt",
    as: "entity.name.type.annotation.kotlin",
    why: "an annotation in the metadata color",
  },
  {
    language: "kotlin",
    token: "keyword.this.kt",
    as: "variable.language.this.kotlin",
    why: "`this` in a keyword's color, as IntelliJ colors it in Kotlin",
  },

  // Python: tree-sitter's names through Orca's pierre-scope-map.ts, `.python`
  {
    language: "python",
    token: "variable.predefined.python",
    as: "variable.language.special.self.python",
    why: "`self` and `cls` in the self-reference color (tree-sitter's variable.special)",
  },
  {
    language: "python",
    token: "variable.parameter.python",
    as: "variable.parameter.function.language.python",
    why: "a parameter upright, where Armada's base parameter is italic",
  },
];
