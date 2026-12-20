# Glossary

**Image** — a JPEG or PNG file in the opened folder. Never modified.

**Crop version** — one named crop of an image (aspect ratio, crop rectangle, export settings). An image has one or more. Not "preset", not "variant".

**Crop** — a rectangle in **source pixels** (the original file's pixel grid). Anything drawn on screen is in **view space** and must be converted before it is stored or exported.

**Sidecar** — the `<full image filename>.crop.json` file next to an image holding its crop versions.

**Export** — writing each crop version out as a cropped, resized file in a chosen destination folder.

**Long edge** — the target size, in pixels, of the longer side of an exported file.
