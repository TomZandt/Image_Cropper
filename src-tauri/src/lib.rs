mod commands;
mod folder_scan;
mod image_jobs;
mod image_processing;
mod sidecar;

use std::path::PathBuf;
use std::fs;
use tauri_plugin_dialog::DialogExt;

// Tauri command to create a directory if it doesn't exist
#[tauri::command]
fn create_dir_if_not_exists(path: PathBuf) -> Result<(), String> {
    if !path.exists() {
        fs::create_dir_all(&path).map_err(|e| format!("Failed to create directory: {}", e))?;
    }
    Ok(())
}

// Tauri command to open a folder selection dialog
#[tauri::command]
async fn select_folder(app_handle: tauri::AppHandle) -> Option<String> {
    // async commands run off the main thread, so the dialog can use it while we wait
    app_handle
        .dialog()
        .file()
        .blocking_pick_folder()
        .map(|fp| fp.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init()) // Initialize the dialog plugin
        .plugin(tauri_plugin_fs::init()) // Initialize the fs plugin
        .plugin(tauri_plugin_shell::init()) // Initialize the shell plugin
        .invoke_handler(tauri::generate_handler![
            select_folder,
            create_dir_if_not_exists,
            image_jobs::get_image_base64,
            image_jobs::load_folder,
            commands::save_crop_data,
            commands::load_crop_data,
            commands::export_versions,
            commands::export_all
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
