// src/components/VersionPanel.tsx
import React, { useEffect, useState } from 'react';
import { useImageStore, getActiveVersion } from '../stores/imageStore';
import { CropVersion, Crop, ExportSettings } from '../types';
import { v4 as uuidv4 } from 'uuid'; // For generating unique IDs
import { fullCrop } from '../lib/crop';
import { PRESETS, Preset, versionFromPreset, uniquePresetName } from '../lib/presets';
import { validateName, validateJpegQuality, validateLongEdge, validateFormat, FieldResult } from '../lib/version-fields';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';

const VersionPanel: React.FC = () => {
  const { images, currentImageIndex, addCropVersion, setActiveVersion, deleteCropVersion, updateVersionFields } = useImageStore();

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

  const handleDeleteVersion = (versionId: string) => {
    if (currentImage) {
      deleteCropVersion(currentImage.path, versionId);
    }
  };

  const [nameText, setNameText] = useState('');
  const [qualityText, setQualityText] = useState('');
  const [edgeText, setEdgeText] = useState('');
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
  const inputClass = 'w-full rounded-md border bg-background px-2 py-1 text-sm';

  return (
    <Card className="w-64 overflow-y-auto">
      <CardHeader>
        <CardTitle>Versions</CardTitle>
      </CardHeader>
      <CardContent>
        <Button
          onClick={handleAddVersion}
          className="w-full mb-4"
          disabled={!currentImage}
        >
          Add New Version
        </Button>
        <div className="flex gap-2 mb-4">
          {PRESETS.map((preset) => (
            <Button
              key={preset.name}
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => handleAddPreset(preset)}
              disabled={!currentImage}
            >
              {preset.name}
            </Button>
          ))}
        </div>

        {currentImage ? (
          <div className="space-y-2">
            {currentImage.data.versions.map((version) => (
              <div
                key={version.id}
                className={`p-2 rounded-md flex justify-between items-center ${
                  version.id === activeVersion?.id ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-accent'
                }`}
              >
                <span className="text-sm">{version.name} ({version.aspect})</span>
                <div className="flex space-x-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleSetActiveVersion(version.id)}
                    disabled={version.id === activeVersion?.id}
                  >
                    Activate
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDeleteVersion(version.id)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">No image selected.</p>
        )}

        {activeVersion && (
          <div className="mt-6 p-4 bg-muted rounded-md">
            <h3 className="text-md font-semibold mb-2">Active Version Settings</h3>
            <label className="block text-sm mb-2">
              Name
              <input
                className={inputClass}
                value={nameText}
                onChange={(e) => setNameText(e.target.value)}
                onBlur={commitName}
                onKeyDown={onEnter(commitName)}
                aria-invalid={!!errors.name}
              />
              {errors.name && <span role="alert" className="text-xs text-destructive">{errors.name}</span>}
            </label>
            <p className="text-sm text-muted-foreground">Aspect: {activeVersion.aspect}</p>
            <p className="text-sm text-muted-foreground mb-2">Crop: ({activeVersion.crop.x}, {activeVersion.crop.y}, {activeVersion.crop.width}, {activeVersion.crop.height})</p>
            <label className="block text-sm mb-2">
              Long edge (px)
              <input
                className={inputClass}
                inputMode="numeric"
                value={edgeText}
                onChange={(e) => setEdgeText(e.target.value)}
                onBlur={commitEdge}
                onKeyDown={onEnter(commitEdge)}
                aria-invalid={!!errors.edge}
              />
              {errors.edge && <span role="alert" className="text-xs text-destructive">{errors.edge}</span>}
            </label>
            <label className="block text-sm">
              JPEG quality (1-100)
              <input
                className={inputClass}
                inputMode="numeric"
                value={qualityText}
                onChange={(e) => setQualityText(e.target.value)}
                onBlur={commitQuality}
                onKeyDown={onEnter(commitQuality)}
                aria-invalid={!!errors.quality}
              />
              {errors.quality && <span role="alert" className="text-xs text-destructive">{errors.quality}</span>}
            </label>
            <label className="block text-sm mt-2">
              Format
              <select
                className={inputClass}
                value={activeVersion.export.format ?? 'same'}
                onChange={(e) => commitFormat(e.target.value)}
              >
                <option value="same">Same as source</option>
                <option value="png">PNG</option>
                <option value="jpeg">JPEG</option>
              </select>
            </label>
            {/* More detailed controls for editing crop and export settings would go here */}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default VersionPanel;
