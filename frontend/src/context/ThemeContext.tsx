import React, { createContext, useContext, useMemo, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { buildTheme } from "../theme";

type Mode = "light" | "dark";

interface ThemeContextValue {
  mode: Mode;
  toggleMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "light",
  toggleMode: () => {},
});

/**
 * useThemeMode — consume the current colour-mode and the toggle callback.
 * Works anywhere inside ThemeContextProvider.
 */
export const useThemeMode = () => useContext(ThemeContext);

/**
 * ThemeContextProvider
 * - Reads the persisted preference from localStorage on first render.
 * - Falls back to the OS preference (prefers-color-scheme) when nothing is stored.
 * - Wraps children with MUI ThemeProvider + CssBaseline.
 */
export function ThemeContextProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<Mode>(() => {
    const stored = localStorage.getItem("finvaulty-theme");
    if (stored === "dark" || stored === "light") return stored;
    // Honour the OS preference as the initial default
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) return "dark";
    return "light";
  });

  const toggleMode = () => {
    setMode((prev) => {
      const next: Mode = prev === "light" ? "dark" : "light";
      localStorage.setItem("finvaulty-theme", next);
      return next;
    });
  };

  const theme = useMemo(() => buildTheme(mode), [mode]);

  return (
    <ThemeContext.Provider value={{ mode, toggleMode }}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ThemeContext.Provider>
  );
}
