import React, { useState } from "react";
import { Box, AppBar, Toolbar, IconButton, Typography, Tooltip, useMediaQuery, useTheme } from "@mui/material";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import KeyboardRoundedIcon from "@mui/icons-material/KeyboardRounded";
import Sidebar, { SIDEBAR_WIDTH } from "./Sidebar";
import ShortcutHelpOverlay from "./ShortcutHelpOverlay";
import NewTransactionDialog from "./NewTransactionDialog";
import { useThemeMode } from "../context/ThemeContext";
import { ShortcutProvider, useShortcuts } from "../context/ShortcutContext";
import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";

interface LayoutProps {
  children: React.ReactNode;
}

/** Inner layout — rendered inside ShortcutProvider so it can consume the context. */
const LayoutInner: React.FC<LayoutProps> = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const { mode, toggleMode } = useThemeMode();
  const { newTxOpen, closeNewTx, toggleHelp } = useShortcuts();

  // Register all global keyboard shortcuts
  useKeyboardShortcuts();

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          ml: { md: `${SIDEBAR_WIDTH}px` },
          minWidth: 0,
        }}
      >
        {/* Mobile top bar */}
        {isMobile && (
          <AppBar
            position="sticky"
            sx={{ bgcolor: "background.paper", color: "text.primary" }}
          >
            <Toolbar>
              <IconButton edge="start" onClick={() => setMobileOpen(true)} sx={{ mr: 1 }}>
                <MenuRoundedIcon />
              </IconButton>
              <Typography variant="h6" sx={{ fontWeight: 800, flexGrow: 1 }}>
                FinVaulty
              </Typography>
              <Tooltip title="Keyboard shortcuts (?)">
                <IconButton
                  onClick={toggleHelp}
                  size="small"
                  aria-label="Keyboard shortcuts"
                  sx={{ color: "text.secondary", mr: 0.5 }}
                >
                  <KeyboardRoundedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <IconButton
                onClick={toggleMode}
                size="small"
                aria-label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                sx={{ color: "text.secondary" }}
              >
                {mode === "dark"
                  ? <LightModeRoundedIcon fontSize="small" />
                  : <DarkModeRoundedIcon fontSize="small" />
                }
              </IconButton>
            </Toolbar>
          </AppBar>
        )}

        {/* Page content */}
        <Box sx={{ p: { xs: 2, sm: 3 } }}>
          {children}
        </Box>
      </Box>

      {/* Global overlays — mounted once, driven by ShortcutContext */}
      <ShortcutHelpOverlay />
      <NewTransactionDialog open={newTxOpen} onClose={closeNewTx} />
    </Box>
  );
};

/** Outer wrapper provides the ShortcutContext to the entire layout tree. */
const Layout: React.FC<LayoutProps> = ({ children }) => (
  <ShortcutProvider>
    <LayoutInner>{children}</LayoutInner>
  </ShortcutProvider>
);

export default Layout;
