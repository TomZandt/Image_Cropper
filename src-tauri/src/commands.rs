use crate::image_jobs::run_blocking;
use std::path::PathBuf;
use tauri::{command, Emitter};

pub use crate::sidecar::{CropVersion, ImageCropData, LoadedCropData, OutputFormat};
use serde::Serialize;

use rayon::prelude::*;
use std::collections::HashSet;
use std::fs;

#[command]
pub async fn save_crop_data(path: String, data: ImageCropData) -> Result<(), String> {
    let path = crate::path_codec::decode(&path)?;
    run_blocking(move || crate::sidecar::save(&path, &data)).await
}

#[command]
pub async fn load_crop_data(path: String) -> Result<LoadedCropData, String> {
    let path = crate::path_codec::decode(&path)?;
    run_blocking(move || Ok(crate::sidecar::load(&path))).await
}

use super::image_processing;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionResult {
    pub version_id: String,
    pub version_name: String,
    /// Sanitised, unique folder name actually used under the destination.
    pub folder: String,
    /// Full path of the file written (empty when nothing was written).
    pub path: String,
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
    // A ratio such as "16:9" reads best as "16x9" in a file name; other colons become "_".
    let chars: Vec<char> = name.chars().collect();
    let replaced: String = chars
        .iter()
        .enumerate()
        .map(|(i, &c)| {
            let ratio_colon = c == ':'
                && i > 0
                && chars[i - 1].is_ascii_digit()
                && chars.get(i + 1).is_some_and(|n| n.is_ascii_digit());
            if ratio_colon {
                'x'
            } else if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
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
    image_path: String,
    versions: Vec<CropVersion>,
    output_dir: PathBuf,
    layout: Option<ExportLayout>,
) -> Result<Vec<VersionResult>, String> {
    let image = ImageExport {
        path: crate::path_codec::decode(&image_path)?,
        versions,
    };
    run_blocking(move || export_versions_sync(image, output_dir, layout.unwrap_or_default())).await
}

fn export_versions_sync(
    image: ImageExport,
    output_dir: PathBuf,
    layout: ExportLayout,
) -> Result<Vec<VersionResult>, String> {
    export_versions_tracked(image, &output_dir, layout, &mut HashSet::new())
}

fn create_output_dir(output_dir: &std::path::Path) -> Result<(), String> {
    fs::create_dir_all(output_dir)
        .map_err(|e| format!("Failed to create output directory {:?}: {}", output_dir, e))
}

impl VersionResult {
    fn new(
        version: &CropVersion,
        folder: String,
        path: String,
        outcome: Result<(), String>,
    ) -> Self {
        VersionResult {
            version_id: version.id.clone(),
            version_name: version.name.clone(),
            folder,
            path,
            ok: outcome.is_ok(),
            error: outcome.err(),
        }
    }

    /// A result for a version that never got as far as writing a file.
    fn failed(version: &CropVersion, error: &str) -> Self {
        Self::new(
            version,
            String::new(),
            String::new(),
            Err(error.to_string()),
        )
    }
}

/// How exported files are arranged under the destination folder.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExportLayout {
    /// A folder per version, holding files that keep the original names: `Square/IMG_1.jpg`.
    #[default]
    Folders,
    /// One folder, with the version in the file name: `IMG_1 - Square.jpg`.
    Together,
}

/// One file an export will write, worked out before anything is written.
struct Planned<'a> {
    version: &'a CropVersion,
    /// Folder under the destination; empty when the layout is `Together`.
    folder: String,
    name: Result<(String, image::ImageFormat), String>,
}

/// Decide every output name for one image, sequentially, so parallel writes cannot collide.
fn plan_image<'a>(
    file_name: &std::ffi::OsStr,
    versions: &'a [CropVersion],
    layout: ExportLayout,
    used: &mut HashSet<(String, String)>,
) -> Vec<Planned<'a>> {
    let labels = safe_unique_names(versions.iter().map(|v| v.name.as_str()));
    versions
        .iter()
        .zip(labels)
        .map(|(version, label)| {
            let folder = match layout {
                ExportLayout::Folders => label.clone(),
                ExportLayout::Together => String::new(),
            };
            let name =
                output_name_and_format(file_name, version.export.format).map(|(name, format)| {
                    let name = name.to_string_lossy().into_owned();
                    let name = match layout {
                        ExportLayout::Folders => name,
                        ExportLayout::Together => {
                            let path = std::path::Path::new(&name);
                            let stem = path
                                .file_stem()
                                .map(|s| s.to_string_lossy().into_owned())
                                .unwrap_or_default();
                            let ext = path
                                .extension()
                                .map(|e| format!(".{}", e.to_string_lossy()))
                                .unwrap_or_default();
                            format!("{stem} - {label}{ext}")
                        }
                    };
                    (unique_file_name(&name, &folder, used), format)
                });
            Planned {
                version,
                folder,
                name,
            }
        })
        .collect()
}

/// Export one image's versions. `used` holds the lower-cased
/// (folder, file name) pairs already written in this batch, so files from
/// different images that would land on the same path get a numeric suffix.
fn export_versions_tracked(
    image: ImageExport,
    output_dir: &std::path::Path,
    layout: ExportLayout,
    used: &mut HashSet<(String, String)>,
) -> Result<Vec<VersionResult>, String> {
    create_output_dir(output_dir)?;

    let ImageExport {
        path: image_path,
        versions,
    } = image;
    let file_name = image_path
        .file_name()
        .ok_or_else(|| "Invalid image path".to_string())?
        .to_owned();
    let planned = plan_image(&file_name, &versions, layout, used);

    Ok(planned
        .into_par_iter()
        .map(
            |Planned {
                 version,
                 folder,
                 name: named,
             }| match named {
                Ok((name, format)) => {
                    let dir = if folder.is_empty() {
                        output_dir.to_path_buf()
                    } else {
                        output_dir.join(&folder)
                    };
                    let target = dir.join(&name);
                    let outcome = write_version_file(&image_path, &dir, &target, version, format);
                    VersionResult::new(
                        version,
                        folder,
                        target.to_string_lossy().into_owned(),
                        outcome,
                    )
                }
                Err(e) => VersionResult::new(version, folder, String::new(), Err(e)),
            },
        )
        .collect())
}

/// `name` made unique inside `folder` (case-insensitively): "a.jpg" -> "a (2).jpg".
fn unique_file_name(name: &str, folder: &str, used: &mut HashSet<(String, String)>) -> String {
    let path = std::path::Path::new(name);
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    let ext = path
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    let key = |n: &str| (folder.to_lowercase(), n.to_lowercase());
    let mut candidate = name.to_string();
    let mut i = 2;
    while !used.insert(key(&candidate)) {
        candidate = format!("{stem} ({i}){ext}");
        i += 1;
    }
    candidate
}

/// One image and the crop versions to export from it.
#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageExport {
    #[serde(with = "crate::path_codec::serde_path")]
    pub path: PathBuf,
    pub versions: Vec<CropVersion>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageResult {
    #[serde(with = "crate::path_codec::serde_path")]
    pub path: PathBuf,
    pub results: Vec<VersionResult>,
}

/// Export every version of every image. Failures are collected per version,
/// never short-circuiting the rest.
#[command]
pub async fn export_all(
    app: tauri::AppHandle,
    images: Vec<ImageExport>,
    output_dir: PathBuf,
    layout: Option<ExportLayout>,
) -> Result<Vec<ImageResult>, String> {
    export_all_reporting(images, output_dir, layout, move |done, total| {
        // Progress is only a display aid, so a failed emit is not worth failing the export.
        let _ = app.emit("export-progress", ExportProgress { done, total });
    })
    .await
}

/// `export_all` with the progress callback supplied by the caller (tests pass a no-op).
pub async fn export_all_reporting(
    images: Vec<ImageExport>,
    output_dir: PathBuf,
    layout: Option<ExportLayout>,
    on_progress: impl Fn(usize, usize) + Send + 'static,
) -> Result<Vec<ImageResult>, String> {
    run_blocking(move || {
        export_all_sync(images, output_dir, layout.unwrap_or_default(), on_progress)
    })
    .await
}

/// How far an export of many images has got, sent to the window after each image.
#[derive(Clone, Serialize)]
struct ExportProgress {
    done: usize,
    total: usize,
}

fn export_all_sync(
    images: Vec<ImageExport>,
    output_dir: PathBuf,
    layout: ExportLayout,
    on_progress: impl Fn(usize, usize),
) -> Result<Vec<ImageResult>, String> {
    create_output_dir(&output_dir)?;
    let mut used = HashSet::new();
    let total = images.len();
    on_progress(0, total);
    Ok(images
        .into_iter()
        .enumerate()
        .map(|(index, image)| {
            let path = image.path.clone();
            let versions = image.versions.clone();
            let results = export_versions_tracked(image, &output_dir, layout, &mut used)
                .unwrap_or_else(|e| {
                    versions
                        .iter()
                        .map(|v| VersionResult::failed(v, &e))
                        .collect()
                });
            on_progress(index + 1, total);
            ImageResult { path, results }
        })
        .collect())
}

/// A file an export would write, for showing the user before they commit.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlannedFile {
    pub version_id: String,
    /// Where it lands under the destination, with `/` between folder and file name.
    pub relative_path: String,
    /// Whether a file is already there, which the export would replace.
    pub exists: bool,
}

/// Work out the files an export would write, without writing any.
#[command]
pub async fn plan_export(
    images: Vec<ImageExport>,
    output_dir: PathBuf,
    layout: Option<ExportLayout>,
) -> Result<Vec<PlannedFile>, String> {
    run_blocking(move || {
        Ok(plan_export_sync(
            &images,
            &output_dir,
            layout.unwrap_or_default(),
        ))
    })
    .await
}

fn plan_export_sync(
    images: &[ImageExport],
    output_dir: &std::path::Path,
    layout: ExportLayout,
) -> Vec<PlannedFile> {
    let mut used = HashSet::new();
    let mut files = Vec::new();
    for image in images {
        let Some(file_name) = image.path.file_name() else {
            continue;
        };
        for planned in plan_image(file_name, &image.versions, layout, &mut used) {
            let Ok((name, _)) = planned.name else {
                continue;
            };
            let dir = if planned.folder.is_empty() {
                output_dir.to_path_buf()
            } else {
                output_dir.join(&planned.folder)
            };
            files.push(PlannedFile {
                version_id: planned.version.id.clone(),
                relative_path: if planned.folder.is_empty() {
                    name.clone()
                } else {
                    format!("{}/{}", planned.folder, name)
                },
                exists: dir.join(&name).exists(),
            });
        }
    }
    files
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

fn write_version_file(
    image_path: &std::path::Path,
    dir: &std::path::Path,
    target: &std::path::Path,
    version: &CropVersion,
    format: image::ImageFormat,
) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| format!("Failed to create folder: {e}"))?;
    let job = image_processing::RenderJob {
        crop: &version.crop,
        export: &version.export,
        format,
    };
    image_processing::process_and_save_image(image_path, target, &job).map_err(|e| e.to_string())
}

#[cfg(test)]
mod export_tests {
    use super::*;
    use crate::sidecar::{Crop, ExportSettings};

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
            aspect: crate::sidecar::Aspect::Freeform,
            crop: Crop {
                x,
                y,
                width: 10,
                height: 10,
            },
            export: ExportSettings {
                long_edge: 0,
                jpeg_quality: 95,
                format,
            },
        }
    }

    fn export(names: &[&str]) -> (tempfile::TempDir, PathBuf, Vec<VersionResult>) {
        let dir = tempfile::tempdir().unwrap();
        let src = quadrant_png(dir.path(), "photo.png", false);
        let out = dir.path().join("out");
        let versions = names.iter().map(|n| crop_version(n, 0, 0, None)).collect();
        let res = export_versions_sync(
            ImageExport {
                path: src,
                versions,
            },
            out.clone(),
            ExportLayout::Folders,
        )
        .unwrap();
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
        let mut dirs: Vec<String> = fs::read_dir(&out)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        dirs.sort();
        assert_eq!(dirs.len(), 5);
        for d in &dirs {
            assert!(
                !d.contains(['<', '>', ':', '"', '/', '\\', '|', '?', '*']),
                "{d}"
            );
            assert!(
                !d.ends_with('.') && !d.ends_with(' ') && !d.is_empty(),
                "{d:?}"
            );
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
        let src = quadrant_png(dir.path(), "photo.png", false);
        let out = dir.path().join("out");
        let empty_crop = CropVersion {
            crop: Crop {
                x: 0,
                y: 0,
                width: 0,
                height: 10,
            },
            ..crop_version("Bad", 0, 0, None)
        };
        let versions = vec![
            crop_version("Good", 0, 0, None),
            empty_crop,
            crop_version("Also good", 0, 0, None),
        ];
        let res = export_versions_sync(
            ImageExport {
                path: src,
                versions,
            },
            out.clone(),
            ExportLayout::Folders,
        )
        .unwrap();
        assert_eq!(res.len(), 3);
        assert!(res[0].ok && !res[1].ok && res[2].ok);
        assert!(res[1].error.is_some());
        assert!(out.join("Also good").join("photo.png").is_file());
    }

    #[test]
    fn exported_file_matches_the_framed_crop() {
        let dir = tempfile::tempdir().unwrap();
        let src = quadrant_png(dir.path(), "q.png", false);
        let out = dir.path().join("out");
        let versions = vec![
            crop_version("TR", 25, 2, None),
            crop_version("BL", 3, 30, None),
        ];
        let res = export_versions_sync(
            ImageExport {
                path: src,
                versions,
            },
            out.clone(),
            ExportLayout::Folders,
        )
        .unwrap();
        assert!(res.iter().all(|r| r.ok), "{res:?}");
        let tr = image::open(out.join("TR").join("q.png"))
            .unwrap()
            .to_rgba8();
        assert_eq!((tr.width(), tr.height()), (10, 10));
        assert!(tr.pixels().all(|p| p.0 == [0, 255, 0, 255]));
        let bl = image::open(out.join("BL").join("q.png"))
            .unwrap()
            .to_rgba8();
        assert!(bl.pixels().all(|p| p.0 == [0, 0, 255, 255]));
    }

    #[test]
    fn png_with_alpha_exports_as_jpeg_when_settings_say_so() {
        let dir = tempfile::tempdir().unwrap();
        let src = quadrant_png(dir.path(), "a.png", true);
        let out = dir.path().join("out");
        let res = export_versions_sync(
            ImageExport {
                path: src,
                versions: vec![crop_version("J", 25, 2, Some(OutputFormat::Jpeg))],
            },
            out.clone(),
            ExportLayout::Folders,
        )
        .unwrap();
        assert!(res[0].ok, "{res:?}");
        let f = out.join("J").join("a.jpg");
        assert!(f.is_file());
        assert_eq!(
            image::guess_format(&fs::read(&f).unwrap()).unwrap(),
            image::ImageFormat::Jpeg
        );
    }

    #[test]
    fn jpeg_source_can_export_as_png() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("p.jpg");
        image::RgbImage::from_pixel(40, 40, image::Rgb([9, 9, 9]))
            .save(&src)
            .unwrap();
        let out = dir.path().join("out");
        let res = export_versions_sync(
            ImageExport {
                path: src,
                versions: vec![crop_version("P", 0, 0, Some(OutputFormat::Png))],
            },
            out.clone(),
            ExportLayout::Folders,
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
            ImageExport {
                path: a,
                versions: vec![
                    crop_version("V1", 0, 0, None),
                    crop_version("V2", 25, 25, None),
                ],
            },
            ImageExport {
                path: missing,
                versions: vec![crop_version("V1", 0, 0, None)],
            },
            ImageExport {
                path: b,
                versions: vec![crop_version("V1", 0, 0, None)],
            },
        ];
        let res = export_all_sync(jobs, out.clone(), ExportLayout::Folders, |_, _| {}).unwrap();
        assert_eq!(res.len(), 3);
        assert!(res[0].results.iter().all(|r| r.ok));
        assert!(res[1].results.iter().all(|r| !r.ok));
        assert!(res[2].results.iter().all(|r| r.ok));
        assert!(out.join("V1").join("a.png").is_file());
        assert!(out.join("V2").join("a.png").is_file());
        assert!(out.join("V1").join("b.png").is_file());
    }

    #[test]
    fn export_all_never_overwrites_across_images_even_case_insensitively() {
        let dir = tempfile::tempdir().unwrap();
        let a_png = quadrant_png(dir.path(), "a.png", false);
        let sub = dir.path().join("sub");
        fs::create_dir(&sub).unwrap();
        let upper = quadrant_png(&sub, "A.png", false);
        let jobs = |p: PathBuf| ImageExport {
            path: p,
            versions: vec![crop_version("V", 0, 0, Some(OutputFormat::Jpeg))],
        };
        let out = dir.path().join("out");
        // a.png and A.png both become *.jpg in folder V; a second image with the same name too
        let res = export_all_sync(
            vec![jobs(a_png.clone()), jobs(upper), jobs(a_png)],
            out.clone(),
            ExportLayout::Folders,
            |_, _| {},
        )
        .unwrap();
        assert!(
            res.iter().all(|i| i.results.iter().all(|r| r.ok)),
            "{res:?}"
        );
        let mut names: Vec<String> = fs::read_dir(out.join("V"))
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().to_lowercase())
            .collect();
        names.sort();
        assert_eq!(names, vec!["a (2).jpg", "a (3).jpg", "a.jpg"]);
        let written: std::collections::HashSet<_> = res
            .iter()
            .flat_map(|i| i.results.iter().map(|r| r.path.to_lowercase()))
            .collect();
        assert_eq!(written.len(), 3);
    }

    #[test]
    fn name_rules_match_the_shared_fixture() {
        let fixture: serde_json::Value =
            serde_json::from_str(include_str!("../../src/lib/file-name-rules-fixture.json"))
                .unwrap();
        for c in fixture["names"].as_array().unwrap() {
            let name = c["name"].as_str().unwrap();
            assert_eq!(
                sanitize_name(name),
                c["folder"].as_str().unwrap(),
                "{name:?}"
            );
        }
        for c in fixture["unique"].as_array().unwrap() {
            let names: Vec<&str> = c["names"]
                .as_array()
                .unwrap()
                .iter()
                .map(|n| n.as_str().unwrap())
                .collect();
            let expected: Vec<&str> = c["result"]
                .as_array()
                .unwrap()
                .iter()
                .map(|n| n.as_str().unwrap())
                .collect();
            assert_eq!(safe_unique_names(names.into_iter()), expected);
        }
    }

    #[test]
    fn together_puts_every_file_in_one_folder_with_the_version_in_its_name() {
        let dir = tempfile::tempdir().unwrap();
        let src = quadrant_png(dir.path(), "photo.png", false);
        let out = dir.path().join("out");
        let versions = vec![
            crop_version("Square", 0, 0, None),
            crop_version("Story", 0, 0, None),
        ];
        let res = export_versions_sync(
            ImageExport {
                path: src,
                versions,
            },
            out.clone(),
            ExportLayout::Together,
        )
        .unwrap();
        assert!(res.iter().all(|r| r.ok), "{res:?}");
        assert!(out.join("photo - Square.png").is_file());
        assert!(out.join("photo - Story.png").is_file());
        assert_eq!(
            std::fs::read_dir(&out).unwrap().count(),
            2,
            "no sub folders"
        );
        assert!(res.iter().all(|r| r.folder.is_empty()));
    }

    #[test]
    fn the_plan_matches_what_is_written_and_flags_files_that_would_be_replaced() {
        let dir = tempfile::tempdir().unwrap();
        let src = quadrant_png(dir.path(), "photo.png", false);
        let out = dir.path().join("out");
        let versions = vec![
            crop_version("Square", 0, 0, None),
            crop_version("Story", 0, 0, None),
        ];
        let image = || ImageExport {
            path: src.clone(),
            versions: versions.clone(),
        };

        let before = plan_export_sync(&[image()], &out, ExportLayout::Folders);
        let paths: Vec<_> = before.iter().map(|f| f.relative_path.as_str()).collect();
        assert_eq!(paths, ["Square/photo.png", "Story/photo.png"]);
        assert!(before.iter().all(|f| !f.exists));

        export_versions_sync(image(), out.clone(), ExportLayout::Folders).unwrap();
        let after = plan_export_sync(&[image()], &out, ExportLayout::Folders);
        assert!(after.iter().all(|f| f.exists));
        for f in &after {
            assert!(out.join(&f.relative_path).is_file());
        }
    }

    #[test]
    fn a_ratio_in_a_name_becomes_x_and_other_colons_become_underscores() {
        assert_eq!(sanitize_name("Square 1:1"), "Square 1x1");
        assert_eq!(sanitize_name("Story 9:16"), "Story 9x16");
        assert_eq!(sanitize_name("Note: final"), "Note_ final");
    }

    #[test]
    fn export_all_reports_progress_after_each_image() {
        let dir = tempfile::tempdir().unwrap();
        let out = dir.path().join("out");
        let seen = std::cell::RefCell::new(Vec::new());
        let res = export_all_sync(Vec::new(), out, ExportLayout::Folders, |done, total| {
            seen.borrow_mut().push((done, total))
        })
        .unwrap();
        assert!(res.is_empty());
        assert_eq!(*seen.borrow(), vec![(0, 0)]);
    }
}
