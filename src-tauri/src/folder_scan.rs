//! Folder scan: a stable, filtered, sorted image listing that is identical on
//! Linux, macOS and Windows. Per-entry problems are reported, never fatal.

use crate::sidecar::{self, LoadedCropData};
use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScannedImage {
    /// Opaque to the front end; non-UTF-8 paths are encoded (see `path_codec`).
    #[serde(with = "crate::path_codec::serde_path")]
    pub path: PathBuf,
    /// Lossy display name.
    pub name: String,
    /// The sidecar's crop data and any warning; flattened so the wire shape is
    /// `{ path, name, data, warning }`.
    #[serde(flatten)]
    pub loaded: LoadedCropData,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct SkippedEntry {
    /// Lossy display name of the entry.
    pub name: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Default, PartialEq)]
pub struct ScanResult {
    pub images: Vec<ScannedImage>,
    pub skipped: Vec<SkippedEntry>,
}

const SUPPORTED: [&str; 3] = ["jpg", "jpeg", "png"];

/// Scan one folder (not recursive). Entries that are not images or are
/// directories are ignored; image-like entries that cannot be used are
/// reported in `skipped` with a reason.
pub fn scan_folder(folder: &Path) -> Result<ScanResult, String> {
    let mut result = ScanResult::default();
    let entries = std::fs::read_dir(folder)
        .map_err(|e| format!("Cannot read folder {}: {}", folder.display(), e))?;

    for entry in entries {
        let entry = match entry {
            Ok(e) => e,
            Err(e) => {
                result.skipped.push(SkippedEntry {
                    name: "(unknown entry)".into(),
                    reason: format!("could not be read: {}", e),
                });
                continue;
            }
        };
        let path = entry.path();
        let os_name = entry.file_name();
        let lossy = os_name.to_string_lossy().into_owned();

        let has_image_ext = path
            .extension()
            .map(|e| SUPPORTED.contains(&e.to_string_lossy().to_lowercase().as_str()))
            .unwrap_or(false);
        if !has_image_ext || !path.is_file() {
            continue;
        }
        if lossy.starts_with("._") {
            result.skipped.push(SkippedEntry {
                name: lossy,
                reason: "macOS companion file (._)".into(),
            });
        } else if lossy.starts_with('.') {
            result.skipped.push(SkippedEntry {
                name: lossy,
                reason: "hidden file".into(),
            });
        } else {
            let loaded = sidecar::load(&path);
            result.images.push(ScannedImage {
                path,
                name: lossy,
                loaded,
            });
        }
    }

    result
        .images
        .sort_by(|a, b| natural_cmp(&a.name, &b.name).then_with(|| a.path.cmp(&b.path)));
    result.skipped.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(result)
}

/// Natural, case-insensitive comparison: digit runs compare by value.
fn natural_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    use std::cmp::Ordering;
    let (a, b) = (a.to_lowercase(), b.to_lowercase());
    let (mut ai, mut bi) = (a.chars().peekable(), b.chars().peekable());
    loop {
        match (ai.peek().copied(), bi.peek().copied()) {
            (None, None) => return Ordering::Equal,
            (None, _) => return Ordering::Less,
            (_, None) => return Ordering::Greater,
            (Some(x), Some(y)) if x.is_ascii_digit() && y.is_ascii_digit() => {
                let take = |it: &mut std::iter::Peekable<std::str::Chars>| {
                    let mut s = String::new();
                    while let Some(c) = it.peek().copied().filter(|c| c.is_ascii_digit()) {
                        s.push(c);
                        it.next();
                    }
                    s
                };
                let (da, db) = (take(&mut ai), take(&mut bi));
                let (ta, tb) = (da.trim_start_matches('0'), db.trim_start_matches('0'));
                let ord = ta.len().cmp(&tb.len()).then_with(|| ta.cmp(tb));
                if ord != Ordering::Equal {
                    return ord;
                }
            }
            (Some(x), Some(y)) => {
                if x != y {
                    return x.cmp(&y);
                }
                ai.next();
                bi.next();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn touch(dir: &Path, name: &str) {
        fs::write(dir.join(name), b"x").unwrap();
    }

    fn names(r: &ScanResult) -> Vec<&str> {
        r.images.iter().map(|i| i.name.as_str()).collect()
    }

    #[test]
    fn sorts_naturally_and_case_insensitively() {
        let d = tempfile::tempdir().unwrap();
        for n in [
            "IMG_10.jpg",
            "IMG_2.jpg",
            "img_1.JPG",
            "Beach.png",
            "IMG_02.jpg",
        ] {
            touch(d.path(), n);
        }
        let r = scan_folder(d.path()).unwrap();
        assert_eq!(
            names(&r),
            [
                "Beach.png",
                "img_1.JPG",
                "IMG_02.jpg",
                "IMG_2.jpg",
                "IMG_10.jpg"
            ]
        );
    }

    #[test]
    fn case_only_differences_have_a_stable_order() {
        let d = tempfile::tempdir().unwrap();
        // Distinct files only on case-sensitive file systems; harmless elsewhere.
        touch(d.path(), "a.jpg");
        touch(d.path(), "A.jpg");
        let first = scan_folder(d.path()).unwrap();
        let second = scan_folder(d.path()).unwrap();
        assert_eq!(first, second);
    }

    #[test]
    fn recognises_extensions_in_any_case_and_ignores_others() {
        let d = tempfile::tempdir().unwrap();
        for n in [
            "a.jpg",
            "b.JPEG",
            "c.Png",
            "d.gif",
            "e.txt",
            "noext",
            "f.crop.json",
        ] {
            touch(d.path(), n);
        }
        let r = scan_folder(d.path()).unwrap();
        assert_eq!(names(&r), ["a.jpg", "b.JPEG", "c.Png"]);
    }

    #[test]
    fn skips_hidden_and_apple_double_files_and_reports_why() {
        let d = tempfile::tempdir().unwrap();
        touch(d.path(), "ok.jpg");
        touch(d.path(), "._ok.jpg");
        touch(d.path(), ".hidden.png");
        let r = scan_folder(d.path()).unwrap();
        assert_eq!(names(&r), ["ok.jpg"]);
        let mut skipped: Vec<_> = r.skipped.iter().map(|s| s.name.as_str()).collect();
        skipped.sort();
        assert_eq!(skipped, ["._ok.jpg", ".hidden.png"]);
        assert!(r.skipped.iter().all(|s| !s.reason.is_empty()));
    }

    #[test]
    fn directories_named_like_images_are_skipped() {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir(d.path().join("folder.jpg")).unwrap();
        touch(d.path(), "real.jpg");
        let r = scan_folder(d.path()).unwrap();
        assert_eq!(names(&r), ["real.jpg"]);
    }

    #[test]
    fn handles_spaces_accents_and_emoji() {
        let d = tempfile::tempdir().unwrap();
        for n in ["my photo.jpg", "café.png", "🙂.jpeg"] {
            touch(d.path(), n);
        }
        let r = scan_folder(d.path()).unwrap();
        assert_eq!(r.images.len(), 3);
        assert!(r.images.iter().all(|i| i.path.is_file()));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn non_utf8_name_is_listed_with_a_lossy_name_and_stays_usable() {
        use std::ffi::OsStr;
        use std::os::unix::ffi::OsStrExt;
        let d = tempfile::tempdir().unwrap();
        touch(d.path(), "good.jpg");
        fs::write(d.path().join(OsStr::from_bytes(b"bad\xff.jpg")), b"x").unwrap();
        let r = scan_folder(d.path()).unwrap();
        assert_eq!(r.images.len(), 2);
        assert!(r.skipped.is_empty());
        let bad = r.images.iter().find(|i| i.name.starts_with("bad")).unwrap();
        assert_eq!(bad.name, "bad\u{fffd}.jpg");
        // the front end only sees a string; decoding it gives back the exact path
        let wire = crate::path_codec::encode(&bad.path);
        assert_eq!(
            crate::path_codec::decode(&wire).unwrap(),
            d.path().join(OsStr::from_bytes(b"bad\xff.jpg"))
        );
        assert!(crate::path_codec::decode(&wire).unwrap().is_file());
        // and the sidecar can be written and read through it
        sidecar::save(&bad.path, &sidecar::ImageCropData::default()).unwrap();
    }

    #[test]
    fn scan_returns_each_images_saved_crop_data() {
        let d = tempfile::tempdir().unwrap();
        touch(d.path(), "a.jpg");
        touch(d.path(), "b.jpg");
        let data = sidecar::ImageCropData {
            versions: vec![sidecar::CropVersion {
                id: "v1".into(),
                name: "Hero".into(),
                aspect: sidecar::Aspect::Ratio {
                    width: 16,
                    height: 9,
                },
                crop: sidecar::Crop {
                    x: 1,
                    y: 2,
                    width: 3,
                    height: 4,
                },
                export: sidecar::ExportSettings {
                    long_edge: 800,
                    jpeg_quality: 80,
                    format: None,
                },
            }],
            active_version_id: Some("v1".into()),
        };
        sidecar::save(&d.path().join("a.jpg"), &data).unwrap();
        fs::write(d.path().join("b.jpg.crop.json"), "not json").unwrap();
        let r = scan_folder(d.path()).unwrap();
        assert_eq!(r.images[0].loaded.data, data);
        assert!(r.images[0].loaded.warning.is_none());
        assert!(r.images[1].loaded.data.versions.is_empty());
        assert!(r.images[1].loaded.warning.is_some());
        // sidecars are not listed as images
        assert_eq!(r.images.len(), 2);
    }

    #[test]
    fn empty_and_missing_folders() {
        let d = tempfile::tempdir().unwrap();
        let r = scan_folder(d.path()).unwrap();
        assert!(r.images.is_empty() && r.skipped.is_empty());
        assert!(scan_folder(&d.path().join("nope")).is_err());
    }
}
