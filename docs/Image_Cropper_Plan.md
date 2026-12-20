# Image Cropper: status and roadmap

The original plan has been built, so this page now only tracks where the project stands. For what the app does see [README.md](../README.md); for terms see [GLOSSARY.md](../GLOSSARY.md).

## Done

- Folder scan: natural order, hidden and `._` files skipped, skipped files reported, non-UTF-8 names handled.
- Crop versions stored in source pixels, with a fixed image and a movable crop rectangle.
- Zoom and pan, composition guides (thirds, centre cross, fine grid, diagonals, golden spiral, safe margin), aspect presets and lock, undo and redo.
- Editable version name, JPEG quality, long edge and output format; version presets (Instagram 1:1, YouTube 16:9).
- EXIF-upright thumbnails and export.
- Auto-save of `<image name>.crop.json` sidecars (atomic, `.bak` backup of unreadable ones) and restore on folder open.
- Export one image, and Export All with a folder picker defaulting to Downloads; safe, unique names per OS.
- Previous and Next with the arrow keys.
- Heavy commands run off the main thread.
- CI on Linux, macOS and Windows; release-please releases with installers (deb, rpm, AppImage, dmg, nsis, msi) and an Arch PKGBUILD.

## Remaining

- Verify CI and the first release on all three operating systems (issue #16, needs a person).
- Remove unused code and dependencies (issue #17).

## Ideas, not planned

- Smart crop (subject or face detection).
- Side-by-side comparison of versions.
- Copy a crop between versions.
- Global preset manager.
- Undo and redo.
- Preserve EXIF metadata in exports.
- Code-signed installers.
