//! Image jobs: every command that decodes, scans or writes runs on a blocking
//! worker thread so the window's main thread stays free (see CONTRIBUTING.md).

use crate::image_processing::resize_to_long_edge;
use base64::{engine::general_purpose, Engine as _};
use image::{io::Reader as ImageReader, ImageFormat};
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

/// List the images (jpg, jpeg, png) directly inside a folder.
#[tauri::command]
pub async fn load_folder(path: PathBuf) -> Result<Vec<PathBuf>, String> {
    run_blocking(move || list_images(&path)).await
}

fn list_images(path: &Path) -> Result<Vec<PathBuf>, String> {
    let mut images = Vec::new();
    for entry in std::fs::read_dir(path).map_err(|e| e.to_string())? {
        let entry_path = entry.map_err(|e| e.to_string())?.path();
        let is_image = entry_path.is_file()
            && entry_path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| ["jpg", "jpeg", "png"].contains(&e.to_lowercase().as_str()))
                .unwrap_or(false);
        if is_image {
            images.push(entry_path);
        }
    }
    Ok(images)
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
pub async fn get_image_base64(path: PathBuf, max_dimension: Option<u32>) -> Result<Thumbnail, String> {
    run_blocking(move || thumbnail_data_url(&path, max_dimension)).await
}

fn thumbnail_data_url(path: &Path, max_dimension: Option<u32>) -> Result<Thumbnail, String> {
    let mut img = ImageReader::open(path)
        .map_err(|e| format!("Failed to open image: {}", e))?
        .decode()
        .map_err(|e| format!("Failed to decode image: {}", e))?;
    let (original_width, original_height) = (img.width(), img.height());
    if let Some(max) = max_dimension {
        img = resize_to_long_edge(img, max);
    }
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
    use std::time::Duration;

    fn write_large_png(dir: &std::path::Path) -> PathBuf {
        // 24 MP, as in the spec
        let path = dir.join("big.png");
        image::RgbImage::from_pixel(6000, 4000, image::Rgb([10, 120, 200]))
            .save(&path)
            .unwrap();
        path
    }

    #[test]
    fn folder_listing_completes_while_large_thumbnail_decode_is_in_flight() {
        let dir = tempfile::tempdir().unwrap();
        let big = write_large_png(dir.path());
        let folder = dir.path().to_path_buf();

        tauri::async_runtime::block_on(async move {
            let thumb = tauri::async_runtime::spawn(get_image_base64(big, Some(256)));
            tokio_sleep().await;
            let listed = load_folder(folder).await.unwrap();
            assert_eq!(listed.len(), 1);
            assert!(!thumb.inner().is_finished(), "decode should still be running");
            let data = thumb.await.unwrap().unwrap();
            assert!(data.data_url.starts_with("data:image/png;base64,"));
        });
    }

    async fn tokio_sleep() {
        spawn_blocking(|| std::thread::sleep(Duration::from_millis(20)))
            .await
            .unwrap();
    }

    #[test]
    fn thumbnail_is_scaled_to_the_requested_long_edge() {
        let dir = tempfile::tempdir().unwrap();
        let big = write_large_png(dir.path());
        let thumb = tauri::async_runtime::block_on(get_image_base64(big, Some(300))).unwrap();
        assert_eq!((thumb.original_width, thumb.original_height), (6000, 4000));
        let b64 = thumb.data_url.split(',').nth(1).unwrap();
        use base64::Engine as _;
        let bytes = base64::engine::general_purpose::STANDARD.decode(b64).unwrap();
        let img = image::load_from_memory(&bytes).unwrap();
        assert_eq!((img.width(), img.height()), (300, 200));
    }
}
