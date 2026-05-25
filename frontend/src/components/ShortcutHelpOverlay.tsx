import React from "react";
import {
  Dialog, DialogContent, Box, Typography, Stack, Divider, IconButton,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import KeyboardRoundedIcon from "@mui/icons-material/KeyboardRounded";
import { useShortcuts } from "../context/ShortcutContext";

// ── Shortcut definitions ──────────────────────────────────────────────────────

const GROUPS = [
  {
    label: "Navigation",
    items: [
      { keys: ["G", "D"], desc: "Dashboard" },
      { keys: ["G", "A"], desc: "Assets" },
      { keys: ["G", "T"], desc: "Transactions" },
      { keys: ["G", "G"], desc: "Goals" },
      { keys: ["G", "R"], desc: "Reports" },
    ],
  },
  {
    label: "Actions",
    items: [
      { keys: ["N"],   desc: "New transaction" },
      { keys: ["?"],   desc: "Show / hide this overlay" },
      { keys: ["Esc"], desc: "Close any open dialog" },
    ],
  },
];

// ── KeyCap — a keyboard-key badge ─────────────────────────────────────────────

function KeyCap({ children }: { children: React.ReactNode }) {
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 28,
        height: 24,
        px: 0.75,
        borderRadius: 1,
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "background.default",
        // Subtle pressed-key shadow
        boxShadow: "0 2px 0 0 var(--divider-shadow, rgba(0,0,0,0.15))",
        fontFamily: "monospace",
        fontSize: "0.75rem",
        fontWeight: 700,
        letterSpacing: 0,
        color: "text.primary",
        lineHeight: 1,
        userSelect: "none",
      }}
    >
      {children}
    </Box>
  );
}

// ── Shortcut row ──────────────────────────────────────────────────────────────

function ShortcutRow({ keys, desc }: { keys: string[]; desc: string }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75 }}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>{desc}</Typography>
      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ flexShrink: 0, ml: 2 }}>
        {keys.map((k, i) => (
          <React.Fragment key={k + i}>
            {i > 0 && (
              <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.65rem", mx: 0.25 }}>
                then
              </Typography>
            )}
            <KeyCap>{k}</KeyCap>
          </React.Fragment>
        ))}
      </Stack>
    </Box>
  );
}

// ── Overlay ───────────────────────────────────────────────────────────────────

export default function ShortcutHelpOverlay() {
  const { helpOpen, closeHelp } = useShortcuts();

  return (
    <Dialog
      open={helpOpen}
      onClose={closeHelp}
      maxWidth="xs"
      fullWidth
      PaperProps={{ sx: { borderRadius: 3 } }}
    >
      {/* Header */}
      <Box sx={{ px: 3, pt: 3, pb: 1, display: "flex", alignItems: "center", gap: 1.5 }}>
        <KeyboardRoundedIcon sx={{ color: "text.secondary", fontSize: 20 }} />
        <Typography variant="h6" sx={{ flex: 1, fontWeight: 700, letterSpacing: "-0.01em" }}>
          Keyboard shortcuts
        </Typography>
        <IconButton size="small" onClick={closeHelp} sx={{ color: "text.secondary" }}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </Box>

      <DialogContent sx={{ px: 3, pt: 0.5, pb: 3 }}>
        {GROUPS.map((group, gi) => (
          <Box key={group.label} sx={{ mt: gi === 0 ? 1 : 2.5 }}>
            <Typography
              variant="caption"
              sx={{ color: "text.disabled", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}
            >
              {group.label}
            </Typography>
            <Box sx={{ mt: 0.5 }}>
              {group.items.map((item) => (
                <ShortcutRow key={item.desc} keys={item.keys} desc={item.desc} />
              ))}
            </Box>
            {gi < GROUPS.length - 1 && <Divider sx={{ mt: 1.5 }} />}
          </Box>
        ))}

        <Typography
          variant="caption"
          sx={{ display: "block", mt: 3, color: "text.disabled", textAlign: "center", textTransform: "none", letterSpacing: 0 }}
        >
          Shortcuts are disabled when a text field is focused
        </Typography>
      </DialogContent>
    </Dialog>
  );
}
