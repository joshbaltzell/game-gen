import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface DraftState {
  themeId: string | null;
  entries: Record<string, string>;
  /** True right after the form is sent. Stops a page refresh from paying for a second game. */
  shouldStart: boolean;
  /** True after a game couldn't be made, so the form opens with the same words. */
  returning: boolean;
  flaggedFields: string[];
  submit: (themeId: string, entries: Record<string, string>) => void;
  markStarted: () => void;
  sendBack: (flaggedFields?: string[]) => void;
}

/** The words for the game being made. Survives a refresh, but not closing the tab. */
export const useDraft = create<DraftState>()(
  persist(
    (set) => ({
      themeId: null,
      entries: {},
      shouldStart: false,
      returning: false,
      flaggedFields: [],
      submit: (themeId, entries) => set({ themeId, entries, shouldStart: true, returning: false, flaggedFields: [] }),
      markStarted: () => set({ shouldStart: false }),
      sendBack: (flaggedFields = []) => set({ flaggedFields, returning: true, shouldStart: false }),
    }),
    { name: "draft", storage: createJSONStorage(() => sessionStorage) },
  ),
);
