# 0007. "Hairline" visual design

Status: accepted

## Decision
Black and graphite surfaces, paper-coloured text, lime `#d2ff00` only as a thin line or text (never a fill, never over the picture). Anton for display, DM Mono for the interface. `color-scheme: dark` is set and native selects are replaced with custom ones so OS themes (WebKitGTK, GTK, Qt) cannot restyle controls.

## Why
The picture is the subject, so the chrome stays quiet and consistent on every OS. The real Linux window was seen to pick up OS styling on unstyled controls.

## Layout
Wide windows use three columns (images, stage, versions). Tall windows (`portrait` variant, aspect ratio under 11/10) stack them, which suits tiling window managers.
