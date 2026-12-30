# Armada for Orca

The build for the Armada themes as an Orca plugin: Armada, which is dark, and Armada Light. Each
is an app theme, its code colors, and a terminal palette.

This is the `develop` branch. The `main` branch holds only the files the plugin ships, because
Orca's plugin directory reads every file at a version tag. Its readme, for people who use the
theme, is `README.main.md` here.

## Live editing

```sh
npm run dev [-- <path to armada.ts> [<path to armada-light.ts>]]
```

This loads the folder into the running Orca as a development plugin, which stands in for an
installed copy of the theme, and rebuilds whenever `armada.ts`, `armada-light.ts`, a file under
`src/` or the build script is saved. Orca repaints on each build, so a color change shows a moment after the save. A
build that fails, on a contrast check for one, prints why and leaves the last good colors in
place. Ctrl-C unloads the folder and the installed copy is back.

## How it is built

Everything under `themes/` and `terminal/`, and `orca-plugin.json`, is generated. The source of
truth for the colors is Tachi Code's two Armada themes (`armada.ts` and `armada-light.ts`), which
are also what the VS Code extension is built from. Each provides a theme and its named palette.
What is Orca's own lives in `src/`.

```sh
npm run build [-- <path to armada.ts> [<path to armada-light.ts>]]
npm run validate                         # orca plugin validate .
```

`armada.ts` defaults to `../tachi-code/src/entrypoints/code/shiki/themes/armada.ts`, and
`armada-light.ts` to the file of that name beside it.

The two themes are built the same way, each from its own source: `themes/armada.json` and
`terminal/armada.json` from `armada.ts`, `themes/armada-light.json` and
`terminal/armada-light.json` from `armada-light.ts`. Neither takes a color from the other.

The manifest's id, name, version and description come from `package.json`.

### App colors

Orca themes set about 70 CSS variables (`--background`, `--sidebar`, `--tab-active` and so on).
They are written by hand against each theme's named palette: `src/app-tokens.mjs` for Armada
and `src/app-tokens-light.mjs` for Armada Light. They are not derived from the theme's VS Code
workbench colors, several of which are shaped for VS Code's own parts.

Armada Light has a map of its own because the two palettes share few names. It makes the same
choices as the dark map (which surface is the frame, which the island, what a hover or a border
is) in Armada Light's colors, and says where it could not.

Orca drops any text and surface pair under 4.5:1 contrast and paints its own colors instead, and
likewise a line or focus ring under 2:1 on what it marks. The build runs the same checks and
fails on one that is under the floor. It also holds muted text and the git colors of file names
to 4.5:1 on a hovered row (`--accent`), which Orca does not check.

### Code colors

Each theme's code colors are built in four layers. Every layer but the first takes its styles
from the theme's `tokenColors` in Tachi Code, so a color changed there reaches Orca on the next
build; the first is the plugin's own. Each layer is there for something Orca 1.4.326 reads:

1. **Orca's own**: the rules of `src/token-colors.mjs` (for Armada Light,
   `src/token-colors-light.mjs`), for the colors Armada gives one language that Orca's built-in
   languages can only get through rules that name the editor's own tokens.
2. **The base**: `src/syntax-base.mjs`, a curated list of language-agnostic scopes, one per role
   (comment, string, keyword, function, type, property, tag, heading and so on). Orca's languages
   (Java, Go, Python, Rust and the rest), its Markdown files and the code blocks in them, and
   syntax plugins all read a fixed list of scopes with no language in them (`ORCA_SCOPES` in
   `scripts/build-theme.mjs`). The build fails unless each of those resolves in the file to the
   theme's own style, which the base and the Orca layer see to. Where Tachi Code has no rule for
   a scope Orca reads, an entry can name a palette color for each theme instead, and the build
   fails if Tachi Code later styles that scope itself: a diff's added and
   removed lines take the green and red of Armada's own diff (`--diff-added`, `--diff-removed`),
   Armada's `green120` and `red120` and Armada Light's `green90` and `red90`. The theme colors a
   diff only in a Markdown file's source view, where Orca marks a `diff` code block's lines as
   `markup.inserted` and `markup.deleted`; chat code blocks and the rendered Markdown view keep
   Orca's own colors.
3. **TS and JS overlays**: `src/syntax-languages.mjs`, TypeScript, TSX, JavaScript and JSX. Orca's
   JS and TS editor overlay reads `<scope>.ts`, `.tsx`, `.js` and `.jsx`. For each, the build takes
   the theme's rules for that language's scopes and keeps only those that color a scope
   differently from what the base gives it. A language's `as` gives one of its scopes the style of
   another, where Orca's name for a token is not the grammar's. Tachi Code's
   `variable.parameter.js` rule reaches a JSX file's parameters as `variable.parameter.js.jsx`,
   but not as Orca's `variable.parameter.jsx`, and a component's tag is `support.class.component`
   there and `entity.name.tag.component` in Orca. No other language's TextMate scopes reach current
   Orca, so no other language has an overlay.
4. **The Monaco layer**: `src/monaco-tokens.mjs`. Orca's own tokenizers name their tokens for
   Monaco with the language appended (`keyword.true.java`, `type.identifier.kt`,
   `variable.predefined.python`), and Orca turns a selector of that name into a rule for that one
   language. Each entry maps an Armada decision onto the nearest such name, and takes its style
   from the Tachi Code selector it names, one the theme styles itself. The build writes an entry
   only where Orca would otherwise
   paint the token another way, through the base or through Monaco's own color, and lists the
   rest. It fails on an entry that isn't a simple selector under a Monaco name Orca colors.

Orca reads less than VS Code does:

- Selectors with a parent scope (`meta.class.body.java variable.other`) are dropped, as Orca
  does not read them, nor semantic token colors. Orca's one exception, a Markdown heading's
  `markup.heading X` rules, loses to the simple rules the build keeps for those scopes, as it does
  in VS Code.
- A selector that only repeats what a parent selector gives it is dropped.
- A color under 3:1 on the editor, which Orca would replace with its own, is moved toward the
  editor text until it passes.

Orca caps a theme file at 16 KiB. The build never cuts a rule to fit: it fails, and prints the
bytes each layer adds, so what to drop is a choice made in the source. Each build prints the same
table, the Tachi Code selectors no layer carries, and the Monaco entries the base already covers.

### Terminal colors

The theme's `terminal.*` workbench colors, under Orca's names for them.

## Publishing

On `develop`, with everything else committed:

1. Raise `version` in `package.json`. Orca's directory keeps each listed version for good, so a
   fix to a published version needs a new one.
2. Rebuild, so the manifest gets the new version, and check it:

   ```sh
   npm run build
   npm run validate
   ```

3. If the colors changed, run `npm run screenshots`. It ends by making the cover.
4. In `CHANGELOG.md`, put the notes under "Unreleased" under the new version and its date. The
   file ships with the release.
5. Commit.
6. Cut the release:

   ```sh
   npm run release
   ```

   It commits the shipped files to `main`, with `README.main.md` as their `README.md`, validates
   that commit with `orca plugin validate` and tags it `v<version>`. It does not push. The
   pictures of settings pages and the two the cover is made from (`screenshots/settings-*.png`
   and `screenshots/cover.png`, and the same under `light/`) stay on `develop`: nothing on the
   plugin's page or in the release's readme shows them.
7. Push the two branches and the tag. The script prints the command:

   ```sh
   git push origin develop main v<version>
   ```

Orca's directory finds the repository by its `orca-plugin` topic and looks for new version tags
every 30 minutes. The listing and its status are at
<https://orca.dev/plugins/DavidSeptimus/armada-theme-orca-plugin>.

## Screenshots

```sh
npm run screenshots [-- dark|light] [bot-chat]
```

This retakes the screenshots under `screenshots/` from the plugin as it is in this folder, so run
`npm run build` first. Armada's pictures go to `screenshots/` and Armada Light's to
`screenshots/light/`, under the same names; with `dark` or `light`, only that theme's are taken, and
with `bot-chat` only that picture. For each theme it starts a second copy of Orca whose window is
never shown, on a throwaway profile with its own home folder, so the Orca you are working in is not
touched and can stay open. It installs the themes there, without the pictures the manifest names,
and selects the theme.

Every picture but the settings pages shows a left sidebar in heavy use: the bots, chats, projects
and workspaces of an invented port team, written down in `scripts/sample-bots.mjs`. The script
creates them first, mostly with Orca's own command line. `scripts/fake-claude.mjs`, put on the
second Orca's path under the name `claude`, answers for every agent and bot: it gives the same
answers each time and needs no account. The bots' automations are made paused.

Everything there has an age, counted back from the capture, so a later run shows the same ones.
Orca only knows the present, so the script stops the second Orca, moves the times in its profile
back (`scripts/backdate.mjs`) and starts it again. The ages are right for `AGES_HOLD`, less than a
full run takes, so this is done before each of the two groups of pictures, and a picture taken
later than that fails the run:

1. `bot-chat.png`, a chat with a bot, between the sidebar and the bot's Home tab.
2. The rest, with the sample project's own checkout open, its card selected in the sidebar. The
   files of `scripts/sample-project` come one by one, then the diff and the terminal, and
   `cover.png`, the picture the listing's cover is made from: a file with a terminal below that
   prints git output and the 16 terminal colors, the same test the pictures of Orca's own themes
   use. After it comes `chat.png`, a chat with an agent. It is in the workspace from the start, as
   a workspace with nothing running is dimmed in the sidebar; its tab is hidden until then. Last
   come two settings pages, `settings-appearance.png` and `settings-terminal.png`, for the cards
   and the controls on them.

The second Orca, its profile and the copy of the sample project are removed at the end.

macOS only. The switch that gives Orca a separate profile is the one its own end-to-end tests use.
It is not a documented option, so an Orca update can break the script.

### The plugin's page

```sh
npm run cover
```

This makes `screenshots/cover-both.webp`, the cover of the plugin's page, from the two `cover.png`
pictures: Armada in front and above, Armada Light behind and below, on a navy background of
Armada's blues. It needs ImageMagick 7 (`magick`). `npm run screenshots` runs it at the end when
it has taken both themes; run it by hand after capturing one theme alone.

The manifest names the cover and six screenshots, which is the most Orca takes: a chat, a chat
with a bot and a diff, each in both themes. A light picture carries `"theme": "light"` and a dark one
`"theme": "dark"`, Orca's mark for a picture that is for people in that mode. Orca 1.4.274 shows
all six whatever its mode, so each dark picture is followed by its light one and the caption names
the theme. `README.main.md` shows every subject in both themes.

Orca's limits: a cover of at least 800×500 and at most 1024 KB, a screenshot of at least 1280×800
and at most 1536 KB, 16:10 for both, and 8 MB for all pictures together.

## State audit

```sh
npm run audit [-- dark|light] [-- <path to armada.ts> [<path to armada-light.ts>]]
```

This measures how strong each hover, selection, focus and quiet fill is against the surface under
it, in both themes, so the light theme can be held to the dark one's rule: a hover or a selection
about two steps of the gray ramp from its surface, as `neutral30` is from `neutral10` in Armada's
sidebars.

It builds the plugin first (the paths are as for `npm run build`). Then, for each theme, it starts
a second, hidden Orca the way `npm run screenshots` does (`scripts/hidden-orca.mjs`), on a
throwaway profile under `~/.cache/armada-orca-audit` and debugging port 9334, so it never touches
the Orca you work in, its settings or its plugins, and can run beside a capture. The window opens
a file and a chat with the fake agent. The audit goes through the states in
`scripts/audit/states.mjs`, brings each about (a hover, a menu, a page of Settings), takes a
screenshot, and reads two colors off it: the fill, and the surface under it. Each is the color most
pixels of its region have, so text and icons do not count.

Everything it writes goes to `build/audit/`, which git ignores:

- `report.md`: a table per theme with each state, the surface it is on, the painted fill and the
  surface's color (with the palette's name where it is a palette color), the WCAG contrast between
  them, and their distance in steps of the theme's gray ramp (white and its `neutral` colors). The
  distance is a whole number where both colors are on the ramp. Where either is not, as with Orca's
  mixes, it is a fraction (≈1.4), placing each color between the two ramp colors it falls between
  by contrast. "(?)" marks a reading where under half the region was one color.
- The same report's comparison of Armada Light with Armada, state by state. Light grays sit closer
  together in contrast than dark ones, so the steps are compared, not the ratios. A state is
  flagged when its distance in Armada Light is more than **0.75 of a step** from Armada's. Orca's
  recipes that take no color from either theme (a few percent of the text color over the frame, on
  the icon rail and the left sidebar's search box) come out up to 0.6 of a step apart, from the
  spacing of the two ramps alone; past 0.75 the difference is one of the themes' choices.
  `AUDIT_STEP_THRESHOLD=0.5` sets another threshold.
- `dark.json` and `light.json`: each state's colors, regions and screenshot, with the date, the
  Orca version and the commit. With `dark` or `light`, only that theme is measured, and the
  comparison takes the other from the last run that measured it.
- `dark/` and `light/`: the screenshot each state was read from, numbered as in the report.

`AUDIT_KEEP=1 npm run audit -- dark` leaves the hidden Orca up afterwards, to look at with Chrome's
DevTools (`chrome://inspect`, with `localhost:9334` added as a target). `AUDIT_DEBUG_PORT` and
`AUDIT_PROJECT_DIR` move it elsewhere. macOS only, like the screenshots.

### Adding a state

A state is an object in `states` in `scripts/audit/states.mjs`; the head of that file has the full
vocabulary. For a hovered row of a new panel in the right sidebar:

```js
{
  name: "Ports panel: hovered row",
  kind: "hover",                // hover, selected, focused or quiet
  scene: "ports",               // a scene from `scenes`, below
  on: "frame",                  // the surface, for the report
  recipe: "--sidebar-accent",   // how Orca paints it, if known
  fill: { css: "[data-port-row]", text: "3000" },
  base: { css: "[data-port-row]", text: "3000", side: "below", gap: 8, size: 6 },
  hover: true,
},
```

`fill` and `base` are regions: an element, found by a CSS selector and, if need be, its text, less
a few pixels on each side (`inset`), or a strip outside it (`side`, `gap`, `size`). The surface is
usually best read from a strip of the surface beside the element, clear of shadows.

A state on a surface no scene shows needs a scene: steps that open it (`click`, `press`, `key`,
`openSettings`, `scroll`, `blur`, `waitFor`, `sleep`) and steps that close it again. For the example:

```js
ports: {
  setup: [{ click: 'button[aria-label^="Ports"]' }, { waitFor: "[data-port-row]" }],
  leave: [{ key: "Escape" }],
},
```

What a fresh profile cannot show (a bot, a workspace being made) can be a probe: an element with
Orca's own classes, placed on the real surface so Orca's CSS paints it there. The states of the left
sidebar's bots are examples.

A state for a part Orca added or took away says which versions have it, as
`orca: { from: "1.4.291" }` or `orca: { before: "1.4.291" }`. In another Orca it is skipped, and the
report says so, where a state that finds nothing is "not measured". The Explorer's search states
are examples.

Then run `npm run audit -- dark`, and check that state's screenshot in `build/audit/dark/` and that
its reading has no "(?)".

## License

MIT. See [LICENSE](LICENSE).
