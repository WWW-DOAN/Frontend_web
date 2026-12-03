"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type ThemeMode = "light" | "dark" | "system";

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

/**
 * Global theme preference. Persisted to localStorage under `theme-storage`
 * so the choice survives reloads.
 */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      mode: "light",
      setMode: (mode) => set({ mode }),
    }),
    {
      name: "theme-storage",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ mode: state.mode }),
      merge: (persisted, current) => {
        const mode = (persisted as Partial<ThemeState> | undefined)?.mode;
        return {
          ...current,
          mode: mode === "dark" || mode === "system" ? mode : "light",
        };
      },
    }
  )
);
