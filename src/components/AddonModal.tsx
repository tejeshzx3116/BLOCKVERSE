import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Check,
  ChevronDown,
  ChevronUp,
  Puzzle,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AddonCategory,
  AddonRecord,
  removeAddon,
  saveImportedAddon,
  setAddonEnabled,
  validateAndNormalizeAddonJson,
} from '../game/addons';

interface AddonModalProps {
  addons: AddonRecord[];
  onAddonsChanged: (next: AddonRecord[]) => void;
  onClose: () => void;
}

const FILTER_TABS: Array<{ id: 'all' | AddonCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'mobs', label: 'Mobs' },
  { id: 'blocks', label: 'Blocks & Items' },
  { id: 'audio', label: 'Audio & Motion' },
  { id: 'structures', label: 'Structures' },
];

export const AddonModal: React.FC<AddonModalProps> = ({
  addons,
  onAddonsChanged,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<'all' | AddonCategory>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const visibleAddons =
    filter === 'all' ? addons : addons.filter((a) => a.categories.includes(filter));

  const handleToggle = async (addon: AddonRecord) => {
    setError(null);
    const updated = await setAddonEnabled(addon, !addon.enabled);
    const next = addons.map((a) => (a.id === addon.id ? updated : a));
    onAddonsChanged(next);
    setNotice(
      `${updated.name} ${updated.enabled ? 'enabled' : 'disabled'}.${
        updated.categories.includes('structures') && updated.enabled
          ? ' Structures appear in newly generated chunks.'
          : ''
      }`
    );
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setNotice(null);
    if (file.size > 2 * 1024 * 1024) {
      setError('Add-on JSON must be under 2 MB.');
      return;
    }

    try {
      const text = await file.text();
      const res = validateAndNormalizeAddonJson(text, file.name);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      await saveImportedAddon(res.addon);
      onAddonsChanged([...addons, res.addon]);
      setNotice(`Imported add-on "${res.addon.name}" and saved offline.`);
    } catch {
      setError('Could not read the selected JSON file.');
    }
  };

  const handleRemove = async (addon: AddonRecord) => {
    if (addon.builtIn) return;
    await removeAddon(addon.id);
    const next = addons.filter((a) => a.id !== addon.id);
    onAddonsChanged(next);
    setNotice(`Removed "${addon.name}".`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#111822] border border-white/15 rounded-lg overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Puzzle className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
                Add-on Manager
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Custom mobs, blocks, audio presets, animations & structures saved offline
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-3 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Import JSON</span>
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

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-white/10 overflow-x-auto shrink-0">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[34px] px-3 rounded text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#1a2433] text-slate-300 hover:bg-[#243246]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Notices */}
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

        {/* Add-on List */}
        <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-2.5">
          {visibleAddons.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <Boxes className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm text-slate-300">No add-ons in this category yet.</p>
              <p className="text-xs text-slate-400">Import a JSON add-on manifest to expand this category.</p>
            </div>
          ) : (
            visibleAddons.map((addon) => {
              const isExpanded = expandedId === addon.id;
              return (
                <div
                  key={addon.id}
                  className={`rounded-md border transition-colors ${
                    addon.enabled
                      ? 'bg-[#15221f] border-emerald-500/55 border-l-4 border-l-emerald-400'
                      : 'bg-[#161f2c] border-white/10'
                  }`}
                >
                  <div className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white truncate">{addon.name}</span>
                        <span className="text-[11px] text-slate-400 font-mono-num">
                          v{addon.version} · {addon.author} · {addon.builtIn ? 'Starter' : 'Imported'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 leading-snug">{addon.description}</p>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {addon.categories
                          .map((c) =>
                            c === 'mobs'
                              ? `${addon.mobs?.length ?? 0} Mob(s)`
                              : c === 'blocks'
                                ? `${addon.blocks?.length ?? 0} Block(s)`
                                : c === 'structures'
                                  ? `${addon.structures?.length ?? 0} Structure(s)`
                                  : 'Audio & Motion'
                          )
                          .join(' · ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : addon.id)}
                        className="min-h-[38px] px-2.5 rounded bg-[#223044] hover:bg-[#2c3d56] text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        <span className="hidden sm:inline">Details</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(addon)}
                        className={`min-h-[38px] min-w-[68px] px-3 rounded text-xs font-bold transition-colors cursor-pointer ${
                          addon.enabled
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                            : 'bg-[#253245] hover:bg-[#314159] text-slate-200'
                        }`}
                      >
                        {addon.enabled ? 'Enabled' : 'Off'}
                      </button>
                      {!addon.builtIn && (
                        <button
                          type="button"
                          onClick={() => handleRemove(addon)}
                          aria-label={`Remove ${addon.name}`}
                          className="min-h-[38px] px-2.5 rounded bg-rose-950/70 hover:bg-rose-900 border border-rose-500/35 text-rose-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300">
                      {addon.mobs && addon.mobs.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold text-emerald-300 mb-1">Custom Creatures</div>
                          <ul className="space-y-1">
                            {addon.mobs.map((m) => (
                              <li key={m.id} className="flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                                  style={{ backgroundColor: m.tintColor }}
                                />
                                <span className="truncate">
                                  {m.displayName} ({m.hostile ? 'Hostile' : 'Passive'} · {m.maxHp} HP)
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {addon.blocks && addon.blocks.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold text-amber-300 mb-1">Custom Blocks</div>
                          <ul className="space-y-1">
                            {addon.blocks.map((b) => (
                              <li key={b.key} className="flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                                  style={{ backgroundColor: b.color }}
                                />
                                <span>{b.displayName}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {addon.structures && addon.structures.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold text-sky-300 mb-1">World Structures</div>
                          <ul className="space-y-1">
                            {addon.structures.map((s) => (
                              <li key={s.id}>
                                {s.displayName} ({s.biomes.join(', ')})
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {(addon.audio || addon.animations || addon.rules) && (
                        <div>
                          <div className="text-[11px] font-semibold text-violet-300 mb-1">Audio, Motion & Rules</div>
                          <div className="space-y-0.5 text-[11px] text-slate-300">
                            {addon.audio && (
                              <div>Sound pitch {addon.audio.pitchMultiplier.toFixed(2)}×</div>
                            )}
                            {addon.animations && (
                              <div>Creature motion {addon.animations.walkSpeedMult.toFixed(2)}×</div>
                            )}
                            {addon.rules?.fireflyGlow && <div>Ambient dusk fireflies enabled</div>}
                            {addon.rules?.bonusOreDropChance ? (
                              <div>Bonus ore chance +{Math.round(addon.rules.bonusOreDropChance * 100)}%</div>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          <p className="text-[11px] text-slate-400 pt-2 leading-relaxed">
            Disabling or removing an add-on never corrupts existing world saves, inventories, or
            any of the 16 crafting and utility stations.
          </p>
        </div>
      </div>
    </div>
  );
};
