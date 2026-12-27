import { useEffect, useState } from 'react';

export interface RoomEffectPrefs {
  roomEntryMessages: boolean;
  roomEntryEffects: boolean;
  giftEffect: boolean;
  vehicleEffect: boolean;
  giftBroadcast: boolean;
  luckyGiftBroadcast: boolean;
  gameBroadcast: boolean;
  luckyBagBroadcast: boolean;
  rocketEffect: boolean;
}

export type RoomEffectKey = keyof RoomEffectPrefs;

export const DEFAULT_ROOM_EFFECT_PREFS: RoomEffectPrefs = {
  roomEntryMessages: true,
  roomEntryEffects: true,
  giftEffect: true,
  vehicleEffect: true,
  giftBroadcast: true,
  luckyGiftBroadcast: true,
  gameBroadcast: true,
  luckyBagBroadcast: true,
  rocketEffect: true,
};

export const ROOM_EFFECT_ITEMS: ReadonlyArray<{ key: RoomEffectKey; label: string }> = [
  { key: 'roomEntryMessages', label: 'Room Entry Messages' },
  { key: 'roomEntryEffects', label: 'Room Entry Effects' },
  { key: 'giftEffect', label: 'Gift Effect' },
  { key: 'vehicleEffect', label: 'Vehicle Effect' },
  { key: 'giftBroadcast', label: 'Gift Broadcast' },
  { key: 'luckyGiftBroadcast', label: 'Lucky Gift Broadcast' },
  { key: 'gameBroadcast', label: 'Game Broadcast' },
  { key: 'luckyBagBroadcast', label: 'Lucky Bag Broadcast' },
  { key: 'rocketEffect', label: 'Rocket Effect' },
];

const STORAGE_KEY = 'rumi_room_effect_prefs_v1';
const CHANGE_EVENT = 'rumi:room-effects-changed';

export function getRoomEffectPrefs(): RoomEffectPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_ROOM_EFFECT_PREFS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ROOM_EFFECT_PREFS };
    const parsed = JSON.parse(raw) as Partial<RoomEffectPrefs>;
    return {
      roomEntryMessages: parsed.roomEntryMessages !== false,
      roomEntryEffects: parsed.roomEntryEffects !== false,
      giftEffect: parsed.giftEffect !== false,
      vehicleEffect: parsed.vehicleEffect !== false,
      giftBroadcast: parsed.giftBroadcast !== false,
      luckyGiftBroadcast: parsed.luckyGiftBroadcast !== false,
      gameBroadcast: parsed.gameBroadcast !== false,
      luckyBagBroadcast: parsed.luckyBagBroadcast !== false,
      rocketEffect: parsed.rocketEffect !== false,
    };
  } catch {
    return { ...DEFAULT_ROOM_EFFECT_PREFS };
  }
}

export function saveRoomEffectPrefs(next: RoomEffectPrefs): RoomEffectPrefs {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota error
    }
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
  }
  return next;
}

export function setRoomEffectPref(key: RoomEffectKey, enabled: boolean): RoomEffectPrefs {
  const current = getRoomEffectPrefs();
  const next: RoomEffectPrefs = { ...current, [key]: Boolean(enabled) };
  return saveRoomEffectPrefs(next);
}

export function useRoomEffectPrefs(): [
  RoomEffectPrefs,
  (key: RoomEffectKey, enabled: boolean) => void
] {
  const [prefs, setPrefs] = useState<RoomEffectPrefs>(() => getRoomEffectPrefs());

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<RoomEffectPrefs>).detail;
      if (detail) setPrefs(detail);
      else setPrefs(getRoomEffectPrefs());
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY) setPrefs(getRoomEffectPrefs());
    };
    window.addEventListener(CHANGE_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const togglePref = (key: RoomEffectKey, enabled: boolean) => {
    const updated = setRoomEffectPref(key, enabled);
    setPrefs(updated);
  };

  return [prefs, togglePref];
}
