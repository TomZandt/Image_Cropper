# 0009. What the cropper does not do (yet), and why

Status: accepted

## Done from the research and UX reviews
Typed crop values (X, Y, W, H in source pixels), adding a version to every image, one-click delete with undo, Open folder after export, reopening the last folder on launch, clearer export labels.

## Decided not to build now
- **Arrow-key nudging of the crop.** Arrow keys already move between images, and Alt+Arrow is "back" in some web views. The typed fields give pixel precision instead.
- **WebP output.** The image library can only write lossless WebP, so the quality setting would not apply. Revisit when lossy encoding is available.
- **Rotate and flip, and straighten.** Crops are stored in the upright picture's pixels (ADR 0001). Rotating would mean transforming every saved crop, which needs its own design.
- **Keep-metadata toggle.** Exports are re-encoded, which drops camera and location metadata. That is the safer default for sharing; a toggle can be added if people ask to keep it.
- **Low, Medium and High quality labels.** The numeric JPEG quality stays; it is one field.

## Still wanted
Progress bar for large exports, and a per-image marker in Export All for images with no crop yet.
