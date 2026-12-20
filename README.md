# USWThemeManager

_Version française : [README-fr.md](README-fr.md)_

Preview and edit **UltraStar Deluxe** (USDX) themes in the browser, without starting the game.
Each screen is drawn element by element as the game does, in 1024×768 (the game's 800×600
virtual screen × 1.28).

Node.js + Express 5 on the server, Bootstrap 5 and plain ES modules in the browser (no framework,
no build step). Runs on this PC only.

![The editor: screens on the left, preview in the centre, settings of the selected text on the right](img/interface.png)

_The Loading screen of a theme, its “Loading…” text selected (screenshots: French interface)._

## Features

- **Screens**, in four tabs on the left:
  - _Screens_: Loading, Main menu, Player names, Options, About, Statistics (home and detail,
    with the list type to show), Song selection (Roulette), Singing, Score;
  - _Popups_: Search (J), Quit question, Error, Pause, Help (F1) and the **song menu** (M) in
    all its modes (main, song, medley, playlists, party, jukebox, add to a playlist…), with an
    option to show the screen underneath;
  - _Party_: Party options, Players / teams, Rounds, and the Tournament screens (players,
    options, rounds, winner);
  - _Jukebox_: playlist choice, and playback with the song list open.
- **Preview choices** (never written): rating and number of players (1, 2, 3, 4 or 6) of the
  Score screen, number of players of the Player names screen, selected button of the Main menu
  (a button of a group opens that group), list type of the Statistics detail screen (high
  scores, singers, songs, bands).
- **Faithful rendering**: same drawing order as the game, tinted images (`Plain`, `Transparent`,
  `Colorized`), fading buttons, reflections, select slides, texts translated from the game's
  `languages/*.ini` (on several lines where they contain `\n`, like in the game), and the
  **game's real fonts** (`fonts.ini`, TTF/OTF and their metrics).
- **Choices**: theme, skin, **tint** (the game's 9 colors) and language of the game texts.
- **Theme checker**: a missing image, inherited section or unknown color gives a **warning**
  (status bar); a broken theme never crashes the tool.
- **Theme images…** (Theme menu): every image of the theme and of its base theme as
  thumbnails, with where it is used, **unused** images and **duplicates** (same content under
  another name), plus the missing images skin by skin (_to fix_: used by a screen; _no
  effect_: used by nothing). Importing a background that is already in the theme reuses it
  instead of making a copy. **Delete** removes an unused image (or all of them at once) from
  a theme of your working folder: a copy goes to the backup folder first, and the skin lines
  that named it are removed. **Rename…** renames an image and updates the skins that use it;
  **Keep this one** points the copies of a duplicate to the chosen image and deletes them
  (also from the Modern group: the skins then use `../Modern/…`). Images taken from another
  theme than Modern are listed, with **Copy into this theme**.
- **Editing**, always on: click a text, button, static image or select slide in the preview (or
  pick it in the **Element** list) and change it in the right panel, in three tabs like
  draw.io:
  - **Style**: image, display type, colors, selection effect, reflection (for a button: spacing
    when selected and when not), opacity, background of the screen or of the popup window.
    **Choose…** opens the **Theme images** window: thumbnails of the theme's images and of its
    base theme (the current screen's first), click one then OK;
  - **Text**: font, style, size, color, alignment, show or hide a button's text;
  - **Arrange**: visible or hidden, position, size, enlarged size, keep proportions, button
    group (Main menu).

  <img src="img/onglet-style.png" alt="Style tab of a button: image, display type, colors, selection effect" width="300"> <img src="img/onglet-organiser.png" alt="Arrange tab of a button: Visible box, position and size" width="480">

  Move the selected element with the mouse or the arrow keys (Shift = one grid step). A change
  only affects the chosen element: sections that inherited the value (`Inherits`) keep their
  current one.
- **Import an image** (PNG or JPEG for backgrounds, PNG for elements) into the skin folder,
  named after the screen and the element (`[options]ButtonGameImg.png`); an image with the same
  name is replaced after a backup.
- **Icons** (_Theme → Icons_): the skin's shared icons (e.g. `PartyIcon`, shown on 14 screens
  of Modern). One choice in the skin changes the icon on every screen; elements that have their
  own image are listed, with **Back to the shared icon**.
- **Colors** (_Theme → Colors_): theme colors and tint palette, **color sets** library, “Start
  from…” another set or theme (differences by name), draft to apply or cancel.
- **What you see is what is saved**: the server applies the changes to the text of the theme
  file and reads it again to draw the preview.
- **Save** (Ctrl+S) and **Save as…** — only in the working folder (`THEMES_DIR`): dated backup,
  atomic write, refused if the file changed elsewhere; encoding, line endings, comments and
  order kept. A section inherited from the base theme is copied into the theme before being
  changed: the game's themes (e.g. Modern) are never touched.
- **New…**: full copy of a theme with its skins. **Import a font…** into the game fonts folder.
  **Font for the whole theme**: changes the font of every text (or of one font only) in as few
  sections as possible.
- **Test in the game…**: copies the saved theme into the themes folder read by the installed
  game (`%APPDATA%\ultrastardx\themes` by default), with the `../Modern/…` images it needs; an
  existing copy is backed up before being replaced.
- **Zoomable preview** (25 to 400 %, Ctrl + wheel, Ctrl + 0) and **magnetic grid** in theme
  coordinates (Alt while dragging = free).
- **English and French** interface (browser language by default, can be changed in
  _Settings_), with four **text sizes**.

Not yet: animations and videos, the Chessboard and List song views, duets and several singers
on the Singing screen, the jukebox song menu and options, and the other game screens (high
scores, editor, options sub-screens).

## Requirements

- Windows with **Node.js 22.9 or later**
- **UltraStar Deluxe** (installed game, or the `game` folder of a USDX git clone): its
  `themes`, `fonts` and `languages` folders are read, never modified

## Quick start

```powershell
npm install
copy .env.example .env      # then set USDX_DIR and THEMES_DIR
npm run dev                 # restarts automatically on every change
```

Open <http://127.0.0.1:3001> (port 3001, so it can run next to UltraStarWebManager).

## Configuration (`.env`)

| Variable          | Description                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`            | HTTP port (default `3001`)                                                                                                      |
| `HOST`            | Must be a local address: `127.0.0.1` (default), `localhost` or `::1` — the server refuses to start otherwise                    |
| `USDX_DIR`        | UltraStar Deluxe root, containing `themes\`, `fonts\` and `languages\` (read-only)                                              |
| `THEMES_DIR`      | Optional: working folder of the themes, searched **before** `USDX_DIR\themes`; the only folder where themes are saved           |
| `BACKUP_DIR`      | Dated backups made before each save (default: `backups\` in the project)                                                        |
| `FONTS_DIR`       | Optional: fonts folder (`fonts.ini` + font files). Default, like the game: `%APPDATA%\ultrastardx\fonts`, then `USDX_DIR\fonts` |
| `COLOR_SETS_DIR`  | Optional: color sets library (one `.ini` file per set). Default: `color-sets\` in the project                                   |
| `GAME_THEMES_DIR` | Optional: themes folder read by the installed game, for _Test in the game_. Default: `%APPDATA%\ultrastardx\themes`             |
| `ALLOWED_HOSTS`   | Extra host names allowed in the `Host` header, comma-separated                                                                  |

Paths may contain spaces and parentheses, no quotes needed, e.g.
`USDX_DIR=C:\Program Files (x86)\UltraStar Deluxe`.

A theme present in both folders: the one in `THEMES_DIR` wins (working copy). Skin paths such
as `../Modern/…` are looked up in `THEMES_DIR` then in `USDX_DIR\themes`, so a working theme
can use the images of a game theme. Fonts can only be imported when `FONTS_DIR` is outside the
game folder.

## Using the interface

- **Menus**: _File_ (New…, Open a theme…, Save, Save as…, Test in the game…, Reload themes,
  Import a font…), _Theme_ (Colors, Icons, Game fonts, Font for the whole theme — side panel,
  the preview follows; Theme images…), _Settings_ (interface language, Text size, Grid…,
  About).

  ![Theme menu: Colors, Icons, Game fonts, Font for the whole theme, Theme images](img/menu-theme.png)

- Thin bar under the menus: **tint** and **language of the game texts** (changed without
  losing pending edits).
- **Left**: the screens, in four tabs Screens / Popups / Party / Jukebox, and the preview choices
  of the screen shown (rating, players, selected button of the main menu, statistics list).
- **Centre**: the preview. Click an element to select it, click an empty area of the preview to
  select the **Screen**, click outside or press Esc to clear the selection.
- **Status bar**: Element list, _Show hidden elements_, screen shown, mouse position (800×600
  coordinates), warning count (click for the list), zoom.
- **Hide / show** an element: _Visible_ box in the Arrange tab, or the Delete key. Nothing is
  deleted: buttons get `Visible = 0`, images and texts `Enabled = 0`; tick _Visible_ again to
  bring them back.
- Changing theme or skin with pending edits asks: Save / Discard changes / Cancel; changing
  screen asks only when the theme file itself has pending edits (skin choices such as icons
  and backgrounds are kept). The browser also warns when closing the tab.

## Development

| Command            | Purpose                       |
| ------------------ | ----------------------------- |
| `npm run dev`      | Server with automatic restart |
| `npm start`        | Server                        |
| `npm test`         | Tests (`node:test`)           |
| `npm run lint`     | Lint and format check (Biome) |
| `npm run lint:fix` | Automatic fixes (Biome)       |

Documentation (in French): [PLAN.md](PLAN.md) (plan and progress),
[CARTOGRAPHIE.md](CARTOGRAPHIE.md) (code map), [Guide-themes-USDX.md](Guide-themes-USDX.md)
(how USDX themes work), [CLAUDE.md](CLAUDE.md) (rules).

The server turns a screen into a **JSON scene** (positions, sizes, images, RGB colors,
translated texts already resolved); the browser only draws it on a `<canvas>`. All USDX logic
lives in pure, tested functions (`src/parsers/`). Reference: the USDX source code
(<https://github.com/UltraStar-Deluxe/USDX>).

## Known limits

- Font rendering is close to the game's but not identical (FreeType in the game, the browser
  here).
- Elements drawn only by the game code (cursor, animations, video) are not shown.
- The game version is unknown to the tool: `US_VERSION` shows “UltraStar Deluxe - www.usdx.eu”
  without a number.

## License

MIT. The bundled Noto Sans fonts are under the SIL Open Font License
([public/fonts/LICENSE_OFL.txt](public/fonts/LICENSE_OFL.txt)).
