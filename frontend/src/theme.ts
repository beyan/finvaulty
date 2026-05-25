import { createTheme, alpha } from "@mui/material/styles";

const INDIGO      = "#4F46E5";
const INDIGO_DARK = "#3730A3";
const EMERALD     = "#10B981";
const ROSE        = "#F43F5E";
const AMBER       = "#F59E0B";

export function buildTheme(mode: "light" | "dark") {
  const isDark = mode === "dark";

  // ── Semantic tokens ───────────────────────────────────────────────────────
  const bg      = isDark ? "#0F172A" : "#F1F5F9";
  const paper   = isDark ? "#1E293B" : "#FFFFFF";
  const divider = isDark ? "#334155" : "#E2E8F0";
  const txtPri  = isDark ? "#F1F5F9" : "#0F172A";
  const txtSec  = isDark ? "#94A3B8" : "#64748B";
  const txtDis  = isDark ? "#475569" : "#94A3B8";

  return createTheme({
    palette: {
      mode,
      primary: {
        main: INDIGO,
        dark: INDIGO_DARK,
        light: "#818CF8",
        contrastText: "#ffffff",
      },
      secondary: {
        main: EMERALD,
        contrastText: "#ffffff",
      },
      success: {
        main: EMERALD,
        light: isDark ? "#064E3B" : "#D1FAE5",
        dark: "#059669",
      },
      error: {
        main: ROSE,
        light: isDark ? "#4C0519" : "#FFE4E6",
        dark: "#BE123C",
      },
      warning: {
        main: AMBER,
        light: isDark ? "#451A03" : "#FEF3C7",
      },
      background: { default: bg, paper },
      text: { primary: txtPri, secondary: txtSec, disabled: txtDis },
      divider,
    },

    typography: {
      fontFamily: [
        "Inter",
        "-apple-system",
        "BlinkMacSystemFont",
        '"Segoe UI"',
        "Roboto",
        "sans-serif",
      ].join(","),
      h4:       { fontWeight: 700, letterSpacing: "-0.02em" },
      h5:       { fontWeight: 700, letterSpacing: "-0.01em" },
      h6:       { fontWeight: 600 },
      subtitle2:{ fontWeight: 600, color: txtSec },
      caption:  { color: txtDis, letterSpacing: "0.05em", textTransform: "uppercase" as const },
    },

    shape: { borderRadius: 12 },

    components: {
      MuiCard: {
        styleOverrides: {
          root: {
            boxShadow: isDark
              ? "0 1px 3px 0 rgb(0 0 0 / 0.3), 0 1px 2px -1px rgb(0 0 0 / 0.3)"
              : "0 1px 3px 0 rgb(0 0 0 / 0.04), 0 1px 2px -1px rgb(0 0 0 / 0.04)",
            border: `1px solid ${divider}`,
            backgroundImage: "none",
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: { textTransform: "none", fontWeight: 600, borderRadius: 8 },
          contained: {
            boxShadow: "none",
            "&:hover": { boxShadow: "none" },
          },
        },
      },
      MuiChip: {
        styleOverrides: { root: { fontWeight: 600, borderRadius: 6 } },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            fontWeight: 600,
            fontSize: "0.75rem",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: txtSec,
            background: isDark ? "#0D1526" : "#F8FAFC",
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: { root: { borderRadius: 99, height: 6 } },
      },
      MuiTextField:   { defaultProps: { size: "small" } },
      MuiSelect:      { defaultProps: { size: "small" } },
      MuiOutlinedInput: {
        styleOverrides: { root: { borderRadius: 8 } },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
            boxShadow: "none",
            borderBottom: `1px solid ${divider}`,
          },
        },
      },
      MuiDialog: {
        styleOverrides: { paper: { borderRadius: 16 } },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            "&.Mui-selected": {
              backgroundColor: alpha(INDIGO, 0.12),
              color: INDIGO,
              "& .MuiListItemIcon-root": { color: INDIGO },
              "&:hover": { backgroundColor: alpha(INDIGO, 0.18) },
            },
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            fontSize: "0.75rem",
            backgroundColor: isDark ? "#334155" : "#0F172A",
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: { backgroundImage: "none" },
        },
      },
      MuiPopover: {
        styleOverrides: {
          paper: { backgroundImage: "none" },
        },
      },
    },
  });
}

// ── Palette helpers for asset-class chips ─────────────────────────────────────
export const ASSET_CLASS_COLORS: Record<string, string> = {
  indian_equity:     "#4F46E5",
  mutual_fund:       "#0EA5E9",
  real_estate:       "#F59E0B",
  gold:              "#D97706",
  silver:            "#94A3B8",
  crypto:            "#8B5CF6",
  epf:               "#10B981",
  ppf:               "#059669",
  nps:               "#14B8A6",
  ssy:               "#EC4899",
  sgb:               "#B45309",
  us_equity:         "#3B82F6",
  fixed_deposit:     "#6366F1",
  recurring_deposit: "#818CF8",
  bonds:             "#F43F5E",
  reits:             "#FB923C",
  invits:            "#FBBF24",
  cash:              "#22C55E",
  savings_scheme:    "#A3E635",
  provident_fund:    "#2DD4BF",
  insurance:         "#E879F9",
  other:             "#64748B",
};
