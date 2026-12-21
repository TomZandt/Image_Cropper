//! Image jobs: every command that decodes, scans or writes runs on a blocking
//! worker thread so the window's main thread stays free (see CONTRIBUTING.md).

use crate::folder_scan::{scan_folder, ScanResult};
use crate::image_processing::{open_upright, resize_to_long_edge};
use base64::{engine::general_purpose, Engine as _};
use image::ImageFormat;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use tauri::async_runtime::spawn_blocking;

/// Run blocking work off the main thread and flatten the join error.
pub async fn run_blocking<T, F>(work: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    spawn_blocking(work)
        .await
        .map_err(|e| format!("Background job failed: {}", e))?
}

/// List the images (jpg, jpeg, png) directly inside a folder, in natural
/// filename order, plus a report of entries that were skipped and why.
#[tauri::command]
pub async fn load_folder(path: PathBuf) -> Result<ScanResult, String> {
    run_blocking(move || scan_folder(&path)).await
}

/// Whether a path is a folder. Used to tell a dropped folder from a dropped file.
#[tauri::command]
pub async fn is_folder(path: String) -> Result<bool, String> {
    let path = crate::path_codec::decode(&path)?;
    run_blocking(move || Ok(path.is_dir())).await
}

/// A thumbnail data URL plus the original image's size in source pixels.
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Thumbnail {
    pub data_url: String,
    pub original_width: u32,
    pub original_height: u32,
}

/// Decode an image, shrink it with the shared resize routine and return a data
/// URL together with the original dimensions.
#[tauri::command]
pub async fn get_thumbnail(path: String, max_dimension: Option<u32>) -> Result<Thumbnail, String> {
    let path = crate::path_codec::decode(&path)?;
    run_blocking(move || thumbnail_data_url(&path, max_dimension)).await
}

fn thumbnail_data_url(path: &Path, max_dimension: Option<u32>) -> Result<Thumbnail, String> {
    let (mut img, icc) = open_upright(path).map_err(|e| format!("Failed to open image: {}", e))?;
    let (original_width, original_height) = (img.width(), img.height());
    if let Some(max) = max_dimension {
        img = resize_to_long_edge(img, max);
    }
    let img = crate::color::to_srgb(img, icc.as_deref());
    let format = ImageFormat::from_path(path)
        .map_err(|e| format!("Failed to determine image format: {}", e))?;
    let mut buffer = Cursor::new(Vec::new());
    img.write_to(&mut buffer, format)
        .map_err(|e| format!("Failed to write image to buffer: {}", e))?;
    let mime = match format {
        ImageFormat::Jpeg => "jpeg",
        _ => "png",
    };
    Ok(Thumbnail {
        data_url: format!(
            "data:image/{};base64,{}",
            mime,
            general_purpose::STANDARD.encode(buffer.into_inner())
        ),
        original_width,
        original_height,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::future::Future;

    fn write_large_png(dir: &std::path::Path) -> PathBuf {
        // 24 MP, as in the spec
        let path = dir.join("big.png");
        image::RgbImage::from_pixel(6000, 4000, image::Rgb([10, 120, 200]))
            .save(&path)
            .unwrap();
        path
    }

    #[test]
    fn is_folder_tells_a_folder_from_a_file() {
        let dir = tempfile::tempdir().unwrap();
        let file = write_large_png(dir.path());
        tauri::async_runtime::block_on(async {
            assert!(is_folder(dir.path().to_string_lossy().into_owned())
                .await
                .unwrap());
            assert!(!is_folder(file.to_string_lossy().into_owned())
                .await
                .unwrap());
            assert!(
                !is_folder(dir.path().join("missing").to_string_lossy().into_owned())
                    .await
                    .unwrap()
            );
        });
    }

    #[test]
    fn folder_listing_completes_while_large_thumbnail_decode_is_in_flight() {
        let dir = tempfile::tempdir().unwrap();
        let big = write_large_png(dir.path());
        let folder = dir.path().to_path_buf();

        tauri::async_runtime::block_on(async move {
            let thumb = spawn_started(get_thumbnail(big.to_string_lossy().into_owned(), Some(256)));
            let listed = load_folder(folder).await.unwrap();
            assert_eq!(listed.images.len(), 1);
            assert!(
                !thumb.inner().is_finished(),
                "decode should still be running"
            );
            let data = thumb.await.unwrap().unwrap();
            assert!(data.data_url.starts_with("data:image/png;base64,"));
        });
    }

    #[test]
    fn listing_and_thumbnails_complete_while_an_export_is_running() {
        use crate::commands::{export_all_reporting, ImageExport};
        use crate::sidecar::{Aspect, Crop, CropVersion, ExportSettings};

        let dir = tempfile::tempdir().unwrap();
        let big = write_large_png(dir.path());
        let small = dir.path().join("small.png");
        image::RgbImage::from_pixel(40, 40, image::Rgb([1, 2, 3]))
            .save(&small)
            .unwrap();
        let folder = dir.path().to_path_buf();
        let out = dir.path().join("out");
        // Many versions of a 24 MP image keep the export busy for far longer than the
        // listing and the small thumbnail below take, so the "still running" check
        // does not depend on how fast the machine is.
        let versions = (0..12)
            .map(|i| CropVersion {
                id: format!("v{i}"),
                name: format!("V{i}"),
                aspect: Aspect::Freeform,
                crop: Crop {
                    x: 0,
                    y: 0,
                    width: 6000,
                    height: 4000,
                },
                export: ExportSettings {
                    long_edge: 0,
                    jpeg_quality: 90,
                    format: None,
                },
            })
            .collect();

        tauri::async_runtime::block_on(async move {
            let export = spawn_started(export_all_reporting(
                vec![ImageExport {
                    path: big,
                    versions,
                }],
                out,
                None,
                |_, _| {},
            ));
            let listed = load_folder(folder).await.unwrap();
            assert_eq!(listed.images.len(), 2);
            let thumb = get_thumbnail(small.to_string_lossy().into_owned(), Some(20))
                .await
                .unwrap();
            assert_eq!((thumb.original_width, thumb.original_height), (40, 40));
            assert!(
                !export.inner().is_finished(),
                "export should still be running"
            );
            let results = export.await.unwrap().unwrap();
            assert!(results[0].results.iter().all(|r| r.ok));
        });
    }

    /// Spawn `job` and return once the runtime has begun running it, so the
    /// caller never races the job's start-up (no sleeping and hoping).
    fn spawn_started<F>(job: F) -> tauri::async_runtime::JoinHandle<F::Output>
    where
        F: Future + Send + 'static,
        F::Output: Send + 'static,
    {
        let (started_tx, started_rx) = std::sync::mpsc::channel();
        let handle = tauri::async_runtime::spawn(async move {
            started_tx.send(()).unwrap();
            job.await
        });
        started_rx.recv().unwrap();
        handle
    }

    #[test]
    fn thumbnail_is_scaled_to_the_requested_long_edge() {
        let dir = tempfile::tempdir().unwrap();
        let big = write_large_png(dir.path());
        let thumb = tauri::async_runtime::block_on(get_thumbnail(
            big.to_string_lossy().into_owned(),
            Some(300),
        ))
        .unwrap();
        assert_eq!((thumb.original_width, thumb.original_height), (6000, 4000));
        let b64 = thumb.data_url.split(',').nth(1).unwrap();
        use base64::Engine as _;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(b64)
            .unwrap();
        let img = image::load_from_memory(&bytes).unwrap();
        assert_eq!((img.width(), img.height()), (300, 200));
    }

    #[test]
    fn rotated_photo_thumbnail_is_upright_with_upright_dimensions() {
        let dir = tempfile::tempdir().unwrap();
        let src = crate::image_processing::test_support::write_oriented_jpeg(dir.path(), 6);
        let thumb =
            tauri::async_runtime::block_on(get_thumbnail(src.to_string_lossy().into_owned(), None))
                .unwrap();
        assert_eq!((thumb.original_width, thumb.original_height), (32, 64));
        let b64 = thumb.data_url.split(',').nth(1).unwrap();
        use base64::Engine as _;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(b64)
            .unwrap();
        let img = image::load_from_memory(&bytes).unwrap();
        assert_eq!((img.width(), img.height()), (32, 64));
        let top = image::GenericImageView::get_pixel(&img, 16, 8);
        assert!(
            top[0] > 200 && top[2] < 60,
            "top should be red, got {:?}",
            top
        );
    }
}
