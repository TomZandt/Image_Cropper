# 🖼️ Image Cropper

A fast, cross-platform image cropping and export tool built with **Tauri + React + Rust**. Designed for photographers and creators who want precise, multi-version cropping with modern UI, nondestructive editing, and batch export options.

---

## 🚀 Overview

**Image Cropper** allows users to:
- Load a folder of images (JPEG, PNG)
- Create and edit **multiple crop versions** per image (e.g., 16:9, 1:1, etc.)
- Store all crop data in lightweight **JSON sidecar files**
- Export all versions at once with adjustable **JPEG quality** and **long-edge resize**

Built with **React (frontend)** for speed of development and **Rust (backend)** for native image processing performance.

---

## 📥 Download and install

Get the installer for your system from the [Releases page](https://github.com/TomZandt/Image_Cropper/releases):
`.exe`/`.msi` for Windows, `.dmg` for macOS, and `.deb`, `.rpm` or `.AppImage` for Linux. Arch,
CachyOS and EndeavourOS users can build a native package with `makepkg -si` from
`packaging/arch/`. The installers are not signed yet, so Windows and macOS warn first:
[docs/INSTALL.md](docs/INSTALL.md) has the steps for every system.

---

## 🧱 Tech Stack

| Layer | Technology |
|--------|-------------|
| **Frontend UI** | React + Vite + TypeScript |
| **UI Components** | Tailwind CSS + ShadCN/UI |
| **Canvas Overlay** | Konva.js |
| **State Management** | Zustand |
| **Backend** | Rust + Tauri Commands |
| **Image Processing** | Rust `image` crate |
| **Cross-platform Build** | Tauri |

---

## ⚡ Build & Run

### Prerequisites

Node.js (LTS) and a stable [Rust toolchain](https://rustup.rs), plus per OS:

- **Linux:** `webkit2gtk-4.1`, `libappindicator`, `librsvg`, `patchelf`
  (Debian/Ubuntu: `sudo apt install libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`;
  Arch: `sudo pacman -S webkit2gtk-4.1 libappindicator-gtk3 librsvg patchelf`)
- **macOS:** Xcode Command Line Tools (`xcode-select --install`)
- **Windows:** Microsoft C++ Build Tools (MSVC) and WebView2 (preinstalled on Windows 11)


First, install the dependencies:
```bash
npm install
```

To run the app in development mode:
```bash
npm run tauri dev
```

To build the app for production:
```bash
npm run tauri build
```

---

## 🧾 License
This project is licensed under the GNU GPLv3 License. See the [LICENSE](LICENSE) file for details.
