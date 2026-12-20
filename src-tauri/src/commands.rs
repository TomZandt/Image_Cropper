use tauri::command;
use crate::image_jobs::run_blocking;
use std::path::PathBuf;

pub use crate::sidecar::{CropVersion, ImageCropData, LoadedCropData, OutputFormat};
use serde::Serialize;

use std::fs;
use rayon::prelude::*; // Import for parallel iterators

#[command]
pub async fn save_crop_data(path: PathBuf, data: ImageCropData) -> Result<(), String> {
    run_blocking(move || crate::sidecar::save(&path, &data)).await
}

#[command]
pub async fn load_crop_data(path: PathBuf) -> Result<LoadedCropData, String> {
    run_blocking(move || Ok(crate::sidecar::load(&path))).await
}

use super::image_processing; // Import the image_processing module

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionResult {
    pub version_id: String,
    pub version_name: String,
    /// Sanitised, unique folder name actually used under the destination.
    pub folder: String,
    pub ok: bool,
    pub error: Option<String>,
}

const RESERVED: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Turn a user-typed version name into a folder name that is safe on
/// Linux, macOS and Windows.
fn sanitize_name(name: &str) -> String {
    let replaced: String = name
        .chars()
        .map(|c| if c.is_control() || "<>:\"/\\|?*".contains(c) { '_' } else { c })
        .collect();
    let trimmed = replaced.trim_matches(|c| c == ' ' || c == '.');
    if trimmed.is_empty() {
        return "version".to_string();
    }
    let stem = trimmed.split('.').next().unwrap_or("").trim_end();
    if RESERVED.iter().any(|r| r.eq_ignore_ascii_case(stem)) {
        return format!("_{trimmed}");
    }
    trimmed.to_string()
}

/// Sanitise every name and make them unique case-insensitively
/// (macOS and Windows file systems treat "Hero" and "hero" as one folder).
fn safe_unique_names<'a>(names: impl Iterator<Item = &'a str>) -> Vec<String> {
    let mut used = std::collections::HashSet::new();
    names
        .map(|n| {
            let base = sanitize_name(n);
            let mut candidate = base.clone();
            let mut i = 2;
            while !used.insert(candidate.to_lowercase()) {
                candidate = format!("{base} ({i})");
                i += 1;
            }
            candidate
        })
        .collect()
}

#[command]
pub async fn export_versions(
    image_path: PathBuf,
    versions: Vec<CropVersion>,
    output_dir: PathBuf,
) -> Result<Vec<VersionResult>, String> {
    run_blocking(move || export_versions_sync(image_path, versions, output_dir)).await
}

fn export_versions_sync(
    image_path: PathBuf,
    versions: Vec<CropVersion>,
    output_dir: PathBuf,
) -> Result<Vec<VersionResult>, String> {
    fs::create_dir_all(&output_dir)
        .map_err(|e| format!("Failed to create output directory {:?}: {}", output_dir, e))?;

    let file_name = image_path
        .file_name()
        .ok_or_else(|| "Invalid image path".to_string())?
        .to_owned();
    let folders = safe_unique_names(versions.iter().map(|v| v.name.as_str()));

    Ok(versions
        .par_iter()
        .zip(folders.into_par_iter())
        .map(|(version, folder)| {
            let outcome = export_one(&image_path, &output_dir.join(&folder), &file_name, version);
            VersionResult {
                version_id: version.id.clone(),
                version_name: version.name.clone(),
                folder,
                ok: outcome.is_ok(),
                error: outcome.err(),
            }
        })
        .collect())
}

/// One image and the crop versions to export from it.
#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageExport {
    pub path: PathBuf,
    pub versions: Vec<CropVersion>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageResult {
    pub path: String,
    pub results: Vec<VersionResult>,
}

/// Export every version of every image. Failures are collected per version,
/// never short-circuiting the rest.
#[command]
pub async fn export_all(images: Vec<ImageExport>, output_dir: PathBuf) -> Result<Vec<ImageResult>, String> {
    run_blocking(move || export_all_sync(images, output_dir)).await
}

fn export_all_sync(images: Vec<ImageExport>, output_dir: PathBuf) -> Result<Vec<ImageResult>, String> {
    fs::create_dir_all(&output_dir)
        .map_err(|e| format!("Failed to create output directory {:?}: {}", output_dir, e))?;
    Ok(images
        .into_iter()
        .map(|img| {
            let shown = img.path.to_string_lossy().into_owned();
            let results = match export_versions_sync(img.path, img.versions.clone(), output_dir.clone()) {
                Ok(r) => r,
                Err(e) => img
                    .versions
                    .iter()
                    .map(|v| VersionResult {
                        version_id: v.id.clone(),
                        version_name: v.name.clone(),
                        folder: String::new(),
                        ok: false,
                        error: Some(e.clone()),
                    })
                    .collect(),
            };
            ImageResult { path: shown, results }
        })
        .collect())
}

/// File name for the exported image: the source name, with the extension
/// switched when the settings ask for a different format.
fn output_name_and_format(
    file_name: &std::ffi::OsStr,
    wanted: Option<OutputFormat>,
) -> Result<(std::ffi::OsString, image::ImageFormat), String> {
    let path = std::path::Path::new(file_name);
    let source = image::ImageFormat::from_path(path)
        .map_err(|_| "Unsupported source image type".to_string())?;
    let (format, ext) = match wanted {
        None => return Ok((file_name.to_owned(), source)),
        Some(OutputFormat::Jpeg) => (image::ImageFormat::Jpeg, "jpg"),
        Some(OutputFormat::Png) => (image::ImageFormat::Png, "png"),
    };
    if format == source {
        return Ok((file_name.to_owned(), format));
    }
    let stem = path.file_stem().unwrap_or(file_name);
    let mut name = stem.to_owned();
    name.push(".");
    name.push(ext);
    Ok((name, format))
}

fn export_one(
    image_path: &std::path::Path,
    dir: &std::path::Path,
    file_name: &std::ffi::OsStr,
    version: &CropVersion,
) -> Result<(), String> {
    if version.crop.width == 0 || version.crop.height == 0 {
        return Err("Crop is empty".to_string());
    }
    let (out_name, format) = output_name_and_format(file_name, version.export.format)?;
    fs::create_dir_all(dir).map_err(|e| format!("Failed to create folder: {e}"))?;
    image_processing::process_and_save_image(
        &image_path.to_path_buf(),
        &dir.join(out_name),
        version.crop.x,
        version.crop.y,
        version.crop.width,
        version.crop.height,
        version.export.long_edge,
        version.export.jpeg_quality,
        format,
    )
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod export_tests {
    use super::*;
    use crate::sidecar::{Crop, ExportSettings};

    fn version(name: &str, width: u32) -> CropVersion {
        CropVersion {
            id: name.to_string(),
            name: name.to_string(),
            aspect: "Freeform".into(),
            crop: Crop { x: 0, y: 0, width, height: 10 },
            export: ExportSettings { long_edge: 20, jpeg_quality: 90, format: None },
        }
    }

    fn source(dir: &std::path::Path) -> PathBuf {
        let p = dir.join("photo.png");
        image::RgbImage::from_pixel(40, 40, image::Rgb([1, 2, 3])).save(&p).unwrap();
        p
    }

    fn export(names: &[&str]) -> (tempfile::TempDir, PathBuf, Vec<VersionResult>) {
        let dir = tempfile::tempdir().unwrap();
        let src = source(dir.path());
        let out = dir.path().join("out");
        let versions = names.iter().map(|n| version(n, 10)).collect();
        let res = export_versions_sync(src, versions, out.clone()).unwrap();
        (dir, out, res)
    }

    #[test]
    fn writes_each_version_to_its_own_folder_with_the_image_name() {
        let (_d, out, res) = export(&["Square", "Wide"]);
        assert!(out.join("Square").join("photo.png").is_file());
        assert!(out.join("Wide").join("photo.png").is_file());
        assert!(res.iter().all(|r| r.ok && r.error.is_none()));
    }

    #[test]
    fn neutralises_illegal_names_and_traversal() {
        let (_d, out, res) = export(&["a:b*c?", "../evil", "CON", "trail. ", ""]);
        assert!(res.iter().all(|r| r.ok), "{res:?}");
        // nothing escaped the output folder
        assert!(!out.parent().unwrap().join("evil").exists());
        let mut dirs: Vec<String> = fs::read_dir(&out).unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
        dirs.sort();
        assert_eq!(dirs.len(), 5);
        for d in &dirs {
            assert!(!d.contains(['<', '>', ':', '"', '/', '\\', '|', '?', '*']), "{d}");
            assert!(!d.ends_with('.') && !d.ends_with(' ') && !d.is_empty(), "{d:?}");
            assert!(!d.eq_ignore_ascii_case("con"), "{d}");
        }
    }

    #[test]
    fn duplicate_and_case_only_different_names_both_export() {
        let (_d, out, res) = export(&["Hero", "Hero", "hero"]);
        assert!(res.iter().all(|r| r.ok));
        assert_eq!(fs::read_dir(&out).unwrap().count(), 3);
        let lower: std::collections::HashSet<String> =
            res.iter().map(|r| r.folder.to_lowercase()).collect();
        assert_eq!(lower.len(), 3);
    }

    #[test]
    fn one_failing_version_does_not_stop_the_others() {
        let dir = tempfile::tempdir().unwrap();
        let src = source(dir.path());
        let out = dir.path().join("out");
        let versions = vec![version("Good", 10), version("Bad", 0), version("Also good", 10)];
        let res = export_versions_sync(src, versions, out.clone()).unwrap();
        assert_eq!(res.len(), 3);
        assert!(res[0].ok && !res[1].ok && res[2].ok);
        assert!(res[1].error.is_some());
        assert!(out.join("Also good").join("photo.png").is_file());
    }

    fn quadrant_png(dir: &std::path::Path, name: &str, alpha: bool) -> PathBuf {
        // 40x40: red top-left, green top-right, blue bottom-left, white bottom-right
        let p = dir.join(name);
        let mut img = image::RgbaImage::new(40, 40);
        for (x, y, px) in img.enumerate_pixels_mut() {
            let a = if alpha && x == 0 { 0 } else { 255 };
            *px = match (x < 20, y < 20) {
                (true, true) => image::Rgba([255, 0, 0, a]),
                (false, true) => image::Rgba([0, 255, 0, a]),
                (true, false) => image::Rgba([0, 0, 255, a]),
                (false, false) => image::Rgba([255, 255, 255, a]),
            };
        }
        img.save(&p).unwrap();
        p
    }

    fn crop_version(name: &str, x: u32, y: u32, format: Option<OutputFormat>) -> CropVersion {
        CropVersion {
            id: name.into(),
            name: name.into(),
            aspect: "Freeform".into(),
            crop: Crop { x, y, width: 10, height: 10 },
            export: ExportSettings { long_edge: 0, jpeg_quality: 95, format },
        }
    }

    #[test]
    fn exported_file_matches_the_framed_crop() {
        let dir = tempfile::tempdir().unwrap();
        let src = quadrant_png(dir.path(), "q.png", false);
        let out = dir.path().join("out");
        let versions = vec![crop_version("TR", 25, 2, None), crop_version("BL", 3, 30, None)];
        let res = export_versions_sync(src, versions, out.clone()).unwrap();
        assert!(res.iter().all(|r| r.ok), "{res:?}");
        let tr = image::open(out.join("TR").join("q.png")).unwrap().to_rgba8();
        assert_eq!((tr.width(), tr.height()), (10, 10));
        assert!(tr.pixels().all(|p| p.0 == [0, 255, 0, 255]));
        let bl = image::open(out.join("BL").join("q.png")).unwrap().to_rgba8();
        assert!(bl.pixels().all(|p| p.0 == [0, 0, 255, 255]));
    }

    #[test]
    fn png_with_alpha_exports_as_jpeg_when_settings_say_so() {
        let dir = tempfile::tempdir().unwrap();
        let src = quadrant_png(dir.path(), "a.png", true);
        let out = dir.path().join("out");
        let res = export_versions_sync(
            src,
            vec![crop_version("J", 25, 2, Some(OutputFormat::Jpeg))],
            out.clone(),
        )
        .unwrap();
        assert!(res[0].ok, "{res:?}");
        let f = out.join("J").join("a.jpg");
        assert!(f.is_file());
        assert_eq!(image::guess_format(&fs::read(&f).unwrap()).unwrap(), image::ImageFormat::Jpeg);
    }

    #[test]
    fn jpeg_source_can_export_as_png() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("p.jpg");
        image::RgbImage::from_pixel(40, 40, image::Rgb([9, 9, 9])).save(&src).unwrap();
        let out = dir.path().join("out");
        let res = export_versions_sync(
            src,
            vec![crop_version("P", 0, 0, Some(OutputFormat::Png))],
            out.clone(),
        )
        .unwrap();
        assert!(res[0].ok, "{res:?}");
        assert!(out.join("P").join("p.png").is_file());
    }

    #[test]
    fn export_all_covers_every_image_and_collects_errors() {
        let dir = tempfile::tempdir().unwrap();
        let a = quadrant_png(dir.path(), "a.png", false);
        let b = quadrant_png(dir.path(), "b.png", false);
        let missing = dir.path().join("missing.png");
        let out = dir.path().join("out");
        let jobs = vec![
            ImageExport { path: a, versions: vec![crop_version("V1", 0, 0, None), crop_version("V2", 25, 25, None)] },
            ImageExport { path: missing, versions: vec![crop_version("V1", 0, 0, None)] },
            ImageExport { path: b, versions: vec![crop_version("V1", 0, 0, None)] },
        ];
        let res = export_all_sync(jobs, out.clone()).unwrap();
        assert_eq!(res.len(), 3);
        assert!(res[0].results.iter().all(|r| r.ok));
        assert!(res[1].results.iter().all(|r| !r.ok));
        assert!(res[2].results.iter().all(|r| r.ok));
        assert!(out.join("V1").join("a.png").is_file());
        assert!(out.join("V2").join("a.png").is_file());
        assert!(out.join("V1").join("b.png").is_file());
    }
}
