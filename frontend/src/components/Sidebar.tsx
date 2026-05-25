import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Divider,
  Tooltip,
  IconButton,
  Stack,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import TrackChangesRoundedIcon from "@mui/icons-material/TrackChangesRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import BarChartRoundedIcon from "@mui/icons-material/BarChartRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import KeyboardRoundedIcon from "@mui/icons-material/KeyboardRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import { useThemeMode } from "../context/ThemeContext";
import { useShortcuts } from "../context/ShortcutContext";
import { useAuth } from "../context/AuthContext";

export const SIDEBAR_WIDTH = 220;

const NAV_ITEMS = [
  { label: "Dashboard", path: "/", icon: <DashboardRoundedIcon fontSize="small" /> },
  { label: "Assets", path: "/assets", icon: <AccountBalanceWalletRoundedIcon fontSize="small" /> },
  { label: "Transactions", path: "/transactions", icon: <SwapHorizRoundedIcon fontSize="small" /> },
  { label: "Goals", path: "/goals", icon: <TrackChangesRoundedIcon fontSize="small" /> },
  { label: "Import", path: "/import", icon: <UploadFileRoundedIcon fontSize="small" /> },
  { label: "Reports", path: "/reports", icon: <BarChartRoundedIcon fontSize="small" /> },
  { label: "Kite Connect", path: "/kite", icon: <LinkRoundedIcon fontSize="small" /> },
  { label: "Year in Review", path: "/year-in-review", icon: <AutoAwesomeRoundedIcon fontSize="small" /> },
];

interface SidebarProps {
  mobileOpen?: boolean;
  onClose?: () => void;
}

const SidebarContent = ({ onClose }: { onClose?: () => void }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { mode, toggleMode } = useThemeMode();
  const { toggleHelp } = useShortcuts();
  const { user, logout } = useAuth();

  const handleNav = (path: string) => {
    navigate(path);
    onClose?.(); // close mobile drawer after navigation
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", py: 2 }}>
      {/* Brand */}
      <Box sx={{ px: 2.5, mb: 3, display: "flex", alignItems: "center", gap: 1 }}>
        <Box
          sx={{
            width: 32,
            height: 32,
            borderRadius: 2,
            background: "linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: 14 }}>F</Typography>
        </Box>
        <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: "-0.02em", color: "text.primary" }}>
          FinVaulty
        </Typography>
      </Box>

      {/* Nav */}
      <List dense sx={{ px: 1.5, flex: 1 }}>
        {NAV_ITEMS.map((item) => {
          const active = item.path === "/"
            ? pathname === "/"
            : pathname.startsWith(item.path);
          return (
            <ListItemButton
              key={item.path}
              selected={active}
              onClick={() => handleNav(item.path)}
              sx={{ mb: 0.5, px: 1.5, py: 1 }}
            >
              <ListItemIcon sx={{ minWidth: 34 }}>{item.icon}</ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{ fontSize: 14, fontWeight: active ? 600 : 500 }}
              />
            </ListItemButton>
          );
        })}
      </List>

      <Divider sx={{ mx: 2, mb: 2 }} />

      {/* Keyboard shortcuts hint */}
      <Tooltip title="Press ? anywhere to open" placement="right">
        <Stack
          direction="row"
          alignItems="center"
          spacing={1}
          onClick={toggleHelp}
          sx={{
            mx: 2,
            mb: 1,
            px: 1.5,
            py: 0.75,
            borderRadius: 2,
            cursor: "pointer",
            "&:hover": { bgcolor: "action.hover" },
            transition: "background 0.15s",
          }}
        >
          <KeyboardRoundedIcon sx={{ fontSize: 15, color: "text.disabled" }} />
          <Typography variant="caption" sx={{ color: "text.disabled", fontWeight: 600, textTransform: "none", letterSpacing: 0, flex: 1 }}>
            Keyboard shortcuts
          </Typography>
          <Box
            component="span"
            sx={{
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              width: 18, height: 18, borderRadius: 0.75,
              border: "1px solid", borderColor: "divider",
              bgcolor: "background.default",
              fontFamily: "monospace", fontSize: "0.6rem", fontWeight: 700,
              color: "text.disabled", lineHeight: 1, flexShrink: 0,
            }}
          >
            ?
          </Box>
        </Stack>
      </Tooltip>

      {/* Dark / light mode toggle */}
      <Tooltip title={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"} placement="right">
        <Stack
          direction="row"
          alignItems="center"
          spacing={1}
          onClick={toggleMode}
          sx={{
            mx: 2,
            mb: 1.5,
            px: 1.5,
            py: 1,
            borderRadius: 2,
            cursor: "pointer",
            border: "1px solid",
            borderColor: "divider",
            "&:hover": { bgcolor: "action.hover" },
            transition: "background 0.15s",
          }}
        >
          <IconButton
            size="small"
            disableRipple
            sx={{ p: 0, color: mode === "dark" ? "warning.main" : "text.secondary" }}
          >
            {mode === "dark"
              ? <LightModeRoundedIcon sx={{ fontSize: 16 }} />
              : <DarkModeRoundedIcon sx={{ fontSize: 16 }} />
            }
          </IconButton>
          <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600, textTransform: "none", letterSpacing: 0 }}>
            {mode === "dark" ? "Light mode" : "Dark mode"}
          </Typography>
        </Stack>
      </Tooltip>

      {/* User card + logout */}
      {user && (
        <Box
          sx={{
            mx: 2,
            mb: 1.5,
            px: 1.5,
            py: 1,
            borderRadius: 2,
            border: "1px solid",
            borderColor: "divider",
            display: "flex",
            alignItems: "center",
            gap: 1,
          }}
        >
          <PersonRoundedIcon sx={{ fontSize: 16, color: "text.secondary", flexShrink: 0 }} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              variant="caption"
              sx={{ fontWeight: 700, color: "text.primary", display: "block", textTransform: "none", letterSpacing: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {user.name || user.email.split("@")[0]}
            </Typography>
            <Typography
              variant="caption"
              sx={{ color: "text.disabled", display: "block", textTransform: "none", letterSpacing: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "0.65rem" }}
            >
              {user.email}
            </Typography>
          </Box>
          <Tooltip title="Sign out" placement="right">
            <IconButton size="small" onClick={logout} sx={{ color: "text.disabled", flexShrink: 0, "&:hover": { color: "error.main" } }}>
              <LogoutRoundedIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>
        </Box>
      )}

      {/* Local-first badge */}
      <Box
        sx={{
          mx: 2,
          px: 1.5,
          py: 1,
          borderRadius: 2,
          bgcolor: (t) => alpha(t.palette.success.main, 0.1),
          display: "flex",
          alignItems: "center",
          gap: 1,
        }}
      >
        <LockOutlinedIcon sx={{ fontSize: 14, color: "success.dark" }} />
        <Typography variant="caption" sx={{ color: "success.dark", fontWeight: 600, textTransform: "none", letterSpacing: 0 }}>
          Local-first · Private
        </Typography>
      </Box>
    </Box>
  );
};

const Sidebar: React.FC<SidebarProps> = ({ mobileOpen = false, onClose }) => {
  return (
    <>
      {/* Permanent on desktop */}
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: "none", md: "block" },
          "& .MuiDrawer-paper": {
            width: SIDEBAR_WIDTH,
            boxSizing: "border-box",
            border: "none",
            borderRight: "1px solid",
            borderColor: "divider",
            bgcolor: "background.paper",
          },
        }}
        open
      >
        <SidebarContent />
      </Drawer>

      {/* Temporary on mobile — closes automatically after navigation */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onClose}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: "block", md: "none" },
          "& .MuiDrawer-paper": {
            width: SIDEBAR_WIDTH,
            boxSizing: "border-box",
          },
        }}
      >
        <SidebarContent onClose={onClose} />
      </Drawer>
    </>
  );
};

export default Sidebar;
