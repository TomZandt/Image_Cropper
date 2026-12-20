# 0001. Crops are stored in source pixels

Status: accepted

## Decision
The store and the sidecar files hold each crop as a rectangle in the original picture's pixels. Zoom, pan and window size are view space, and only the pure Crop module (`src/lib/crop.ts`) converts between the two.

## Why
A crop saved in view space would change meaning when the window resizes or the picture is zoomed. Source pixels are the same on every machine and are exactly what the exporter needs.

## Consequences
Tests for the view-to-source maths live in one place. A 0x0 crop means "not cropped yet" and exports the whole picture; a half-zero crop is an error.
