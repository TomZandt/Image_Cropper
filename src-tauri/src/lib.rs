mod color;
mod commands;
mod folder_scan;
mod image_jobs;
mod image_processing;
mod path_codec;
mod sidecar;

use tauri_plugin_dialog::DialogExt;

#[tauri::command]
async fn select_folder(
    app_handle: tauri::AppHandle,
    default_path: Option<String>,
) -> Option<String> {
    // async commands run off the main thread, so the dialog can use it while we wait
    let mut dialog = app_handle.dialog().file();
    if let Some(dir) = default_path.filter(|d| !d.is_empty()) {
        dialog = dialog.set_directory(dir);
    }
    dialog.blocking_pick_folder().map(|fp| fp.to_string())
}

/// Show a folder in the system file manager.
#[tauri::command]
async fn reveal_folder(path: String) -> Result<(), String> {
    let dir = path_codec::decode(&path)?;
    if !dir.is_dir() {
        return Err("That folder no longer exists".to_string());
    }
    #[cfg(target_os = "windows")]
    let program = "explorer";
    #[cfg(target_os = "macos")]
    let program = "open";
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let program = "xdg-open";
    std::process::Command::new(program)
        .arg(&dir)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not open the folder: {e}"))
}

/// Where the "Buy me a coffee" link goes. Fixed here so the app can never be told to open some other address.
const SUPPORT_URL: &str = "https://www.buymeacoffee.com/tomzandtvalentine";

/// Open the support page in the default browser.
#[tauri::command]
async fn open_support_page() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let mut command = {
        let mut c = std::process::Command::new("cmd");
        c.args(["/C", "start", ""]);
        c
    };
    #[cfg(target_os = "macos")]
    let mut command = std::process::Command::new("open");
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let mut command = std::process::Command::new("xdg-open");
    command
        .arg(SUPPORT_URL)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not open the browser: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            select_folder,
            reveal_folder,
            open_support_page,
            image_jobs::get_thumbnail,
            image_jobs::load_folder,
            image_jobs::is_folder,
            commands::save_crop_data,
            commands::load_crop_data,
            commands::export_versions,
            commands::export_all,
            commands::plan_export
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
