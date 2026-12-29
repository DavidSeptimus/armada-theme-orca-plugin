// The base layer of the code colors: language-agnostic TextMate scopes, one
// per role. Orca colors its languages, its Markdown and syntax plugins through
// a fixed list of such scopes (ORCA_SCOPES in scripts/build-theme.mjs), so
// every language looks like Armada through these.
//
// The scopes are the same for both themes. Each theme takes each scope's
// style from its own Tachi Code source, resolved as VS Code would resolve
// the scope there, so Armada Light is never derived from Armada. `as` names
// the scope to take the style from where Tachi Code colors a role only for
// one language: Markdown's inline code is the role's color in Orca's
// Markdown, whose tokens carry no `.markdown`.
//
// A scope whose style its parent here already gives is dropped from the
// theme file and listed by the build, so an entry costs nothing when Tachi
// Code makes it redundant.

/**
 * `palette` names, for a role Tachi Code has no token rule for, the palette
 * color each theme takes from its own palette.
 * @type {{ scope: string, as?: string, palette?: { dark: string, light: string } }[]}
 */
export const baseScopes = [
  // Comments
  { scope: "comment" },
  { scope: "punctuation.definition.comment" },

  // Strings, their quotes, escapes and interpolation
  { scope: "string" },
  { scope: "punctuation.definition.string.begin" },
  { scope: "punctuation.definition.string.end" },
  { scope: "constant.character.escape" },
  { scope: "string.regexp" },
  { scope: "constant.other.character-class.regexp" },
  { scope: "keyword.operator.quantifier.regexp" },
  { scope: "keyword.control.anchor.regexp" },
  { scope: "constant.other.character-class.set.regexp" },
  { scope: "punctuation.definition.template-expression.begin" },
  { scope: "punctuation.definition.template-expression.end" },
  { scope: "punctuation.section.embedded" },
  { scope: "punctuation.section.embedded.begin" },
  { scope: "punctuation.section.embedded.end" },
  { scope: "meta.template.expression" },
  { scope: "variable.interpolation" },
  // Template and substitution marks, such as Handlebars' and Vue's
  { scope: "keyword.other.template", as: "keyword.other.template.begin" },
  { scope: "keyword.other.substitution", as: "keyword.other.substitution.begin" },

  // Numbers and constants
  { scope: "constant" },
  { scope: "constant.numeric" },
  { scope: "constant.character.entity" },
  { scope: "constant.other.symbol" },
  { scope: "punctuation.definition.constant" },
  { scope: "variable.other.constant" },
  { scope: "variable.other.enummember" },
  { scope: "support.constant.property-value" },

  // Keywords, storage and operators
  { scope: "keyword" },
  { scope: "keyword.control" },
  { scope: "keyword.control.at-rule" },
  { scope: "keyword.operator" },
  { scope: "keyword.operator.new" },
  // `typeof`, `instanceof`, `in`, `of` and the like: each has its own rule
  // in Tachi Code, all one color
  { scope: "keyword.operator.expression", as: "keyword.operator.expression.typeof" },
  { scope: "keyword.operator.expression.import" },
  { scope: "keyword.operator.assignment.compound" },
  { scope: "keyword.operator.delete" },
  { scope: "keyword.operator.module" },
  { scope: "keyword.other.unit" },
  // Ruby's `require`, `attr_reader` and `raise`
  { scope: "keyword.other.special-method" },
  { scope: "storage" },
  { scope: "storage.type.function.arrow" },

  // Annotations and decorators
  { scope: "storage.type.annotation" },
  { scope: "punctuation.definition.annotation" },
  { scope: "meta.decorator" },

  // Functions
  { scope: "entity.name.function" },
  { scope: "support.function" },
  { scope: "variable.function" },
  // C++'s `std::` before a call or a definition
  { scope: "entity.name.scope-resolution.function.call" },
  { scope: "entity.name.scope-resolution.function.definition" },

  // Types, classes and namespaces
  { scope: "entity.name.type" },
  { scope: "entity.name.namespace" },
  { scope: "entity.other.inherited-class" },
  { scope: "support.class" },
  { scope: "support.class.component", as: "support.class.component.tsx" },
  { scope: "support.type.primitive" },
  // A type in a JSDoc comment
  { scope: "entity.name.type.instance.jsdoc" },

  // Variables, parameters and properties
  { scope: "variable" },
  { scope: "variable.language" },
  { scope: "variable.language.super" },
  { scope: "variable.parameter" },
  { scope: "variable.parameter.function" },
  { scope: "variable.other.property" },
  { scope: "variable.object.property" },
  { scope: "meta.object-literal.key" },
  { scope: "support.variable.property" },
  { scope: "support.type.property-name" },

  // JavaScript's and Node's built-in objects
  { scope: "support.type.object.module" },
  { scope: "support.type.object.console" },
  { scope: "support.type.object.dom" },
  { scope: "support.module.node" },
  { scope: "support.variable.dom" },
  { scope: "support.variable.object", as: "support.variable.object.node" },
  { scope: "support.variable.property.process" },
  { scope: "support.constant.math" },
  { scope: "support.constant.property.math" },
  { scope: "meta.require" },

  // Tags and attributes
  { scope: "entity.name.tag" },
  { scope: "meta.tag" },
  { scope: "punctuation.definition.tag" },
  { scope: "entity.other.attribute-name" },
  { scope: "entity.other.attribute-name.pseudo-class" },
  { scope: "entity.other.attribute-name.pseudo-element" },
  // Style sheets: a selector's combinators and a font's name
  { scope: "meta.selector" },
  { scope: "support.constant.font-name" },

  // Punctuation
  { scope: "punctuation" },
  { scope: "punctuation.separator.key-value" },
  { scope: "meta.brace.square" },

  // Markup: Markdown and the prose formats like it
  { scope: "markup.heading" },
  { scope: "entity.name.section" },
  { scope: "markup.bold" },
  { scope: "punctuation.definition.bold" },
  { scope: "markup.italic" },
  { scope: "punctuation.definition.italic" },
  { scope: "markup.strikethrough" },
  { scope: "markup.underline.link" },
  { scope: "markup.inline.raw", as: "markup.inline.raw.markdown" },
  // Not markup.quote: Orca's Markdown gives it to every mark of Markdown's
  // own, a quote's `>` and a table's pipes alike, where Tachi Code's quote
  // color would paint the pipes
  { scope: "meta.separator", as: "meta.separator.markdown" },
  // A diff's added and removed lines, as Orca's Markdown marks them in a
  // code block: the green and red of Armada's own diff (--diff-added and
  // --diff-removed), each theme from its own palette. Tachi Code has no rule
  // for these two scopes; its diff colors are on `.diff` scopes, which Orca
  // doesn't read, and are for a view that paints each line's background.
  { scope: "markup.inserted", palette: { dark: "green120", light: "green90" } },
  { scope: "markup.deleted", palette: { dark: "red120", light: "red90" } },
  { scope: "meta.diff.header", as: "meta.diff.header.from-file" },

  // Code a grammar marks as wrong: Armada leaves it the text color
  { scope: "invalid", as: "invalid.illegal" },

  // Scopes with a language in them that Orca's Markdown reads whatever the
  // language: a link's text, a list's marker and a heading in a Markdown file,
  // and a selector in any style sheet's code block
  { scope: "string.other.link.title.markdown" },
  // A heading's text and its `#`, which Orca styles by these scopes inside
  // markup.heading (MARKDOWN_NESTED_SCOPES)
  { scope: "entity.name.section.markdown" },
  { scope: "punctuation.definition.heading.markdown" },
  { scope: "punctuation.definition.list.begin.markdown" },
  { scope: "entity.other.attribute-name.class.css" },
  { scope: "entity.other.attribute-name.id.css" },
  { scope: "entity.other.attribute-name.pseudo-class.css" },
];
