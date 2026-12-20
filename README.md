# Image Cropper

A cross-platform desktop app for cropping photos into several named versions (for example Instagram 1:1 and YouTube 16:9) without touching the originals. Built with Tauri, React and Rust.

## Features

- Open a folder of JPEG and PNG images. The list is in natural order (`img2` before `img10`), skips hidden and `._` files, and reports any file it could not use. Non-UTF-8 file names work.
- Several crop versions per image. Each stores its crop rectangle in source pixels, so it is exact whatever the zoom.
- Remembers recent folders and where you last exported: the folder picker opens beside the last folder, and the start screen lists the last five.
- Zoom and pan; one composition guide at a time (thirds, centre cross, fine grid, diagonals, golden spiral, safe margin), G to cycle; undo and redo.
- Aspect lock (Freeform, 1:1, 4:5, 4:3, 3:2, 16:9, 9:16) and an Add version menu with six ready-made sizes (Square, Portrait, Story, Widescreen, Photo, Link card).
- Per version: editable name, JPEG quality, long edge and output format.
- Version presets: Instagram 1:1 and YouTube 16:9.
- Thumbnails and exports respect EXIF orientation.
- Auto-save to a `<image name>.crop.json` sidecar next to each image, restored when the folder is reopened. Writes are atomic; an unreadable sidecar is kept as `.bak` before being replaced.
- Export opens a panel that shows exactly which files will be written, where, and which would replace existing ones. Choose a folder for each version (`Square 1x1/IMG_0001.jpg`) or one folder with the version in the file name (`IMG_0001 - Square 1x1.jpg`); the choice is remembered. Names are made safe and unique on every OS. Export all covers every image and version.
- Previous and Next buttons, or the left and right arrow keys.
- Decoding, scanning and exporting run off the main thread, so the window stays responsive.

## Install

Installers for Windows (`.exe`, `.msi`), macOS (`.dmg`) and Linux (`.deb`, `.rpm`, `.AppImage`) are on the [Releases page](https://github.com/TomZandt/Image_Cropper/releases). Arch-based systems can build a package with `makepkg -si` in `packaging/arch/`. The installers are not signed yet, so Windows and macOS warn first. See [docs/INSTALL.md](docs/INSTALL.md).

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

## License

GNU GPLv3. See [LICENSE](LICENSE).
