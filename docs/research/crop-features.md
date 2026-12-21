# Crop feature research

Evidence level: 3 web searches. They confirmed social sizes and Lightroom's crop tool. They did not confirm BIRME, XnConvert or Squoosh crop and format details, or Preview, Photos, Photoshop, GIMP and Canva behaviour. Those rows rest on general knowledge and are marked (unverified).

## 1. Real user jobs
- **Social:** Instagram portrait is 1080x1350 (4:5), though one 2026 guide says 1080x1440 (3:4) now. A 4:5 master with centred subjects is safest. A 9:16 master suits stories and reels. YouTube thumbnails are 1280x720. Some guides advise two masters (4:5 and 9:16) and cropping the rest from them. Sources: https://metricool.com/social-media-image-sizes/ , https://buffer.com/resources/social-media-image-sizes/ , https://dev.to/mohamed_khi_02e25d8859385/best-image-sizes-for-every-social-media-platform-2026-1ce6
- **Web/blog:** 16:9 or 3:2 hero images, small file size, often WebP. (unverified)
- **Print:** fixed ratios (4x6, 5x7, 8x10) with no downscaling. (unverified)
- **E-commerce:** many products, one square or 4:5 crop, same size for all. (unverified)
- **Batch a shoot:** the same few output shapes for hundreds of photos, each adjusted by hand.
- **Avatars/ID photos:** a square or fixed pixel size such as 600x600, subject centred.

The common pattern is a few target shapes applied to many photos. Your version model already fits this.

## 2. Table stakes vs delighters
Lightroom Classic has a ratio picker with a lock and up to five custom ratios, an Angle slider plus Auto straighten, overlay guides, and zoom while cropping. Source: https://helpx.adobe.com/lightroom-classic/desktop/help/crop-rotate-straighten.html

| Level | Features |
|---|---|
| Table stakes | Drag handles, ratio lock, custom ratio, rotate 90°, straighten, flip, numeric entry, keyboard nudge, undo, export size |
| Delighters | Auto-straighten, guide overlays (you have these), batch crop, WebP/AVIF, metadata strip |
| Batch tools (BIRME, XnConvert, IrfanView) | Same crop or size for all, name patterns, format conversion. Their crop and format details are not confirmed by my searches. |

## 3. Gaps in our app

| Gap | Need | Build | Hurts simplicity? |
|---|---|---|---|
| Apply one crop shape to every image | Very high (shoots, products) | Medium | No: a single button |
| Copy a crop to other images | High | Medium | Low: merge with the item above |
| Typing exact numbers (x, y, w, h) | High (print, ID) | Low | Low if tucked in the version panel |
| Keyboard nudging (arrows move, Shift is bigger) | High | Low | No. Arrows currently change image, so nudging needs a "crop focused" rule. |
| Rotate 90° and flip | High | Medium: sidecar, Crop module and export must agree | No |
| Straighten (angle) | Medium-high (horizon fixes) | High: rotated crop maths, canvas and export | Moderate: one slider |
| File-name pattern/suffix | Medium-high | Low-medium | Low: one field with a sensible default |
| WebP output | High for web | Low: the `image` crate encodes WebP, but verify lossy quality control | No |
| AVIF output | Low-medium | Medium-high: encoder is heavy and slow, and builds must work on all three OSes | No, but costly |
| Keep or strip metadata | Medium (privacy, GPS) | Medium: JPEG re-encode drops EXIF today, so a "keep" option takes real work | Low: one toggle, default strip |
| Snapping (to edges, centre, guides) | Medium | Medium | No if it is subtle |
| Before/after | Low | Low-medium | Mild clutter |
| Recent folders | Already built | n/a | n/a |

## 4. Recommended build order
1. **Apply this crop shape to all images.** It is the biggest time-saver for batch work. Analogy: a cookie cutter you press into every photo, then nudge each cut.
2. **Rotate 90° and flip.** Phone photos arrive sideways. This is the most basic missing feature.
3. **Numeric crop fields (x, y, w, h).** Exact print and ID sizes.
4. **Keyboard nudging.** Arrow moves the crop, Shift+arrow moves by 10 px. Move image navigation to PageUp/PageDown or a modifier.
5. **WebP output.** Cheap and expected for web work.
6. **File-name suffix/pattern** with a default like `{name}_{version}`.
7. **Straighten slider.** High value, high cost. Do it after the cheap items.
8. **Metadata toggle** (strip by default, keep optional). Do this alongside the straighten work.

Copy-crop-to-selected-images can come as part of #1 as a "copy to…" menu.

## 5. Do NOT build
- Colour, exposure or filter editing. It makes this a photo editor.
- Layers, text, stickers or Canva-style templates.
- Cloud upload, accounts or social posting.
- AVIF for now. Cost is high and few users will notice.
- A before/after view. The canvas already shows the crop.
- Auto-detect faces or smart crop. It is unpredictable and needs models. Revisit later.
- A large preset library. Keep two or three presets and let people save their own.
- Perspective correction.

## Caveats
- Squoosh, BIRME, XnConvert, Preview, Windows Photos, GIMP and Photopea behaviour was not verified. Check before citing them.
- Social sizes change. The 3:4 Instagram change is reported by one source only.
