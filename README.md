# Image Cropper

Crop a whole folder of photos into the sizes you need (Square for Instagram, 16:9 for YouTube, a Story, a link card) in a few clicks. Your originals are never touched.

Free and open source for Windows, macOS and Linux.

![Cropping a photo to a square, with the rule-of-thirds guide](docs/screenshots/crop.png)

## What it does

1. **Open a folder** of JPEG or PNG photos, or drop one onto the window.
2. **Crop each photo** by dragging the box. Pick a shape (1:1, 4:5, 16:9 and more), or use a ready-made size such as Square, Portrait, Story or Widescreen.
3. **Add as many sizes as you like** to the same photo. Each one is a version that exports as its own file. One click adds a version to every photo in the folder.
4. **Export.** You see exactly which files will be written and where before anything happens.

Everything saves as you go, so you can close the app and pick up where you left off.

![The start screen](docs/screenshots/start.png)

## Made to be easy

- **Nothing to learn first.** One screen: your photos on the left, the picture in the middle, your sizes on the right.
- **Your originals are safe.** Crops are saved in a small `.crop.json` file next to each photo. Exports go to a folder you choose.
- **Undo and redo** for every change (Ctrl+Z, Ctrl+Shift+Z; Cmd on a Mac). Deleting a size can be undone too.
- **Composition guides** to line up a shot: rule of thirds, centre cross, fine grid, diagonals, golden spiral and a safe margin. Press G to switch.
- **Exact when you need it.** Type the crop's position and size in pixels, or zoom in and pan for fine work.
- **Colours stay right.** Photos with a colour profile are converted to sRGB on export so they look the same on the web and on phones.
- **Tidy exports.** Put each size in its own folder (`Square 1x1/IMG_0001.jpg`), or keep everything in one folder with the size in the name (`IMG_0001 - Square 1x1.jpg`). Names are safe on every system, and you are warned before a file is replaced.
- **Big folders are fine.** Export all shows its progress, and the window stays responsive.
- **Picks up where you left off.** The app reopens your last folder, and remembers where you last exported.

![The export panel listing the files that will be written](docs/screenshots/export.png)

## Install

Download the installer for your system from the [Releases page](https://github.com/TomZandt/Image_Cropper/releases):

| System | File |
|--------|------|
| Windows | `.exe` (installer) or `.msi` |
| macOS | `.dmg` (Apple silicon and Intel versions) |
| Linux | `.AppImage` (any distribution), `.deb` (Debian, Ubuntu, Mint) or `.rpm` (Fedora, openSUSE) |
| Arch Linux | `makepkg -si` in `packaging/arch/` |

The installers are not signed yet, so Windows and macOS show a warning the first time. [docs/INSTALL.md](docs/INSTALL.md) shows how to get past it, step by step.

## Keyboard shortcuts

| Keys | What it does |
|------|--------------|
| Ctrl+O (Cmd+O) | Open a folder |
| Left and right arrows | Previous and next photo |
| Ctrl+E (Cmd+E) | Export this photo |
| Ctrl+Shift+E (Cmd+Shift+E) | Export the whole folder |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| G | Cycle the composition guide |
| Scroll, drag | Zoom, pan |

## Support the project

Image Cropper is free, and one person builds and maintains it. If it saves you time, a small donation genuinely helps. Never expected, always appreciated.

<a href="https://www.buymeacoffee.com/tomzandtvalentine"><img src="https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20coffee&emoji=%E2%98%95&slug=tomzandtvalentine&button_colour=FFDD00&font_colour=000000&font_family=Cookie&outline_colour=000000&coffee_colour=ffffff" alt="Buy me a coffee" height="48"></a>

Found a problem or have an idea? [Open an issue](https://github.com/TomZandt/Image_Cropper/issues).

---

# For developers

Built with Tauri, React and Rust.

## Tech stack

| Layer | Technology |
|-------|------------|
| UI | React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Canvas | Konva (`react-konva`) |
| State | Zustand with Immer |
| Backend | Rust, Tauri 2 (`tauri-plugin-dialog` for folder pickers) |
| Images | Rust `image`, `kamadak-exif`, `rayon` for parallel export |

## Development

Requirements: Node.js (version in [.nvmrc](.nvmrc); 22.18 is the minimum), the Rust toolchain from [rustup](https://rustup.rs) (it reads [rust-toolchain.toml](rust-toolchain.toml) and installs the right one), and per OS:

- **Linux:** `webkit2gtk-4.1`, `libappindicator`, `librsvg`, `patchelf` (Debian/Ubuntu: `sudo apt install libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`; Arch: `sudo pacman -S webkit2gtk-4.1 libappindicator-gtk3 librsvg patchelf`)
- **macOS:** Xcode Command Line Tools (`xcode-select --install`)
- **Windows:** Microsoft C++ Build Tools (MSVC) and WebView2

```bash
npm ci                   # exact versions from the lockfile; everything stays in node_modules/ and src-tauri/target/
npm run tauri dev        # run the app
npm run tauri build      # build installers
npm run build            # typecheck and build the frontend
npm test                 # TypeScript tests (src/lib/*.test.ts)
cd src-tauri && cargo test --locked && cargo clippy --locked -- -D warnings
```

## Project structure

```
src/                     React frontend
  components/            Toolbar, ImageList, ImageCanvas, VersionPanel, grid overlay, ui/ (shadcn)
  lib/                   Pure logic with tests: crop (view to source pixels), grid, presets,
                         versions, version-fields, autosave, navigation
  stores/                Zustand stores (images, grid)
  types.ts               Shared data types
src-tauri/               Rust backend
  src/folder_scan.rs     Sorted, filtered folder listing with a skipped-files report
  src/sidecar.rs         Sidecar type, atomic save, load and .bak backup
  src/image_jobs.rs      Thumbnails and folder load, run off the main thread
  src/image_processing.rs  Crop, resize, EXIF orientation, encode
  src/commands.rs        Export and sidecar commands
  src/path_codec.rs      Carries non-UTF-8 paths across the frontend boundary
packaging/arch/          Arch PKGBUILD
docs/                    INSTALL, plan and status, ADRs, agent docs
```

## Testing

Tests sit at three seams: Rust commands called against a temporary folder, the pure Crop module in TypeScript, and a CI matrix on Linux, macOS and Windows. Prefer these over adding new seams.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for commit style, versioning and the multi-OS rules, and [GLOSSARY.md](GLOSSARY.md) for the project's terms.

## Licence

Copyright © 2026 Tom Zandt-Valentine.

GNU GPLv3 or later. See [LICENSE](LICENSE). In plain terms: you can use, change and share this app, including for work, as long as anyone you pass it on to gets the same freedoms and the source code.

The name "Image Cropper" and its logo are not covered by the licence. Please don't use them to suggest your copy is the official app.

The sample pictures in the screenshots are generated placeholders, not photographs.
