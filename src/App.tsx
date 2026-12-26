import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AddonModal } from './components/AddonModal';
import { AuthModal } from './components/AuthModal';
import { CreditsScreen } from './components/CreditsScreen';
import { FriendsModal } from './components/FriendsModal';
import { GameHud } from './components/GameHud';
import { InventoryModal } from './components/InventoryModal';
import { DeathScreen, ExitScreen, MainMenu, PauseMenu } from './components/Menus';
import { MobileControls, RotateLandscapeBanner } from './components/MobileControls';
import { MultiplayerHud } from './components/MultiplayerHud';
import { ActiveMpLaunch, MultiplayerModal } from './components/MultiplayerModal';
import { SettingsModal } from './components/SettingsModal';
import { StationModal } from './components/StationModal';
import { TexturePackModal } from './components/TexturePackModal';
import {
  CURRENT_APP_VERSION,
  V2_VERSION_KEY,
  V2LaunchModal,
} from './components/V2LaunchModal';
import { WardrobeModal } from './components/WardrobeModal';
import { ChestModal, FurnaceModal } from './components/WorkstationModals';
import { testConnection } from './firebase';
import { AddonRecord, loadAllAddons } from './game/addons';
import {
  toAppearancePayload,
  WardrobeStateData,
} from './game/character/cosmeticCatalog';
import { BlockverseEngine } from './game/engine';
import {
  ChatMessagePacket,
  LivePresenceEntry,
  MultiplayerClient,
  RemotePlayerSnapshot,
} from './game/multiplayer/mpClient';
import {
  blockPlayer,
  consumeGoogleRedirectResult,
  loadLocalWardrobe,
  loadUserProfile,
  loadWardrobeForUser,
  saveWardrobeForUser,
  subscribeAuth,
  submitReport,
  UserProfileData,
} from './game/multiplayer/socialService';
import { VoiceManager } from './game/multiplayer/voiceManager';
import {
  loadPrivateWorldEdits,
  savePrivateWorldChunkEdits,
} from './game/multiplayer/worldRegistryService';
import {
  closeTeamOnServer,
  kickTeamMemberOnServer,
  leaveTeamOnServer,
  TeamSnapshotData,
  transferTeamLeaderOnServer,
} from './game/multiplayer/teamService';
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

  // Online Multiplayer, Auth, Wardrobe (main menu only), Friends & Voice state
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const voiceRef = useRef<VoiceManager | null>(null);
  const pendingChunkEditsRef = useRef<Map<string, number>>(new Map());
  const chunkFlushTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authCanTryRedirect, setAuthCanTryRedirect] = useState(false);
  const [wardrobe, setWardrobe] = useState<WardrobeStateData>(() => loadLocalWardrobe());
  const [showAuth, setShowAuth] = useState(false);
  const [showWardrobe, setShowWardrobe] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [inviteJoinCode, setInviteJoinCode] = useState('');
  const [presenceMap, setPresenceMap] = useState<Map<string, LivePresenceEntry>>(() => new Map());

  const [activeMp, setActiveMp] = useState<ActiveMpLaunch | null>(null);
  const [activeTeam, setActiveTeam] = useState<TeamSnapshotData | null>(null);
  const [mpConnState, setMpConnState] = useState<'connected' | 'reconnecting' | 'disconnected'>('connected');
  const [mpPlayers, setMpPlayers] = useState<RemotePlayerSnapshot[]>([]);
  const [mpChat, setMpChat] = useState<ChatMessagePacket[]>([]);
  const [cameraMode, setCameraMode] = useState<'first' | 'third'>('first');
  const [inviteToast, setInviteToast] = useState<string | null>(null);
  const [showV2Modal, setShowV2Modal] = useState<boolean>(() => {
    try {
      return localStorage.getItem(V2_VERSION_KEY) !== CURRENT_APP_VERSION;
    } catch {
      return false;
    }
  });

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
    engine.setLocalAppearance(toAppearancePayload(loadLocalWardrobe()));

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Verify live Firestore connectivity & subscribe to Firebase Auth state
  useEffect(() => {
    void testConnection();
    const mp = new MultiplayerClient();
    mpClientRef.current = mp;
    voiceRef.current = new VoiceManager(mp);

    let cancelled = false;
    void (async () => {
      const res = await consumeGoogleRedirectResult();
      if (cancelled) return;
      if (res.wasRedirectFlow) {
        setShowAuth(true);
        if (res.error) {
          setAuthError(res.error.message);
          setAuthCanTryRedirect(res.error.canTryRedirect);
          setAuthLoading(false);
        } else if (res.user) {
          setFirebaseUser(res.user);
          setAuthError('');
          setAuthCanTryRedirect(false);
        }
      }
    })();

    let authSeq = 0;
    const unsub = subscribeAuth((user) => {
      const seq = ++authSeq;
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAuthLoading(false);
        return;
      }
      setAuthError('');
      setAuthCanTryRedirect(false);
      setAuthLoading(true);
      void (async () => {
        try {
          const [prof, wData] = await Promise.all([
            loadUserProfile(user.uid),
            loadWardrobeForUser(user.uid),
          ]);
          if (cancelled || seq !== authSeq) return;
          setWardrobe(wData);
          engineRef.current?.setLocalAppearance(toAppearancePayload(wData));
          if (prof) {
            setProfile(prof);
            await mp.connectPresence(
              prof.username,
              (entries) => setPresenceMap(entries),
              (inv) => {
                setInviteToast(`${inv.fromUsername} invited you to ${inv.worldName} (${inv.inviteCode})`);
                window.setTimeout(() => setInviteToast(null), 6500);
              }
            );
          } else {
            setProfile(null);
          }
        } catch (err) {
          if (cancelled || seq !== authSeq) return;
          console.warn('[Auth] Hydration warning:', err);
          setAuthError('Could not load your cloud profile. Check your internet connection and Firebase setup.');
        } finally {
          if (!cancelled && seq === authSeq) setAuthLoading(false);
        }
      })();
    });

    return () => {
      cancelled = true;
      unsub();
      if (chunkFlushTimerRef.current) clearInterval(chunkFlushTimerRef.current);
      voiceRef.current?.disable();
      void mp.dispose();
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

  const handleLeaveMultiplayer = useCallback(async () => {
    if (chunkFlushTimerRef.current) {
      clearInterval(chunkFlushTimerRef.current);
      chunkFlushTimerRef.current = null;
    }
    if (activeMp && !activeMp.isPublic && profile && pendingChunkEditsRef.current.size > 0) {
      await savePrivateWorldChunkEdits(activeMp.worldId, profile.uid, pendingChunkEditsRef.current);
      pendingChunkEditsRef.current.clear();
    }
    voiceRef.current?.disable();
    await mpClientRef.current?.leaveWorld();
    engineRef.current?.exitMultiplayerWorld();
    setActiveMp(null);
    setMpPlayers([]);
    setMpChat([]);
    setCameraMode('first');
    engineRef.current?.setScreen('menu');
  }, [activeMp, profile]);

  const handleLaunchMultiplayer = useCallback(
    async (launch: ActiveMpLaunch) => {
      const mp = mpClientRef.current;
      const engine = engineRef.current;
      if (!mp || !engine || !profile) {
        setShowAuth(true);
        return;
      }
      setShowWardrobe(false); // Strictly locked during active survival/multiplayer
      setMpChat([]);
      setMpPlayers([]);
      setCameraMode('first');
      pendingChunkEditsRef.current.clear();

      // Load saved sparse chunk edits for private worlds
      const initialEdits = !launch.isPublic ? await loadPrivateWorldEdits(launch.worldId) : undefined;
      engine.startMultiplayerWorld(launch.seed, launch.gameMode, launch.worldName);
      if (initialEdits) {
        engine.applyServerEditsSnapshot(initialEdits);
      }

      const spawn = engine.getPlayerPositionSnapshot();
      try {
        await mp.joinWorld(
          {
            isPublic: launch.isPublic,
            worldId: launch.worldId,
            worldName: launch.worldName,
            username: profile.username,
            seed: launch.seed,
            gameMode: launch.gameMode,
            pvpEnabled: launch.pvpEnabled,
            difficulty: launch.difficulty,
            maxPlayers: launch.maxPlayers,
            ownerUid: launch.ownerUid,
            moderatorUids: launch.moderatorUids,
            bannedUids: launch.bannedUids,
            spawnX: spawn.x,
            spawnY: spawn.y,
            spawnZ: spawn.z,
            appearance: toAppearancePayload(wardrobe),
            initialEdits,
            teamId: launch.teamId,
            teamCode: launch.teamCode,
          },
          {
            onWorldEditsSnapshot: (edits, meta) => {
              engine.applyServerEditsSnapshot(edits, meta);
              if (meta?.endState) engine.applyRemoteEndState(meta.endState);
            },
            onPortalRegistered: (portal) => engine.upsertRemotePortal(portal),
            onEndFrameFilled: (pkt) =>
              engine.applyRemoteEndFrameFill(pkt.wx, pkt.wy, pkt.wz, pkt.facing),
            onEndPortalLit: (pkt) =>
              engine.applyRemoteEndPortalLit(pkt.portalKey, pkt.centerX, pkt.centerY, pkt.centerZ),
            onEndStateSync: (st) => engine.applyRemoteEndState(st),
            onEndEyeThrown: (pkt) =>
              engine.applyRemoteEyeThrow(pkt.origin, pkt.dir, pkt.willBreak),
            onBlockUpdated: (pkt) => {
              const dim =
                pkt.dimension === 'end'
                  ? 'end'
                  : pkt.dimension === 'void'
                    ? 'void'
                    : pkt.dimension === 'inferno'
                      ? 'inferno'
                      : 'overworld';
              if (pkt.byUid !== profile.uid) {
                engine.applyRemoteBlockEdit(pkt.x, pkt.y, pkt.z, pkt.blockId, dim);
              }
              if (!launch.isPublic && dim === 'overworld') {
                pendingChunkEditsRef.current.set(`${pkt.x},${pkt.y},${pkt.z}`, pkt.blockId);
              }
            },
            onBlockRejected: (pkt) => {
              const dim =
                pkt.dimension === 'end'
                  ? 'end'
                  : pkt.dimension === 'void'
                    ? 'void'
                    : pkt.dimension === 'inferno'
                      ? 'inferno'
                      : 'overworld';
              engine.applyRemoteBlockEdit(pkt.x, pkt.y, pkt.z, pkt.restoreBlockId, dim);
            },
            onChatMessage: (msg) => {
              setMpChat((prev) => [...prev.slice(-79), msg]);
            },
            onTakeDamage: (pkt) => {
              engine.applyServerDamage(pkt.amount, pkt.fromUsername);
            },
            onPositionCorrect: (pos) => {
              engine.applyServerPositionCorrection(pos.x, pos.y, pos.z);
            },
            onKicked: (reason) => {
              setInviteToast(reason || 'Disconnected from session.');
              window.setTimeout(() => setInviteToast(null), 5000);
              setActiveTeam(null);
              void handleLeaveMultiplayer();
            },
            onTeamUpdated: (tm) => {
              setActiveTeam(tm);
            },
            onTeamClosed: (pkt) => {
              setActiveTeam(null);
              setInviteToast(pkt.reason || 'Team session closed.');
              window.setTimeout(() => setInviteToast(null), 5500);
            },
            onConnectionState: (st) => {
              setMpConnState(st);
            },
            onPlayersChange: (players, mySid) => {
              setMpPlayers(players);
              engine.syncRemotePlayers(players, mySid);
              voiceRef.current?.syncPeers(
                players,
                mySid,
                engine.getPlayerPositionSnapshot(),
                engine.getDimension()
              );
            },
            onWorldTime: (t, d) => engine.applyServerTime(t, d),
            onRtcSignal: (pkt) => {
              void voiceRef.current?.handleSignal(pkt.fromSessionId, pkt.signal);
            },
          }
        );

        engine.setMultiplayerHooks({
          onMove: (pkt) => mp.sendMove(pkt),
          onBlockEdit: (x, y, z, blockId, action, prevBlockId, dimension) => {
            mp.sendBlockEdit(x, y, z, blockId, action, prevBlockId, dimension);
            if (!launch.isPublic && dimension === 'overworld') {
              pendingChunkEditsRef.current.set(`${x},${y},${z}`, blockId);
            }
          },
          onPortalEnter: (toDim, x, y, z) => mp.sendPortalEnter(toDim, x, y, z),
          onPortalRegister: (portal) => mp.sendPortalRegister(portal),
          onEndFrameFill: (wx, wy, wz, facing) => mp.sendEndFrameFill(wx, wy, wz, facing),
          onEndPortalLit: (portalKey, cx, cy, cz) => mp.sendEndPortalLit(portalKey, cx, cy, cz),
          onEndCrystalBreak: (index) => mp.sendEndCrystalBreak(index),
          onEndDragonHit: (hp, phase, pos, yaw) => mp.sendEndDragonHit(hp, phase, pos, yaw),
          onEndDragonDefeat: () => mp.sendEndDragonDefeat(),
          onEndEyeThrow: (origin, dir, willBreak) => mp.sendEndEyeThrow(origin, dir, willBreak),
        });

        // Periodically flush private world block deltas to Firestore
        if (chunkFlushTimerRef.current) clearInterval(chunkFlushTimerRef.current);
        if (!launch.isPublic) {
          chunkFlushTimerRef.current = setInterval(() => {
            if (pendingChunkEditsRef.current.size > 0) {
              const snapshot = new Map(pendingChunkEditsRef.current);
              pendingChunkEditsRef.current.clear();
              void savePrivateWorldChunkEdits(launch.worldId, profile.uid, snapshot);
            }
          }, 12000);
        }

        setActiveMp(launch);
        setMpConnState('connected');
        enterPlaying(true);
      } catch (err) {
        console.error('[MP] Join failed:', err);
        engine.exitMultiplayerWorld();
        setWorldLoadError(err instanceof Error ? err.message : 'Unable to connect to multiplayer server.');
        engine.setScreen('menu');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, wardrobe, handleLeaveMultiplayer]
  );

  const handleSaveWardrobe = useCallback(
    async (next: WardrobeStateData) => {
      setWardrobe(next);
      engineRef.current?.setLocalAppearance(toAppearancePayload(next));
      await saveWardrobeForUser(firebaseUser?.uid, next);
    },
    [firebaseUser?.uid]
  );

  const handleSaveAndQuit = () => {
    if (activeMp) {
      void handleLeaveMultiplayer();
      return;
    }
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
            "url('./assets/aistudio/Screenshot_2026-12-09-01-55-16-544_com.openai.chatgpt_d5772fe4.jpg')",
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
          usernameLabel={profile?.username || null}
          onDismissWorldError={() => setWorldLoadError(null)}
          onPlayWorld={(worldId) => void handlePlayWorld(worldId)}
          onDeleteWorld={handleDeleteWorld}
          onNewWorld={handleNewWorld}
          onOpenMultiplayer={() => setShowMultiplayer(true)}
          onOpenWardrobe={() => setShowWardrobe(true)}
          onOpenFriends={() => setShowFriends(true)}
          onOpenAccount={() => setShowAuth(true)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenCredits={() => setShowCredits(true)}
        />
      )}

      {/* One-time Official V2.0 First-Launch Announcement Overlay */}
      {screen === 'menu' && !showCredits && showV2Modal && (
        <V2LaunchModal onDismiss={() => setShowV2Modal(false)} />
      )}

      {/* Subtle incoming world invite toast */}
      {inviteToast && (
        <div className="fixed top-3 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-emerald-400/40 bg-[#0e1318]/92 px-4 py-2 text-xs font-semibold text-emerald-200 shadow-xl backdrop-blur-md">
          {inviteToast}
        </div>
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
            onSkipCinematic={() => engineRef.current?.skipDimensionalTravel()}
          />
          {showRotateNotice && !hud.cinematicActive && (
            <RotateLandscapeBanner
              onTryLock={() => void enterFullscreenAndLandscape()}
              onDismiss={() => setDismissedPortraitBanner(true)}
            />
          )}
          {showTouchControls && !hud.cinematicActive && (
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
          {activeMp && profile && (
            <MultiplayerHud
              worldName={activeMp.worldName}
              isPublic={activeMp.isPublic}
              inviteCode={activeMp.inviteCode}
              connectionState={mpConnState}
              cameraMode={cameraMode}
              players={mpPlayers}
              mySessionId={mpClientRef.current?.sessionId || ''}
              myUid={profile.uid}
              chatMessages={mpChat}
              voiceManager={voiceRef.current}
              onToggleCamera={() => {
                const next = engineRef.current?.toggleCameraPerspective() ?? 'first';
                setCameraMode(next);
              }}
              onWave={() => {
                engineRef.current?.triggerLocalWave();
                mpClientRef.current?.sendWave();
              }}
              onSendChat={(text, channel, toSessionId) =>
                mpClientRef.current?.sendChat(text, channel, toSessionId)
              }
              onModAction={(action, sid) => mpClientRef.current?.sendModAction(action, sid)}
              onBlockPlayer={(uid, uname) => {
                void blockPlayer(profile.uid, uid, uname);
              }}
              onReportPlayer={(uid, uname, cat, details) => {
                void submitReport(profile, uid, uname, activeMp.worldId, cat, details);
              }}
              onLeaveMultiplayer={() => void handleLeaveMultiplayer()}
              activeTeam={activeTeam}
              onLeaveTeam={
                activeTeam
                  ? () => {
                      void leaveTeamOnServer(activeTeam.teamId)
                        .then((res) => {
                          setActiveTeam(null);
                          setInviteToast(
                            res.closed ? 'Team closed and code retired.' : 'You left the team.'
                          );
                          window.setTimeout(() => setInviteToast(null), 4000);
                        })
                        .catch((err) => {
                          setInviteToast(err instanceof Error ? err.message : 'Could not leave team.');
                          window.setTimeout(() => setInviteToast(null), 4000);
                        });
                    }
                  : undefined
              }
              onKickTeamMember={
                activeTeam
                  ? (targetUid) => {
                      void kickTeamMemberOnServer(activeTeam.teamId, targetUid)
                        .then((updated) => setActiveTeam(updated))
                        .catch((err) => {
                          setInviteToast(err instanceof Error ? err.message : 'Could not remove member.');
                          window.setTimeout(() => setInviteToast(null), 4000);
                        });
                    }
                  : undefined
              }
              onTransferTeamLeader={
                activeTeam
                  ? (targetUid) => {
                      void transferTeamLeaderOnServer(activeTeam.teamId, targetUid)
                        .then((updated) => setActiveTeam(updated))
                        .catch((err) => {
                          setInviteToast(err instanceof Error ? err.message : 'Could not transfer leader.');
                          window.setTimeout(() => setInviteToast(null), 4000);
                        });
                    }
                  : undefined
              }
              onCloseTeam={
                activeTeam
                  ? () => {
                      void closeTeamOnServer(activeTeam.teamId)
                        .then(() => {
                          setActiveTeam(null);
                          setInviteToast('Team session closed and code expired.');
                          window.setTimeout(() => setInviteToast(null), 4500);
                        })
                        .catch((err) => {
                          setInviteToast(err instanceof Error ? err.message : 'Could not close team.');
                          window.setTimeout(() => setInviteToast(null), 4000);
                        });
                    }
                  : undefined
              }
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

      {/* Main-Menu-Only 3D Wardrobe Studio */}
      {screen === 'menu' && (
        <WardrobeModal
          open={showWardrobe}
          wardrobe={wardrobe}
          onSaveWardrobe={handleSaveWardrobe}
          onClose={() => setShowWardrobe(false)}
        />
      )}

      {/* Account Sign-In & Unique Username Modal */}
      <AuthModal
        open={showAuth}
        firebaseUser={firebaseUser}
        profile={profile}
        authLoading={authLoading}
        authError={authError}
        canTryRedirect={authCanTryRedirect}
        onClearAuthError={() => {
          setAuthError('');
          setAuthCanTryRedirect(false);
        }}
        onProfileReady={(prof) => {
          setProfile(prof);
          void mpClientRef.current?.connectPresence(
            prof.username,
            (entries) => setPresenceMap(entries),
            (inv) => {
              setInviteToast(`${inv.fromUsername} invited you to ${inv.worldName} (${inv.inviteCode})`);
              window.setTimeout(() => setInviteToast(null), 6500);
            }
          );
        }}
        onSignedOut={() => {
          setProfile(null);
          setAuthError('');
          setAuthCanTryRedirect(false);
          setPresenceMap(new Map());
        }}
        onClose={() => setShowAuth(false)}
      />

      {/* Friends, Invites, Block, Report & Privacy Modal */}
      <FriendsModal
        open={showFriends}
        profile={profile}
        presenceMap={presenceMap}
        onProfileChange={setProfile}
        onAcceptWorldInvite={(code) => {
          setInviteJoinCode(code);
          setShowMultiplayer(true);
        }}
        onRequireAuth={() => setShowAuth(true)}
        onClose={() => setShowFriends(false)}
      />

      {/* Multiplayer Hub: Public Server Browser, Private Worlds & Team Codes */}
      <MultiplayerModal
        open={showMultiplayer}
        profile={profile}
        initialJoinCode={inviteJoinCode}
        activeTeam={activeTeam}
        onTeamChange={setActiveTeam}
        onLaunchMultiplayer={(launch) => void handleLaunchMultiplayer(launch)}
        onInvitePing={(toUid, worldId, worldName, code) =>
          mpClientRef.current?.pingWorldInvite(toUid, worldId, worldName, code)
        }
        onRequireAuth={() => setShowAuth(true)}
        onClose={() => {
          setShowMultiplayer(false);
          setInviteJoinCode('');
        }}
      />
    </div>
  );
}

function screen_orientation(): { lock?: (mode: string) => Promise<void> } | null {
  if (typeof window === 'undefined' || !window.screen) return null;
  return (window.screen as unknown as { orientation?: { lock?: (mode: string) => Promise<void> } })
    .orientation ?? null;
}
