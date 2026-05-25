import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box, Typography, Button, Card, CardContent, Stack, Chip, IconButton,
  Table, TableBody, TableCell, TableHead, TableRow, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, MenuItem, Tooltip, Alert,
  Skeleton, CircularProgress, Collapse, ToggleButtonGroup, ToggleButton,
  Divider, Tab, Tabs, LinearProgress, InputAdornment,
} from "@mui/material";
import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import AddCircleOutlineRoundedIcon from "@mui/icons-material/AddCircleOutlineRounded";
import RemoveCircleOutlineRoundedIcon from "@mui/icons-material/RemoveCircleOutlineRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import Grid from "@mui/material/Grid2";
import { alpha } from "@mui/material/styles";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import { ASSET_CLASS_COLORS } from "../theme";
import apiClient from "../services/apiClient";

const fmt = (v?: number) =>
  v !== undefined && v !== null
    ? `₹${Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
    : "—";
const pct = (v?: number) => (v !== undefined ? `${v >= 0 ? "+" : ""}${v.toFixed(2)}%` : "—");

// ─── Blank form ───────────────────────────────────────────────────────────────

const BLANK: Record<string, any> = {
  name: "",
  asset_class: "indian_equity",
  symbol: "",
  exchange: "",
  quantity: "",
  buy_price: "",
  buy_date: "",
  manual_value: "",
  notes: "",
  // Recurring fields
  contribution_amount: "",
  contribution_frequency: "monthly",
  interest_rate_pct: "",
  contribution_start_date: "",
  initial_balance: "",
};

const FREQUENCY_OPTIONS = [
  { value: "weekly",    label: "Weekly" },
  { value: "monthly",   label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly",    label: "Yearly" },
];

/** SIP FV formula — mirrors the Python service exactly */
function calcProjectedValue(
  amount: number,
  frequency: string,
  annualRate: number,
  startDate: string,
  initialBalance: number = 0,
): number {
  if ((!amount && !initialBalance) || !annualRate || !startDate) return 0;
  const start = new Date(startDate);
  const today = new Date();
  const n = (today.getFullYear() - start.getFullYear()) * 12 + (today.getMonth() - start.getMonth());
  if (n <= 0) return Math.round(initialBalance);
  const r = annualRate / 100 / 12;
  // Part 1: compound the opening balance
  const lumpFV = r === 0 ? initialBalance : initialBalance * (1 + r) ** n;
  // Part 2: SIP FV for contributions
  const freqMap: Record<string, number> = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };
  const monthlyC = amount * (freqMap[frequency] ?? 12) / 12;
  const sipFV = r === 0 ? monthlyC * n : monthlyC * (((1 + r) ** n - 1) / r) * (1 + r);
  return Math.round(lumpFV + sipFV);
}

// ─── Add / Edit dialog ───────────────────────────────────────────────────────

function AssetDialog({
  open,
  onClose,
  onSaved,
  initial,
  assetClasses,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initial?: any;
  assetClasses: any[];
}) {
  const [form, setForm] = useState<Record<string, any>>(BLANK);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setForm(initial
        ? { ...BLANK, ...initial,
            contribution_amount: initial.contribution_amount ?? "",
            contribution_frequency: initial.contribution_frequency ?? "monthly",
            interest_rate_pct: initial.interest_rate_pct ?? "",
            contribution_start_date: initial.contribution_start_date ?? "",
            initial_balance: initial.initial_balance ?? "",
          }
        : BLANK);
      setError("");
    }
  }, [open, initial]);

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSave = async () => {
    if (!form.name.trim()) { setError("Name is required"); return; }
    setSaving(true);
    try {
      const payload: any = {
        name: form.name,
        asset_class: form.asset_class,
        symbol: form.symbol || null,
        exchange: form.exchange || null,
        quantity: form.quantity ? parseFloat(form.quantity) : null,
        buy_price: form.buy_price ? parseFloat(form.buy_price) : null,
        buy_date: form.buy_date || null,
        manual_value: form.manual_value ? parseFloat(form.manual_value) : null,
        notes: form.notes || null,
        // Recurring
        contribution_amount: form.contribution_amount ? parseFloat(form.contribution_amount) : null,
        contribution_frequency: form.contribution_frequency || null,
        interest_rate_pct: form.interest_rate_pct ? parseFloat(form.interest_rate_pct) : null,
        contribution_start_date: form.contribution_start_date || null,
        initial_balance: form.initial_balance ? parseFloat(form.initial_balance) : null,
      };
      if (initial?.id) {
        await apiClient.updateAsset(initial.id, payload);
      } else {
        await apiClient.createAsset(payload);
      }
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const ac = assetClasses.find((c: any) => c.key === form.asset_class);
  const priceable = ac?.priceable;
  const isRecurring = ac?.recurring;

  // Live projected value preview
  const projected = useMemo(() => calcProjectedValue(
    parseFloat(form.contribution_amount) || 0,
    form.contribution_frequency,
    parseFloat(form.interest_rate_pct) || 0,
    form.contribution_start_date,
    parseFloat(form.initial_balance) || 0,
  ), [form.contribution_amount, form.contribution_frequency, form.interest_rate_pct, form.contribution_start_date, form.initial_balance]);

  // Pre-fill interest rate when asset class changes to a recurring class
  const handleClassChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const key = e.target.value;
    const cls = assetClasses.find((c: any) => c.key === key);
    setForm((f) => ({
      ...f,
      asset_class: key,
      interest_rate_pct: (cls?.recurring && cls.default_rate && !f.interest_rate_pct)
        ? String(cls.default_rate)
        : f.interest_rate_pct,
    }));
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{initial?.id ? "Edit Asset" : "Add Asset"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}

          <TextField select label="Asset Class" value={form.asset_class} onChange={handleClassChange} fullWidth>
            {assetClasses.map((c: any) => (
              <MenuItem key={c.key} value={c.key}>{c.label}</MenuItem>
            ))}
          </TextField>

          <TextField label="Name / Description" value={form.name} onChange={set("name")} fullWidth required />

          {priceable && (
            <TextField
              label={ac.key === "mutual_fund" ? "AMFI Scheme Code" : ac.key === "crypto" ? "CoinGecko ID (e.g. bitcoin)" : "Symbol (e.g. RELIANCE)"}
              value={form.symbol} onChange={set("symbol")} fullWidth
              helperText="Used for live price refresh"
            />
          )}

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField label="Quantity / Units" value={form.quantity} onChange={set("quantity")} type="number" fullWidth />
            <TextField label="Avg Buy Price (₹)" value={form.buy_price} onChange={set("buy_price")} type="number" fullWidth />
          </Stack>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField label="Buy Date" value={form.buy_date} onChange={set("buy_date")} type="date"
              InputLabelProps={{ shrink: true }} fullWidth />
            <TextField label="Manual Value Override (₹)" value={form.manual_value} onChange={set("manual_value")}
              type="number" fullWidth helperText={isRecurring ? "Auto-filled on recalculate" : "Use for FD, real estate, etc."} />
          </Stack>

          {/* ── Recurring contribution section ─────────────────────────────── */}
          {isRecurring && (
            <>
              <Divider>
                <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 700, letterSpacing: "0.06em" }}>
                  RECURRING CONTRIBUTION
                </Typography>
              </Divider>

              <TextField
                label="Starting Balance (₹)"
                value={form.initial_balance}
                onChange={set("initial_balance")}
                type="number"
                fullWidth
                helperText="Your existing corpus before you started tracking (e.g. ₹2,00,000 already in EPF)"
                inputProps={{ min: 0 }}
              />

              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                <TextField
                  label="Contribution Amount (₹)"
                  value={form.contribution_amount}
                  onChange={set("contribution_amount")}
                  type="number"
                  fullWidth
                  helperText="Amount per contribution period"
                />
                <TextField
                  select
                  label="Frequency"
                  value={form.contribution_frequency}
                  onChange={set("contribution_frequency")}
                  fullWidth
                >
                  {FREQUENCY_OPTIONS.map((o) => (
                    <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                  ))}
                </TextField>
              </Stack>

              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                <TextField
                  label="Annual Interest Rate (%)"
                  value={form.interest_rate_pct}
                  onChange={set("interest_rate_pct")}
                  type="number"
                  fullWidth
                  helperText={ac?.default_rate ? `Default for ${ac.label}: ${ac.default_rate}%` : undefined}
                  inputProps={{ step: "0.01", min: 0 }}
                />
                <TextField
                  label="Contribution Start Date"
                  value={form.contribution_start_date}
                  onChange={set("contribution_start_date")}
                  type="date"
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                  helperText="When you started contributing"
                />
              </Stack>

              {/* Live projection preview */}
              {projected > 0 && (
                <Box sx={{
                  p: 1.5, borderRadius: 2,
                  bgcolor: (t) => t.palette.mode === "dark" ? "rgba(79,70,229,0.1)" : "#EEF2FF",
                  border: "1px solid",
                  borderColor: (t) => t.palette.mode === "dark" ? "rgba(79,70,229,0.3)" : "#C7D2FE",
                }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                    <Box>
                      <Typography variant="caption" sx={{ color: "primary.main", fontWeight: 700, textTransform: "none", letterSpacing: 0 }}>
                        Projected value today
                      </Typography>
                      <Typography variant="h6" fontWeight={800} sx={{ color: "primary.main", mt: 0.25 }}>
                        ₹{projected.toLocaleString("en-IN")}
                      </Typography>
                      {parseFloat(form.initial_balance) > 0 && parseFloat(form.contribution_amount) > 0 && (
                        <Typography variant="caption" color="text.disabled" sx={{ textTransform: "none", letterSpacing: 0 }}>
                          Opening corpus + new contributions, both compounded
                        </Typography>
                      )}
                    </Box>
                    <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0, textAlign: "right", maxWidth: 130, mt: 0.5 }}>
                      Monthly compounding (SIP formula)
                    </Typography>
                  </Stack>
                </Box>
              )}
            </>
          )}

          <TextField label="Notes" value={form.notes} onChange={set("notes")} multiline rows={2} fullWidth />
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

// ─── Asset class section ──────────────────────────────────────────────────────

function AssetClassSection({
  label,
  assetClass,
  assets,
  onEdit,
  onDelete,
}: {
  label: string;
  assetClass: string;
  assets: any[];
  onEdit: (a: any) => void;
  onDelete: (id: number) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const color = ASSET_CLASS_COLORS[assetClass] ?? "#94A3B8";
  const total = assets.reduce((s, a) => s + (a.current_value || 0), 0);
  const totalPnl = assets.reduce((s, a) => s + (a.pnl || 0), 0);

  return (
    <Card sx={{ mb: 2 }}>
      <Box
        sx={{
          px: 2.5, py: 1.5, cursor: "pointer",
          borderLeft: `4px solid ${color}`,
          display: "flex", alignItems: "center", gap: 1.5,
          bgcolor: alpha(color, 0.04),
          "&:hover": { bgcolor: alpha(color, 0.07) },
        }}
        onClick={() => setExpanded((x) => !x)}
      >
        <Box sx={{ flex: 1 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography fontWeight={700} fontSize={14}>{label}</Typography>
            <Chip label={assets.length} size="small" sx={{ height: 18, fontSize: 11, bgcolor: alpha(color, 0.15), color }} />
          </Stack>
        </Box>
        <Typography fontWeight={700} fontSize={14}>{fmt(total)}</Typography>
        <Typography variant="caption" sx={{ color: totalPnl >= 0 ? "success.dark" : "error.dark", fontWeight: 600, textTransform: "none", letterSpacing: 0, minWidth: 70, textAlign: "right" }}>
          {totalPnl >= 0 ? "+" : ""}{fmt(Math.abs(totalPnl))}
        </Typography>
        <IconButton size="small">{expanded ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />}</IconButton>
      </Box>

      <Collapse in={expanded}>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>Qty</TableCell>
                <TableCell align="right" sx={{ display: { xs: "none", md: "table-cell" } }}>Avg Buy</TableCell>
                <TableCell align="right" sx={{ display: { xs: "none", md: "table-cell" } }}>Cur. Price</TableCell>
                <TableCell align="right">Value</TableCell>
                <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>P&L</TableCell>
                <TableCell align="right">P&L %</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {assets.map((a) => (
                <TableRow key={a.id} hover>
                  <TableCell>
                    <Box>
                      <Stack direction="row" alignItems="center" spacing={0.75} flexWrap="wrap">
                        <Typography variant="body2" fontWeight={600}>{a.name}</Typography>
                        {a.contribution_amount && (
                          <Chip
                            label={`${a.contribution_frequency ?? "monthly"} · ${a.interest_rate_pct ?? "?"}%`}
                            size="small"
                            color="secondary"
                            sx={{ height: 18, fontSize: "0.6rem", fontWeight: 700, "& .MuiChip-label": { px: 0.75 } }}
                          />
                        )}
                      </Stack>
                      {a.symbol && <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0 }}>{a.symbol}</Typography>}
                      {a.contribution_amount && !a.symbol && (
                        <Typography variant="caption" color="text.disabled" sx={{ textTransform: "none", letterSpacing: 0 }}>
                          ₹{Number(a.contribution_amount).toLocaleString("en-IN")} / {a.contribution_frequency}
                        </Typography>
                      )}
                    </Box>
                  </TableCell>
                  <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>
                    <Typography variant="body2">{a.quantity ?? "—"}</Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ display: { xs: "none", md: "table-cell" } }}>
                    <Typography variant="body2">{a.buy_price ? fmt(a.buy_price) : "—"}</Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ display: { xs: "none", md: "table-cell" } }}>
                    <Typography variant="body2">{a.current_price ? fmt(a.current_price) : a.manual_value ? "Manual" : "—"}</Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" fontWeight={600}>{fmt(a.current_value)}</Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>
                    <Typography variant="body2" sx={{ color: a.pnl >= 0 ? "success.dark" : "error.dark" }}>
                      {a.pnl ? `${a.pnl >= 0 ? "+" : ""}${fmt(a.pnl)}` : "—"}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" sx={{ color: a.pnl_pct >= 0 ? "success.dark" : "error.dark", fontWeight: 600 }}>
                      {pct(a.pnl_pct)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                      <IconButton size="small" onClick={() => onEdit(a)}><EditRoundedIcon fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={() => onDelete(a.id)} sx={{ color: "error.main" }}>
                        <DeleteOutlineRoundedIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Collapse>
    </Card>
  );
}

// ─── Rebalance panel ─────────────────────────────────────────────────────────

const ACTION_COLOR: Record<string, string> = {
  buy:  "#10B981",
  sell: "#F43F5E",
  hold: "#94A3B8",
};

interface RebalItem {
  asset_class: string;
  label: string;
  current_value: number;
  actual_pct: number;
  target_pct: number | null;
  drift_pct: number | null;
  action: "buy" | "sell" | "hold";
  action_amount: number;
  has_target: boolean;
}

interface TargetRow {
  asset_class: string;
  target_pct: number | string;  // string while user types
}

function RebalancePanel({
  assets,
  assetClasses,
}: {
  assets: any[];
  assetClasses: any[];
}) {
  // ── state ──────────────────────────────────────────────────────────────────
  const [rebalData, setRebalData]       = useState<{ total_value: number; allocated_pct: number; items: RebalItem[] } | null>(null);
  const [targets, setTargets]           = useState<TargetRow[]>([]);
  const [saving, setSaving]             = useState(false);
  const [loading, setLoading]           = useState(true);
  const [saveAlert, setSaveAlert]       = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [newClass, setNewClass]         = useState("");

  // ── load ───────────────────────────────────────────────────────────────────
  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rebal, saved] = await Promise.all([
        apiClient.getRebalanceSuggestions(),
        apiClient.getTargetAllocation(),
      ]);
      setRebalData(rebal);
      setTargets(saved.map((r: any) => ({ asset_class: r.asset_class, target_pct: r.target_pct })));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  // ── derived helpers ────────────────────────────────────────────────────────
  const totalPct = targets.reduce((s, r) => s + (parseFloat(String(r.target_pct)) || 0), 0);
  const pctOk    = Math.abs(totalPct - 100) < 0.1;

  // Classes already in portfolio (for the add-new dropdown)
  const portfolioClasses = useMemo(() =>
    [...new Set(assets.map((a: any) => a.asset_class))].sort(),
  [assets]);

  const targetClassSet = new Set(targets.map((r) => r.asset_class));
  const addableClasses = assetClasses.filter((c: any) => !targetClassSet.has(c.key));

  // ── handlers ──────────────────────────────────────────────────────────────
  const handlePctChange = (cls: string, val: string) =>
    setTargets((prev) => prev.map((r) => r.asset_class === cls ? { ...r, target_pct: val } : r));

  const handleRemove = (cls: string) =>
    setTargets((prev) => prev.filter((r) => r.asset_class !== cls));

  const handleAdd = () => {
    if (!newClass || targetClassSet.has(newClass)) return;
    setTargets((prev) => [...prev, { asset_class: newClass, target_pct: "" }]);
    setNewClass("");
  };

  const handleSave = async () => {
    if (!pctOk && targets.length > 0) {
      setSaveAlert({ type: "error", msg: `Percentages must sum to 100% (currently ${totalPct.toFixed(1)}%).` });
      return;
    }
    setSaving(true);
    try {
      await apiClient.setTargetAllocation(
        targets.map((r) => ({ asset_class: r.asset_class, target_pct: parseFloat(String(r.target_pct)) || 0 }))
      );
      setSaveAlert({ type: "success", msg: "Target allocation saved." });
      await loadAll();
    } catch (e: any) {
      setSaveAlert({ type: "error", msg: e.message });
    } finally {
      setSaving(false);
    }
  };

  // ── quick-fill: distribute evenly across portfolio classes ────────────────
  const handleAutoFill = () => {
    if (!portfolioClasses.length) return;
    const pct = parseFloat((100 / portfolioClasses.length).toFixed(1));
    setTargets(portfolioClasses.map((cls) => ({ asset_class: cls, target_pct: pct })));
  };

  // ── render ─────────────────────────────────────────────────────────────────
  if (loading) return (
    <Stack spacing={2} sx={{ mt: 2 }}>
      {[1, 2, 3].map((i) => <Skeleton key={i} variant="rectangular" height={72} sx={{ borderRadius: 2 }} />)}
    </Stack>
  );

  return (
    <Grid container spacing={2} sx={{ mt: 0 }} alignItems="flex-start">

      {/* ── LEFT: Target allocation editor ──────────────────────────────── */}
      <Grid size={{ xs: 12, md: 5 }}>
        <Card>
          <CardContent sx={{ p: 2.5 }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
              <Stack direction="row" alignItems="center" spacing={1}>
                <TuneRoundedIcon sx={{ fontSize: 17, color: "primary.main" }} />
                <Typography variant="subtitle2">Target Allocation</Typography>
              </Stack>
              <Tooltip title="Distribute 100% evenly across your portfolio classes">
                <Button size="small" variant="text" sx={{ fontSize: 11, py: 0.25, px: 0.75, textTransform: "none" }}
                  onClick={handleAutoFill}>
                  Auto-fill
                </Button>
              </Tooltip>
            </Stack>

            {saveAlert && (
              <Alert severity={saveAlert.type} onClose={() => setSaveAlert(null)} sx={{ mb: 1.5, py: 0.5 }}>
                {saveAlert.msg}
              </Alert>
            )}

            {targets.length === 0 ? (
              <Box sx={{ py: 2, textAlign: "center" }}>
                <Typography variant="body2" color="text.secondary">
                  No targets set yet — add asset classes below.
                </Typography>
              </Box>
            ) : (
              <Stack spacing={0.75} sx={{ mb: 1.5 }}>
                {targets.map((row) => {
                  const cls = assetClasses.find((c: any) => c.key === row.asset_class);
                  const color = ASSET_CLASS_COLORS[row.asset_class] ?? "#94A3B8";
                  const numVal = parseFloat(String(row.target_pct)) || 0;
                  return (
                    <Stack key={row.asset_class} direction="row" alignItems="center" spacing={1}>
                      <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color, flexShrink: 0 }} />
                      <Typography variant="body2" sx={{ flex: 1, fontSize: 12 }} noWrap>
                        {cls?.label ?? row.asset_class}
                      </Typography>
                      <TextField
                        value={row.target_pct}
                        onChange={(e) => handlePctChange(row.asset_class, e.target.value)}
                        size="small"
                        type="number"
                        inputProps={{ min: 0, max: 100, step: 0.5 }}
                        InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                        sx={{ width: 90, "& .MuiInputBase-input": { py: 0.6, fontSize: 13 } }}
                        error={numVal < 0 || numVal > 100}
                      />
                      <Tooltip title="Remove">
                        <IconButton size="small" onClick={() => handleRemove(row.asset_class)}
                          sx={{ color: "text.disabled", "&:hover": { color: "error.main" } }}>
                          <RemoveCircleOutlineRoundedIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  );
                })}
              </Stack>
            )}

            {/* Total bar */}
            {targets.length > 0 && (
              <Box sx={{ mb: 1.5 }}>
                <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>
                    Total
                  </Typography>
                  <Typography variant="caption" sx={{
                    fontWeight: 700, textTransform: "none", letterSpacing: 0,
                    color: pctOk ? "success.main" : Math.abs(totalPct - 100) < 5 ? "warning.main" : "error.main",
                  }}>
                    {totalPct.toFixed(1)}%
                    {pctOk && " ✓"}
                    {!pctOk && ` (${totalPct > 100 ? "+" : ""}${(totalPct - 100).toFixed(1)}%)`}
                  </Typography>
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={Math.min(totalPct, 100)}
                  color={pctOk ? "success" : totalPct > 100 ? "error" : "warning"}
                  sx={{ height: 4, borderRadius: 99 }}
                />
              </Box>
            )}

            {/* Add new class */}
            <Stack direction="row" spacing={1} alignItems="center">
              <TextField
                select
                size="small"
                value={newClass}
                onChange={(e) => setNewClass(e.target.value)}
                sx={{ flex: 1, "& .MuiInputBase-input": { fontSize: 12, py: 0.75 } }}
                SelectProps={{ displayEmpty: true }}
              >
                <MenuItem value="" disabled><em>Add asset class…</em></MenuItem>
                {addableClasses.map((c: any) => (
                  <MenuItem key={c.key} value={c.key} sx={{ fontSize: 12 }}>{c.label}</MenuItem>
                ))}
              </TextField>
              <Tooltip title="Add to targets">
                <IconButton
                  size="small"
                  onClick={handleAdd}
                  disabled={!newClass}
                  sx={{ color: newClass ? "primary.main" : "text.disabled" }}
                >
                  <AddCircleOutlineRoundedIcon sx={{ fontSize: 20 }} />
                </IconButton>
              </Tooltip>
            </Stack>

            {/* Save button */}
            <Button
              fullWidth
              variant="contained"
              size="small"
              onClick={handleSave}
              disabled={saving || targets.length === 0}
              startIcon={saving ? <CircularProgress size={14} /> : <CheckCircleOutlineRoundedIcon />}
              sx={{ mt: 1.5 }}
            >
              Save Targets
            </Button>
          </CardContent>
        </Card>
      </Grid>

      {/* ── RIGHT: Rebalancing suggestions ───────────────────────────────── */}
      <Grid size={{ xs: 12, md: 7 }}>
        <Card>
          <CardContent sx={{ p: 2.5 }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.5 }}>
              <Stack direction="row" alignItems="center" spacing={1}>
                <AccountBalanceWalletRoundedIcon sx={{ fontSize: 17, color: "primary.main" }} />
                <Typography variant="subtitle2">Rebalancing Suggestions</Typography>
              </Stack>
              {rebalData && (
                <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>
                  Portfolio: {rebalData.total_value > 0
                    ? `₹${rebalData.total_value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
                    : "—"}
                </Typography>
              )}
            </Stack>

            {!rebalData || rebalData.items.length === 0 ? (
              <Box sx={{ py: 4, textAlign: "center" }}>
                <Typography variant="body2" color="text.secondary">
                  {rebalData?.items.length === 0
                    ? "No assets in portfolio yet."
                    : "Set your target allocation on the left to see suggestions."}
                </Typography>
              </Box>
            ) : (
              <>
                {/* Summary chips */}
                {rebalData.allocated_pct > 0 && (
                  <Stack direction="row" spacing={1} flexWrap="wrap" rowGap={0.5} sx={{ mb: 2 }}>
                    {rebalData.items.filter((i) => i.has_target && i.action === "buy").length > 0 && (
                      <Chip
                        label={`${rebalData.items.filter((i) => i.has_target && i.action === "buy").length} to buy`}
                        size="small"
                        sx={{ bgcolor: "rgba(16,185,129,0.1)", color: "#059669", fontWeight: 700, fontSize: "0.7rem", height: 22, "& .MuiChip-label": { px: 0.75 } }}
                      />
                    )}
                    {rebalData.items.filter((i) => i.has_target && i.action === "sell").length > 0 && (
                      <Chip
                        label={`${rebalData.items.filter((i) => i.has_target && i.action === "sell").length} to sell`}
                        size="small"
                        sx={{ bgcolor: "rgba(244,63,94,0.1)", color: "#e11d48", fontWeight: 700, fontSize: "0.7rem", height: 22, "& .MuiChip-label": { px: 0.75 } }}
                      />
                    )}
                    {rebalData.allocated_pct < 99.5 && (
                      <Chip
                        label={`${(100 - rebalData.allocated_pct).toFixed(1)}% unallocated`}
                        size="small"
                        variant="outlined"
                        sx={{ fontWeight: 600, fontSize: "0.7rem", height: 22, "& .MuiChip-label": { px: 0.75 } }}
                      />
                    )}
                  </Stack>
                )}

                {/* Per-class rows */}
                <Stack spacing={1.5}>
                  {rebalData.items.map((item) => {
                    const color = ASSET_CLASS_COLORS[item.asset_class] ?? "#94A3B8";
                    const actionColor = ACTION_COLOR[item.action];
                    return (
                      <Box key={item.asset_class}>
                        {/* Row header */}
                        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                          <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color, flexShrink: 0 }} />
                          <Typography variant="body2" sx={{ flex: 1, fontWeight: 500, fontSize: 12 }} noWrap>
                            {item.label}
                          </Typography>

                          {/* Pct display */}
                          <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0, color: "text.secondary", flexShrink: 0 }}>
                            {item.actual_pct.toFixed(1)}%
                            {item.target_pct !== null && (
                              <Box component="span" sx={{ color: "text.disabled" }}>
                                {" "}/ {item.target_pct.toFixed(1)}%
                              </Box>
                            )}
                          </Typography>

                          {/* Drift badge */}
                          {item.drift_pct !== null && (
                            <Chip
                              label={`${item.drift_pct >= 0 ? "+" : ""}${item.drift_pct.toFixed(1)}%`}
                              size="small"
                              sx={{
                                height: 18,
                                fontSize: "0.65rem",
                                fontWeight: 700,
                                bgcolor: item.drift_pct === 0
                                  ? "action.hover"
                                  : item.drift_pct > 0
                                    ? "rgba(244,63,94,0.08)"
                                    : "rgba(16,185,129,0.08)",
                                color: item.drift_pct === 0
                                  ? "text.secondary"
                                  : item.drift_pct > 0
                                    ? "#e11d48"
                                    : "#059669",
                                "& .MuiChip-label": { px: 0.6 },
                              }}
                            />
                          )}

                          {/* Action */}
                          {item.action !== "hold" && (
                            <Chip
                              icon={item.action === "buy"
                                ? <AddCircleOutlineRoundedIcon sx={{ fontSize: "12px !important" }} />
                                : <RemoveCircleOutlineRoundedIcon sx={{ fontSize: "12px !important" }} />}
                              label={`${item.action.toUpperCase()} ₹${item.action_amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
                              size="small"
                              sx={{
                                height: 20,
                                fontSize: "0.68rem",
                                fontWeight: 700,
                                bgcolor: item.action === "buy" ? "rgba(16,185,129,0.1)" : "rgba(244,63,94,0.1)",
                                color: actionColor,
                                "& .MuiChip-label": { pl: 0.25, pr: 0.75 },
                                "& .MuiChip-icon": { color: `${actionColor} !important`, ml: "4px !important" },
                              }}
                            />
                          )}
                        </Stack>

                        {/* Dual bar: actual (solid) vs target (ghost line) */}
                        {item.target_pct !== null && item.target_pct > 0 && (
                          <Box sx={{ position: "relative", height: 5, borderRadius: 99, bgcolor: "action.hover" }}>
                            {/* Actual fill */}
                            <Box sx={{
                              position: "absolute", left: 0, top: 0, bottom: 0,
                              width: `${Math.min(item.actual_pct, 100)}%`,
                              borderRadius: 99,
                              bgcolor: color,
                              opacity: 0.75,
                              transition: "width 0.4s ease",
                            }} />
                            {/* Target marker (dashed vertical line) */}
                            <Box sx={{
                              position: "absolute", top: -2, bottom: -2,
                              left: `${Math.min(item.target_pct, 100)}%`,
                              width: 2,
                              borderRadius: 1,
                              bgcolor: color,
                              opacity: 0.45,
                            }} />
                          </Box>
                        )}
                        {!item.has_target && (
                          <Box sx={{ position: "relative", height: 5, borderRadius: 99, bgcolor: "action.hover" }}>
                            <Box sx={{
                              position: "absolute", left: 0, top: 0, bottom: 0,
                              width: `${Math.min(item.actual_pct, 100)}%`,
                              borderRadius: 99,
                              bgcolor: "#94A3B8",
                              opacity: 0.4,
                            }} />
                          </Box>
                        )}
                      </Box>
                    );
                  })}
                </Stack>

                {/* Legend */}
                <Stack direction="row" spacing={2} sx={{ mt: 2 }}>
                  <Stack direction="row" alignItems="center" spacing={0.5}>
                    <Box sx={{ width: 16, height: 5, borderRadius: 99, bgcolor: "primary.main", opacity: 0.7 }} />
                    <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>Actual</Typography>
                  </Stack>
                  <Stack direction="row" alignItems="center" spacing={0.5}>
                    <Box sx={{ width: 2, height: 11, borderRadius: 1, bgcolor: "primary.main", opacity: 0.45 }} />
                    <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>Target</Typography>
                  </Stack>
                </Stack>
              </>
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AssetsPage() {
  const [assets, setAssets] = useState<any[]>([]);
  const [assetClasses, setAssetClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [kiteConnected, setKiteConnected] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [alert, setAlert] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [sortBy, setSortBy] = useState<"value" | "pnl" | "alpha">("value");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [tab, setTab] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, c, kite] = await Promise.all([
        apiClient.listAssets(),
        apiClient.listAssetClasses(),
        apiClient.getKiteStatus().catch(() => ({ token_valid: false })),
      ]);
      setAssets(a);
      setAssetClasses(c);
      setKiteConnected(kite.token_valid);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().then(() => {
      // Auto-recalculate recurring assets silently on page load
      apiClient.recalculateRecurring()
        .then((r: any) => { if (r.updated > 0) load(); })
        .catch(() => {});
    });
  }, [load]);

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      const r = await apiClient.recalculateRecurring();
      setAlert({ type: "success", msg: `Recalculated ${r.updated} recurring asset${r.updated !== 1 ? "s" : ""}${r.errors ? ` (${r.errors} errors)` : ""}.` });
      await load();
    } catch (e: any) {
      setAlert({ type: "error", msg: e.message });
    } finally {
      setRecalculating(false);
    }
  };

  const handleRefreshPrices = async () => {
    setRefreshing(true);
    try {
      const r = await apiClient.refreshPrices();
      setAlert({ type: "success", msg: `Refreshed ${r.updated} prices (${r.skipped} skipped / no symbol).` });
      await load();
    } catch (e: any) {
      setAlert({ type: "error", msg: e.message });
    } finally {
      setRefreshing(false);
    }
  };

  const handleKiteSync = async () => {
    setSyncing(true);
    try {
      const r = await apiClient.kiteSync(true);
      setAlert({
        type: "success",
        msg: `Kite sync complete — Equity: ${r.equity.created} created, ${r.equity.updated} updated · MF: ${r.mutual_funds.created} created, ${r.mutual_funds.updated} updated`,
      });
      await load();
    } catch (e: any) {
      setAlert({ type: "error", msg: `Kite sync failed: ${e.message}` });
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Delete this asset?")) return;
    try {
      await apiClient.deleteAsset(id);
      setAssets((prev) => prev.filter((a) => a.id !== id));
    } catch (e: any) {
      setAlert({ type: "error", msg: e.message });
    }
  };

  // Group assets by class
  const grouped = assets.reduce<Record<string, any[]>>((acc, a) => {
    acc[a.asset_class] = acc[a.asset_class] ?? [];
    acc[a.asset_class].push(a);
    return acc;
  }, {});

  const totalValue = assets.reduce((s, a) => s + (a.current_value || 0), 0);
  const totalInvested = assets.reduce((s, a) => s + (a.invested_value || 0), 0);
  const totalPnl = totalValue - totalInvested;

  // Sort groups
  const sortedGroups = Object.entries(grouped).sort(([clsA, itemsA], [clsB, itemsB]) => {
    const labelA = assetClasses.find((c: any) => c.key === clsA)?.label ?? clsA;
    const labelB = assetClasses.find((c: any) => c.key === clsB)?.label ?? clsB;
    const valA = itemsA.reduce((s: number, a: any) => s + (a.current_value || 0), 0);
    const valB = itemsB.reduce((s: number, a: any) => s + (a.current_value || 0), 0);
    const pnlA = itemsA.reduce((s: number, a: any) => s + (a.pnl || 0), 0);
    const pnlB = itemsB.reduce((s: number, a: any) => s + (a.pnl || 0), 0);

    let cmp = 0;
    if (sortBy === "value")  cmp = valA - valB;
    if (sortBy === "pnl")   cmp = pnlA - pnlB;
    if (sortBy === "alpha")  cmp = labelA.localeCompare(labelB);

    return sortDir === "desc" ? -cmp : cmp;
  });

  return (
    <Box>
      {/* Header */}
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} sx={{ mb: 3 }} spacing={1.5}>
        <Box>
          <Typography variant="h4" sx={{ mb: 0.25 }}>Assets</Typography>
          <Typography variant="body2" color="text.secondary">
            Track all your investments across 20+ asset classes.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap">
          {kiteConnected && (
            <Tooltip title="Pull latest holdings & prices from Zerodha Kite">
              <Button
                variant="outlined"
                color="success"
                startIcon={syncing ? <CircularProgress size={14} /> : <SyncRoundedIcon />}
                onClick={handleKiteSync}
                disabled={syncing || refreshing}
                sx={{ borderColor: "success.main", color: "success.dark" }}
              >
                Sync from Kite
              </Button>
            </Tooltip>
          )}
          <Tooltip title="Recalculate values for EPF, PPF, NPS, RD and other recurring assets">
            <Button
              variant="outlined"
              startIcon={recalculating ? <CircularProgress size={14} /> : <AutorenewRoundedIcon />}
              onClick={handleRecalculate}
              disabled={recalculating || refreshing || syncing}
              color="secondary"
            >
              Recalculate
            </Button>
          </Tooltip>
          <Tooltip title="Refresh live prices for all priceable assets">
            <Button
              variant="outlined"
              startIcon={refreshing ? <CircularProgress size={14} /> : <RefreshRoundedIcon />}
              onClick={handleRefreshPrices}
              disabled={refreshing || syncing || recalculating}
            >
              Refresh Prices
            </Button>
          </Tooltip>
          <Button
            variant="contained"
            startIcon={<AddRoundedIcon />}
            onClick={() => { setEditing(null); setDialogOpen(true); }}
          >
            Add Asset
          </Button>
        </Stack>
      </Stack>

      {/* Alert */}
      {alert && (
        <Alert severity={alert.type} onClose={() => setAlert(null)} sx={{ mb: 2 }}>
          {alert.msg}
        </Alert>
      )}

      {/* Tab bar */}
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        sx={{ mb: 2, borderBottom: "1px solid", borderColor: "divider" }}
        TabIndicatorProps={{ style: { height: 2 } }}
      >
        <Tab label="Holdings" sx={{ textTransform: "none", fontWeight: 600, minHeight: 40, py: 0.5 }} />
        <Tab
          label="Rebalance"
          icon={<TuneRoundedIcon sx={{ fontSize: 15 }} />}
          iconPosition="start"
          sx={{ textTransform: "none", fontWeight: 600, minHeight: 40, py: 0.5 }}
        />
      </Tabs>

      {/* Rebalance panel */}
      {tab === 1 && (
        <RebalancePanel assets={assets} assetClasses={assetClasses} />
      )}

      {/* Holdings view — only shown on tab 0 */}
      {tab === 0 && <>

      {/* Summary strip */}
      {!loading && assets.length > 0 && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {[
            { label: "Total Portfolio", value: totalValue },
            { label: "Total Invested", value: totalInvested },
            { label: "Total P&L", value: totalPnl, color: totalPnl >= 0 ? "success.dark" : "error.dark" },
          ].map(({ label, value, color }: any) => (
            <Grid size={{ xs: 12, sm: 4 }} key={label}>
              <Card sx={{ p: 2, height: "100%" }}>
                <Typography variant="caption">{label}</Typography>
                <Typography variant="h6" fontWeight={700} sx={{ color: color || "text.primary" }}>
                  {fmt(value)}
                </Typography>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {/* Sort controls */}
      {!loading && Object.keys(grouped).length > 1 && (
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2 }} flexWrap="wrap">
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, flexShrink: 0 }}>
            Sort by
          </Typography>
          <ToggleButtonGroup
            value={sortBy}
            exclusive
            size="small"
            onChange={(_, v) => { if (v) setSortBy(v); }}
            sx={{ "& .MuiToggleButton-root": { px: 1.5, py: 0.5, fontSize: 12, textTransform: "none", fontWeight: 500 } }}
          >
            <ToggleButton value="value">Value</ToggleButton>
            <ToggleButton value="pnl">P&amp;L</ToggleButton>
            <ToggleButton value="alpha">A–Z</ToggleButton>
          </ToggleButtonGroup>
          <Tooltip title={sortDir === "desc" ? "Descending — click for ascending" : "Ascending — click for descending"}>
            <IconButton
              size="small"
              onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 1,
                color: "text.secondary",
                "&:hover": { color: "primary.main", borderColor: "primary.main" },
              }}
            >
              {sortDir === "desc"
                ? <ArrowDownwardRoundedIcon sx={{ fontSize: 16 }} />
                : <ArrowUpwardRoundedIcon sx={{ fontSize: 16 }} />}
            </IconButton>
          </Tooltip>
        </Stack>
      )}

      {/* Asset groups */}
      {loading ? (
        [1, 2, 3].map((i) => <Skeleton key={i} variant="rectangular" height={80} sx={{ mb: 2, borderRadius: 2 }} />)
      ) : sortedGroups.length === 0 ? (
        <Card>
          <CardContent sx={{ py: 6, textAlign: "center" }}>
            <Typography variant="h6" color="text.secondary" gutterBottom>No assets yet</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Add your first asset or use Bulk Import to get started.
            </Typography>
            <Button variant="contained" startIcon={<AddRoundedIcon />}
              onClick={() => { setEditing(null); setDialogOpen(true); }}>
              Add Asset
            </Button>
          </CardContent>
        </Card>
      ) : (
        sortedGroups.map(([cls, items]) => {
          const classInfo = assetClasses.find((c: any) => c.key === cls);
          return (
            <AssetClassSection
              key={cls}
              label={classInfo?.label ?? cls}
              assetClass={cls}
              assets={items}
              onEdit={(a) => { setEditing(a); setDialogOpen(true); }}
              onDelete={handleDelete}
            />
          );
        })
      )}

      </> /* end tab === 0 */}

      {/* Dialog */}
      <AssetDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditing(null); }}
        onSaved={load}
        initial={editing}
        assetClasses={assetClasses}
      />
    </Box>
  );
}
