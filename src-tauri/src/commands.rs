use tauri::command;
use crate::image_jobs::run_blocking;
use std::path::PathBuf;

pub use crate::sidecar::{CropVersion, ImageCropData, LoadedCropData};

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

#[command]
pub async fn export_versions(
    image_path: PathBuf,
    versions: Vec<CropVersion>,
    output_dir: PathBuf,
) -> Result<(), String> {
    run_blocking(move || export_versions_sync(image_path, versions, output_dir)).await
}

fn export_versions_sync(
    image_path: PathBuf,
    versions: Vec<CropVersion>,
    output_dir: PathBuf,
) -> Result<(), String> {
    // Ensure the base output directory exists
    fs::create_dir_all(&output_dir)
        .map_err(|e| format!("Failed to create output directory {:?}: {}", output_dir, e))?;

    let image_name = image_path.file_stem()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "Invalid image path".to_string())?;
    let image_extension = image_path.extension()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "Invalid image extension".to_string())?;

    versions.par_iter().map(|version| {
        let version_output_dir = output_dir.join(&version.name);
        fs::create_dir_all(&version_output_dir)
            .map_err(|e| format!("Failed to create version output directory {:?}: {}", version_output_dir, e))?;

        let output_file_name = format!("{}_{}.{}", image_name, version.name, image_extension);
        let output_file_path = version_output_dir.join(output_file_name);

        image_processing::process_and_save_image(
            &image_path,
            &output_file_path,
            version.crop.x,
            version.crop.y,
            version.crop.width,
            version.crop.height,
            version.export.long_edge,
            version.export.jpeg_quality,
        ).map_err(|e| format!("Failed to process and save image for version {}: {}", version.name, e))
    }).collect::<Result<Vec<()>, String>>()?;

    Ok(())
}
