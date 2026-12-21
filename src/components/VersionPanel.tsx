import React, { useEffect, useState } from 'react';
import Marquee from './Marquee';
import { useImageStore, getActiveVersion } from '../stores/imageStore';
import { CropVersion, Crop, ExportSettings } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { fullCrop } from '../lib/crop';
import { validateCropFields, CropText } from '../lib/crop-fields';
import { PRESETS, Preset, versionFromPreset, uniquePresetName, fitCrop } from '../lib/presets';
import { validateName, validateJpegQuality, validateLongEdge, validateFormat, FieldResult } from '../lib/version-fields';

const VersionPanel: React.FC = () => {
  const { images, currentImageIndex, addCropVersion, setActiveVersion, deleteCropVersion, updateVersionFields, setActiveCrop } = useImageStore();

  const currentImage = currentImageIndex !== null ? images[currentImageIndex] : undefined;
  const activeVersion = currentImage && getActiveVersion(currentImage.data);

  const handleAddVersion = () => {
    if (currentImage) {
      const newVersionId = uuidv4();
      const defaultCrop: Crop = fullCrop({
        width: currentImage.originalWidth ?? 0,
        height: currentImage.originalHeight ?? 0,
      }); // a new version starts as the full image
      const defaultExport: ExportSettings = { longEdge: 1080, jpegQuality: 90 };
      const newVersion: CropVersion = {
        id: newVersionId,
        name: `Version ${currentImage.data.versions.length + 1}`,
        aspect: 'Freeform',
        crop: defaultCrop,
        export: defaultExport,
      };
      addCropVersion(currentImage.path, newVersion);
    }
  };

  const handleAddPreset = (preset: Preset) => {
    if (!currentImage) return;
    const name = uniquePresetName(preset.name, currentImage.data.versions.map((v) => v.name));
    const version = versionFromPreset(
      preset,
      { width: currentImage.originalWidth ?? 0, height: currentImage.originalHeight ?? 0 },
      uuidv4(),
      name
    );
    addCropVersion(currentImage.path, version);
  };

  const handleSetActiveVersion = (versionId: string) => {
    if (currentImage) {
      setActiveVersion(currentImage.path, versionId);
    }
  };

  // Delete is one click: Undo (Ctrl+Z) brings the version back.
  const handleDeleteVersion = (versionId: string) => {
    if (currentImage) deleteCropVersion(currentImage.path, versionId);
  };

  const [nameText, setNameText] = useState('');
  const [qualityText, setQualityText] = useState('');
  const [edgeText, setEdgeText] = useState('');
  const [cropText, setCropText] = useState<CropText>({ x: '', y: '', width: '', height: '' });
  const [cropError, setCropError] = useState<string | null>(null);
  const crop = activeVersion?.crop;
  // Follow the crop as it is dragged on the stage, or changed by undo.
  useEffect(() => {
    if (!crop) return;
    setCropText({ x: String(Math.round(crop.x)), y: String(Math.round(crop.y)), width: String(Math.round(crop.width)), height: String(Math.round(crop.height)) });
    setCropError(null);
  }, [crop?.x, crop?.y, crop?.width, crop?.height, activeVersion?.id]);

  const commitCrop = () => {
    if (!currentImage || !activeVersion) return;
    const c = activeVersion.crop;
    // Tabbing through untouched fields must not add an undo step.
    if (cropText.x === String(Math.round(c.x)) && cropText.y === String(Math.round(c.y)) && cropText.width === String(Math.round(c.width)) && cropText.height === String(Math.round(c.height))) return;
    const source = { width: currentImage.originalWidth ?? 0, height: currentImage.originalHeight ?? 0 };
    const result = validateCropFields(cropText, source);
    if (!result.ok) return setCropError(result.error);
    setCropError(null);
    // Typed numbers rarely match a locked shape, so the shape becomes Freeform.
    const keeps = activeVersion.aspect !== 'Freeform' && /^(\d+):(\d+)$/.test(activeVersion.aspect)
      ? Math.abs(result.value.width * Number(activeVersion.aspect.split(':')[1]) - result.value.height * Number(activeVersion.aspect.split(':')[0])) < 1
      : true;
    setActiveCrop(currentImage.path, result.value, keeps ? undefined : 'Freeform');
  };

  // Give every other image this version's shape and output settings, so a whole folder gets the same sizes.
  const handleAddToAll = () => {
    if (!activeVersion) return;
    for (const img of images) {
      if (img.path === currentImage?.path || !img.originalWidth || !img.originalHeight) continue;
      if (img.data.versions.some((v) => v.name.toLowerCase() === activeVersion.name.toLowerCase())) continue;
      addCropVersion(img.path, {
        id: uuidv4(),
        name: activeVersion.name,
        aspect: activeVersion.aspect,
        crop: fitCrop(activeVersion.aspect, { width: img.originalWidth, height: img.originalHeight }),
        export: { ...activeVersion.export },
      });
    }
  };

  const [errors, setErrors] = useState<{ name?: string; quality?: string; edge?: string }>({});

  // Reload the fields whenever a different version becomes active.
  useEffect(() => {
    setNameText(activeVersion?.name ?? '');
    setQualityText(String(activeVersion?.export.jpegQuality ?? ''));
    setEdgeText(String(activeVersion?.export.longEdge ?? ''));
    setErrors({});
  }, [activeVersion?.id]);

  // Validate on commit (blur / Enter): save when valid, otherwise show the message.
  const commit = <T,>(
    key: 'name' | 'quality' | 'edge',
    result: FieldResult<T>,
    save: (value: T) => void
  ) => {
    if (!currentImage || !activeVersion) return;
    if (result.ok) {
      save(result.value);
      setErrors((e) => ({ ...e, [key]: undefined }));
    } else {
      setErrors((e) => ({ ...e, [key]: result.error }));
    }
  };

  const commitName = () =>
    commit(
      'name',
      validateName(
        nameText,
        (currentImage?.data.versions ?? []).filter((v) => v.id !== activeVersion?.id).map((v) => v.name)
      ),
      (name) => {
        setNameText(name);
        updateVersionFields(currentImage!.path, activeVersion!.id, { name });
      }
    );
  const commitQuality = () =>
    commit('quality', validateJpegQuality(qualityText), (jpegQuality) =>
      updateVersionFields(currentImage!.path, activeVersion!.id, { jpegQuality })
    );
  const commitEdge = () =>
    commit('edge', validateLongEdge(edgeText), (longEdge) =>
      updateVersionFields(currentImage!.path, activeVersion!.id, { longEdge })
    );

  const commitFormat = (value: string) => {
    const result = validateFormat(value);
    if (result.ok && currentImage && activeVersion) {
      updateVersionFields(currentImage.path, activeVersion.id, { format: result.value ?? null });
    }
  };

  const onEnter = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') fn();
  };
  const inputClass =
    'h-8 w-full border-b border-line-strong bg-transparent px-0 text-[13px] text-paper outline-none transition-colors hover:border-smoke focus:border-lime aria-[invalid=true]:border-danger';
  const labelClass = 'block text-xs text-smoke';
  const errorClass = 'mt-1 block text-xs text-danger';

  const versions = currentImage?.data.versions ?? [];

  return (
    <aside
      aria-label="Versions"
      className="order-3 flex w-64 shrink-0 flex-col border-l border-line bg-panel min-[1100px]:w-72 portrait:h-[34%] portrait:max-h-[20rem] portrait:min-h-[13rem] portrait:w-full portrait:border-l-0 portrait:border-t"
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-line px-3">
        <span className="text-xs text-smoke">Versions</span>
        <span className="text-xs text-smoke">{versions.length}</span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto portrait:grid portrait:grid-cols-2 portrait:overflow-hidden">
        <div className="portrait:min-h-0 portrait:overflow-y-auto portrait:border-r portrait:border-line">
        {currentImage ? (
          <>
            <ul>
              {versions.map((version) => {
                const on = version.id === activeVersion?.id;
                return (
                  <li
                    key={version.id}
                    className={`group flex items-stretch border-l-2 transition-colors ${
                      on ? 'border-lime bg-[#1e1e1e]' : 'border-transparent hover:bg-[#1e1e1e]'
                    }`}
                  >
                    <button
                      type="button"
                      aria-current={on}
                      data-marquee-host
                      onClick={() => handleSetActiveVersion(version.id)}
                      className="min-w-0 flex-1 px-3 py-2 text-left"
                    >
                      <Marquee text={version.name} className={`text-[13px] ${on ? 'text-lime' : 'text-paper'}`} />
                      <span className="block truncate text-xs text-smoke">
                        {version.aspect}, {version.export.longEdge} px
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVersion(version.id)}
                      aria-label={`Delete ${version.name}`}
                      title="Delete this version (Ctrl+Z brings it back)"
                      className="px-3 text-xs text-smoke transition-colors hover:text-danger"
                    >
                      Delete
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="space-y-1.5 border-y border-line p-3">
              <select
                aria-label="Add version"
                className="h-9 w-full cursor-pointer border border-line-strong bg-panel px-2 text-[13px] text-paper outline-none transition-colors hover:border-smoke focus:border-lime"
                value=""
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === 'blank') handleAddVersion();
                  else {
                    const preset = PRESETS.find((p) => p.name === value);
                    if (preset) handleAddPreset(preset);
                  }
                }}
              >
                <option value="" disabled>
                  + Add another size...
                </option>
                <option value="blank">Blank, full image</option>
                {PRESETS.map((preset) => (
                  <option key={preset.name} value={preset.name}>
                    {preset.name}, {preset.longEdge} px
                  </option>
                ))}
              </select>
              {images.length > 1 && activeVersion && (
                <button
                  type="button"
                  onClick={handleAddToAll}
                  className="h-8 w-full border border-line-strong text-[13px] text-paper transition-colors hover:border-smoke"
                  title="Give every other image a version with this shape and these settings"
                >
                  Add "{activeVersion.name}" to every image
                </button>
              )}
              <p className="text-xs text-smoke">Each size exports as its own file. Delete can be undone with Ctrl+Z.</p>
            </div>
          </>
        ) : (
          <p className="p-3 text-xs text-smoke">Select an image to see its versions.</p>
        )}
        </div>

        {activeVersion && (
          <div className="space-y-4 p-3 portrait:min-h-0 portrait:overflow-y-auto">
            <fieldset>
              <legend className={labelClass}>Crop (pixels in the original)</legend>
              <div className="grid grid-cols-4 gap-2">
                {([['x', 'X'], ['y', 'Y'], ['width', 'W'], ['height', 'H']] as const).map(([key, label]) => (
                  <label key={key} className={labelClass}>
                    {label}
                    <input
                      className={`${inputClass} tabular-nums`}
                      inputMode="numeric"
                      value={cropText[key]}
                      onChange={(e) => setCropText((t) => ({ ...t, [key]: e.target.value }))}
                      onBlur={commitCrop}
                      onKeyDown={onEnter(commitCrop)}
                      aria-invalid={!!cropError}
                    />
                  </label>
                ))}
              </div>
              {cropError && <span role="alert" className={errorClass}>{cropError}</span>}
            </fieldset>
            <label className={labelClass}>
              Name
              <input
                className={inputClass}
                value={nameText}
                onChange={(e) => setNameText(e.target.value)}
                onBlur={commitName}
                onKeyDown={onEnter(commitName)}
                aria-invalid={!!errors.name}
              />
              {errors.name && <span role="alert" className={errorClass}>{errors.name}</span>}
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className={labelClass}>
                Longest side (px)
                <input
                  className={`${inputClass} tabular-nums`}
                  inputMode="numeric"
                  value={edgeText}
                  onChange={(e) => setEdgeText(e.target.value)}
                  onBlur={commitEdge}
                  onKeyDown={onEnter(commitEdge)}
                  aria-invalid={!!errors.edge}
                />
                {errors.edge && <span role="alert" className={errorClass}>{errors.edge}</span>}
              </label>
              <label className={labelClass}>
                JPEG quality
                <input
                  disabled={activeVersion.export.format === 'png'}
                  title={activeVersion.export.format === 'png' ? 'PNG is lossless, so quality does not apply' : undefined}
                  className={`${inputClass} tabular-nums disabled:opacity-40`}
                  inputMode="numeric"
                  value={qualityText}
                  onChange={(e) => setQualityText(e.target.value)}
                  onBlur={commitQuality}
                  onKeyDown={onEnter(commitQuality)}
                  aria-invalid={!!errors.quality}
                />
                {errors.quality && <span role="alert" className={errorClass}>{errors.quality}</span>}
              </label>
            </div>
            <label className={labelClass}>
              Format
              <select
                className={`${inputClass} cursor-pointer bg-panel`}
                value={activeVersion.export.format ?? 'same'}
                onChange={(e) => commitFormat(e.target.value)}
              >
                <option value="same">Same as source</option>
                <option value="png">PNG</option>
                <option value="jpeg">JPEG</option>
              </select>
            </label>
          </div>
        )}
      </div>
    </aside>
  );
};

export default VersionPanel;
