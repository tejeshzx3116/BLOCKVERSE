import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AddonModal } from './components/AddonModal';
import { CreditsScreen } from './components/CreditsScreen';
import { GameHud } from './components/GameHud';
import { InventoryModal } from './components/InventoryModal';
import { DeathScreen, ExitScreen, MainMenu, PauseMenu } from './components/Menus';
import { MobileControls, RotateLandscapeBanner } from './components/MobileControls';
import { SettingsModal } from './components/SettingsModal';
import { StationModal } from './components/StationModal';
import { TexturePackModal } from './components/TexturePackModal';
import { ChestModal, FurnaceModal } from './components/WorkstationModals';
import { AddonRecord, loadAllAddons } from './game/addons';
import { BlockverseEngine } from './game/engine';
import {
  createEmptyEquipment,
  createStarterInventory,
  deleteWorldById,
  getActiveWorldId,
  hydrateWorldsFromIdb,
  listSavedWorlds,
  loadSettings,
  loadWorldByIdAsync,
  saveSettings,
  setActiveWorldId as persistActiveWorldId,
} from './game/storage';
import {
  DEFAULT_PACK_ID,
  getAllTexturePacks,
  getDefaultTexturePack,
  TexturePackRecord,
} from './game/texturePacks';
import { GameMode, GameScreen, GameSettings, HudSnapshot, WorldSummary } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  gameMode: 'survival',
  isFlying: false,
  health: 20,
  maxHealth: 20,
  hunger: 20,
  maxHunger: 20,
  oxygen: 10,
  maxOxygen: 10,
  isBurning: false,
  armorDefense: 0,
  xp: 0,
  xpToNext: 20,
  level: 1,
  selectedHotbar: 0,
  inventory: createStarterInventory(),
  equipment: createEmptyEquipment(),
  activeEffects: [],
  position: { x: 0, y: 20, z: 0 },
  compassHeading: 'N',
  biome: 'Plains',
  dayCount: 1,
  timeOfDay: 0.34,
  timeLabel: 'Day',
  isRaining: false,
  isUnderwater: false,
  isCrouching: false,
  isSprinting: false,
  isGliding: false,
  pointerLocked: false,
  miningProgress: 0,
  targetBlockName: null,
  targetBlockInteractHint: null,
  targetCreatureName: null,
  targetCreatureHp: null,
  targetCreatureMaxHp: null,
  targetCreatureInteractHint: null,
  ridingMobName: null,
  activeChestPos: null,
  activeChestSlots: null,
  activeFurnacePos: null,
  activeFurnace: null,
  activeStationPos: null,
  activeStationType: null,
  activeStation: null,
  activeBookshelfCount: 0,
  deathCause: null,
  deathMessage: null,
  fps: 60,
  loadedChunks: 0,
  toastMessage: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BlockverseEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [screen, setScreen] = useState<GameScreen>('menu');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showSettings, setShowSettings] = useState(false);
  const [showTexturePacks, setShowTexturePacks] = useState(false);
  const [showAddons, setShowAddons] = useState(false);
  const [texturePacks, setTexturePacks] = useState<TexturePackRecord[]>(() => [
    getDefaultTexturePack(),
  ]);
  const [addons, setAddons] = useState<AddonRecord[]>([]);
  const [showCredits, setShowCredits] = useState(false);
  const [menuSceneReady, setMenuSceneReady] = useState(false);
  const [damageFlash, setDamageFlash] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [worlds, setWorlds] = useState<WorldSummary[]>(() => listSavedWorlds());
  const [activeWorldId, setActiveWorldId] = useState<string | null>(() => getActiveWorldId());
  const [worldLoadError, setWorldLoadError] = useState<string | null>(null);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [orientationLockFailed, setOrientationLockFailed] = useState(false);
  const [dismissedPortraitBanner, setDismissedPortraitBanner] = useState(false);

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }, []);

  const showTouchControls =
    settings.touchMode === 'on' || (settings.touchMode === 'auto' && isTouchDevice);

  // Request fullscreen + landscape orientation lock directly within the user gesture
  const enterFullscreenAndLandscape = useCallback(async () => {
    try {
      const docEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (!document.fullscreenElement) {
        if (typeof docEl.requestFullscreen === 'function') {
          await docEl.requestFullscreen();
        } else if (typeof docEl.webkitRequestFullscreen === 'function') {
          await Promise.resolve(docEl.webkitRequestFullscreen());
        }
      }
    } catch {
      // Fullscreen may be blocked by browser policy or embedded iframe permissions
    }

    let lockSucceeded = false;
    try {
      const orientation = screen_orientation();
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
        lockSucceeded = true;
      }
    } catch {
      lockSucceeded = false;
    }

    const portraitNow = window.innerHeight > window.innerWidth;
    setIsPortrait(portraitNow);
    if (!portraitNow || lockSucceeded) {
      setOrientationLockFailed(false);
      setDismissedPortraitBanner(false);
    } else {
      setOrientationLockFailed(true);
    }
  }, []);

  // Track viewport orientation & fullscreen changes cleanly without breaking immersion
  useEffect(() => {
    const checkOrientation = () => {
      const portrait = window.innerHeight > window.innerWidth;
      setIsPortrait(portrait);
      if (!portrait) {
        setOrientationLockFailed(false);
        setDismissedPortraitBanner(false);
      }
    };
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    document.addEventListener('fullscreenchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      document.removeEventListener('fullscreenchange', checkOrientation);
    };
  }, []);

  // Mount Three.js engine once inside isolated container ref
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new BlockverseEngine(container, loadSettings(), {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onScreenChange: (nextScreen) => {
        setScreen(nextScreen);
        if (nextScreen === 'menu') {
          setWorlds(listSavedWorlds());
          setActiveWorldId(getActiveWorldId());
        }
      },
      onDamageFlash: () => {
        setDamageFlash(true);
        window.setTimeout(() => setDamageFlash(false), 260);
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
      onMenuSceneReady: () => {
        setMenuSceneReady(true);
      },
    });

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Hydrate offline IndexedDB texture packs, add-ons, and mirrored world backups
  useEffect(() => {
    void getAllTexturePacks().then((loaded) => {
      setTexturePacks(loaded);
    });
    void loadAllAddons().then((loaded) => {
      setAddons(loaded);
    });
    void hydrateWorldsFromIdb().then((merged) => {
      setWorlds(merged);
      setActiveWorldId(getActiveWorldId());
    });
  }, []);

  const refreshWorlds = useCallback(() => {
    setWorlds(listSavedWorlds());
    setActiveWorldId(getActiveWorldId());
  }, []);

  const handleActivateTexturePack = useCallback(
    async (pack: TexturePackRecord) => {
      await engineRef.current?.applyTexturePack(pack, true);
      setSettings((prev) => {
        const next = { ...prev, activeTexturePackId: pack.id };
        saveSettings(next);
        return next;
      });
    },
    []
  );

  const handleAddonsChanged = useCallback((next: AddonRecord[]) => {
    setAddons(next);
    engineRef.current?.applyAddonsList(next, true);
  }, []);

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  };

  const enterPlaying = (requestFullscreenMode: boolean) => {
    setShowCredits(false);
    engineRef.current?.setScreen('playing');
    if (requestFullscreenMode) {
      void enterFullscreenAndLandscape();
    }
    if (!showTouchControls) {
      engineRef.current?.requestPointerLock();
    }
  };

  const handlePlayWorld = async (worldId: string) => {
    setWorldLoadError(null);
    const res = await loadWorldByIdAsync(worldId);
    if (!res.data) {
      setWorldLoadError(
        res.error ||
          'This world could not be loaded. Its save data has been preserved safely.'
      );
      refreshWorlds();
      return;
    }
    engineRef.current?.loadWorldFromSave(res.data);
    persistActiveWorldId(worldId);
    setActiveWorldId(worldId);
    refreshWorlds();
    enterPlaying(true);
  };

  const handleNewWorld = (
    seed: number | undefined,
    mode: GameMode,
    name: string | undefined
  ) => {
    setWorldLoadError(null);
    engineRef.current?.createNewWorld(seed, mode, name, true);
    engineRef.current?.saveNow(false);
    refreshWorlds();
    enterPlaying(true);
  };

  const handleDeleteWorld = (worldId: string) => {
    setWorldLoadError(null);
    deleteWorldById(worldId);
    refreshWorlds();
  };

  const handleChangeGameMode = (mode: GameMode) => {
    engineRef.current?.setGameMode(mode, true);
    refreshWorlds();
  };

  // Stay in fullscreen and landscape when resuming from pause/inventory/workstations
  const handleResume = () => {
    enterPlaying(false);
  };

  const handleSaveAndQuit = () => {
    engineRef.current?.saveNow(false);
    refreshWorlds();
    engineRef.current?.setScreen('menu');
  };

  const sampleMapPixels = useCallback(
    (centerX: number, centerZ: number, scale: number, size: number) =>
      engineRef.current?.sampleMapPixels(centerX, centerZ, scale, size) ?? [],
    []
  );

  // Show rotate-device banner ONLY when automatic orientation locking genuinely fails in portrait
  const showRotateNotice =
    showTouchControls &&
    isPortrait &&
    orientationLockFailed &&
    !dismissedPortraitBanner &&
    screen === 'playing';

  const showMenuFallbackBackdrop =
    (screen === 'menu' || screen === 'exited') && (!menuSceneReady || contextLost);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#6cc6f4]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Cropped reference landscape fallback (instant first paint & WebGL safety net — never shows black bars) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-500 ${
          showMenuFallbackBackdrop ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          backgroundColor: '#72cbf6',
          backgroundImage:
            "url('/assets/aistudio/Screenshot_2026-12-09-01-55-16-544_com.openai.chatgpt_d5772fe4.jpg')",
          backgroundPosition: 'center center',
          backgroundRepeat: 'no-repeat',
          backgroundSize: 'max(100vw, 185vh) auto',
        }}
      />

      {/* WebGL Context Lost Safety Overlay (during active gameplay) */}
      {contextLost && screen !== 'menu' && screen !== 'exited' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1318]/95 p-6 text-center">
          <div className="max-w-sm space-y-3">
            <h2 className="font-display text-xl font-bold text-white">Graphics Context Interrupted</h2>
            <p className="text-sm text-slate-300">
              Restoring WebGL renderer. Your world data is safe.
            </p>
          </div>
        </div>
      )}

      {/* Main Menu */}
      {screen === 'menu' && !showCredits && (
        <MainMenu
          worlds={worlds}
          activeWorldId={activeWorldId}
          worldLoadError={worldLoadError}
          onDismissWorldError={() => setWorldLoadError(null)}
          onPlayWorld={(worldId) => void handlePlayWorld(worldId)}
          onDeleteWorld={handleDeleteWorld}
          onNewWorld={handleNewWorld}
          onOpenSettings={() => setShowSettings(true)}
          onOpenCredits={() => setShowCredits(true)}
        />
      )}

      {/* Official Creator Credits Screen */}
      {screen === 'menu' && showCredits && (
        <CreditsScreen onBack={() => setShowCredits(false)} />
      )}

      {/* Active Gameplay HUD, Fallback Portrait Notice & Touch Controls */}
      {screen === 'playing' && (
        <>
          <GameHud
            hud={hud}
            settings={settings}
            showTouchControls={showTouchControls}
            damageFlash={damageFlash}
            onSelectHotbar={(idx) => engineRef.current?.selectHotbar(idx)}
            onOpenInventory={() => engineRef.current?.setScreen('inventory')}
            onOpenPause={() => {
              engineRef.current?.saveNow(false);
              engineRef.current?.setScreen('paused');
            }}
          />
          {showRotateNotice && (
            <RotateLandscapeBanner
              onTryLock={() => void enterFullscreenAndLandscape()}
              onDismiss={() => setDismissedPortraitBanner(true)}
            />
          )}
          {showTouchControls && (
            <MobileControls
              gameMode={hud.gameMode}
              isFlying={hud.isFlying}
              isCrouching={hud.isCrouching}
              onJoystick={(x, y) => engineRef.current?.setJoystickInput(x, y)}
              onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
              onAction={(action, active) => engineRef.current?.setTouchAction(action, active)}
              onToggleFlight={() => engineRef.current?.toggleFlight()}
              onPlaceOrUse={() => engineRef.current?.triggerPlaceOrUse()}
            />
          )}
        </>
      )}

      {/* Inventory (2x2) & Crafting Table (3x3) Modal */}
      {(screen === 'inventory' || screen === 'crafting_table') && (
        <InventoryModal
          mode={screen}
          gameMode={hud.gameMode}
          inventory={hud.inventory}
          equipment={hud.equipment}
          armorDefense={hud.armorDefense}
          selectedHotbar={hud.selectedHotbar}
          onMoveOrSwap={(from, to, split) => engineRef.current?.moveOrSwapSlot(from, to, split)}
          onQuickTransfer={(addr) => engineRef.current?.quickEquipOrTransfer(addr)}
          onDropSlot={(slotIdx, single) => engineRef.current?.dropPlayerSlot(slotIdx, single)}
          onEatSlot={(slotIdx) => engineRef.current?.eatSlotItem(slotIdx)}
          onTakeOneItem={(item) => engineRef.current?.takeOneItemFromPlayer(item) ?? null}
          onReturnSlot={(slot) => engineRef.current?.returnSlotToPlayer(slot)}
          onCompleteCraft={(item, count, xp) => engineRef.current?.completeGridCraft(item, count, xp)}
          onGiveCreativeItem={(item, count) => engineRef.current?.giveCreativeItem(item, count)}
          onGiveCreativeItemToSlot={(item, slotIdx, count) =>
            engineRef.current?.giveCreativeItemToSlot(item, slotIdx, count)
          }
          onClearCreativeSlot={(slotIdx) => engineRef.current?.clearCreativeSlot(slotIdx)}
          onClearCreativeRow={(rowIdx) => engineRef.current?.clearCreativeRow(rowIdx)}
          onClearCreativeHotbar={() => engineRef.current?.clearCreativeHotbar()}
          onSwapOffhand={(slotIdx) => engineRef.current?.swapOffhandWithSlot(slotIdx)}
          onClose={handleResume}
        />
      )}

      {/* Furnace Smelting Modal */}
      {screen === 'furnace' && hud.activeFurnace && (
        <FurnaceModal
          furnace={hud.activeFurnace}
          inventory={hud.inventory}
          onMoveOrSwap={(from, to, split) => engineRef.current?.moveOrSwapSlot(from, to, split)}
          onQuickTransfer={(addr) => engineRef.current?.quickEquipOrTransfer(addr)}
          onClose={handleResume}
        />
      )}

      {/* Storage Chest Modal */}
      {screen === 'chest' && hud.activeChestSlots && (
        <ChestModal
          chestSlots={hud.activeChestSlots}
          inventory={hud.inventory}
          onMoveOrSwap={(from, to, split) => engineRef.current?.moveOrSwapSlot(from, to, split)}
          onQuickTransfer={(addr) => engineRef.current?.quickEquipOrTransfer(addr)}
          onClose={handleResume}
        />
      )}

      {/* Unified Utility & Crafting Stations Modal */}
      {screen === 'station' && hud.activeStationType && (
        <StationModal
          stationType={hud.activeStationType}
          station={hud.activeStation}
          inventory={hud.inventory}
          gameMode={hud.gameMode}
          playerLevel={hud.level}
          bookshelfCount={hud.activeBookshelfCount}
          playerPos={hud.position}
          sampleMapPixels={sampleMapPixels}
          onPlaceFromPlayer={(idx, key, split) =>
            engineRef.current?.stationPlaceFromPlayer(idx, key, split)
          }
          onTakeToPlayer={(key) => engineRef.current?.stationTakeToPlayer(key)}
          onSwapInternal={(fromKey, toKey) =>
            engineRef.current?.stationSwapInternal(fromKey, toKey)
          }
          onSelectStonecutter={(idx, recipeId) =>
            engineRef.current?.selectStonecutterRecipe(idx, recipeId)
          }
          onConfirmSmithing={(t, b, m) => engineRef.current?.confirmSmithing(t, b, m)}
          onToggleCrafterLock={(idx) => engineRef.current?.toggleCrafterLock(idx)}
          onTriggerCrafter={() => engineRef.current?.triggerCrafter()}
          onConfirmAnvil={(rename) => engineRef.current?.confirmAnvil(rename)}
          onConfirmGrindstone={() => engineRef.current?.confirmGrindstone()}
          onConfirmEnchant={(offerIdx) => engineRef.current?.confirmEnchant(offerIdx)}
          onConfirmLoom={(pattern, color) => engineRef.current?.confirmLoom(pattern, color)}
          onCartographyAction={(action) => engineRef.current?.cartographyAction(action)}
          onComposterAdd={(idx) => engineRef.current?.composterAddItem(idx)}
          onComposterCollect={() => engineRef.current?.composterCollect()}
          onCauldronAction={(action) => engineRef.current?.cauldronAction(action)}
          onClose={handleResume}
        />
      )}

      {/* Pause Menu (stays in fullscreen and landscape) */}
      {screen === 'paused' && (
        <PauseMenu
          gameMode={hud.gameMode}
          onResume={handleResume}
          onSave={() => {
            engineRef.current?.saveNow(true);
            refreshWorlds();
          }}
          onOpenSettings={() => setShowSettings(true)}
          onRespawn={() => engineRef.current?.respawnPlayer()}
          onSaveAndQuit={handleSaveAndQuit}
        />
      )}

      {/* Death Screen with Exact Fatal Cause */}
      {screen === 'dead' && (
        <DeathScreen
          deathMessage={hud.deathMessage}
          onRespawn={() => engineRef.current?.respawnPlayer()}
          onMainMenu={handleSaveAndQuit}
        />
      )}

      {/* Exit Screen */}
      {screen === 'exited' && (
        <ExitScreen onReturnToTitle={() => engineRef.current?.setScreen('menu')} />
      )}

      {/* Global Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          gameMode={hud.gameMode}
          canSwitchGameMode={(screen !== 'menu' && screen !== 'exited') || worlds.length > 0}
          resolvedQuality={hud.resolvedQuality}
          graphicsSummary={hud.graphicsSummary}
          currentFps={hud.fps}
          activePackName={
            texturePacks.find((p) => p.id === (settings.activeTexturePackId || DEFAULT_PACK_ID))
              ?.name ?? 'BLOCKVERSE Default'
          }
          activeAddonCount={addons.filter((a) => a.enabled).length}
          onChangeGameMode={handleChangeGameMode}
          onChange={handleSettingsChange}
          onRequestGyroPermission={() =>
            engineRef.current?.requestGyroPermission() ?? Promise.resolve(false)
          }
          onOpenTexturePacks={() => {
            setShowSettings(false);
            setShowTexturePacks(true);
          }}
          onOpenAddons={() => {
            setShowSettings(false);
            setShowAddons(true);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Offline Texture Pack Manager Modal */}
      {showTexturePacks && (
        <TexturePackModal
          packs={texturePacks}
          activePackId={settings.activeTexturePackId || DEFAULT_PACK_ID}
          onPacksChanged={setTexturePacks}
          onActivatePack={handleActivateTexturePack}
          onClose={() => setShowTexturePacks(false)}
        />
      )}

      {/* Offline Add-on Manager Modal */}
      {showAddons && (
        <AddonModal
          addons={addons}
          onAddonsChanged={handleAddonsChanged}
          onClose={() => setShowAddons(false)}
        />
      )}
    </div>
  );
}

function screen_orientation(): { lock?: (mode: string) => Promise<void> } | null {
  if (typeof window === 'undefined' || !window.screen) return null;
  return (window.screen as unknown as { orientation?: { lock?: (mode: string) => Promise<void> } })
    .orientation ?? null;
}
