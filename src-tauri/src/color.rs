//! Colour management: bring a picture into sRGB, the colour space the web, social sites and the app's
//! own preview assume. A photo from a phone is usually Display P3; saved without conversion it looks dull.
use image::{DynamicImage, RgbImage, RgbaImage};
use moxcms::{ColorProfile, DataColorSpace, Layout, TransformOptions};

/// Convert `img` from the colour space described by `icc` (the profile bytes embedded in the file)
/// to sRGB. With no profile, an unreadable one, a profile that is not RGB, or one that already is
/// sRGB, the picture comes back untouched: an untagged picture is sRGB by convention.
pub fn to_srgb(img: DynamicImage, icc: Option<&[u8]>) -> DynamicImage {
    let Some(profile) = icc.and_then(|bytes| ColorProfile::new_from_slice(bytes).ok()) else {
        return img;
    };
    convert(img, &profile)
}

/// Whether the profile is the standard sRGB one, by its description. A custom profile that only has
/// "sRGB" somewhere in its name still gets converted.
fn is_srgb(profile: &ColorProfile) -> bool {
    let name = profile
        .description
        .as_ref()
        .map(|d| format!("{d:?}").to_lowercase())
        .unwrap_or_default();
    ["iec61966-2.1", "srgb built-in", "\"srgb\""]
        .iter()
        .any(|known| name.contains(known))
}

fn convert(img: DynamicImage, profile: &ColorProfile) -> DynamicImage {
    if profile.color_space != DataColorSpace::Rgb || is_srgb(profile) {
        return img;
    }
    let target = ColorProfile::new_srgb();
    let (w, h) = (img.width(), img.height());
    let has_alpha = img.color().has_alpha();
    let layout = if has_alpha { Layout::Rgba } else { Layout::Rgb };
    let Ok(transform) =
        profile.create_transform_8bit(layout, &target, layout, TransformOptions::default())
    else {
        return img;
    };
    let (src, channels) = if has_alpha {
        (img.to_rgba8().into_raw(), 4)
    } else {
        (img.to_rgb8().into_raw(), 3)
    };
    let mut dst = vec![0u8; src.len()];
    let row = w as usize * channels;
    for (s, d) in src.chunks_exact(row).zip(dst.chunks_exact_mut(row)) {
        if transform.transform(s, d).is_err() {
            return img;
        }
    }
    if has_alpha {
        RgbaImage::from_raw(w, h, dst).map(DynamicImage::ImageRgba8)
    } else {
        RgbImage::from_raw(w, h, dst).map(DynamicImage::ImageRgb8)
    }
    .unwrap_or(img)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{GenericImageView, Rgb};

    fn pixel(img: &DynamicImage) -> [u8; 3] {
        let p = img.get_pixel(0, 0).0;
        [p[0], p[1], p[2]]
    }

    fn one_pixel(rgb: [u8; 3]) -> DynamicImage {
        DynamicImage::ImageRgb8(RgbImage::from_pixel(2, 2, Rgb(rgb)))
    }

    #[test]
    fn a_display_p3_colour_is_remapped_into_srgb() {
        let out = convert(one_pixel([255, 128, 0]), &ColorProfile::new_display_p3());
        let [r, g, b] = pixel(&out);
        // P3 orange sits outside sRGB: red clips at the top and green drops.
        assert_eq!(r, 255);
        assert!(g < 120, "green {g}");
        assert!(b <= 5, "blue {b}");
    }

    #[test]
    fn greys_stay_grey() {
        let [r, g, b] = pixel(&convert(
            one_pixel([128, 128, 128]),
            &ColorProfile::new_display_p3(),
        ));
        assert!(r.abs_diff(128) <= 2 && g.abs_diff(128) <= 2 && b.abs_diff(128) <= 2);
    }

    #[test]
    fn no_profile_or_a_broken_one_leaves_the_picture_alone() {
        let img = one_pixel([255, 128, 0]);
        assert_eq!(pixel(&to_srgb(img.clone(), None)), [255, 128, 0]);
        assert_eq!(pixel(&to_srgb(img, Some(b"not a profile"))), [255, 128, 0]);
    }

    #[test]
    fn a_picture_already_in_srgb_is_not_touched() {
        let out = convert(one_pixel([255, 128, 0]), &ColorProfile::new_srgb());
        assert_eq!(pixel(&out), [255, 128, 0]);
    }

    #[test]
    fn alpha_is_kept() {
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(2, 2, image::Rgba([255, 128, 0, 77])));
        let out = convert(img, &ColorProfile::new_display_p3());
        assert_eq!(out.get_pixel(0, 0).0[3], 77);
    }
}
