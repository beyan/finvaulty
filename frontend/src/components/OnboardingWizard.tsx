/**
 * OnboardingWizard.tsx
 *
 * Full-screen guided setup shown to new users after registration.
 * Steps:
 *   0 — Welcome
 *   1 — Profile (name)
 *   2 — Add first asset  (skippable)
 *   3 — Set first goal   (skippable)
 *   4 — All done
 *
 * Completion is tracked in localStorage as
 *   "finvaulty_onboarding_v1_{userId}"
 * so returning users never see it again.
 */

import React, { useState, useCallback } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogContent,
  Fade,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
  useTheme,
  alpha,
} from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import CheckCircleRoundedIcon  from "@mui/icons-material/CheckCircleRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import FlagRoundedIcon         from "@mui/icons-material/FlagRounded";
import PersonRoundedIcon       from "@mui/icons-material/PersonRounded";
import CelebrationRoundedIcon  from "@mui/icons-material/CelebrationRounded";
import { useAuth } from "../context/AuthContext";

// ── helpers ───────────────────────────────────────────────────────────────────

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";
const TOKEN_KEY = "finvaulty_token";
const ONBOARDING_KEY = (uid: number) => `finvaulty_onboarding_v1_${uid}`;

async function apiFetch(path: string, body: object, token: string | null) {
  const res = await fetch(`${API_BASE}${path}`, {
    method:  "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// ── step definitions ──────────────────────────────────────────────────────────

const STEPS = ["Welcome", "Profile", "First Asset", "First Goal", "Done"];

// ── asset classes available at onboarding ────────────────────────────────────

const ASSET_OPTIONS = [
  { value: "indian_equity",     label: "Indian Stocks" },
  { value: "mutual_fund",       label: "Mutual Funds" },
  { value: "fixed_deposit",     label: "Fixed Deposit" },
  { value: "epf",               label: "EPF" },
  { value: "ppf",               label: "PPF" },
  { value: "crypto",            label: "Crypto" },
  { value: "real_estate",       label: "Real Estate" },
  { value: "gold",              label: "Gold" },
  { value: "cash",              label: "Cash & Bank" },
  { value: "other",             label: "Other" },
];

const GOAL_ICONS = ["🏠", "🎓", "✈️", "🚗", "💍", "👶", "🏖️", "💰", "🏥", "🎯"];

// ── component ─────────────────────────────────────────────────────────────────

interface Props {
  open:    boolean;
  onClose: () => void;
}

const OnboardingWizard: React.FC<Props> = ({ open, onClose }) => {
  const theme   = useTheme();
  const { user, token } = useAuth();
  const isDark  = theme.palette.mode === "dark";

  const [step,    setStep]    = useState(0);
  const [busy,    setBusy]    = useState(false);
  const [error,   setError]   = useState<string | null>(null);

  // ── Step 1 — profile ──────────────────────────────────────────────────────
  const [displayName, setDisplayName] = useState(user?.name || "");

  // ── Step 2 — asset ────────────────────────────────────────────────────────
  const [assetName,  setAssetName]  = useState("");
  const [assetClass, setAssetClass] = useState("indian_equity");
  const [assetValue, setAssetValue] = useState("");

  // ── Step 3 — goal ─────────────────────────────────────────────────────────
  const [goalName,   setGoalName]   = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalDate,   setGoalDate]   = useState("");
  const [goalIcon,   setGoalIcon]   = useState("🎯");

  // ── helpers ───────────────────────────────────────────────────────────────

  const advance = () => { setError(null); setStep(s => s + 1); };

  const finish = useCallback(() => {
    if (user) localStorage.setItem(ONBOARDING_KEY(user.id), "1");
    onClose();
  }, [user, onClose]);

  // ── Step 2: save asset ────────────────────────────────────────────────────

  const handleAddAsset = async () => {
    if (!assetName.trim()) { setError("Please enter an asset name."); return; }
    const val = parseFloat(assetValue);
    if (assetValue && isNaN(val)) { setError("Enter a valid amount."); return; }

    setBusy(true); setError(null);
    try {
      await apiFetch("/assets/", {
        name:         assetName.trim(),
        asset_class:  assetClass,
        manual_value: val || undefined,
      }, token);
      advance();
    } catch {
      setError("Could not save asset. You can add it later from the Assets page.");
    } finally { setBusy(false); }
  };

  // ── Step 3: save goal ─────────────────────────────────────────────────────

  const handleAddGoal = async () => {
    if (!goalName.trim())   { setError("Please enter a goal name."); return; }
    const target = parseFloat(goalTarget);
    if (!goalTarget || isNaN(target) || target <= 0) {
      setError("Enter a valid target amount."); return;
    }

    setBusy(true); setError(null);
    try {
      await apiFetch("/goals/", {
        name:           goalName.trim(),
        target_amount:  target,
        target_date:    goalDate || undefined,
        icon:           goalIcon,
        inflation_rate: 6.0,
      }, token);
      advance();
    } catch {
      setError("Could not save goal. You can add it later from the Goals page.");
    } finally { setBusy(false); }
  };

  // ── shared colours ────────────────────────────────────────────────────────

  const accent = theme.palette.primary.main;  // indigo

  // ── render ────────────────────────────────────────────────────────────────

  return (
    <Dialog
      open={open}
      fullScreen
      TransitionComponent={Fade}
      TransitionProps={{ timeout: 300 }}
      PaperProps={{
        sx: {
          bgcolor: "background.default",
          backgroundImage: "none",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          p: { xs: 2, sm: 4 },
          overflow: "hidden",
        },
      }}
    >
      {/* Decorative blobs */}
      <Box sx={{
        position: "absolute", top: -120, left: -120,
        width: 400, height: 400, borderRadius: "50%",
        background: alpha(accent, isDark ? 0.15 : 0.08),
        filter: "blur(80px)", pointerEvents: "none",
      }} />
      <Box sx={{
        position: "absolute", bottom: -100, right: -80,
        width: 350, height: 350, borderRadius: "50%",
        background: alpha(theme.palette.secondary.main, isDark ? 0.12 : 0.07),
        filter: "blur(80px)", pointerEvents: "none",
      }} />

      <DialogContent
        sx={{
          maxWidth: 540,
          width: "100%",
          p: 0,
          display: "flex",
          flexDirection: "column",
          gap: 4,
          position: "relative",
        }}
      >
        {/* Stepper — hidden on welcome/done steps */}
        {step > 0 && step < 4 && (
          <Stepper activeStep={step - 1} alternativeLabel>
            {["Profile", "First Asset", "First Goal"].map(label => (
              <Step key={label}>
                <StepLabel
                  sx={{
                    "& .MuiStepLabel-label": { fontSize: "0.7rem" },
                    "& .MuiStepIcon-root.Mui-active":    { color: accent },
                    "& .MuiStepIcon-root.Mui-completed": { color: accent },
                  }}
                >
                  {label}
                </StepLabel>
              </Step>
            ))}
          </Stepper>
        )}

        {/* ── STEP 0: WELCOME ─────────────────────────────────────────────── */}
        {step === 0 && (
          <Stack spacing={3} alignItems="center" textAlign="center">
            <Box sx={{
              width: 88, height: 88, borderRadius: "50%",
              bgcolor: alpha(accent, 0.12),
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <Typography fontSize={42}>💰</Typography>
            </Box>

            <Stack spacing={1}>
              <Typography variant="h4" fontWeight={800}>
                Welcome to FinVaulty
                {user?.name ? `, ${user.name.split(" ")[0]}` : ""}!
              </Typography>
              <Typography color="text.secondary" sx={{ maxWidth: 420, mx: "auto" }}>
                Your private, local-first financial dashboard. Let's take
                2 minutes to set things up so your dashboard is ready to go.
              </Typography>
            </Stack>

            {/* What you'll do */}
            <Stack
              spacing={1.5}
              alignItems="flex-start"
              sx={{
                width: "100%",
                bgcolor: alpha(accent, isDark ? 0.08 : 0.05),
                borderRadius: 3,
                p: 2.5,
              }}
            >
              {[
                { icon: <PersonRoundedIcon fontSize="small" />,             label: "Confirm your profile" },
                { icon: <AccountBalanceWalletRoundedIcon fontSize="small" />, label: "Add your first asset" },
                { icon: <FlagRoundedIcon fontSize="small" />,               label: "Set a financial goal" },
              ].map(({ icon, label }) => (
                <Stack key={label} direction="row" spacing={1.5} alignItems="center">
                  <Box sx={{ color: accent }}>{icon}</Box>
                  <Typography variant="body2" fontWeight={600}>{label}</Typography>
                </Stack>
              ))}
            </Stack>

            <Button
              variant="contained"
              size="large"
              endIcon={<ArrowForwardRoundedIcon />}
              onClick={advance}
              sx={{ px: 4, py: 1.5, borderRadius: 99, fontSize: "1rem" }}
              fullWidth
            >
              Let's get started
            </Button>

            <Button variant="text" size="small" sx={{ color: "text.disabled" }} onClick={finish}>
              Skip setup
            </Button>
          </Stack>
        )}

        {/* ── STEP 1: PROFILE ─────────────────────────────────────────────── */}
        {step === 1 && (
          <Stack spacing={3}>
            <Stack spacing={0.5}>
              <Typography variant="h5" fontWeight={800}>What should we call you?</Typography>
              <Typography color="text.secondary" variant="body2">
                This is how FinVaulty will greet you across the app.
              </Typography>
            </Stack>

            <TextField
              label="Your name"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder="e.g. Raj, Priya, …"
              fullWidth
              autoFocus
              inputProps={{ maxLength: 60 }}
              onKeyDown={e => { if (e.key === "Enter") advance(); }}
            />

            <Stack direction="row" spacing={2}>
              <Button
                variant="contained"
                size="large"
                endIcon={<ArrowForwardRoundedIcon />}
                onClick={advance}
                sx={{ flex: 1, borderRadius: 99 }}
              >
                Continue
              </Button>
            </Stack>

            <Button variant="text" size="small" sx={{ color: "text.disabled" }} onClick={advance}>
              Skip
            </Button>
          </Stack>
        )}

        {/* ── STEP 2: FIRST ASSET ─────────────────────────────────────────── */}
        {step === 2 && (
          <Stack spacing={3}>
            <Stack spacing={0.5}>
              <Typography variant="h5" fontWeight={800}>Add your first asset</Typography>
              <Typography color="text.secondary" variant="body2">
                Start with anything — a stock, FD, EPF balance, or even cash.
                You can add more from the Assets page anytime.
              </Typography>
            </Stack>

            <Stack spacing={2}>
              <TextField
                label="Asset name"
                value={assetName}
                onChange={e => setAssetName(e.target.value)}
                placeholder="e.g. HDFC Bank, PPF Account, Bitcoin…"
                fullWidth
                autoFocus
                inputProps={{ maxLength: 120 }}
              />

              <FormControl fullWidth>
                <InputLabel>Asset type</InputLabel>
                <Select
                  value={assetClass}
                  label="Asset type"
                  onChange={e => setAssetClass(e.target.value)}
                >
                  {ASSET_OPTIONS.map(opt => (
                    <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>

              <TextField
                label="Current value (₹)"
                value={assetValue}
                onChange={e => setAssetValue(e.target.value)}
                placeholder="e.g. 50000"
                type="number"
                fullWidth
                inputProps={{ min: 0 }}
              />
            </Stack>

            {error && (
              <Typography variant="body2" color="error">{error}</Typography>
            )}

            <Button
              variant="contained"
              size="large"
              onClick={handleAddAsset}
              disabled={busy || !assetName.trim()}
              endIcon={busy ? <CircularProgress size={16} color="inherit" /> : <ArrowForwardRoundedIcon />}
              sx={{ borderRadius: 99 }}
              fullWidth
            >
              {busy ? "Saving…" : "Add Asset & Continue"}
            </Button>

            <Button
              variant="text"
              size="small"
              sx={{ color: "text.disabled" }}
              onClick={advance}
              disabled={busy}
            >
              Skip for now
            </Button>
          </Stack>
        )}

        {/* ── STEP 3: FIRST GOAL ──────────────────────────────────────────── */}
        {step === 3 && (
          <Stack spacing={3}>
            <Stack spacing={0.5}>
              <Typography variant="h5" fontWeight={800}>Set your first goal</Typography>
              <Typography color="text.secondary" variant="body2">
                A goal gives your savings direction. Pick something meaningful —
                house, travel, retirement, or anything else.
              </Typography>
            </Stack>

            <Stack spacing={2}>
              {/* Icon picker */}
              <Stack spacing={1}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  PICK AN ICON
                </Typography>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                  {GOAL_ICONS.map(ic => (
                    <Box
                      key={ic}
                      onClick={() => setGoalIcon(ic)}
                      sx={{
                        width: 40, height: 40,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 22, borderRadius: 2, cursor: "pointer",
                        border: "2px solid",
                        borderColor: goalIcon === ic ? accent : "divider",
                        bgcolor: goalIcon === ic ? alpha(accent, 0.1) : "transparent",
                        transition: "all 0.15s",
                        "&:hover": { borderColor: accent },
                      }}
                    >
                      {ic}
                    </Box>
                  ))}
                </Box>
              </Stack>

              <TextField
                label="Goal name"
                value={goalName}
                onChange={e => setGoalName(e.target.value)}
                placeholder="e.g. Buy a house, Europe trip, Emergency fund…"
                fullWidth
                autoFocus
                inputProps={{ maxLength: 120 }}
              />

              <TextField
                label="Target amount (₹)"
                value={goalTarget}
                onChange={e => setGoalTarget(e.target.value)}
                placeholder="e.g. 2000000"
                type="number"
                fullWidth
                inputProps={{ min: 1 }}
              />

              <TextField
                label="Target date (optional)"
                value={goalDate}
                onChange={e => setGoalDate(e.target.value)}
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                inputProps={{ min: new Date().toISOString().split("T")[0] }}
              />
            </Stack>

            {error && (
              <Typography variant="body2" color="error">{error}</Typography>
            )}

            <Button
              variant="contained"
              size="large"
              onClick={handleAddGoal}
              disabled={busy || !goalName.trim() || !goalTarget}
              endIcon={busy ? <CircularProgress size={16} color="inherit" /> : <ArrowForwardRoundedIcon />}
              sx={{ borderRadius: 99 }}
              fullWidth
            >
              {busy ? "Saving…" : "Create Goal & Continue"}
            </Button>

            <Button
              variant="text"
              size="small"
              sx={{ color: "text.disabled" }}
              onClick={advance}
              disabled={busy}
            >
              Skip for now
            </Button>
          </Stack>
        )}

        {/* ── STEP 4: DONE ────────────────────────────────────────────────── */}
        {step === 4 && (
          <Stack spacing={3} alignItems="center" textAlign="center">
            <Box sx={{
              width: 88, height: 88, borderRadius: "50%",
              bgcolor: alpha(theme.palette.success.main, 0.12),
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <CelebrationRoundedIcon
                sx={{ fontSize: 44, color: theme.palette.success.main }}
              />
            </Box>

            <Stack spacing={1}>
              <Typography variant="h4" fontWeight={800}>You're all set!</Typography>
              <Typography color="text.secondary" sx={{ maxWidth: 400, mx: "auto" }}>
                Your dashboard is ready. Here's what you can explore next:
              </Typography>
            </Stack>

            <Stack
              spacing={1.5}
              alignItems="flex-start"
              sx={{
                width: "100%",
                bgcolor: alpha(theme.palette.success.main, isDark ? 0.08 : 0.05),
                borderRadius: 3,
                p: 2.5,
              }}
            >
              {[
                "📊  Dashboard — net worth, cash flow, insights",
                "💼  Assets — manage your full portfolio",
                "💳  Transactions — log income & expenses",
                "🎯  Goals — track progress toward your targets",
                "📥  Import — bulk-import from Zerodha, Groww, or a bank CSV",
              ].map(line => (
                <Stack key={line} direction="row" spacing={1.5} alignItems="center">
                  <CheckCircleRoundedIcon
                    sx={{ fontSize: 16, color: theme.palette.success.main, flexShrink: 0 }}
                  />
                  <Typography variant="body2">{line}</Typography>
                </Stack>
              ))}
            </Stack>

            <Button
              variant="contained"
              size="large"
              onClick={finish}
              sx={{ px: 5, py: 1.5, borderRadius: 99, fontSize: "1rem" }}
              fullWidth
            >
              Go to Dashboard
            </Button>
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  );
};

export { ONBOARDING_KEY };
export default OnboardingWizard;
