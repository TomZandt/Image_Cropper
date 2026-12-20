# 0004. Export layouts, file names and the export plan

Status: accepted

## Decision
Two layouts: `folders` (`<dest>/<Version>/<original name>`) and `together` (`<dest>/<stem> - <Version>.<ext>`). Exporting one image defaults to together; exporting all defaults to folders. Names are planned once (`plan_image`) and used for both the preview in the export panel and the real export, so the preview cannot disagree with what is written. The panel flags files that would replace existing ones.

Version names are sanitised for every OS. A ratio such as `1:1` becomes `1x1`; other colons become `_`.

## Why
Users with many versions of many images need to know where files go before they export. Colons are illegal in Windows file names, and `1_1` read badly.
