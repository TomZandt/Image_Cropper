//! Sidecar module: the crop-data type, the sidecar file name, and atomic read/write.
//!
//! A sidecar is `<full image file name>.crop.json` next to the image. All fields are
//! camelCase on the wire and on disk. The TypeScript shape lives in `src/types.ts`; both
//! sides are checked against `src/lib/sidecar-fixture.json`.

use serde::{Deserialize, Serialize};
use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};

pub const FORMAT_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Crop {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportSettings {
    pub long_edge: u32,
    pub jpeg_quality: u8,
    /// Output file format. Absent means "same as the source image".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub format: Option<OutputFormat>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OutputFormat {
    Jpeg,
    Png,
}

/// The shape a Crop version is locked to. On the wire and on disk it stays the
/// plain string the front end uses ("Freeform", "16:9"), so old sidecars read
/// unchanged; a string that is neither is kept as `Other` rather than lost.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "String", into = "String")]
pub enum Aspect {
    Freeform,
    Ratio { width: u32, height: u32 },
    Other(String),
}

impl From<String> for Aspect {
    fn from(s: String) -> Self {
        if s == "Freeform" {
            return Aspect::Freeform;
        }
        let ratio = s.split_once(':').and_then(|(w, h)| {
            let (w, h) = (w.parse::<u32>().ok()?, h.parse::<u32>().ok()?);
            // only the canonical spelling, so it writes back byte for byte
            (format!("{w}:{h}") == s).then_some(Aspect::Ratio {
                width: w,
                height: h,
            })
        });
        ratio.unwrap_or(Aspect::Other(s))
    }
}

impl From<Aspect> for String {
    fn from(a: Aspect) -> Self {
        match a {
            Aspect::Freeform => "Freeform".into(),
            Aspect::Ratio { width, height } => format!("{width}:{height}"),
            Aspect::Other(s) => s,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CropVersion {
    pub id: String,
    pub name: String,
    pub aspect: Aspect,
    pub crop: Crop,
    pub export: ExportSettings,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageCropData {
    pub versions: Vec<CropVersion>,
    pub active_version_id: Option<String>,
}

/// What is stored on disk: the crop data plus a format version.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SidecarFile {
    pub format_version: u32,
    #[serde(flatten)]
    pub data: ImageCropData,
}

impl SidecarFile {
    pub fn new(data: ImageCropData) -> Self {
        Self {
            format_version: FORMAT_VERSION,
            data,
        }
    }
}

/// Result of loading: always usable data, plus a message to show if a file was ignored.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadedCropData {
    /// Crop data from the sidecar; empty `versions` means nothing was saved (or it was unusable).
    pub data: ImageCropData,
    pub warning: Option<String>,
}

pub fn sidecar_path(image: &Path) -> PathBuf {
    let mut name = image
        .file_name()
        .map(|n| n.to_os_string())
        .unwrap_or_default();
    name.push(".crop.json");
    image.with_file_name(name)
}

fn temp_path(image: &Path) -> PathBuf {
    let mut name: OsString = sidecar_path(image)
        .file_name()
        .unwrap_or_default()
        .to_os_string();
    name.push(".tmp");
    image.with_file_name(name)
}

/// Load the sidecar for `image`; missing, corrupt or unknown-version files give defaults.
pub fn load(image: &Path) -> LoadedCropData {
    let path = sidecar_path(image);
    let label = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let defaults = |warning: Option<String>| LoadedCropData {
        data: ImageCropData::default(),
        warning,
    };

    let text = match fs::read_to_string(&path) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return defaults(None),
        Err(e) => {
            return defaults(Some(format!(
                "Could not read {label}: {e}. Using defaults."
            )))
        }
    };
    let version = serde_json::from_str::<serde_json::Value>(&text)
        .ok()
        .and_then(|v| v.get("formatVersion").and_then(|f| f.as_u64()));
    if let Some(v) = version {
        if v != FORMAT_VERSION as u64 {
            return defaults(Some(format!(
                "{label} uses format version {v}, which this app does not understand. Using defaults."
            )));
        }
    }
    match serde_json::from_str::<SidecarFile>(&text) {
        Ok(file) => LoadedCropData {
            data: file.data,
            warning: None,
        },
        Err(e) => defaults(Some(format!("{label} is damaged ({e}). Using defaults."))),
    }
}

/// Before overwriting a sidecar this app cannot read (damaged, or written by a newer
/// version), keep a copy at `<sidecar>.bak` so the user's data is never silently lost.
fn preserve_unreadable(target: &Path) {
    let Ok(text) = fs::read_to_string(target) else {
        return;
    };
    if serde_json::from_str::<SidecarFile>(&text).is_ok() {
        return;
    }
    let mut name = target.file_name().unwrap_or_default().to_os_string();
    name.push(".bak");
    let _ = fs::copy(target, target.with_file_name(name));
}

/// Atomically write the sidecar: temp file in the same folder, then rename over the target.
pub fn save(image: &Path, data: &ImageCropData) -> Result<(), String> {
    let target = sidecar_path(image);
    let tmp = temp_path(image);
    preserve_unreadable(&target);
    let json = serde_json::to_string_pretty(&SidecarFile::new(data.clone()))
        .map_err(|e| format!("Failed to serialize crop data: {e}"))?;
    let result = fs::write(&tmp, json).and_then(|_| fs::rename(&tmp, &target));
    if let Err(e) = result {
        if tmp.is_file() {
            let _ = fs::remove_file(&tmp);
        }
        return Err(format!("Failed to save crop data to {:?}: {e}", target));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const FIXTURE: &str = include_str!("../../src/lib/sidecar-fixture.json");

    fn sample() -> ImageCropData {
        serde_json::from_str::<SidecarFile>(FIXTURE).unwrap().data
    }

    #[test]
    fn fixture_shared_with_typescript_uses_camel_case_on_the_wire() {
        let value: serde_json::Value = serde_json::to_value(SidecarFile::new(sample())).unwrap();
        let expected: serde_json::Value = serde_json::from_str(FIXTURE).unwrap();
        assert_eq!(value, expected);
    }

    #[test]
    fn aspect_keeps_its_wire_string_for_every_kind_of_value() {
        for (wire, want) in [
            ("Freeform", Aspect::Freeform),
            (
                "16:9",
                Aspect::Ratio {
                    width: 16,
                    height: 9,
                },
            ),
            ("weird", Aspect::Other("weird".into())),
            ("016:9", Aspect::Other("016:9".into())),
        ] {
            let parsed: Aspect = serde_json::from_str(&format!("\"{wire}\"")).unwrap();
            assert_eq!(parsed, want);
            assert_eq!(
                serde_json::to_string(&parsed).unwrap(),
                format!("\"{wire}\"")
            );
        }
    }

    #[test]
    fn same_stem_images_get_separate_sidecars() {
        let a = sidecar_path(Path::new("/x/a.jpg"));
        let b = sidecar_path(Path::new("/x/a.png"));
        assert_eq!(a, Path::new("/x/a.jpg.crop.json"));
        assert_eq!(b, Path::new("/x/a.png.crop.json"));
    }

    #[test]
    fn write_then_load_round_trips() {
        let dir = tempfile::tempdir().unwrap();
        let img = dir.path().join("a.jpg");
        save(&img, &sample()).unwrap();
        let loaded = load(&img);
        assert_eq!(loaded.warning, None);
        assert_eq!(loaded.data, sample());
        // no stray temp files left behind
        let names: Vec<_> = fs::read_dir(dir.path())
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(names, vec![std::ffi::OsString::from("a.jpg.crop.json")]);
    }

    #[test]
    fn missing_sidecar_gives_defaults_without_a_warning() {
        let dir = tempfile::tempdir().unwrap();
        let loaded = load(&dir.path().join("a.jpg"));
        assert_eq!(loaded.data, ImageCropData::default());
        assert_eq!(loaded.warning, None);
    }

    #[test]
    fn corrupt_sidecar_falls_back_to_defaults_with_a_message() {
        let dir = tempfile::tempdir().unwrap();
        let img = dir.path().join("a.jpg");
        fs::write(sidecar_path(&img), "{ not json").unwrap();
        let loaded = load(&img);
        assert_eq!(loaded.data, ImageCropData::default());
        assert!(loaded.warning.unwrap().contains("a.jpg.crop.json"));
    }

    #[test]
    fn unknown_format_version_falls_back_to_defaults_with_a_message() {
        let dir = tempfile::tempdir().unwrap();
        let img = dir.path().join("a.jpg");
        let future = FIXTURE.replace("\"formatVersion\": 1", "\"formatVersion\": 99");
        fs::write(sidecar_path(&img), future).unwrap();
        let loaded = load(&img);
        assert_eq!(loaded.data, ImageCropData::default());
        assert!(loaded.warning.unwrap().contains("99"));
    }

    #[test]
    fn saving_over_an_unknown_version_sidecar_keeps_a_backup() {
        let dir = tempfile::tempdir().unwrap();
        let img = dir.path().join("a.jpg");
        let original = r#"{"formatVersion":99,"future":true}"#;
        fs::write(sidecar_path(&img), original).unwrap();
        save(&img, &ImageCropData::default()).unwrap();
        let bak = dir.path().join("a.jpg.crop.json.bak");
        assert_eq!(fs::read_to_string(bak).unwrap(), original);
        assert_eq!(load(&img).warning, None);
    }

    #[test]
    fn failed_write_leaves_the_old_file_intact() {
        let dir = tempfile::tempdir().unwrap();
        let img = dir.path().join("a.jpg");
        save(&img, &sample()).unwrap();
        // Make the rename target un-replaceable by turning the temp-file step into a failure:
        // a directory squatting on the temp name makes the write fail before any rename.
        fs::create_dir(temp_path(&img)).unwrap();
        let mut changed = sample();
        changed.active_version_id = Some("other".into());
        assert!(save(&img, &changed).is_err());
        assert_eq!(load(&img).data, sample());
    }

    #[test]
    fn read_only_folder_reports_an_error_and_writes_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let img = dir.path().join("a.jpg");
        let mut perms = fs::metadata(dir.path()).unwrap().permissions();
        perms.set_readonly(true);
        fs::set_permissions(dir.path(), perms.clone()).unwrap();
        let result = save(&img, &sample());
        #[allow(clippy::permissions_set_readonly_false)]
        perms.set_readonly(false);
        fs::set_permissions(dir.path(), perms).unwrap();
        // Windows ignores the read-only flag on folders, so only assert where it is enforced.
        if cfg!(unix) && !is_root() {
            assert!(result.is_err());
            assert!(!sidecar_path(&img).exists());
        }
    }

    #[cfg(unix)]
    fn is_root() -> bool {
        fs::metadata("/proc/self")
            .map(|m| std::os::unix::fs::MetadataExt::uid(&m) == 0)
            .unwrap_or(false)
    }
    #[cfg(not(unix))]
    fn is_root() -> bool {
        false
    }
}
