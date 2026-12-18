import { SaveProgressData } from '../core/types';

const STORAGE_KEY = 'bumper2bumper_save_v3';
const LEGACY_STORAGE_KEY = 'apex_drift_94_save_v2';
const SCHEMA_VERSION = 3;

export const DEFAULT_SAVE_DATA: SaveProgressData = {
  version: SCHEMA_VERSION,
  selectedChassisId: 'ae86',
  selectedSkinId: 'panda_blue',
  selectedThemeId: 'classic_asphalt',
  selectedMapId: 'vertical_highway',
  selectedScoringPolicy: 'strict_all_linked',
  selectedDifficulty: 'NORMAL',
  muted: false,
  showDebug: false,
  records: {
    bestLap: 0,
    bestScore: 0,
    mostBreaks: 0,
  },
};

export interface SaveStore {
  loadProgress: () => SaveProgressData;
  saveProgress: (data: SaveProgressData) => void;
  resetProgress: () => SaveProgressData;
}

class LocalStorageSaveStore implements SaveStore {
  public loadProgress(): SaveProgressData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE_DATA);
      const parsed = JSON.parse(raw) as Partial<SaveProgressData>;
      return {
        ...structuredClone(DEFAULT_SAVE_DATA),
        ...parsed,
        version: SCHEMA_VERSION,
        records: {
          ...DEFAULT_SAVE_DATA.records,
          ...(parsed.records ?? {}),
        },
      };
    } catch {
      return structuredClone(DEFAULT_SAVE_DATA);
    }
  }

  public saveProgress(data: SaveProgressData): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, version: SCHEMA_VERSION }));
    } catch {
      // Ignore storage quota errors in restricted WebViews
    }
  }

  public resetProgress(): SaveProgressData {
    const fresh = structuredClone(DEFAULT_SAVE_DATA);
    this.saveProgress(fresh);
    return fresh;
  }
}

export const saveStore: SaveStore = new LocalStorageSaveStore();
