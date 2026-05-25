import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Box, Typography, Button, Card, CardContent, Stack, LinearProgress,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, Alert,
  CircularProgress, Chip, IconButton, Tooltip, Divider,
  Snackbar, useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import Grid from "@mui/material/Grid2";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import { ASSET_CLASS_COLORS } from "../theme";
import apiClient from "../services/apiClient";
import { fireConfetti, type ConfettiMilestone } from "../utils/confetti";

const fmt = (v?: number) =>
  v !== undefined && v !== null
    ? `₹${Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "—";

const GOAL_ICONS = ["🏠", "🎓", "✈️", "🚗", "👶", "💍", "🏖️", "🏋️", "💊", "🎯", "💰", "🌍"];
const GOAL_COLORS = ["#4F46E5", "#10B981", "#F59E0B", "#F43F5E", "#8B5CF6", "#0EA5E9", "#14B8A6", "#EC4899"];

const BLANK = {
  name: "", description: "", target_amount: "", target_date: "",
  inflation_rate: "6", icon: "🎯", color: "#4F46E5",
};

function calcFV(pv: number, rate: number, years: number) {
  return pv * Math.pow(1 + rate / 100, years);
}

// ─── Goal dialog ──────────────────────────────────────────────────────────────

function GoalDialog({ open, onClose, onSaved, initial }: {
  open: boolean; onClose: () => void; onSaved: () => void; initial?: any;
}) {
  const [form, setForm] = useState<Record<string, any>>(BLANK);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) setForm(initial
      ? { ...BLANK, ...initial, target_amount: String(initial.target_amount ?? ""), inflation_rate: String(initial.inflation_rate ?? "6") }
      : BLANK);
    setError("");
  }, [open, initial]);

  const set = (key: string) => (e: any) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const yearsFromNow = form.target_date
    ? Math.max((new Date(form.target_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 365.25), 0) : 0;
  const fv = form.target_amount && parseFloat(form.inflation_rate)
    ? calcFV(parseFloat(form.target_amount), parseFloat(form.inflation_rate), yearsFromNow) : null;

  const handleSave = async () => {
    if (!form.name.trim() || !form.target_amount) { setError("Name and target amount are required."); return; }
    setSaving(true);
    try {
      const payload = {
        name: form.name, description: form.description || null,
        target_amount: parseFloat(form.target_amount),
        target_date: form.target_date || null,
        inflation_rate: parseFloat(form.inflation_rate) || 6,
        icon: form.icon || "🎯", color: form.color || "#4F46E5",
      };
      if (initial?.id) await apiClient.updateGoal(initial.id, payload);
      else await apiClient.createGoal(payload);
      onSaved(); onClose();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{initial?.id ? "Edit Goal" : "New Goal"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <Box>
            <Typography variant="caption" sx={{ display: "block", mb: 1 }}>Icon</Typography>
            <Stack direction="row" spacing={0.5} flexWrap="wrap" gap={0.5}>
              {GOAL_ICONS.map((ic) => (
                <Box key={ic} onClick={() => setForm((f) => ({ ...f, icon: ic }))}
                  sx={{ fontSize: 22, cursor: "pointer", p: 0.5, borderRadius: 1,
                    border: "2px solid", borderColor: form.icon === ic ? "primary.main" : "transparent",
                    bgcolor: form.icon === ic ? "primary.50" : "transparent" }}>
                  {ic}
                </Box>
              ))}
            </Stack>
          </Box>
          <Box>
            <Typography variant="caption" sx={{ display: "block", mb: 1 }}>Color</Typography>
            <Stack direction="row" spacing={0.75}>
              {GOAL_COLORS.map((c) => (
                <Box key={c} onClick={() => setForm((f) => ({ ...f, color: c }))}
                  sx={{ width: 24, height: 24, borderRadius: "50%", bgcolor: c, cursor: "pointer",
                    border: "2px solid", borderColor: form.color === c ? "#0F172A" : "transparent" }} />
              ))}
            </Stack>
          </Box>
          <TextField label="Goal Name" value={form.name} onChange={set("name")} fullWidth required />
          <TextField label="Description" value={form.description} onChange={set("description")} multiline rows={2} fullWidth />
          <Stack direction="row" spacing={1.5}>
            <TextField label="Target Amount (₹ today's value)" value={form.target_amount}
              onChange={set("target_amount")} type="number" fullWidth required />
            <TextField label="Target Date" value={form.target_date} onChange={set("target_date")}
              type="date" InputLabelProps={{ shrink: true }} fullWidth />
          </Stack>
          <TextField label="Expected Inflation Rate (%)" value={form.inflation_rate}
            onChange={set("inflation_rate")} type="number" fullWidth
            helperText="Default 6% p.a. — used to compute future value" />
          {fv && form.target_date && (
            <Alert severity="info" icon={false} sx={{ py: 1 }}>
              <Typography variant="body2">
                <strong>Inflation-adjusted target:</strong> {fmt(fv)}{" "}
                <span style={{ opacity: 0.7 }}>(in {yearsFromNow.toFixed(1)} yrs @ {form.inflation_rate}% p.a.)</span>
              </Typography>
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? <CircularProgress size={18} sx={{ color: "#fff" }} /> : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── Asset class labels (for grouping headers) ───────────────────────────────

const CLASS_LABELS: Record<string, string> = {
  indian_equity: "Indian Equity", mutual_fund: "Mutual Funds",
  fixed_deposit: "Fixed Deposits", recurring_deposit: "Recurring Deposits",
  epf: "EPF", ppf: "PPF", nps: "NPS", ssy: "SSY",
  sgb: "Sovereign Gold Bonds", gold: "Gold", silver: "Silver",
  crypto: "Crypto", us_equity: "US Stocks", real_estate: "Real Estate",
  bonds: "Bonds", reits: "REITs", invits: "InvITs",
  cash: "Cash & Bank", savings_scheme: "Savings Scheme",
  provident_fund: "Provident Fund", insurance: "Insurance", other: "Other",
};

const QUICK_PCTS = [25, 50, 75, 100];

// ─── Link assets dialog — redesigned ─────────────────────────────────────────

function LinkAssetsDialog({ open, onClose, onSaved, goal, allAssets }: {
  open: boolean; onClose: () => void; onSaved: () => void; goal: any; allAssets: any[];
}) {
  const theme     = useTheme();
  const goalColor = goal?.color || theme.palette.primary.main;

  const [checked,     setChecked]     = useState<Set<number>>(new Set());
  const [allocations, setAllocations] = useState<Record<number, number>>({});
  const [customInput, setCustomInput] = useState<Record<number, string>>({});
  const [search,      setSearch]      = useState("");
  const [saving,      setSaving]      = useState(false);

  // Initialise from existing goal links when dialog opens
  useEffect(() => {
    if (!open || !goal) return;
    const linked: any[] = goal.linked_assets ?? [];
    const ids = new Set<number>(linked.map((l: any) => l.asset_id as number));
    const alloc: Record<number, number> = {};
    linked.forEach((l: any) => { alloc[l.asset_id] = l.allocation_pct ?? 100; });
    setChecked(ids);
    setAllocations(alloc);
    setCustomInput({});
    setSearch("");
  }, [open, goal]);

  const toggle = (id: number) => {
    setChecked(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); }
      else {
        next.add(id);
        setAllocations(a => ({ ...a, [id]: a[id] ?? 100 }));
      }
      return next;
    });
  };

  const setAlloc = (id: number, pct: number) => {
    setAllocations(prev => ({ ...prev, [id]: pct }));
    setCustomInput(prev => ({ ...prev, [id]: "" }));
  };

  // Live totals
  const totalAllocated = allAssets.reduce((s, a) => {
    if (!checked.has(a.id)) return s;
    return s + (a.current_value || 0) * (allocations[a.id] ?? 100) / 100;
  }, 0);
  const adjustedTarget = goal?.inflation_adjusted_target ?? goal?.target_amount ?? 0;
  const fundedPct = adjustedTarget > 0 ? Math.min((totalAllocated / adjustedTarget) * 100, 100) : 0;

  // Group + filter assets
  const filtered = search.trim()
    ? allAssets.filter(a =>
        a.name.toLowerCase().includes(search.toLowerCase()) ||
        (a.symbol ?? "").toLowerCase().includes(search.toLowerCase()))
    : allAssets;

  const byClass: Record<string, any[]> = {};
  for (const a of filtered) {
    const cls = a.asset_class ?? "other";
    if (!byClass[cls]) byClass[cls] = [];
    byClass[cls].push(a);
  }
  // Classes with checked assets float to top
  const sortedClasses = Object.keys(byClass).sort((a, b) => {
    const ac = byClass[a].some(x => checked.has(x.id)) ? 1 : 0;
    const bc = byClass[b].some(x => checked.has(x.id)) ? 1 : 0;
    return bc - ac;
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      const links = Array.from(checked).map(id => ({
        asset_id: id,
        allocation_pct: allocations[id] ?? 100,
      }));
      await apiClient.setGoalAssets(goal.id, links);
      onSaved(); onClose();
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth
      PaperProps={{ sx: { maxHeight: "90vh", display: "flex", flexDirection: "column" } }}>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <Box sx={{ px: 3, pt: 3, pb: 2, borderBottom: "1px solid", borderColor: "divider" }}>
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2 }}>
          <Typography fontSize={26}>{goal?.icon || "🎯"}</Typography>
          <Box flex={1}>
            <Typography variant="h6" fontWeight={700} lineHeight={1.2}>Map funds</Typography>
            <Typography variant="caption" color="text.secondary"
              sx={{ textTransform: "none", letterSpacing: 0 }}>
              {goal?.name}
            </Typography>
          </Box>
          {checked.size > 0 && (
            <Chip label={`${checked.size} linked`} size="small"
              sx={{ bgcolor: alpha(goalColor, 0.12), color: goalColor, fontWeight: 700, border: "none" }} />
          )}
        </Stack>
        <TextField
          placeholder="Search assets…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          size="small" fullWidth
        />
      </Box>

      {/* ── Scrollable asset list ───────────────────────────────────────────── */}
      <DialogContent sx={{ p: 0, overflowY: "auto", flex: 1 }}>
        {allAssets.length === 0 ? (
          <Box sx={{ p: 4, textAlign: "center" }}>
            <Typography color="text.secondary" variant="body2">
              No assets found. Add assets first from the Assets page.
            </Typography>
          </Box>
        ) : filtered.length === 0 ? (
          <Box sx={{ p: 4, textAlign: "center" }}>
            <Typography color="text.secondary" variant="body2">No assets match your search.</Typography>
          </Box>
        ) : sortedClasses.map(cls => (
          <Box key={cls}>
            {/* Sticky class header */}
            <Box sx={{ px: 3, py: 0.75, bgcolor: "background.default",
              position: "sticky", top: 0, zIndex: 1,
              borderBottom: "1px solid", borderColor: "divider" }}>
              <Typography variant="caption" fontWeight={700} color="text.secondary">
                {CLASS_LABELS[cls] ?? cls.replace(/_/g, " ").toUpperCase()}
              </Typography>
            </Box>

            {byClass[cls].map((asset, idx) => {
              const isChecked    = checked.has(asset.id);
              const pct          = allocations[asset.id] ?? 100;
              const allocated    = isChecked ? (asset.current_value || 0) * pct / 100 : 0;
              const accentColor  = ASSET_CLASS_COLORS[asset.asset_class] ?? goalColor;
              const isLast       = idx === byClass[cls].length - 1;

              return (
                <Box key={asset.id}>
                  <Box
                    onClick={() => toggle(asset.id)}
                    sx={{
                      px: 3, py: 1.5, cursor: "pointer",
                      borderBottom: isLast ? "none" : "1px solid", borderColor: "divider",
                      bgcolor: isChecked ? alpha(accentColor, 0.04) : "transparent",
                      transition: "background 0.15s",
                      "&:hover": {
                        bgcolor: isChecked ? alpha(accentColor, 0.07) : alpha(accentColor, 0.03),
                      },
                    }}
                  >
                    <Stack direction="row" alignItems="center" spacing={2}>
                      {/* Radio-style dot */}
                      <Box sx={{
                        width: 20, height: 20, borderRadius: "50%", flexShrink: 0,
                        border: "2px solid", transition: "all 0.15s",
                        borderColor: isChecked ? accentColor : "divider",
                        bgcolor: isChecked ? accentColor : "transparent",
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        {isChecked && (
                          <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: "#fff" }} />
                        )}
                      </Box>

                      {/* Name + value */}
                      <Box flex={1} minWidth={0}>
                        <Typography variant="body2" fontWeight={isChecked ? 700 : 500} noWrap>
                          {asset.name}
                        </Typography>
                        <Stack direction="row" spacing={1} alignItems="center">
                          {asset.symbol && (
                            <Typography variant="caption" color="text.disabled"
                              sx={{ textTransform: "none", letterSpacing: 0 }}>
                              {asset.symbol}
                            </Typography>
                          )}
                          <Typography variant="caption" color="text.secondary"
                            sx={{ textTransform: "none", letterSpacing: 0 }}>
                            {fmt(asset.current_value)}
                          </Typography>
                        </Stack>
                      </Box>

                      {/* Allocated value — shown only when checked */}
                      {isChecked && (
                        <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                          <Typography variant="body2" fontWeight={700} sx={{ color: accentColor }}>
                            {fmt(allocated)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary"
                            sx={{ textTransform: "none", letterSpacing: 0 }}>
                            {pct}%
                          </Typography>
                        </Box>
                      )}
                    </Stack>

                    {/* Allocation quick-pick — only shown when checked */}
                    {isChecked && (
                      <Box onClick={e => e.stopPropagation()} sx={{ mt: 1.5, ml: 4 }}>
                        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
                          <Typography variant="caption" color="text.secondary"
                            sx={{ mr: 0.5, textTransform: "none", letterSpacing: 0 }}>
                            Use:
                          </Typography>
                          {QUICK_PCTS.map(q => {
                            const isActive = pct === q && !customInput[asset.id];
                            return (
                              <Box key={q} onClick={() => setAlloc(asset.id, q)} sx={{
                                px: 1.25, py: 0.25, borderRadius: 1, cursor: "pointer",
                                fontSize: "0.72rem", fontWeight: 700,
                                border: "1.5px solid",
                                borderColor: isActive ? accentColor : "divider",
                                color: isActive ? accentColor : "text.secondary",
                                bgcolor: isActive ? alpha(accentColor, 0.1) : "transparent",
                                "&:hover": { borderColor: accentColor, color: accentColor },
                                transition: "all 0.12s",
                              }}>
                                {q}%
                              </Box>
                            );
                          })}
                          <TextField
                            value={customInput[asset.id] ?? ""}
                            onChange={e => {
                              const raw = e.target.value;
                              setCustomInput(prev => ({ ...prev, [asset.id]: raw }));
                              const n = parseInt(raw);
                              if (!isNaN(n) && n >= 1 && n <= 100)
                                setAllocations(prev => ({ ...prev, [asset.id]: n }));
                            }}
                            placeholder="other"
                            size="small"
                            type="number"
                            inputProps={{ min: 1, max: 100 }}
                            sx={{
                              width: 76,
                              "& input": { py: 0.4, fontSize: "0.72rem" },
                              "& .MuiOutlinedInput-root": {
                                borderRadius: 1,
                                "& fieldset": {
                                  borderColor: customInput[asset.id] ? accentColor : undefined,
                                },
                              },
                            }}
                            InputProps={{
                              endAdornment: (
                                <Typography variant="caption" sx={{ color: "text.disabled", ml: 0.25 }}>%</Typography>
                              ),
                            }}
                          />
                        </Stack>
                      </Box>
                    )}
                  </Box>
                  {isLast && <Divider />}
                </Box>
              );
            })}
          </Box>
        ))}
      </DialogContent>

      {/* ── Footer: live funded bar + save ─────────────────────────────────── */}
      <Box sx={{ px: 3, pt: 2, pb: 2.5, borderTop: "1px solid", borderColor: "divider" }}>
        <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ mb: 0.75 }}>
          <Typography variant="body2" fontWeight={600}>
            {checked.size === 0 ? "No funds linked yet" : "Funding this goal"}
          </Typography>
          <Stack direction="row" spacing={1} alignItems="baseline">
            <Typography variant="body2" fontWeight={800} sx={{ color: goalColor }}>
              {fmt(totalAllocated)}
            </Typography>
            {adjustedTarget > 0 && (
              <Typography variant="caption" color="text.secondary"
                sx={{ textTransform: "none", letterSpacing: 0 }}>
                of {fmt(adjustedTarget)} ({fundedPct.toFixed(1)}%)
              </Typography>
            )}
          </Stack>
        </Stack>
        <LinearProgress variant="determinate" value={fundedPct} sx={{
          mb: 2, height: 6, borderRadius: 4,
          bgcolor: alpha(goalColor, 0.12),
          "& .MuiLinearProgress-bar": { bgcolor: goalColor, borderRadius: 4 },
        }} />
        <Stack direction="row" spacing={1.5} justifyContent="flex-end">
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={handleSave} disabled={saving} sx={{ minWidth: 100 }}>
            {saving
              ? <CircularProgress size={18} sx={{ color: "#fff" }} />
              : `Save${checked.size > 0 ? ` (${checked.size})` : ""}`
            }
          </Button>
        </Stack>
      </Box>
    </Dialog>
  );
}

// ─── Goal card ────────────────────────────────────────────────────────────────

function GoalCard({ goal, onEdit, onDelete, onLink }: {
  goal: any; onEdit: () => void; onDelete: () => void; onLink: () => void;
}) {
  const saved = goal.current_saved ?? 0;
  const target = goal.inflation_adjusted_target ?? goal.target_amount;
  const progress = Math.min(goal.progress_pct ?? 0, 100);
  const gap = Math.max(target - saved, 0);
  const color = goal.color || "#4F46E5";

  // Time-based on-track status
  let onTrackStatus: "ahead" | "on_track" | "behind" | "no_date" = "no_date";
  if (goal.target_date) {
    const totalMs = new Date(goal.target_date).getTime() - new Date(goal.created_at).getTime();
    const elapsedMs = Date.now() - new Date(goal.created_at).getTime();
    const timeElapsedPct = totalMs > 0 ? Math.min((elapsedMs / totalMs) * 100, 100) : 0;
    const diff = progress - timeElapsedPct;
    if (diff >= 5) onTrackStatus = "ahead";
    else if (diff >= -10) onTrackStatus = "on_track";
    else onTrackStatus = "behind";
  }

  const statusProps = {
    ahead:    { label: "Ahead",    color: "success" as const },
    on_track: { label: "On Track", color: "primary" as const },
    behind:   { label: "Behind",   color: "error" as const },
    no_date:  { label: null, color: "default" as const },
  }[onTrackStatus];

  // Monthly SIP required
  let sipRequired: number | null = null;
  if (goal.target_date && gap > 0) {
    const monthsLeft = Math.max(
      (new Date(goal.target_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.44),
      1
    );
    sipRequired = gap / monthsLeft;
  }

  return (
    <Card sx={{ height: "100%", borderLeft: `4px solid ${color}` }}>
      <CardContent sx={{ p: 2.5 }}>
        {/* Header */}
        <Stack direction="row" alignItems="flex-start" spacing={1.5}>
          <Typography sx={{ fontSize: 28, lineHeight: 1.2 }}>{goal.icon || "🎯"}</Typography>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography fontWeight={700} fontSize={15} noWrap sx={{ flex: 1 }}>{goal.name}</Typography>
              <Stack direction="row" spacing={0}>
                <Tooltip title="Map funds"><IconButton size="small" onClick={onLink}><LinkRoundedIcon fontSize="small" /></IconButton></Tooltip>
                <IconButton size="small" onClick={onEdit}><EditRoundedIcon fontSize="small" /></IconButton>
                <IconButton size="small" onClick={onDelete} sx={{ color: "error.main" }}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
              </Stack>
            </Stack>
            {goal.description && (
              <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>{goal.description}</Typography>
            )}
          </Box>
        </Stack>

        {/* Progress bar */}
        <Box sx={{ mt: 2, mb: 1.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="body2" fontWeight={700} sx={{ color }}>
                {fmt(saved)}
              </Typography>
              <Typography variant="caption" color="text.secondary">of {fmt(target)}</Typography>
            </Stack>
            <Stack direction="row" spacing={0.75} alignItems="center">
              {statusProps.label && (
                <Chip
                  label={statusProps.label}
                  size="small"
                  color={statusProps.color}
                  sx={{ height: 18, fontSize: 10, fontWeight: 700 }}
                />
              )}
              <Typography variant="caption" fontWeight={700}>{progress.toFixed(1)}%</Typography>
            </Stack>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={progress}
            sx={{
              height: 7, borderRadius: 4,
              bgcolor: alpha(color, 0.12),
              "& .MuiLinearProgress-bar": { bgcolor: color, borderRadius: 4 },
            }}
          />
        </Box>

        {/* Key stats */}
        <Stack direction="row" spacing={2} sx={{ mb: goal.linked_assets?.length ? 1.5 : 0 }}>
          <Box>
            <Typography variant="caption" color="text.secondary">Gap</Typography>
            <Typography variant="body2" fontWeight={600} sx={{ color: gap > 0 ? "error.main" : "success.main" }}>
              {gap > 0 ? `–${fmt(gap)}` : "✓ Funded"}
            </Typography>
          </Box>
          {sipRequired !== null && sipRequired > 0 && (
            <Box>
              <Typography variant="caption" color="text.secondary">Monthly SIP needed</Typography>
              <Typography variant="body2" fontWeight={600}>{fmt(sipRequired)}/mo</Typography>
            </Box>
          )}
          {goal.target_date && (
            <Box>
              <Typography variant="caption" color="text.secondary">Target</Typography>
              <Typography variant="body2" fontWeight={600}>
                {new Date(goal.target_date).toLocaleDateString("en-IN", { year: "numeric", month: "short" })}
              </Typography>
            </Box>
          )}
        </Stack>

        {/* Mapped funds count / empty state */}
        {goal.linked_assets?.length > 0 ? (
          <Box
            onClick={onLink}
            sx={{
              mt: 1.5, px: 1.5, py: 1, borderRadius: 2, cursor: "pointer",
              border: "1px solid", borderColor: "divider",
              display: "flex", alignItems: "center", justifyContent: "space-between",
              "&:hover": { borderColor: color, bgcolor: alpha(color, 0.04) },
              transition: "all 0.15s",
            }}
          >
            <Stack direction="row" spacing={1} alignItems="center">
              <LinkRoundedIcon sx={{ fontSize: 14, color: "text.disabled" }} />
              <Typography variant="caption" fontWeight={600}
                sx={{ textTransform: "none", letterSpacing: 0, color: "text.secondary" }}>
                {goal.linked_assets.length} fund{goal.linked_assets.length !== 1 ? "s" : ""} mapped
              </Typography>
            </Stack>
            <Typography variant="caption" sx={{ color: alpha(color, 0.8), fontWeight: 600,
              textTransform: "none", letterSpacing: 0 }}>
              Edit →
            </Typography>
          </Box>
        ) : (
          <Box
            onClick={onLink}
            sx={{
              mt: 1.5, p: 1.5, borderRadius: 2, cursor: "pointer",
              border: "1px dashed", borderColor: alpha(color, 0.35),
              bgcolor: alpha(color, 0.03), textAlign: "center",
              "&:hover": { bgcolor: alpha(color, 0.07) },
            }}
          >
            <Typography variant="caption" sx={{ color: alpha(color, 0.8), fontWeight: 600,
              textTransform: "none", letterSpacing: 0 }}>
              + Map funds to track progress
            </Typography>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Inflation calculator card ────────────────────────────────────────────────

function InflationCalculator() {
  const [pv, setPv] = useState("");
  const [rate, setRate] = useState("6");
  const [years, setYears] = useState("10");
  const fv = pv && rate && years ? calcFV(parseFloat(pv), parseFloat(rate), parseFloat(years)) : null;

  return (
    <Card sx={{ bgcolor: "background.default", border: "1px dashed", borderColor: "divider" }}>
      <CardContent sx={{ p: 2.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Inflation Calculator</Typography>
        <Stack spacing={1.5}>
          <TextField label="Today's Value (₹)" value={pv} onChange={(e) => setPv(e.target.value)} type="number" size="small" fullWidth />
          <Stack direction="row" spacing={1}>
            <TextField label="Inflation (%)" value={rate} onChange={(e) => setRate(e.target.value)} type="number" size="small" fullWidth />
            <TextField label="Years" value={years} onChange={(e) => setYears(e.target.value)} type="number" size="small" fullWidth />
          </Stack>
          {fv && (
            <Alert severity="info" icon={false} sx={{ py: 1 }}>
              <Typography variant="body2" fontWeight={600}>Future Value: {fmt(fv)}</Typography>
              <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0 }}>
                {fmt(parseFloat(pv))} today → {fmt(fv)} in {years} yrs @ {rate}% p.a.
              </Typography>
            </Alert>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ─── Milestone celebration system ─────────────────────────────────────────────

const MILESTONES: ConfettiMilestone[] = [25, 50, 75, 100];
const PROGRESS_STORAGE_KEY = "finvaulty_goal_progress_v1";

interface CelebrationEvent {
  goalName: string;
  goalIcon: string;
  milestone: ConfettiMilestone;
}

const MILESTONE_MSG: Record<ConfettiMilestone, (name: string, icon: string) => string> = {
  25:  (n, i) => `${i} ${n} is 25% funded — great start!`,
  50:  (n, i) => `${i} Halfway there! ${n} is 50% funded.`,
  75:  (n, i) => `${i} Almost there! ${n} is 75% funded!`,
  100: (n, i) => `${i} Goal complete! ${n} is fully funded! 🎊`,
};

const MILESTONE_SEVERITY: Record<ConfettiMilestone, "success" | "info" | "warning" | "success"> = {
  25:  "success",
  50:  "info",
  75:  "warning",
  100: "success",
};

function readStoredProgress(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "{}"); }
  catch { return {}; }
}

function writeStoredProgress(data: Record<string, number>): void {
  try { localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(data)); }
  catch { /* storage full or private mode */ }
}

/**
 * Compare current goal progress against stored values.
 * Returns newly-crossed milestones; updates localStorage as a side-effect.
 * Goals seen for the first time are recorded without triggering a celebration.
 */
function detectMilestones(goals: any[]): CelebrationEvent[] {
  const stored  = readStoredProgress();
  const updated = { ...stored };
  const events: CelebrationEvent[] = [];

  for (const goal of goals) {
    const id   = String(goal.id);
    const curr = goal.progress_pct ?? 0;

    if (!(id in stored)) {
      // First visit — record silently, no celebration
      updated[id] = curr;
      continue;
    }

    const prev    = stored[id];
    const crossed = MILESTONES.filter((m) => prev < m && curr >= m);
    for (const milestone of crossed) {
      events.push({
        goalName: goal.name,
        goalIcon: goal.icon || "🎯",
        milestone,
      });
    }
    updated[id] = curr;
  }

  writeStoredProgress(updated);
  return events;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function GoalsPage() {
  const [goals, setGoals] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [editGoal, setEditGoal] = useState<any>(null);
  const [linkGoal, setLinkGoal] = useState<any>(null);
  const [alert, setAlert] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // ── Celebration queue ─────────────────────────────────────────────────────
  const [celebQueue, setCelebQueue]           = useState<CelebrationEvent[]>([]);
  const [activeCeleb, setActiveCeleb]         = useState<CelebrationEvent | null>(null);
  const [toastOpen, setToastOpen]             = useState(false);
  const processingRef                         = useRef(false);

  // Pop from queue whenever it grows and nothing is showing
  useEffect(() => {
    if (processingRef.current || celebQueue.length === 0) return;
    processingRef.current = true;

    const [next, ...rest] = celebQueue;
    setCelebQueue(rest);
    setActiveCeleb(next);
    setToastOpen(true);
    fireConfetti(next.milestone);
  }, [celebQueue]);

  const handleToastClose = useCallback(() => {
    setToastOpen(false);
    // Allow exit animation to finish, then clear active and let the next
    // useEffect tick process remaining queue items
    setTimeout(() => {
      setActiveCeleb(null);
      processingRef.current = false;
    }, 350);
  }, []);

  // ── Load ──────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [g, a] = await Promise.all([apiClient.listGoals(), apiClient.listAssets()]);
      setGoals(g);
      setAssets(a);
      const events = detectMilestones(g);
      if (events.length > 0) setCelebQueue((q) => [...q, ...events]);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleDelete = async (id: number) => {
    if (!window.confirm("Delete this goal?")) return;
    try {
      await apiClient.deleteGoal(id);
      setGoals((prev) => prev.filter((g) => g.id !== id));
    } catch (e: any) { setAlert({ type: "error", msg: e.message }); }
  };

  return (
    <Box>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} sx={{ mb: 3 }} spacing={1.5}>
        <Box>
          <Typography variant="h4" sx={{ mb: 0.25 }}>Goals</Typography>
          <Typography variant="body2" color="text.secondary">
            Map funds to goals, set allocation percentages, and track real progress with SIP guidance.
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddRoundedIcon />}
          onClick={() => { setEditGoal(null); setDialogOpen(true); }}>
          New Goal
        </Button>
      </Stack>

      {alert && <Alert severity={alert.type} onClose={() => setAlert(null)} sx={{ mb: 2 }}>{alert.msg}</Alert>}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 8 }}>
          {loading ? (
            <Grid container spacing={2}>
              {[1, 2].map((i) => <Grid size={{ xs: 12, sm: 6 }} key={i}><Card><CardContent sx={{ height: 200 }}><CircularProgress /></CardContent></Card></Grid>)}
            </Grid>
          ) : goals.length === 0 ? (
            <Card>
              <CardContent sx={{ py: 6, textAlign: "center" }}>
                <Typography variant="h6" color="text.secondary" gutterBottom>No goals yet</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Create your first financial goal — retirement, child's education, home purchase.
                </Typography>
                <Button variant="contained" startIcon={<AddRoundedIcon />}
                  onClick={() => { setEditGoal(null); setDialogOpen(true); }}>
                  Create Goal
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Grid container spacing={2}>
              {goals.map((g) => (
                <Grid size={{ xs: 12, sm: 6 }} key={g.id}>
                  <GoalCard
                    goal={g}
                    onEdit={() => { setEditGoal(g); setDialogOpen(true); }}
                    onDelete={() => handleDelete(g.id)}
                    onLink={() => { setLinkGoal(g); setLinkDialogOpen(true); }}
                  />
                </Grid>
              ))}
            </Grid>
          )}
        </Grid>

        <Grid size={{ xs: 12, md: 4 }}>
          <InflationCalculator />
        </Grid>
      </Grid>

      <GoalDialog open={dialogOpen} onClose={() => setDialogOpen(false)} onSaved={load} initial={editGoal} />
      {linkGoal && (
        <LinkAssetsDialog
          open={linkDialogOpen}
          onClose={() => setLinkDialogOpen(false)}
          onSaved={load}
          goal={linkGoal}
          allAssets={assets}
        />
      )}

      {/* ── Milestone celebration toast ──────────────────────────────────── */}
      <Snackbar
        open={toastOpen}
        onClose={handleToastClose}
        autoHideDuration={5500}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ top: { xs: 16, sm: 24 } }}
      >
        {activeCeleb ? (
          <Alert
            onClose={handleToastClose}
            severity={MILESTONE_SEVERITY[activeCeleb.milestone]}
            variant="filled"
            sx={{
              minWidth: { xs: 280, sm: 360 },
              fontWeight: 600,
              fontSize: "0.92rem",
              boxShadow: 6,
              borderRadius: 2,
              alignItems: "center",
              "& .MuiAlert-icon": { fontSize: 22 },
            }}
          >
            {MILESTONE_MSG[activeCeleb.milestone](activeCeleb.goalName, activeCeleb.goalIcon)}
          </Alert>
        ) : <span />}
      </Snackbar>
    </Box>
  );
}
