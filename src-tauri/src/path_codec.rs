//! Paths cross the front-end boundary as plain strings. A path that is valid
//! UTF-8 travels unchanged. One that is not (a Linux name in Latin-1, a
//! Windows name with a lone surrogate) is wrapped as `\0raw:` + hex of its
//! exact bytes (Unix) or UTF-16 units (Windows), so the backend can recover
//! the original path and the front end only ever treats it as an opaque string.

use std::path::{Path, PathBuf};

const MARKER: &str = "\0raw:";

pub fn encode(path: &Path) -> String {
    match path.to_str() {
        Some(s) => s.to_owned(),
        None => format!("{MARKER}{}", raw_hex(path)),
    }
}

pub fn decode(s: &str) -> Result<PathBuf, String> {
    match s.strip_prefix(MARKER) {
        None => Ok(PathBuf::from(s)),
        Some(hex) => raw_from_hex(hex),
    }
}

#[cfg(unix)]
fn raw_hex(path: &Path) -> String {
    use std::os::unix::ffi::OsStrExt;
    path.as_os_str()
        .as_bytes()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

#[cfg(unix)]
fn raw_from_hex(hex: &str) -> Result<PathBuf, String> {
    use std::os::unix::ffi::OsStringExt;
    let bytes = parse_hex(hex, 2)?
        .into_iter()
        .map(|v| v as u8)
        .collect::<Vec<u8>>();
    Ok(PathBuf::from(std::ffi::OsString::from_vec(bytes)))
}

#[cfg(windows)]
fn raw_hex(path: &Path) -> String {
    use std::os::windows::ffi::OsStrExt;
    path.as_os_str()
        .encode_wide()
        .map(|w| format!("{w:04x}"))
        .collect()
}

#[cfg(windows)]
fn raw_from_hex(hex: &str) -> Result<PathBuf, String> {
    use std::os::windows::ffi::OsStringExt;
    let wide = parse_hex(hex, 4)?
        .into_iter()
        .map(|v| v as u16)
        .collect::<Vec<u16>>();
    Ok(PathBuf::from(std::ffi::OsString::from_wide(&wide)))
}

fn parse_hex(hex: &str, width: usize) -> Result<Vec<u32>, String> {
    if !hex.len().is_multiple_of(width) || !hex.is_ascii() {
        return Err("Invalid encoded path".into());
    }
    (0..hex.len())
        .step_by(width)
        .map(|i| {
            u32::from_str_radix(&hex[i..i + width], 16)
                .map_err(|_| "Invalid encoded path".to_string())
        })
        .collect()
}

/// For `#[serde(with = "crate::path_codec::serde_path")]` on `PathBuf` fields.
pub mod serde_path {
    use serde::{Deserialize, Deserializer, Serializer};
    use std::path::{Path, PathBuf};

    pub fn serialize<S: Serializer>(p: &Path, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&super::encode(p))
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<PathBuf, D::Error> {
        let s = String::deserialize(d)?;
        super::decode(&s).map_err(serde::de::Error::custom)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utf8_paths_pass_through_unchanged() {
        let p = PathBuf::from("/tmp/café 🙂.jpg");
        assert_eq!(encode(&p), "/tmp/café 🙂.jpg");
        assert_eq!(decode("/tmp/café 🙂.jpg").unwrap(), p);
    }

    #[cfg(unix)]
    #[test]
    fn non_utf8_paths_round_trip_exactly() {
        use std::os::unix::ffi::OsStrExt;
        let p = PathBuf::from(std::ffi::OsStr::from_bytes(b"/tmp/bad\xff\xfe.jpg"));
        let s = encode(&p);
        assert!(s.is_ascii() || s.starts_with('\0'));
        assert_eq!(decode(&s).unwrap(), p);
    }

    #[test]
    fn garbage_encoding_is_an_error() {
        assert!(decode("\0raw:zz").is_err());
    }
}
