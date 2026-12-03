"use client";

import { useEffect, useState } from "react";
import { useMediaQuery } from "@mui/material";
import { createTheme, type Theme } from "@mui/material/styles";
import { useThemeStore } from "@/src/common/store/useThemeStore";

export type ResolvedThemeMode = "light" | "dark";

const shared = {
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Segoe UI", "Inter", system-ui, -apple-system, sans-serif',
    button: { textTransform: "none" as const },
  },
  components: {
    MuiPaper: {
      styleOverrides: { root: { backgroundImage: "none" } },
    },
    MuiDialog: {
      styleOverrides: { paper: { backgroundImage: "none" } },
    },
    MuiMenu: {
      styleOverrides: { paper: { backgroundImage: "none" } },
    },
  },
};

/** Build the MUI theme for the given resolved color mode. */
export function buildAppTheme(mode: ResolvedThemeMode): Theme {
  if (mode === "dark") {
    return createTheme({
      ...shared,
      palette: {
        mode: "dark",
        primary: { main: "#2e86ff", dark: "#0068ff", light: "#1b2f4d" },
        secondary: { main: "#2e86ff" },
        background: { default: "#0f1419", paper: "#1a2028" },
        text: { primary: "#e6edf3", secondary: "#a7b4c1" },
        divider: "#2f3944",
        action: {
          hover: "rgba(255,255,255,0.06)",
          selected: "rgba(46,134,255,0.16)",
        },
      },
    });
  }

  return createTheme({
    ...shared,
    palette: {
      mode: "light",
      primary: { main: "#0068ff", dark: "#005ae0", light: "#e5f1ff" },
      secondary: { main: "#0068ff" },
      background: { default: "#f4f6f8", paper: "#ffffff" },
      text: { primary: "#1f1f1f", secondary: "#66717f" },
      divider: "#e4e8ed",
    },
  });
}

/**
 * Resolve the stored preference ("light" | "dark" | "system") to the actual
 * mode to render. Returns `mounted` so callers can defer client-only
 * decisions until after hydration.
 */
export function useResolvedThemeMode(): {
  resolved: ResolvedThemeMode;
  mounted: boolean;
} {
  const storedMode = useThemeStore((state) => state.mode);
  const prefersDark = useMediaQuery("(prefers-color-scheme: dark)", {
    noSsr: true,
  });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return { resolved: "light", mounted: false };
  }

  const resolved: ResolvedThemeMode =
    storedMode === "system" ? (prefersDark ? "dark" : "light") : storedMode;

  return { resolved, mounted: true };
}
