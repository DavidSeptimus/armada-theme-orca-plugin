# Changelog

## Unreleased

- In the editor, the tag of a component, such as `<Button>`, is orange in Armada and brown in
  Armada Light in `.jsx` and `.tsx` files, as it is in a Markdown file's code blocks. It had the
  color of an HTML tag.
- In a `.jsx` file in the editor, parameters have the color they have in a `.js` file: green, and
  in Armada upright. They were the text color, and italic in Armada.
- Armada Light: in a `.jsx` file in the editor, function names are violet and constants are the
  upright text color, as in a `.js` file. They were the text color, and an italic pink.
- Armada Light: in the left sidebar, the settings navigation and the workspace board, keyboard
  focus rings and the outlines and lines shown while you drag are blue (`#0870E4`), no longer
  near-black. So are the outlines of a workspace whose menu is open and of workspaces when you
  select several, which are fainter than before.

## 1.6.0 (2026-12-29)

- The plugin's page shows a chat with a bot, beside its tasks and a list of bots and projects, in
  place of the Python file.
- Every picture shows Orca in heavy use: a left sidebar full of bots, chats, projects and
  workspaces.
- Armada: your own messages in the chat have a stronger fill, 10% (`#E0E1E41A`), up from 5%, as
  in Orca's own dark theme. Orca 1.4.325 took the outline off them, so the fill alone marks them.
- The code colors are rebuilt in layers. A base of Armada's color for each kind of token
  (comments, strings, keywords, functions, types, properties, tags, headings and so on) colors
  every language, as Orca reads one list of such scopes for all of them. On top of it come
  Armada's own colors for TypeScript, TSX, JavaScript and JSX, which Orca's editor reads for those
  languages, and a few colors named for the tokens of Orca's other languages. Before, the theme
  file kept Tachi Code's rules in the order they came until it was full.
- Python: `self` and `cls` are coral in Armada and mauve in Armada Light, no longer the text
  color. Armada: a parameter is upright, no longer italic.
- In a Markdown file's source, a `diff` code block's added and removed lines take the green and
  red of Armada's own diffs: `#69B090` and `#F87C88` in Armada, `#14835E` and `#D73251` in
  Armada Light, no longer Orca's own. Chat code blocks and the rendered Markdown view keep
  Orca's colors.
- In a Markdown file's source, inline code is pink in Armada and green in Armada Light, no longer
  Orca's own orange and red. A component in a JSX or TSX code block there is orange in Armada
  and brown in Armada Light.
- Armada: in the editor, a TypeScript, TSX or JavaScript parameter is no longer italic.
- Code that a syntax plugin's grammar marks as invalid is the text color in both themes, no
  longer Orca's red.
- The themes no longer carry their colors for the TextMate scopes of other languages, such as
  Java, Kotlin, Go, Python, Rust, CSS and Markdown, nor Armada's colors for log files, Mermaid and
  a Markdown heading underlined with `===`. Orca 1.4.307 and later never read them; Orca before
  it read them in Markdown code blocks.

## 1.5.0 (2026-12-26)

- Armada: lines Orca draws in the border color inside menus, popovers and dialogs are visible,
  among them the terminal find bar's outline, the line under Quick Open's search field, dialog
  dividers and the agent cards in the Getting started dialog. They were the popover's own
  color. The border is now a translucent white (`#E0E1E41F`), as Orca's own dark border is, so
  on the rest of the app it stays about as quiet as before.
- Inline code in the chat has a stronger fill, 8% in Armada (`#E0E1E414`) and 7% in Armada Light
  (`#18191B12`), up from 5%. Orca 1.4.322 took the outline off it, so the fill alone marks it.
- Armada: menus, popovers and dialogs are darker (`#18191B`, from `#252629`), the editor's color.
  Quiet fills on them were the same color and now show, among them keyboard focus on the
  sidebar menu's switches, the recommended answer to an agent's question, and chips. Muted text
  on them is easier to read. Over the editor, a menu's outline and shadow set it apart, and the
  editor's find widget is harder to pick out. Toasts, which Orca mixes from the same color, are
  darker too.

## 1.4.0 (2026-12-08)

- From Orca 1.4.292 the active tab and the right sidebar's active tool are pills with no line
  under them, so the fill alone marks them. In Armada that fill is a stronger navy (`#1B2E4B`),
  and the current workspace in the left sidebar is the same navy, now opaque. Armada Light's
  active tab moves from `#D4E4F6` to `#D7E4F4`, a fixed blue close to the current workspace's.
- Armada: on Orca before 1.4.292, the line under the active tab and tool is a brighter blue
  (`#0870E4`), the one Armada Light already uses.
- Armada: hovered buttons and rows are a shade lighter (`#38393C`, from `#323438`), the gray
  upstream Armada gives a hovered menu item. So are the highlighted row of a select menu, a
  command list and the Cmd-J palette, and the band on the editor's current line. Muted text
  and the names of added, modified and untracked files stay readable on a hovered row.
- Armada Light: a link in a file a syntax plugin highlights, such as the source URL in a
  Cooklang recipe, is the blue of Markdown links, no longer string green. In both themes such a
  link is underlined like a Markdown link, also where it isn't a web address Orca underlines on
  its own.
- Brackets, commas and other punctuation are the text color in both themes, a shade apart from
  Orca's own. In a Markdown file's code blocks, a regular expression's brackets are the text
  color, no longer orange in Armada or red in Armada Light. The rule also frees room in the
  theme file: Java code blocks there get the theme's own Java colors in both themes, and PHP
  code blocks in Armada get Armada's PHP colors, which neither had before. Armada drops its
  INI, MDX and Sass colors (one each) to make the room; Armada Light gains its Groovy, Clojure,
  HLSL, Unison and XI colors. Only a syntax plugin that highlights those languages reads them.
- In a Markdown file's JavaScript and TypeScript code blocks, a template string's `${ }` are
  the text color in both themes, no longer Orca's blue. In Armada, a property after a dot is
  violet there, and a built-in one such as `length` the text color, no longer Orca's light
  blue. Armada: a Swift `\(` in a code block is cyan.
- Armada no longer carries its few Elm, Haskell, HCL and Makefile code colors, to stay within
  Orca's size limit for a theme file. Orca's own highlighting of those languages and its
  Markdown code blocks don't read them; a syntax plugin that highlights them did.
- LICENSE gains the `MIT License` title line and the template's line breaks. The terms are
  unchanged.

## 1.3.1 (2026-12-01)

- Armada Light: in a Markdown file's code blocks, the marks around code embedded in a string or
  a page, such as a Ruby `#{ }`, and a shell command's backticks are the text color, no longer
  string green. Go and PHP function names are violet like calls.
- Both themes carry Tachi Code's newer colors for string interpolation. Outside Markdown code
  blocks, only languages a syntax plugin highlights read them.

## 1.3.0 (2026-12-01)

- Menus have their separators and outline back in Armada, and dialogs their outline: Orca
  1.4.284 drew them in the menu's own color. Armada Light sets the same grays it had.
- The line between Bots and Projects in the left sidebar is the color of the sidebar's other
  lines, in both themes.
- Armada: the left sidebar's edge is the color of the right sidebar's again, which Orca 1.4.284
  changed. The lines inside the left sidebar are a step quieter with it.

## 1.2.0 (2026-11-30)

- Armada Light, a light theme beside Armada: the app, the code in the editor and the terminal.
  Orca offers it as the light theme and Armada as the dark one.
- Armada: the right sidebar's edge is the color of the left sidebar's, a step quieter than
  before. The dividers and outlines in the Agents panel are a step quieter with it.

## 1.1.1 (2026-11-23)

- Cards are dark again, the color of the page behind them, and drawn by their outline. The
  status bar is back to the color of the sidebars.
- Text fields, selects and steppers have a lighter border and fill, so they stand out on the
  dark cards. Some were invisible before.
- In the chat, your own messages and inline code have a fainter tint, and code blocks take the
  editor's background.

## 1.1.0 (2026-11-23)

- The app is darker: the chat and the area around the editor take the color of the sidebars,
  and the editor stays a step lighter.
- Cards, and the status bar with them, are a step lighter than before, level with menus.
- The active tab has a navy fill and a brighter line.
- The selected item in the workspace sidebar and in the settings navigation is gray, not blue.
- Borders are quieter in the main area and a little stronger in the sidebars. Input fields have
  a darker border.
- Links are a deeper blue.
- Selected text in the chat has the same blue tint as in the editor.
- Chart colors are shades of one blue, from light to dark. Mermaid diagrams take their colors
  from them, and their boxes are now a deep blue where they were a muddy brown.
- The plugin's page shows a chat with an agent among its screenshots.

## 1.0.2 (2026-11-20)

- The plugin's page shows the theme's own cover and screenshots.

## 1.0.1 (2026-11-20)

- The release holds only the theme's files, so Orca's plugin directory lists it without a
  review.

## 1.0.0 (2026-11-19)

- First release: the app theme, its code colors and the terminal colors.
