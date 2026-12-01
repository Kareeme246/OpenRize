import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import * as api from "../lib/api";
import { describeError } from "../lib/api";
import {
  applyAppearance,
  DEFAULT_SETTINGS,
  type Settings,
  type StoragePaths,
} from "../lib/settings";
import { useTauriEvent } from "./useTauriEvent";

export interface SettingsApi {
  settings: Settings;
  storage: StoragePaths | null;
  error: string | null;
  update: (patch: Partial<Settings>) => void;
}

const SettingsContext = createContext<SettingsApi>({
  settings: DEFAULT_SETTINGS,
  storage: null,
  error: null,
  update: () => undefined,
});

export function useSettings(): SettingsApi {
  return useContext(SettingsContext);
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [storage, setStorage] = useState<StoragePaths | null>(null);
  const [error, setError] = useState<string | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    api
      .getSettings()
      .then((loaded) => {
        setSettings(loaded);
        applyAppearance(loaded);
      })
      .catch((cause: unknown) => setError(describeError(cause)));
    api
      .storagePaths()
      .then(setStorage)
      .catch((cause: unknown) => setError(describeError(cause)));
  }, []);

  useTauriEvent<Settings>(api.SETTINGS_CHANGED, (payload) => {
    setSettings(payload);
    applyAppearance(payload);
    setError(null);
  });

  useEffect(() => {
    if (settings.theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (): void => applyAppearance(settings);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [settings]);

  const update = useCallback((patch: Partial<Settings>): void => {
    const next = { ...settingsRef.current, ...patch };
    setSettings(next);
    applyAppearance(next);
    api
      .updateSettings(next)
      .then((saved) => {
        setSettings(saved);
        applyAppearance(saved);
        setError(null);
      })
      .catch((cause: unknown) => setError(describeError(cause)));
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, storage, error, update }}>
      {children}
    </SettingsContext.Provider>
  );
}
