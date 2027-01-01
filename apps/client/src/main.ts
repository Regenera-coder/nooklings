import * as Phaser from 'phaser';
import { content as releasedSeries1, contentWithSeries2, LIVING_ROOM_ID } from '@nooklings/content';
import { RoomScene, type SceneCallbacks } from './game/RoomScene';
import { deserialize, levelFor } from '@nooklings/core';
import { allArtUrls } from './assets';
import { CloudSync } from './save/cloud';
import { cloudCard } from './save/cloudCard';
import { LocalSaveStore, WatchedSaveStore } from './save/saveStore';
import { sound } from './sound/sound';
import { GameStore, isFreshGame } from './store';
import { Title } from './title';
import { GameUI } from './ui/ui';
import './style.css';

/** Render at screen density (capped at 2x for phone GPUs) and display at CSS size. */
const pixelRatio = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));

/**
 * Series 2 (Teatime Friends) was released on 16 Nov 2026. To go back to Series 1 only, use
 * `releasedSeries1` here: saves open safely either way, but Series 2 progress is dropped.
 */
const baseContent = contentWithSeries2;
void releasedSeries1;

/** Daily limits reset at midnight on this device's clock. */
const content = { ...baseContent, rules: { ...baseContent.rules, dayOffsetMs: -new Date().getTimezoneOffset() * 60_000 } };

async function start(): Promise<void> {
  const local = new LocalSaveStore();
  const saves = new WatchedSaveStore(local);
  const store = new GameStore(content, saves, local);
  sound.install();
  const title = new Title(() => ui.begin());
  title.dress(store.state, content);
  // The room writes speech bubbles on its canvas, which cannot wait for a font the way the page can.
  void document.fonts?.load('16px "Patrick Hand"').catch(() => undefined);
  const stage = document.getElementById('stage')!;
  let scene: RoomScene | null = null;

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: stage,
    backgroundColor: '#2b2130',
    scale: {
      mode: Phaser.Scale.NONE,
      width: Math.round((stage.clientWidth || 640) * pixelRatio()),
      height: Math.round((stage.clientHeight || 320) * pixelRatio()),
      zoom: 1 / pixelRatio(),
    },
    // Listen on the room itself, not the whole window: a press on another page that ended on a redrawn button used to
    // leave a finger 'down' for good, and the room stopped answering taps.
    input: { activePointers: 2, windowEvents: false },
    // Friends are drawn at about a third of their picture's size: mipmaps keep them smooth instead of grainy.
    render: { antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
    // About 60 frames a second is plenty for a cosy room, and kinder to the battery on 120 Hz phones.
    fps: { limit: 72 },
    banner: false,
  });

  function fitToStage(): void {
    const dpr = pixelRatio();
    const w = Math.max(1, Math.round(stage.clientWidth * dpr));
    const h = Math.max(1, Math.round(stage.clientHeight * dpr));
    game.scale.setZoom(1 / dpr);
    if (game.scale.width !== w || game.scale.height !== h) game.scale.resize(w, h);
  }

  const ui = new GameUI(
    content,
    () => store.state,
    (cmd) => store.dispatch(cmd),
    () => scene,
    () => requestAnimationFrame(fitToStage),
  );

  const callbacks: SceneCallbacks = {
    onSelection: (sel) => ui.onSelection(sel),
    onPending: (edit) => ui.onPending(edit),
    onError: (msg) => { ui.toast(msg); sound.play('no'); },
    onPlay: (id) => ui.playWith(id),
    onStory: (id) => ui.listenTo(id),
    onProgress: (share) => {
      title.progress(share);
      if (share >= 1) settled();
    },
  };
  local.onTrouble = () => ui.toast('This phone has no room left to save the game. Free up some storage so you do not lose progress.', 8000, 'now');
  // It may have been full from the start, before anyone was listening.
  if (local.inTrouble) window.setTimeout(() => local.onTrouble?.(), 2500);
  game.scene.add('room', RoomScene, true, { store, roomId: LIVING_ROOM_ID, callbacks });
  game.events.once(Phaser.Core.Events.READY, () => {
    scene = game.scene.getScene('room') as RoomScene;
    ui.restRoom(); // the player may have come back to another page
  });
  store.subscribe((_state, events) => ui.onStateChanged(events));

  // Cloud save: does nothing, and shows nothing, unless the server has it set up.
  const describe = (text: string): { level: number; friends: number } | null => {
    try {
      const s = deserialize(text, content);
      return { level: levelFor(s.hearts, content), friends: Object.keys(s.residents).length };
    } catch {
      return null;
    }
  };
  const cloud = new CloudSync({
    fetch: (input, init) => fetch(input, init),
    storage: safeStorage(),
    getLocal: () => store.snapshot(),
    applyRemote: (text) => store.load(text),
    isFresh: (text) => {
      try {
        return isFreshGame(deserialize(text, content), content);
      } catch {
        return true;
      }
    },
    onChange: () => ui.refresh(),
  });
  // A Series 2 preview never talks to cloud save: its save must not replace the real one.
  if (import.meta.env.VITE_SERIES2 !== '1') {
    saves.onSave = () => cloud.localChanged();
    ui.tasksExtra = () => cloudCard(cloud, describe, () => store.snapshot());
    // The daily gift waits until the cloud save has had its say, so a gift never makes two saves look different.
    ui.giftsHeld = true;
    const release = () => { ui.giftsHeld = false; };
    window.setTimeout(release, 6000);
    void cloud.init(store.startedOver).finally(release);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void cloud.flush();
      else void cloud.init(); // does nothing once connected; tries again after an offline start
    });
    window.addEventListener('online', () => void cloud.init().then(() => cloud.flush()));
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    store.catchUp();
    store.settle();
    scene?.followClock();
    scene?.retryArt();
  });
  window.addEventListener('online', () => scene?.retryArt());
  // Another page is already on a newer version of the game: this one must not touch its save. Open the new one here too.
  store.onNewer = () => window.location.reload();
  new ResizeObserver(fitToStage).observe(stage);

  // Debug hook for automated checks in development builds only.
  if (import.meta.env.DEV) {
    (window as unknown as { nooklings: unknown }).nooklings = { store, game, ui, getScene: () => scene };
  }
}

/** Browser storage that never throws: where it is blocked, the sign-in simply is not remembered. */
function safeStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const memory = new Map<string, string>();
  const use = <T>(real: (s: Storage) => T, spare: () => T): T => {
    try {
      return real(window.localStorage);
    } catch {
      return spare();
    }
  };
  return {
    getItem: (k) => use((s) => s.getItem(k), () => memory.get(k) ?? null),
    setItem: (k, v) => use((s) => s.setItem(k, v), () => void memory.set(k, v)),
    removeItem: (k) => use((s) => s.removeItem(k), () => void memory.delete(k)),
  };
}

// ---------- once the game is up ----------

/** The first room is on screen: forget any failed starts, and keep the game for offline play. */
let isSettled = false;
function settled(): void {
  if (isSettled) return;
  isSettled = true;
  try {
    sessionStorage.removeItem('momolumi.tries');
  } catch {
    /* ignore */
  }
  keepForOffline();
}

/**
 * Keep the game on the phone (public/sw.js): after the first visit it opens at once and plays without a connection.
 * The pictures not needed yet are fetched quietly in the background, unless the player is saving data.
 */
function keepForOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  void navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => {
      const loaded = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(`${location.origin}${import.meta.env.BASE_URL}assets/`));
      reg.active?.postMessage({ type: 'keep', art: allArtUrls().map((u) => new URL(u, location.href).href), code: loaded.filter((u) => /\.(js|css|woff2)$/.test(u)), fetchAll: !saving });
    })
    .catch(() => undefined);
}

// No browser pop-up menu on a long press or right click: holding is a game gesture.
window.addEventListener('contextmenu', (e) => e.preventDefault());

void start();
