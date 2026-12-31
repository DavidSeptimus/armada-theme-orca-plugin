// Armada's app colors for Orca, whose themes set a short list of CSS variables
// in place of VS Code's workbench colors. Written against Armada's named
// palette (`palette` in Tachi Code's armada.ts), not derived from the theme's
// workbench colors: several of those are shaped for VS Code's own parts (its
// active tab is a translucent blue fill) and have no counterpart here.
//
// Orca drops a text and surface pair under its contrast floor and paints its
// own colors instead; scripts/build-theme.mjs fails on one.
//
// The layout follows Armada's Islands shell: the sidebars, the tab strip and
// the chat are the dark shell, and the editor is the surface on it.

// Dave's chosen navy for the current workspace and the active tab. It is
// deliberately not a palette color: it sits between the palette's blueTint25
// over the shell (1.26:1) and blue40Classic (1.95:1), at 1.46:1 on the shell.
// Keep it as it is; do not swap in the nearest palette entry.
const SELECTED_NAVY = "#1B2E4B";

// The hover gray (--accent): upstream Armada's menu.selectionBackground, the
// lightTint10 that Tachi Code and VS Code lay over a menu's neutral30 for a
// hovered item, flattened to one color, as Orca wants it opaque. It is not a
// palette color: it sits half a step above neutral40, so hovers, the band on
// the editor's current line and the highlighted row of a popover list read a
// little stronger, while muted text (neutral120) and the added, modified and
// untracked colors of a file name on a hovered row stay at 4.5:1 or above.
// neutral50 puts them near 4.0:1. A deleted file's gray (neutral90) is under
// 4.5:1 on any of these, as it was on neutral40. Keep it as it is.
const HOVER_GRAY = "#38393C";

/** @param {Record<string, string>} colors Armada's palette */
export const appTokens = (colors) => ({
  "--background": colors.neutral10,
  "--editor-surface": colors.neutral20,
  "--foreground": colors.neutral140,
  // Orca paints its status bar with the card color too
  "--card": colors.neutral10,
  "--card-foreground": colors.neutral140,
  // Menus, popovers, dialogs, the find bars and the editor's find widget. The
  // editor's color, a step below --muted: Orca marks a focused switch row, a
  // recommended answer and a chip on these with --muted, which would not show
  // on its own color. Over the editor, the outline and the shadow set a menu
  // apart. Tachi Code's menus are neutral30.
  "--popover": colors.neutral20,
  "--popover-foreground": colors.neutral140,
  // The outline of menus, popovers, dialogs and the command palette: Tachi
  // Code's menu.border, opaque, two steps above the popover.
  "--floating-border": colors.neutral40,
  // The lines between groups in a menu: Tachi Code's menu.separatorBackground
  "--menu-separator": colors.neutral50,
  // White, not the body text: neutral140 on blue90 is under 4.5:1
  "--primary": colors.blue90,
  "--primary-foreground": colors.white,
  "--secondary": colors.neutral40,
  "--secondary-foreground": colors.neutral140,
  "--muted": colors.neutral30,
  "--muted-foreground": colors.neutral120,
  // Orca's fill for hovered buttons and rows, for the highlighted row of a
  // select menu, a command list and the Cmd-J palette, and for the chosen
  // segment of a switch. It is also the band on the editor's current line,
  // which a theme can't set apart, and, at 70%, the explorer's selected row
  // and the focused agent row on the current workspace card. Gray, as hover is
  // in Armada: a blue here also fills buttons. Orca's dropdown and context
  // menus hover with a gray of their own.
  "--accent": HOVER_GRAY,
  "--accent-foreground": colors.neutral140,
  // Translucent, as Orca's own dark border is: about neutral30 on the shell, so
  // it stays as quiet as the sidebar edges, and about neutral40 on a popover,
  // which is itself neutral20. Orca draws lines inside popovers and dialogs
  // (the find bar, Quick Open, dialog dividers) with --border.
  "--border": colors.lightTint12,
  "--input": colors.neutral40,
  "--ring": colors.blue90,
  // One blue from light to dark, as Orca's own chart colors are. Orca also
  // draws Mermaid diagrams from them: --chart-5 fills a node and --chart-1
  // outlines it, and a fill the text is not readable on is darkened to mud.
  "--chart-1": colors.blue120,
  "--chart-2": colors.blue100,
  "--chart-3": colors.blue90,
  "--chart-4": colors.blue70,
  "--chart-5": colors.blue60,

  // The right sidebar
  "--sidebar": colors.neutral10,
  "--sidebar-foreground": colors.neutral140,
  "--sidebar-primary": colors.blue90,
  "--sidebar-primary-foreground": colors.white,
  "--sidebar-accent": colors.neutral30,
  "--sidebar-accent-foreground": colors.neutral140,
  // The right sidebar's edge before Orca 1.4.292, the color of the left
  // sidebar's edge (--worktree-sidebar-border). Also the right sidebar's own
  // dividers.
  "--sidebar-border": colors.neutral30,
  "--sidebar-ring": colors.blue90,

  // The left workspace sidebar
  "--worktree-sidebar": colors.neutral10,
  "--worktree-sidebar-foreground": colors.neutral140,
  // Also the selected item of the settings navigation. Orca wants it opaque.
  "--worktree-sidebar-accent": colors.neutral30,
  "--worktree-sidebar-accent-foreground": colors.neutral140,
  // The left sidebar's edge beside the workspace, which matches the right
  // sidebar's (--sidebar-border), and the lines inside the left sidebar: the
  // edge of the strip of icons, the hidden projects, the toolbar at the bottom.
  // Orca draws all of them with this one token, so the inner lines take the
  // edge's quieter color.
  "--worktree-sidebar-border": colors.neutral30,
  // The line between Bots and Projects, as the sidebar's other lines. From
  // Orca 1.4.292 it is also the right sidebar's edge.
  "--worktree-sidebar-section-divider": colors.neutral30,
  // Mainly keyboard focus rings and the outlines and lines of a drag, in the
  // sidebar, the settings navigation and the workspace board. Orca draws some
  // outlines at 30 to 70%: a row whose menu is open, several selected rows.
  // At those strengths blue90, the other rings' color, is much fainter here.
  "--worktree-sidebar-ring": colors.blue130,
  // The current workspace: the active tab's navy, opaque
  "--worktree-sidebar-active": SELECTED_NAVY,
  "--worktree-sidebar-active-border": colors.blueTint50,
  // On every workspace row, so it stays quiet
  "--host-badge": colors.lightTint10,
  "--host-badge-foreground": colors.neutral130,

  // The strip of tabs and the toolbars of a pane, such as a browser's address
  // row: the shell's color
  "--tab-bar": colors.neutral10,
  // From Orca 1.4.292 the active tab and the active tool of the right sidebar
  // are pills of this fill, and nothing else marks them: the current
  // workspace's navy. Orca draws the pill of a group without the focus at
  // about a third of it. Before 1.4.292, Orca draws the line only when a
  // group has more than one tab, so the fill is what marks a lone tab.
  "--tab-active": SELECTED_NAVY,
  "--tab-active-foreground": colors.white,
  // The line under the active tab and the active tool, which Orca draws only
  // before 1.4.292. blue90, as in Armada Light. Orca drops a line under 2:1
  // on the tab and paints the tab's text color.
  "--tab-active-indicator": colors.blue90,
  // The strip's own color: a tab that is not active is told by its text
  "--tab-inactive": colors.neutral10,
  "--tab-inactive-foreground": colors.neutral120,
  "--split-divider": colors.neutral40,
  "--split-divider-hover": colors.blue90,

  // As strong as in Orca's own dark theme. From Orca 1.4.325 the bubble has no
  // outline, so this fill alone marks it.
  "--chat-user-message": colors.lightTint10,
  "--chat-bold-foreground": colors.white,
  "--chat-muted-foreground": colors.neutral120,
  "--chat-inline-code": colors.lightTint8,
  "--chat-inline-code-foreground": colors.neutral140,
  "--chat-code-block": colors.neutral20,
  // The blue110 of Tachi Code's links. In the chat Orca mixes 30% of the text
  // color into it. That mix must stay at 4.5:1 on inline code in a message of
  // the user's, or Orca drops the inline code's fill.
  "--text-link": colors.blue110,
  // Translucent, so find matches show through: blue60 as a tint on the editor
  "--editor-selection": colors.blueTint50,
  // The same tint as the editor's
  "--chat-selection": colors.blueTint50,
  "--chat-selection-foreground": colors.neutral140,

  "--diff-added": colors.green120,
  "--diff-added-background": colors.greenTint10,
  "--diff-added-emphasis": colors.greenTint30,
  "--diff-added-gutter": colors.greenTint20,
  "--diff-removed": colors.red120,
  "--diff-removed-background": colors.redTint10,
  "--diff-removed-emphasis": colors.redTint30,
  "--diff-removed-gutter": colors.redTint20,
  "--git-decoration-added": colors.green120,
  "--git-decoration-modified": colors.blue120,
  "--git-decoration-deleted": colors.neutral90,
  "--git-decoration-renamed": colors.blue120,
  "--git-decoration-untracked": colors.red120,
  "--git-decoration-copied": colors.green120,
  "--git-decoration-ignored": colors.orange,
});
