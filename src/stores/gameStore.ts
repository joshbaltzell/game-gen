import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface DraftState {
  themeId: string | null;
  entries: Record<string, string>;
  /** True right after the form is sent. Stops a page refresh from paying for a second game. */
  shouldStart: boolean;
  flaggedFields: string[];
  submit: (themeId: string, entries: Record<string, string>) => void;
  markStarted: () => void;
  sendBack: (flaggedFields: string[]) => void;
  clear: () => void;
}

/** The words for the game being made. Survives a refresh, but not closing the tab. */
export const useDraft = create<DraftState>()(
  persist(
    (set) => ({
      themeId: null,
      entries: {},
      shouldStart: false,
      flaggedFields: [],
      submit: (themeId, entries) => set({ themeId, entries, shouldStart: true, flaggedFields: [] }),
      markStarted: () => set({ shouldStart: false }),
      sendBack: (flaggedFields) => set({ flaggedFields, shouldStart: false }),
      clear: () => set({ themeId: null, entries: {}, shouldStart: false, flaggedFields: [] }),
    }),
    { name: "draft", storage: createJSONStorage(() => sessionStorage) },
  ),
);
