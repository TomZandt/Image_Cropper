# 0005. Convert to sRGB after cropping and resizing

Status: accepted

## Decision
Pictures with an embedded colour profile are converted to sRGB (`src-tauri/src/color.rs`, using moxcms) for thumbnails and exports. Conversion runs after crop and resize so it works on the small image. Only known sRGB profile names count as already sRGB.

## Why
Exports go to the web and social media, which assume sRGB. Converting full-size pixels first is needlessly slow.

## Known limits
16-bit images are reduced to 8-bit. Colour editing is out of scope.
