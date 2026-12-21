# UX review: Image Cropper (first-time user)

Jobs tested: open folder, square crop, second size, export, whole folder. Screens 1-6 plus Toolbar, ImageList, ImageCanvas, VersionPanel, GuidePicker, App.css.

## High

1. **The "versions" model is never explained at the moment you need it.** I click 1:1 and expect a square. It silently edits "Original". Then I must find "Add version..." in the right panel for the second size. The only hint is the grey line "Each version exports as its own file." Fix: rename "Original" to "Crop 1" and show a toolbar line "Editing: Crop 1 (1 of 1)". Put a visible "+ Add another size" button above the list.
2. **Export gives no confirmation of what was exported or where.** The button opens a folder picker with no preview, then a thin results strip appears under the header. It lists raw paths and is easy to miss. Fix: after export show "Saved 2 files to <folder>" with an "Open folder" button. Name the destination in the button tooltip.
3. **Export this image / Export all images are ambiguous and easy to mis-click.** They sit next to each other with near-identical labels. "Export all images" also exports uncropped images as full "Original" copies, which may not be wanted. Fix: say "Export 2 versions" and "Export whole folder (7 images)", and make the primary button follow the current job.
4. **Crop-ratio buttons and the version panel disagree.** In shot 3 both "16:9" (white) and "9:16" (lime) look active. One is the old version's remembered state. Fix: highlight only the active version's ratio and drop the other highlight.
5. **Low-contrast helper text.** `--smoke` #85857d on #161616 is about 4.6:1, which is borderline at 11-12px. Hint text at `text-smoke/70` ("or press Ctrl+O") falls below 3:1. Disabled "Export all images" (shot 1) is barely legible. Fix: raise smoke to about #a8a8a0, and never use opacity below 100% on text.

## Medium

6. **Overlay controls crowd the image (shots 2, 4, 5).** The size box, the Undo/Redo/Reset group and the zoom group have no gap and sit right against the stage edge. "Fit" sits flush against the Versions panel border at 1261px. At 800x900 the crop's top handles are clipped under the toolbar and the bottom handles sit under the overlay row. Fix: reserve a 40px footer bar for these controls instead of floating them over the photo.
7. **"100%" while the image is visibly shrunk to fit** (shot 2, image fills about 55% of the stage). Users will read this as a bug. Fix: show "Fit" as the label when fitted and a real percentage only after zooming.
8. **Stacked layout at 800x900 (shot 5).** The filmstrip is cut off mid-thumbnail with a scrollbar. Labels truncate ("screenc...ite-hom"). The versions list and edit fields are cramped, and the "Open folder" ghost button is tiny at the top right. Fix: make the filmstrip taller than 112px or add a visible scroll cue. Make "Open folder" a real button.
9. **File names are middle-ellipsised into noise.** Every name in the sample set reads "screenc...ite-xxx". The tooltip is the only fix. Fix: drop the thumbnail text to one line with a start-ellipsis on the unique part, or show the full name of the selected image under the stage.
10. **"Longest side (px)" and "JPEG quality" are jargon.** Users want "Size: 1080 px wide" and "Quality: High". Fix: label it "Output size (longest side)" and offer Low/Medium/High (60/80/90) with an "Advanced" disclosure for numbers.
11. **Delete version is hidden until hover and has no keyboard affordance on touch or trackpad.** It then needs a second click ("Click to confirm"), which is a surprise. Fix: show a small trash icon always and use Undo instead of a confirm. A delete is cheap to reverse once Undo covers it.
12. **Golden spiral (shot 4) is drawn as a doubled outline and is visually heavy.** It crosses the subject and is hard to read. Fix: draw it as a single 1px line with a dark shadow. Default to Off, which it already is.
13. **Marquee scrolling text on names** (`Marquee`) is distracting and hard to read. Fix: truncate with ellipsis, show the full name on hover and in the Name field.
14. **Tiny click targets.** Guide select is `h-6` (24px). Aspect chips are about 24px high. Zoom +/- are narrow. Fix: raise to at least 32px high everywhere, which meets WCAG 2.5.8 with margin.

## Low

15. **"Images 1 of 7" with a tooltip that holds the only mention of arrow keys.** Fix: show a "← →" hint in the footer.
16. **"Crop tools appear when an image is open." and "Versions 0" in the empty state** are noise next to the big call to action. Fix: hide both panels' headers until a folder is open, or collapse to a single start screen.
17. **Header status "All changes saved" is centred and far from anything it describes, and appears even when nothing has changed.** Fix: show it only briefly after a change.
18. **Font is monospace everywhere (DM Mono) plus Anton for headings.** Stylish, but slower to scan in thumbnails and fields. Keep for chrome, but use a proportional font for file names and helper text.
19. **Empty versions text** ("No versions yet. Add one below...") is unreachable because a version is always created. Remove it.
20. **"Flip" chip** appears only for the spiral and its meaning ("turn the spiral to face another corner") lives in a tooltip. Rename "Flip spiral".

## Keyboard / accessibility (from code)

- Focus ring is `outline: 1px solid lime` with 1px offset. On the lime-on-dark theme that is visible but thin, and lost on the lime active chips. Fix: 2px outline.
- Several windows share `keydown` listeners on `window` (Toolbar, GuidePicker). Letter keys like G may fire while typing in the Name field. Fix: ignore the shortcut when `e.target` is an input or select.
- The Crop size readout has `aria-label` but it is a `<p>`, which assistive tech ignores. Use `role="status"` or plain text.
- Thumbnail buttons have `aria-current` but the cropped/versions badges are not announced as part of the name; images have `alt=""`. Acceptable, but add the version count to the button's accessible name.
- Tab order follows DOM order: images, then canvas, then versions (the `order-*` classes reorder visually only). In portrait the tab order and visual order disagree. Fix: reorder the DOM, not CSS.
- Inputs commit on blur/Enter only. Typing then clicking Export loses nothing, but an invalid value shows an error only after blur. Fix: validate on change.
- The crop handles on the canvas (Konva) have no keyboard equivalent. Fix: arrow keys nudge the crop, with Shift for larger steps.

## Missing for the core jobs

- A "Square / Instagram / YouTube" quick row in the toolbar. Users should not hunt in a drop-down for the second size.
- Crop dragging/move affordance text ("Drag to move the crop") on first use.
- Open last folder automatically (the owner's own ask). Recent folders exist on the start screen, but a returning user should land in the last folder.
- Export destination "beside the original" option, and a "same name + suffix" naming preview.
- Per-image status in Export All: which images have no crop yet.
- Drag-and-drop of a folder is promised ("Choose or drop a folder") but there is no visible drop highlight.
- Progress bar for Export All on large folders. "Exporting..." in the header is not enough.

## Already good, leave alone

- Start screen: one headline, one button, one sentence promising originals are never touched ("Crops are saved beside each image").
- Thumbnails show the whole picture with letterboxing, so the shape reads correctly.
- Auto-save with a visible "All changes saved".
- Undo / Redo / Reset crop grouped and disabled when unavailable.
- Aspect chips are one row, one click.
- Stacked layout does exist and works at 800x900. The three-column layout at 1261 and 1920 is clean.
- Lime accent is used only as a thin line or text, never a fill, so it does not tint the photo.
- Version cards show "Ratio, size" at a glance.
- Keyboard shortcuts for open, export, undo and arrows, with tooltips naming them.
