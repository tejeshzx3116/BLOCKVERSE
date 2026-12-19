import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  Palette,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_PACK_ID,
  importTexturePackFile,
  removeTexturePack,
  TexturePackRecord,
} from '../game/texturePacks';

interface TexturePackModalProps {
  packs: TexturePackRecord[];
  activePackId: string;
  onPacksChanged: (next: TexturePackRecord[]) => void;
  onActivatePack: (pack: TexturePackRecord) => Promise<void> | void;
  onClose: () => void;
}

export const TexturePackModal: React.FC<TexturePackModalProps> = ({
  packs,
  activePackId,
  onPacksChanged,
  onActivatePack,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewPack, setPreviewPack] = useState<TexturePackRecord | null>(null);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await importTexturePackFile(file);
    setBusy(false);

    if (!result.ok || !result.pack) {
      setError(result.error || 'Could not import texture pack.');
      return;
    }

    onPacksChanged([packs[0], result.pack, ...packs.slice(1)]);
    setNotice(
      `Imported "${result.pack.name}" (${result.pack.warnings.length > 0 ? `${result.pack.warnings.length} minor warning(s)` : 'saved offline'}).`
    );
  };

  const handleActivate = async (pack: TexturePackRecord) => {
    setBusy(true);
    setError(null);
    await onActivatePack(pack);
    setBusy(false);
    setNotice(`Active pack switched to "${pack.name}".`);
  };

  const handleDeactivate = async () => {
    const defaultPack = packs.find((p) => p.id === DEFAULT_PACK_ID) ?? packs[0];
    if (defaultPack) {
      await handleActivate(defaultPack);
    }
  };

  const handleRemove = async (pack: TexturePackRecord) => {
    if (pack.builtIn || pack.id === DEFAULT_PACK_ID) return;
    setBusy(true);
    setError(null);
    await removeTexturePack(pack.id);
    const next = packs.filter((p) => p.id !== pack.id);
    onPacksChanged(next);
    if (activePackId === pack.id) {
      const def = next.find((p) => p.id === DEFAULT_PACK_ID) ?? next[0];
      if (def) await onActivatePack(def);
    }
    if (previewPack?.id === pack.id) setPreviewPack(null);
    setBusy(false);
    setNotice(`Removed "${pack.name}".`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#111822] border border-white/15 rounded-lg overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Palette className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
                Texture Pack Manager
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Offline-safe JSON packs, PNG tiles/atlases & ZIP archives
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.png,.webp,.zip,application/json,image/png,application/zip"
              onChange={handleFileSelected}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-3 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Import Pack</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3 rounded bg-white/10 hover:bg-white/18 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Done</span>
            </button>
          </div>
        </div>

        {/* Status Messages */}
        {(error || notice) && (
          <div className="px-4 pt-3 shrink-0">
            {error && (
              <div className="flex items-start gap-2 p-2.5 rounded bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {notice && !error && (
              <div className="flex items-center gap-2 p-2.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{notice}</span>
              </div>
            )}
          </div>
        )}

        {/* Pack Grid */}
        <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {packs.map((pack) => {
              const isActive = pack.id === activePackId;
              const overrideCount = Object.keys(pack.tileOverrides || {}).length;
              return (
                <div
                  key={pack.id}
                  className={`flex flex-col justify-between p-3.5 rounded-md border transition-colors ${
                    isActive
                      ? 'bg-[#152420] border-emerald-500/70 border-l-4 border-l-emerald-400'
                      : 'bg-[#161f2c] border-white/10 hover:border-white/20'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{pack.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          v{pack.version} · {pack.author} ·{' '}
                          {pack.format === 'default'
                            ? 'Built-in 32×32'
                            : pack.fullAtlasDataUrl
                              ? 'Full Atlas'
                              : `${overrideCount} tile${overrideCount === 1 ? '' : 's'}`}
                        </div>
                      </div>
                      {isActive && (
                        <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1 shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          Active
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 mt-2 leading-snug line-clamp-2">
                      {pack.description}
                    </p>

                    {/* Live Swatch Strip */}
                    {pack.previewSwatches && pack.previewSwatches.length > 0 && (
                      <div className="grid grid-cols-6 gap-1.5 mt-3">
                        {pack.previewSwatches.map((sw) => (
                          <div key={sw.key} className="space-y-0.5 text-center">
                            <img
                              src={sw.dataUrl}
                              alt={sw.label}
                              className="w-full aspect-square rounded-sm border border-white/15 bg-[#0b1017]"
                              style={{ imageRendering: 'pixelated' }}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {pack.warnings && pack.warnings.length > 0 && (
                      <p className="text-[10px] text-amber-300 mt-2">
                        Note: {pack.warnings[0]}
                        {pack.warnings.length > 1 ? ` (+${pack.warnings.length - 1} more)` : ''}
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => setPreviewPack(pack)}
                      className="min-h-[38px] px-2.5 rounded bg-[#223044] hover:bg-[#2d3e57] text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>

                    {isActive ? (
                      !pack.builtIn && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleDeactivate}
                          className="min-h-[38px] flex-1 px-3 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold cursor-pointer"
                        >
                          Deactivate
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleActivate(pack)}
                        className="min-h-[38px] flex-1 px-3 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        Activate
                      </button>
                    )}

                    {!pack.builtIn && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRemove(pack)}
                        aria-label={`Remove ${pack.name}`}
                        className="min-h-[38px] px-2.5 rounded bg-rose-950/70 hover:bg-rose-900 border border-rose-500/35 text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400 mt-4 leading-relaxed">
            Tip: Import a <span className="text-slate-200">.zip</span> containing{' '}
            <span className="text-slate-200">pack.json</span> and block PNGs (like{' '}
            <span className="text-slate-200">grass_top.png</span>,{' '}
            <span className="text-slate-200">diamond_ore.png</span>,{' '}
            <span className="text-slate-200">water.png</span>), or drop a full 8×16 atlas PNG.
            Missing or broken tiles always fall back safely to the Default BLOCKVERSE pack.
          </p>
        </div>
      </div>

      {/* Larger Live Preview Sub-modal */}
      {previewPack && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md bg-[#131c28] border border-white/15 rounded-lg p-4 space-y-3 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-white">{previewPack.name}</h3>
                <p className="text-[11px] text-slate-400">
                  v{previewPack.version} · {previewPack.author} · {previewPack.format.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPack(null)}
                className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {previewPack.previewSwatches.map((sw) => (
                <div key={sw.key} className="bg-[#0b1017] p-2 rounded border border-white/10 text-center">
                  <img
                    src={sw.dataUrl}
                    alt={sw.label}
                    className="w-14 h-14 mx-auto rounded-sm"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <div className="text-[11px] text-slate-200 mt-1.5 font-medium">{sw.label}</div>
                </div>
              ))}
            </div>

            {(previewPack.waterTint || previewPack.skyTint || previewPack.foliageTint) && (
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-300 pt-1">
                {previewPack.waterTint && (
                  <span className="flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-sm border border-white/20"
                      style={{ backgroundColor: previewPack.waterTint }}
                    />
                    Water {previewPack.waterTint}
                  </span>
                )}
                {previewPack.skyTint && (
                  <span className="flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-sm border border-white/20"
                      style={{ backgroundColor: previewPack.skyTint }}
                    />
                    Sky {previewPack.skyTint}
                  </span>
                )}
                {previewPack.foliageTint && (
                  <span className="flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-sm border border-white/20"
                      style={{ backgroundColor: previewPack.foliageTint }}
                    />
                    Foliage {previewPack.foliageTint}
                  </span>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setPreviewPack(null)}
                className="min-h-[38px] px-3 rounded bg-white/10 hover:bg-white/18 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Close
              </button>
              {previewPack.id !== activePackId && (
                <button
                  type="button"
                  onClick={() => {
                    void handleActivate(previewPack);
                    setPreviewPack(null);
                  }}
                  className="min-h-[38px] px-4 rounded bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  Activate Now
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
