import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';

export const TEXT_SIZES = ['normal', 'large', 'huge'] as const;
export type DisplaySettings = { simple: boolean; textSize: (typeof TEXT_SIZES)[number]; contrast: boolean; voice: boolean };
type Value = { settings: DisplaySettings; update: (change: Partial<DisplaySettings>) => void };

const STANDARD: DisplaySettings = { simple: false, textSize: 'normal', contrast: false, voice: false };
/** One tap switches everything on, so nobody has to understand separate options. */
export const EASY: DisplaySettings = { simple: true, textSize: 'large', contrast: true, voice: true };
export const NORMAL = STANDARD;

const STORAGE_KEY = 'tawari.display';
const Context = createContext<Value | null>(null);

function saved(): DisplaySettings {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<DisplaySettings>;
    return {
      simple: value.simple === true,
      textSize: TEXT_SIZES.find((size) => size === value.textSize) ?? 'normal',
      contrast: value.contrast === true,
      voice: value.voice === true,
    };
  } catch {
    return STANDARD;
  }
}

/** Wraps patient pages only, so a shared computer's staff screens are not affected. */
export function DisplaySettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(saved);

  useEffect(() => {
    const { dataset } = document.documentElement;
    dataset.textSize = settings.textSize;
    dataset.contrast = settings.contrast ? 'high' : 'normal';
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
    return () => {
      delete dataset.textSize;
      delete dataset.contrast;
    };
  }, [settings]);

  const value = useMemo<Value>(() => ({ settings, update: (change) => setSettings((old) => ({ ...old, ...change })) }), [settings]);
  return <Context value={value}>{children}</Context>;
}

export function useDisplaySettings() {
  const value = use(Context);
  if (!value) throw new Error('useDisplaySettings needs DisplaySettingsProvider');
  return value;
}
