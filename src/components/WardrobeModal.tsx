import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  RotateCcw,
  Save,
  Trash2,
  X,
  Check,
  Sparkles,
  User as UserIcon,
  Layers,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AvatarMode,
  CLASSIC_SKINS,
  COSMETIC_CATEGORIES,
  CosmeticCategory,
  DEFAULT_WARDROBE,
  getCosmeticsByCategory,
  PlayerAnimState,
  rarityColor,
  SavedOutfitPreset,
  SKIN_TONES,
  toAppearancePayload,
  WardrobeStateData,
} from '../game/character/cosmeticCatalog';
import { createPlayerModel, PlayerModelHandle } from '../game/character/playerModel';

interface WardrobeModalProps {
  open: boolean;
  wardrobe: WardrobeStateData;
  onSaveWardrobe: (next: WardrobeStateData) => Promise<void> | void;
  onClose: () => void;
}

const PREVIEW_ANIMS: Array<{ id: PlayerAnimState; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'wave', label: 'Wave' },
];

export const WardrobeModal: React.FC<WardrobeModalProps> = ({
  open,
  wardrobe,
  onSaveWardrobe,
  onClose,
}) => {
  const [draft, setDraft] = useState<WardrobeStateData>(wardrobe);
  const [category, setCategory] = useState<CosmeticCategory>('complete_outfit');
  const [previewAnim, setPreviewAnim] = useState<PlayerAnimState>('idle');
  const [outfitName, setOutfitName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const modelRef = useRef<PlayerModelHandle | null>(null);
  const rotYRef = useRef(0.38);
  const zoomRef = useRef(3.55);
  const animRef = useRef<PlayerAnimState>('idle');
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });

  useEffect(() => {
    if (open) {
      setDraft(wardrobe);
      setStatusMsg('');
    }
  }, [open, wardrobe]);

  useEffect(() => {
    animRef.current = previewAnim;
  }, [previewAnim]);

  // Dedicated 3D Studio turntable viewport
  useEffect(() => {
    if (!open || !mountRef.current) return;
    const container = mountRef.current;
    const width = Math.max(240, container.clientWidth);
    const height = Math.max(220, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c141d');

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 1.15, zoomRef.current);
    camera.lookAt(0, 0.96, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Three-point studio lighting
    const hemi = new THREE.HemisphereLight('#d9f2ff', '#1b2633', 1.25);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight('#fff6e0', 1.85);
    keyLight.position.set(3.2, 5.2, 3.8);
    keyLight.castShadow = true;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#4ade80', 0.85);
    rimLight.position.set(-3.4, 2.6, -2.5);
    scene.add(rimLight);

    // Subtle sunlit voxel plinth
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.18, 0.16, 24),
      new THREE.MeshStandardMaterial({ color: '#182433', roughness: 0.7, metalness: 0.2 })
    );
    plinth.position.y = -0.08;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.02, 32),
      new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);

    const model = createPlayerModel(toAppearancePayload(draft));
    model.setNameVisible(false);
    scene.add(model.root);
    modelRef.current = model;

    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      model.root.rotation.y = rotYRef.current;
      camera.position.z += (zoomRef.current - camera.position.z) * Math.min(1, dt * 10);
      model.updateAnimation(dt, animRef.current, animRef.current === 'run' ? 1.3 : 1);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      model.dispose();
      modelRef.current = null;
      plinth.geometry.dispose();
      (plinth.material as THREE.Material).dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Sync live appearance edits into 3D preview
  useEffect(() => {
    if (modelRef.current) {
      modelRef.current.setAppearance(toAppearancePayload(draft));
    }
  }, [draft]);

  const itemsInCategory = useMemo(() => getCosmeticsByCategory(category), [category]);

  if (!open) return null;

  const commit = async (next: WardrobeStateData, msg?: string) => {
    setDraft(next);
    setSaving(true);
    try {
      await onSaveWardrobe(next);
      if (msg) setStatusMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const setMode = (mode: AvatarMode) => {
    void commit({ ...draft, avatarMode: mode }, mode === 'classic' ? 'Switched to Classic Skins' : 'Switched to Custom Character');
  };

  const equipItem = (cat: CosmeticCategory, itemId: string) => {
    if (cat === 'complete_outfit') {
      const def = itemsInCategory.find((i) => i.id === itemId);
      if (!def?.outfitPreset) return;
      void commit(
        {
          ...draft,
          avatarMode: 'custom',
          equipped: {
            ...def.outfitPreset,
            complete_outfit: itemId,
          },
        },
        `Equipped ${def.name}`
      );
      return;
    }

    const current = draft.equipped[cat];
    const nextEquipped = { ...draft.equipped };
    if (current === itemId) {
      delete nextEquipped[cat];
    } else {
      nextEquipped[cat] = itemId;
      // Mutually exclusive visual slots for clean layering
      if (cat === 'shorts') delete nextEquipped.trousers;
      if (cat === 'trousers') delete nextEquipped.shorts;
      if (cat === 'boots') delete nextEquipped.shoes;
      if (cat === 'shoes') delete nextEquipped.boots;
    }
    delete nextEquipped.complete_outfit;
    void commit({ ...draft, avatarMode: 'custom', equipped: nextEquipped });
  };

  const handleSaveOutfit = () => {
    const label = outfitName.trim() || `Outfit ${draft.outfits.length + 1}`;
    const preset: SavedOutfitPreset = {
      id: `outfit_${Date.now()}`,
      name: label.slice(0, 24),
      avatarMode: draft.avatarMode,
      activeSkinId: draft.activeSkinId,
      skinTone: draft.skinTone,
      equipped: { ...draft.equipped },
    };
    const nextOutfits = [preset, ...draft.outfits].slice(0, 12);
    setOutfitName('');
    void commit({ ...draft, outfits: nextOutfits }, `Saved "${preset.name}"`);
  };

  const handleRenameOutfit = (id: string) => {
    const clean = renameText.trim().slice(0, 24);
    if (!clean) {
      setRenamingId(null);
      return;
    }
    const nextOutfits = draft.outfits.map((o) => (o.id === id ? { ...o, name: clean } : o));
    setRenamingId(null);
    void commit({ ...draft, outfits: nextOutfits }, 'Outfit renamed');
  };

  const handleDeleteOutfit = (id: string) => {
    const nextOutfits = draft.outfits.filter((o) => o.id !== id);
    void commit({ ...draft, outfits: nextOutfits }, 'Outfit removed');
  };

  const handleReset = () => {
    void commit(
      {
        ...draft,
        avatarMode: DEFAULT_WARDROBE.avatarMode,
        activeSkinId: DEFAULT_WARDROBE.activeSkinId,
        skinTone: DEFAULT_WARDROBE.skinTone,
        equipped: { ...DEFAULT_WARDROBE.equipped },
      },
      'Appearance reset to starter explorer'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-4">
      <div className="flex h-full max-h-[96vh] w-full max-w-[1160px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0e1318]/95 text-slate-100 shadow-2xl">
        {/* Top Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <Sparkles className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white">WARDROBE STUDIO</h2>
              <p className="text-[11px] text-slate-400">Main Menu Exclusive · Purely Cosmetic · Official Collections</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {statusMsg && <span className="hidden text-xs text-emerald-400 sm:inline">{statusMsg}</span>}
            {saving && <span className="text-xs text-slate-400">Saving…</span>}
            <button
              onClick={handleReset}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              onClick={onClose}
              aria-label="Close Wardrobe"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/15"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 md:grid-cols-[200px_1fr_310px]">
          {/* Left Rail: Mode & Categories */}
          <aside className="flex shrink-0 gap-2 overflow-x-auto border-b border-white/10 bg-[#0b1015]/80 p-2 md:flex-col md:overflow-x-visible md:overflow-y-auto md:border-r md:border-b-0">
            <div className="flex shrink-0 gap-1 md:grid md:grid-cols-2">
              <button
                onClick={() => setMode('custom')}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                  draft.avatarMode === 'custom'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Custom
              </button>
              <button
                onClick={() => setMode('classic')}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                  draft.avatarMode === 'classic'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <UserIcon className="h-3.5 w-3.5" />
                Skins
              </button>
            </div>

            {draft.avatarMode === 'custom' && (
              <div className="flex gap-1 md:flex-col md:pt-1">
                {COSMETIC_CATEGORIES.map((c) => {
                  const active = category === c.id;
                  const equippedCount = draft.equipped[c.id] ? 1 : 0;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setCategory(c.id)}
                      className={`flex min-h-[38px] shrink-0 items-center justify-between rounded-lg px-3 text-left text-xs font-medium whitespace-nowrap transition ${
                        active
                          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/50'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span>{c.label}</span>
                      {equippedCount > 0 && <span className="ml-2 h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Center: Interactive 3D Character Viewport */}
          <section className="relative flex min-h-[240px] flex-col bg-[#0c141d]">
            <div
              ref={mountRef}
              onPointerDown={(e) => {
                dragRef.current = { active: true, lastX: e.clientX };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.lastX;
                dragRef.current.lastX = e.clientX;
                rotYRef.current += dx * 0.014;
              }}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              onWheel={(e) => {
                zoomRef.current = Math.max(2.2, Math.min(5.2, zoomRef.current + e.deltaY * 0.002));
              }}
              className="min-h-0 flex-1 cursor-grab touch-none active:cursor-grabbing"
            />

            {/* Bottom Viewport Controls */}
            <div className="flex items-center justify-between border-t border-white/10 bg-[#0b1015]/85 px-3 py-2">
              <div className="flex items-center gap-1">
                {PREVIEW_ANIMS.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setPreviewAnim(a.id)}
                    className={`min-h-[34px] rounded-md px-2.5 text-xs font-medium transition ${
                      previewAnim === a.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    zoomRef.current = Math.max(2.2, zoomRef.current - 0.35);
                  }}
                  aria-label="Zoom in"
                  className="flex h-9 w-9 items-center justify-center rounded-md bg-white/5 text-slate-200 hover:bg-white/15"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  onClick={() => {
                    zoomRef.current = Math.min(5.2, zoomRef.current + 0.35);
                  }}
                  aria-label="Zoom out"
                  className="flex h-9 w-9 items-center justify-center rounded-md bg-white/5 text-slate-200 hover:bg-white/15"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>

          {/* Right Panel: Catalogue Items & Saved Outfits */}
          <aside className="flex min-h-0 flex-col border-t border-white/10 bg-[#0b1015]/90 md:border-t-0 md:border-l">
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {draft.avatarMode === 'classic' ? (
                <div className="space-y-2">
                  <h3 className="font-display text-xs font-bold tracking-wider text-slate-300 uppercase">
                    Classic Skins (64×64)
                  </h3>
                  <div className="grid grid-cols-1 gap-2">
                    {CLASSIC_SKINS.map((skin) => {
                      const selected = draft.activeSkinId === skin.id;
                      return (
                        <button
                          key={skin.id}
                          onClick={() => void commit({ ...draft, activeSkinId: skin.id }, `Equipped ${skin.name}`)}
                          className={`flex items-center gap-3 rounded-lg border p-2.5 text-left transition ${
                            selected
                              ? 'border-emerald-400/70 bg-emerald-500/15'
                              : 'border-white/10 bg-white/5 hover:bg-white/10'
                          }`}
                        >
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/15"
                            style={{ backgroundColor: skin.shirtColor }}
                          >
                            <div
                              className="h-5 w-5 rounded-sm"
                              style={{ backgroundColor: skin.skinTone }}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-semibold text-white">{skin.name}</span>
                              <span className="text-[10px] font-semibold uppercase" style={{ color: rarityColor(skin.rarity) }}>
                                {skin.rarity}
                              </span>
                            </div>
                            <p className="truncate text-[11px] text-slate-400">{skin.description}</p>
                          </div>
                          {selected && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Skin Tone Swatches */}
                  <div>
                    <h3 className="mb-1.5 font-display text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      Skin Tone
                    </h3>
                    <div className="flex items-center gap-2">
                      {SKIN_TONES.map((t) => (
                        <button
                          key={t.id}
                          title={t.name}
                          onClick={() => void commit({ ...draft, skinTone: t.hex })}
                          className={`h-7 w-7 rounded-full border-2 transition ${
                            draft.skinTone === t.hex ? 'scale-110 border-emerald-400' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: t.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Active Category Items */}
                  <div>
                    <h3 className="mb-1.5 font-display text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      {COSMETIC_CATEGORIES.find((c) => c.id === category)?.label}
                    </h3>
                    <div className="grid grid-cols-1 gap-2">
                      {itemsInCategory.map((item) => {
                        const equipped = draft.equipped[category] === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => equipItem(category, item.id)}
                            className={`flex items-center gap-2.5 rounded-lg border p-2.5 text-left transition ${
                              equipped
                                ? 'border-emerald-400/70 bg-emerald-500/15'
                                : 'border-white/10 bg-white/5 hover:bg-white/10'
                            }`}
                          >
                            <div
                              className="h-9 w-9 shrink-0 rounded-md border border-white/15"
                              style={{
                                background: item.accentColor || item.secondaryColor
                                  ? `linear-gradient(135deg, ${item.primaryColor} 55%, ${item.accentColor || item.secondaryColor} 100%)`
                                  : item.primaryColor,
                              }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-semibold text-white">{item.name}</span>
                                <span
                                  className="text-[10px] font-semibold uppercase"
                                  style={{ color: rarityColor(item.rarity) }}
                                >
                                  {item.rarity}
                                </span>
                              </div>
                              <p className="truncate text-[11px] text-slate-400">{item.description}</p>
                            </div>
                            {equipped && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Saved Outfits */}
              <div className="mt-4 border-t border-white/10 pt-3">
                <h3 className="mb-2 font-display text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Saved Outfits ({draft.outfits.length}/12)
                </h3>
                <div className="mb-2 flex gap-1.5">
                  <input
                    value={outfitName}
                    onChange={(e) => setOutfitName(e.target.value)}
                    placeholder="New outfit name…"
                    maxLength={24}
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400/60 focus:outline-none"
                  />
                  <button
                    onClick={handleSaveOutfit}
                    className="flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                </div>
                <div className="space-y-1.5">
                  {draft.outfits.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5"
                    >
                      {renamingId === o.id ? (
                        <input
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          onBlur={() => handleRenameOutfit(o.id)}
                          onKeyDown={(e) => e.key === 'Enter' && handleRenameOutfit(o.id)}
                          autoFocus
                          maxLength={24}
                          className="min-w-0 flex-1 rounded bg-slate-900 px-2 py-1 text-xs text-white focus:outline-none"
                        />
                      ) : (
                        <button
                          onClick={() =>
                            void commit(
                              {
                                ...draft,
                                avatarMode: o.avatarMode,
                                activeSkinId: o.activeSkinId,
                                skinTone: o.skinTone,
                                equipped: { ...o.equipped },
                              },
                              `Loaded "${o.name}"`
                            )
                          }
                          className="min-w-0 flex-1 truncate text-left text-xs font-medium text-slate-100 hover:text-emerald-300"
                        >
                          {o.name}
                        </button>
                      )}
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          onClick={() => {
                            setRenamingId(o.id);
                            setRenameText(o.name);
                          }}
                          className="px-1.5 py-1 text-[10px] text-slate-400 hover:text-white"
                        >
                          Rename
                        </button>
                        <button
                          onClick={() => handleDeleteOutfit(o.id)}
                          aria-label={`Delete ${o.name}`}
                          className="p-1 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
