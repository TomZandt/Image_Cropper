use tauri::command;
use crate::image_jobs::run_blocking;
use std::path::PathBuf;
use serde::{Serialize, Deserialize};
use anyhow::Result;

// Placeholder for ImageCropData structure, will be defined in types.ts and mirrored here
#[derive(Debug, Serialize, Deserialize)]
pub struct Crop {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExportSettings {
    pub long_edge: u32,
    pub jpeg_quality: u8,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CropVersion {
    pub id: String,
    pub name: String,
    pub aspect: String,
    pub crop: Crop,
    pub export: ExportSettings,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageCropData {
    pub versions: Vec<CropVersion>,
    pub active_version_id: String,
}


use std::fs;
use rayon::prelude::*; // Import for parallel iterators

#[command]
pub async fn save_crop_data(path: PathBuf, data: ImageCropData) -> Result<(), String> {
    run_blocking(move || save_crop_data_sync(path, data)).await
}

fn save_crop_data_sync(path: PathBuf, data: ImageCropData) -> Result<(), String> {
    let json_path = path.with_extension("crop.json");
    let json_data = serde_json::to_string_pretty(&data)
        .map_err(|e| format!("Failed to serialize crop data: {}", e))?;

    fs::write(&json_path, json_data)
        .map_err(|e| format!("Failed to write crop data to file {:?}: {}", json_path, e))?;

    Ok(())
}

use super::image_processing; // Import the image_processing module

#[derive(Debug, Serialize)]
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

fn export_one(
    image_path: &std::path::Path,
    dir: &std::path::Path,
    file_name: &std::ffi::OsStr,
    version: &CropVersion,
) -> Result<(), String> {
    if version.crop.width == 0 || version.crop.height == 0 {
        return Err("Crop is empty".to_string());
    }
    fs::create_dir_all(dir).map_err(|e| format!("Failed to create folder: {e}"))?;
    image_processing::process_and_save_image(
        &image_path.to_path_buf(),
        &dir.join(file_name),
        version.crop.x,
        version.crop.y,
        version.crop.width,
        version.crop.height,
        version.export.long_edge,
        version.export.jpeg_quality,
    )
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod export_tests {
    use super::*;

    fn version(name: &str, width: u32) -> CropVersion {
        CropVersion {
            id: name.to_string(),
            name: name.to_string(),
            aspect: "Freeform".into(),
            crop: Crop { x: 0, y: 0, width, height: 10 },
            export: ExportSettings { long_edge: 20, jpeg_quality: 90 },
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
}
