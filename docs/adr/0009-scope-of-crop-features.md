# 0009. What the cropper does not do (yet), and why

Status: accepted

This record owns the "do not build" list. What the app does is in the [README](../../README.md); what is planned is in the issue tracker.

## Decided not to build now
- **Arrow-key nudging of the crop.** Arrow keys already move between images, and Alt+Arrow is "back" in some web views. The typed fields give pixel precision instead.
- **WebP output.** The image library can only write lossless WebP, so the quality setting would not apply. Revisit when lossy encoding is available.
- **Rotate and flip, and straighten.** Crops are stored in the upright picture's pixels (ADR 0001). Rotating would mean transforming every saved crop, which needs its own design.
- **Keep-metadata toggle.** Exports are re-encoded, which drops camera and location metadata. That is the safer default for sharing; a toggle can be added if people ask to keep it.
- **Low, Medium and High quality labels.** The numeric JPEG quality stays; it is one field.
- **Colour editing, layers, cloud storage, AVIF, before/after, perspective correction.** Outside a crop-and-export tool (from ADR 0006).
- **Smart crop** (subject or face detection).
- **Side-by-side comparison of versions, and copying a crop between versions.**
- **Global preset manager, and a large preset library.** The six presets in ADR 0006 are enough.
- **Code-signed installers.** Not now; see ADR 0008 for the release flow.
