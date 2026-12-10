# USWThemeManager

_Version française : [README-fr.md](README-fr.md)_

Preview and edit **UltraStar Deluxe** (USDX) themes in the browser, without starting the game.
Each screen is drawn element by element as the game does, in 1024×768 (the game's 800×600
virtual screen × 1.28).

Node.js + Express 5 on the server, Bootstrap 5 and plain ES modules in the browser (no framework,
no build step). Runs on this PC only.

## Features

- **8 screens**: Loading, Main menu, Options, Song selection (Roulette), Singing, Score, and two
  popups — Search and Quit (“Quit the game?”) — with an option to show the screen underneath.
- **Faithful rendering**: same drawing order as the game, tinted images (`Plain`, `Transparent`,
  `Colorized`), fading buttons, reflections, texts translated from the game's
  `languages/*.ini`, and the **game's real fonts** (`fonts.ini`, TTF/OTF and their metrics).
- **Choices**: theme, skin, **tint** (the game's 9 colors) and language of the game texts.
- **Theme checker**: a missing image, inherited section or unknown color gives a **warning**
  (status bar); a broken theme never crashes the tool.
- **Editing**, always on: click a text, button or static image in the preview (or pick it in the
  **Element** list) and change it in the right panel, in three tabs like draw.io:
  - **Style**: image, display type, colors, selection effect, background of the screen or of
    the popup window;
  - **Text**: font, style, size, color, alignment, show or hide a button's text;
  - **Arrange**: position, size, enlarged size, keep proportions.

  Drag the selected element with the mouse. A change only affects the chosen element: sections
  that inherited the value (`Inherits`) keep their current one.
- **What you see is what is saved**: the server applies the changes to the text of the theme
  file and reads it again to draw the preview.
- **Save** (Ctrl+S) and **Save as…** — only in the working folder (`THEMES_DIR`): dated backup,
  atomic write, refused if the file changed elsewhere; encoding, line endings, comments and
  order kept. A section inherited from the base theme is copied into the theme before being
  changed: the game's themes (e.g. Modern) are never touched.
- **New…**: full copy of a theme with its skins. **Import a font…** into the game fonts folder.
  **Font for the whole theme**: changes the font of every text (or of one font only) in as few
  sections as possible.
- **Zoomable preview** (25 to 400 %, Ctrl + wheel, Ctrl + 0) and **magnetic grid** in theme
  coordinates (Alt while dragging = free).
- **English and French** interface (browser language by default, can be changed in
  _Settings_).

Not yet: animations and videos, the Chessboard and List song views, several singers.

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

| Variable        | Description                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`          | HTTP port (default `3001`)                                                                                                      |
| `HOST`          | Must be a local address: `127.0.0.1` (default), `localhost` or `::1` — the server refuses to start otherwise                    |
| `USDX_DIR`      | UltraStar Deluxe root, containing `themes\`, `fonts\` and `languages\` (read-only)                                              |
| `THEMES_DIR`    | Optional: working folder of the themes, searched **before** `USDX_DIR\themes`; the only folder where themes are saved           |
| `BACKUP_DIR`    | Dated backups made before each save (default: `backups\` in the project)                                                        |
| `FONTS_DIR`     | Optional: fonts folder (`fonts.ini` + font files). Default, like the game: `%APPDATA%\ultrastardx\fonts`, then `USDX_DIR\fonts` |
| `ALLOWED_HOSTS` | Extra host names allowed in the `Host` header, comma-separated                                                                  |

Paths may contain spaces and parentheses, no quotes needed, e.g.
`USDX_DIR=C:\Program Files (x86)\UltraStar Deluxe`.

A theme present in both folders: the one in `THEMES_DIR` wins (working copy). Skin paths such
as `../Modern/…` are looked up in `THEMES_DIR` then in `USDX_DIR\themes`, so a working theme
can use the images of a game theme. Fonts can only be imported when `FONTS_DIR` is outside the
game folder.

## Using the interface

- **Menus**: _File_ (New…, Open a theme…, Save, Save as…, Reload themes, Import a font…),
  _Theme_ (colors of the tint and of the theme, game fonts, font for the whole theme — side
  panel, the preview follows), _Settings_ (interface language, Grid…, About).
- Thin bar under the menus: **tint** and **language of the game texts** (changed without
  losing pending edits).
- **Left**: the screens, in two tabs Screens / Popups.
- **Centre**: the preview. Click an element to select it, click an empty area of the preview to
  select the **Screen**, click outside or press Esc to clear the selection.
- **Status bar**: Element list, screen shown, mouse position (800×600 coordinates), warning
  count (click for the list), zoom.
- Changing screen, theme or skin with pending edits asks: Save / Discard changes / Cancel. The browser
  also warns when closing the tab.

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
