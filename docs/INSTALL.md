# Installing Image Cropper

Download the installer for your system from the
[Releases page](https://github.com/TomZandt/Image_Cropper/releases). The installers are not
signed yet, so Windows and macOS warn before opening them; the notes below say how to get past
the warning.

| System | Download | Notes |
| --- | --- | --- |
| Windows | `*-setup.exe` (or `.msi` for managed PCs) | see Windows |
| macOS | `*.dmg` (Apple Silicon `aarch64`, Intel `x64`) | see macOS |
| Debian, Ubuntu, Mint | `*.deb` | `sudo apt install ./Image-Cropper_*.deb` |
| Fedora, openSUSE | `*.rpm` | `sudo dnf install ./Image-Cropper-*.rpm` |
| Any Linux | `*.AppImage` | `chmod +x` it, then run it |
| Arch, CachyOS, EndeavourOS, Manjaro | build from `packaging/arch/PKGBUILD` | see Arch |

## Windows

Run the setup program. If Windows shows "Windows protected your PC", click **More info**, check
the file name, then **Run anyway**. Uninstall from Settings > Apps > Installed apps.

## macOS

Open the `.dmg` and drag Image Cropper to Applications. The app is not notarised yet, so the
first time: right-click it, choose **Open**, then **Open** again. Or double-click it, dismiss the
warning, then System Settings > Privacy & Security > **Open Anyway**.

## Arch Linux and CachyOS

CachyOS, EndeavourOS and Manjaro are Arch-based, so the same package works on all of them.

```sh
git clone https://github.com/TomZandt/Image_Cropper.git
cd Image_Cropper/packaging/arch
makepkg -si
```

This builds the latest commit, installs it with pacman and gives you an `image-cropper` command
and a menu entry. Uninstall with `sudo pacman -R image-cropper-git`.

## AppImage

```sh
chmod +x Image-Cropper_*.AppImage
./Image-Cropper_*.AppImage
```

## Check your download

Compare the file's SHA-256 with the Releases page: `sha256sum <file>` (Linux),
`shasum -a 256 <file>` (macOS) or `Get-FileHash <file>` (PowerShell).
