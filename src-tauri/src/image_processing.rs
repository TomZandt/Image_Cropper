use crate::sidecar::{Crop, ExportSettings};
use anyhow::{anyhow, Result};
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::PngEncoder;
use image::ImageEncoder;
use image::{DynamicImage, GenericImageView, ImageDecoder, ImageFormat, ImageReader};
use std::fs::File;
use std::path::Path;

/// The one resize path, shared by thumbnails and export: scale down so the
/// long edge is at most `long_edge`; never upscale.
pub fn resize_to_long_edge(img: DynamicImage, long_edge: u32) -> DynamicImage {
    let (w, h) = img.dimensions();
    if long_edge == 0 || (w <= long_edge && h <= long_edge) {
        return img;
    }
    let ratio = (w as f32 / long_edge as f32).max(h as f32 / long_edge as f32);
    let new_width = (w as f32 / ratio).round() as u32;
    let new_height = (h as f32 / ratio).round() as u32;
    img.resize(new_width, new_height, image::imageops::FilterType::Lanczos3)
}

/// Read the EXIF orientation tag (1..=8); 1 (no change) when absent or unreadable.
fn exif_orientation(path: &Path) -> u32 {
    let Ok(file) = File::open(path) else { return 1 };
    let mut reader = std::io::BufReader::new(file);
    exif::Reader::new()
        .read_from_container(&mut reader)
        .ok()
        .and_then(|e| {
            e.get_field(exif::Tag::Orientation, exif::In::PRIMARY)
                .and_then(|f| f.value.get_uint(0))
        })
        .unwrap_or(1)
}

/// Decode an image and apply its EXIF orientation, so every caller (thumbnail, crop, export)
/// works in the same upright pixel space. The embedded colour profile comes back too: convert
/// with `color::to_srgb` after cropping and shrinking, when there are far fewer pixels to touch.
pub fn open_upright(path: &Path) -> Result<(DynamicImage, Option<Vec<u8>>)> {
    let mut decoder = ImageReader::open(path)?
        .with_guessed_format()?
        .into_decoder()?;
    // A missing or unreadable profile just means "treat as sRGB".
    let icc = decoder.icc_profile().ok().flatten();
    let img = DynamicImage::from_decoder(decoder)?;
    let upright = match exif_orientation(path) {
        2 => img.fliph(),
        3 => img.rotate180(),
        4 => img.flipv(),
        5 => img.rotate90().fliph(),
        6 => img.rotate90(),
        7 => img.rotate270().fliph(),
        8 => img.rotate270(),
        _ => img,
    };
    Ok((upright, icc))
}

/// Everything that decides what one exported file looks like.
pub struct RenderJob<'a> {
    pub crop: &'a Crop,
    pub export: &'a ExportSettings,
    pub format: ImageFormat,
}

pub fn process_and_save_image(
    source_path: &Path,
    output_path: &Path,
    job: &RenderJob,
) -> Result<()> {
    let RenderJob {
        crop,
        format,
        export,
    } = job;
    let format = *format;
    let ExportSettings {
        long_edge,
        jpeg_quality,
        ..
    } = **export;
    let (img, icc) = open_upright(source_path)?;

    // A crop with no size at all means "the whole picture" (an image never opened in the app has
    // none yet). A crop with only one side missing is damaged data, not a request.
    let cropped_img = match (crop.width, crop.height) {
        (0, 0) => img,
        (0, _) | (_, 0) => return Err(anyhow!("Crop is empty")),
        _ => img.crop_imm(crop.x, crop.y, crop.width, crop.height),
    };

    let resized_img =
        crate::color::to_srgb(resize_to_long_edge(cropped_img, long_edge), icc.as_deref());

    let file = File::create(output_path)?;

    match format {
        ImageFormat::Jpeg => {
            let mut encoder = JpegEncoder::new_with_quality(file, jpeg_quality);
            // JPEG has no alpha channel: drop it before encoding.
            let rgb_img = resized_img.to_rgb8();
            encoder.encode(
                rgb_img.as_raw(),
                rgb_img.width(),
                rgb_img.height(),
                image::ExtendedColorType::Rgb8,
            )?;
        }
        ImageFormat::Png => {
            let encoder = PngEncoder::new(file);
            let rgba_img = resized_img.to_rgba8();
            encoder.write_image(
                rgba_img.as_raw(),
                rgba_img.width(),
                rgba_img.height(),
                image::ExtendedColorType::Rgba8,
            )?;
        }
        _ => return Err(anyhow!("Unsupported output format: {:?}", format)),
    }

    Ok(())
}

#[cfg(test)]
pub mod test_support {
    use std::path::{Path, PathBuf};

    /// A 64x32 JPEG (left half red, right half blue) carrying the given EXIF
    /// orientation tag, written by hand into an APP1 segment.
    pub fn write_oriented_jpeg(dir: &Path, orientation: u16) -> PathBuf {
        let mut plain = std::io::Cursor::new(Vec::new());
        let img = image::RgbImage::from_fn(64, 32, |x, _| {
            if x < 32 {
                image::Rgb([255, 0, 0])
            } else {
                image::Rgb([0, 0, 255])
            }
        });
        image::DynamicImage::ImageRgb8(img)
            .write_to(&mut plain, image::ImageFormat::Jpeg)
            .unwrap();
        let jpeg = plain.into_inner();

        let mut tiff: Vec<u8> = b"MM\0\x2a\0\0\0\x08".to_vec();
        tiff.extend_from_slice(&[0, 1]); // one IFD entry
        tiff.extend_from_slice(&[0x01, 0x12, 0, 3, 0, 0, 0, 1]); // Orientation, SHORT, 1
        tiff.extend_from_slice(&orientation.to_be_bytes());
        tiff.extend_from_slice(&[0, 0, 0, 0, 0, 0]); // pad value + next IFD = 0
        let mut app1 = b"Exif\0\0".to_vec();
        app1.extend(tiff);
        let len = (app1.len() + 2) as u16;

        let mut out = vec![0xFF, 0xD8, 0xFF, 0xE1];
        out.extend_from_slice(&len.to_be_bytes());
        out.extend(app1);
        out.extend_from_slice(&jpeg[2..]);
        let path = dir.join(format!("rot{}.jpg", orientation));
        std::fs::write(&path, out).unwrap();
        path
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::GenericImageView;

    #[test]
    fn export_crops_the_upright_image() {
        let dir = tempfile::tempdir().unwrap();
        let src = test_support::write_oriented_jpeg(dir.path(), 6);
        // Upright image is 32x64: red on top, blue below. Crop the bottom half.
        let out = dir.path().join("out.png");
        process_and_save_image(
            &src,
            &out,
            &RenderJob {
                crop: &Crop {
                    x: 0,
                    y: 32,
                    width: 32,
                    height: 32,
                },
                export: &ExportSettings {
                    long_edge: 0,
                    jpeg_quality: 90,
                    format: None,
                },
                format: ImageFormat::Png,
            },
        )
        .unwrap();
        let img = image::open(&out).unwrap();
        assert_eq!(img.dimensions(), (32, 32));
        let p = img.get_pixel(16, 16);
        assert!(p[2] > 200 && p[0] < 60, "expected blue, got {:?}", p);
    }

    #[test]
    fn a_crop_with_no_size_exports_the_whole_picture() {
        let dir = tempfile::tempdir().unwrap();
        let src = test_support::write_oriented_jpeg(dir.path(), 1);
        let out = dir.path().join("whole.png");
        process_and_save_image(
            &src,
            &out,
            &RenderJob {
                crop: &Crop {
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                },
                export: &ExportSettings {
                    long_edge: 0,
                    jpeg_quality: 90,
                    format: None,
                },
                format: ImageFormat::Png,
            },
        )
        .unwrap();
        assert_eq!(image::open(&out).unwrap().dimensions(), (64, 32));
    }
}
