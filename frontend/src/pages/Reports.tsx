import React, { useEffect, useState, useCallback } from "react";
import {
  Box, Card, CardContent, Typography, Stack, Button, Chip, Skeleton,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
  IconButton, Tooltip,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import Grid from "@mui/material/Grid2";
import AddCircleOutlineRoundedIcon from "@mui/icons-material/AddCircleOutlineRounded";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  ResponsiveContainer, Legend,
} from "recharts";
import apiClient from "../services/apiClient";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (v?: number | null) =>
  v !== undefined && v !== null
    ? `₹${Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
    : "—";

const fmtShort = (v: number) => {
  if (Math.abs(v) >= 10_000_000) return `₹${(v / 10_000_000).toFixed(1)}Cr`;
  if (Math.abs(v) >= 100_000) return `₹${(v / 100_000).toFixed(1)}L`;
  if (Math.abs(v) >= 1000) return `₹${(v / 1000).toFixed(0)}k`;
  return `₹${v.toFixed(0)}`;
};

const pct = (v?: number) =>
  v !== undefined ? `${v >= 0 ? "+" : ""}${v.toFixed(2)}%` : "—";

const deltaColor = (v?: number) =>
  v === undefined ? "text.secondary" : v >= 0 ? "success.dark" : "error.dark";

// ─── Delta card ───────────────────────────────────────────────────────────────

function DeltaCard({
  label, current, delta, deltaLabel, isCurrency = true, invert = false,
}: {
  label: string;
  current?: number;
  delta?: number;
  deltaLabel?: string;
  isCurrency?: boolean;
  invert?: boolean; // for expenses: lower = better
}) {
  const positive = delta !== undefined ? (invert ? delta < 0 : delta >= 0) : true;
  const color = delta === undefined ? "text.secondary" : positive ? "success.dark" : "error.dark";

  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ p: 2.5 }}>
        <Typography variant="caption" color="text.secondary">{label}</Typography>
        <Typography variant="h5" sx={{ fontWeight: 700, letterSpacing: "-0.02em", mt: 0.5 }}>
          {current === undefined ? <Skeleton width={120} /> : isCurrency ? fmt(current) : `${current?.toFixed(1)}%`}
        </Typography>
        {delta !== undefined && (
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.75 }}>
            {positive
              ? <TrendingUpIcon sx={{ fontSize: 14, color }} />
              : <TrendingDownIcon sx={{ fontSize: 14, color }} />}
            <Typography variant="caption" sx={{ color, fontWeight: 600, textTransform: "none", letterSpacing: 0 }}>
              {deltaLabel || (isCurrency ? fmt(Math.abs(delta)) : `${Math.abs(delta).toFixed(1)}pp`)} vs prev snapshot
            </Typography>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Timeline chart ───────────────────────────────────────────────────────────

function TimelineChart({ data }: { data: any[] }) {
  if (!data?.length) {
    return (
      <Card>
        <CardContent sx={{ p: 2.5, display: "flex", alignItems: "center", justifyContent: "center", minHeight: 240 }}>
          <Typography color="text.secondary" variant="body2">
            No history yet — take a snapshot to start tracking.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent sx={{ p: 2.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 2 }}>Net Worth Timeline</Typography>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="gNW" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gAV" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10B981" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "#94A3B8" }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#94A3B8" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={fmtShort}
              width={62}
            />
            <RTooltip
              formatter={(value: number, name: string) => [fmt(value), name]}
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Area
              type="monotone"
              dataKey="net_worth"
              name="Net Worth"
              stroke="#4F46E5"
              strokeWidth={2}
              fill="url(#gNW)"
              dot={false}
              activeDot={{ r: 4 }}
            />
            <Area
              type="monotone"
              dataKey="total_asset_value"
              name="Assets"
              stroke="#10B981"
              strokeWidth={2}
              fill="url(#gAV)"
              dot={false}
              activeDot={{ r: 4 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

// ─── History table ────────────────────────────────────────────────────────────

function HistoryTable({
  rows,
  onDelete,
}: {
  rows: any[];
  onDelete: (id: number) => void;
}) {
  if (!rows?.length) {
    return (
      <Card>
        <CardContent sx={{ p: 2.5, textAlign: "center" }}>
          <Typography color="text.secondary" variant="body2">No snapshots yet.</Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent sx={{ p: 2.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 2 }}>Snapshot History</Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                {["Date", "Net Worth", "Portfolio", "Cash", "Month Income", "Month Expense", "Savings %", "Note", ""].map((h) => (
                  <TableCell
                    key={h}
                    sx={{ fontSize: 11, fontWeight: 600, color: "text.secondary", py: 1, whiteSpace: "nowrap" }}
                  >
                    {h}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow
                  key={r.id}
                  sx={{
                    bgcolor: i === 0 ? (t: any) => alpha(t.palette.primary.main, 0.04) : "inherit",
                    "&:last-child td": { border: 0 },
                  }}
                >
                  <TableCell sx={{ fontSize: 12, whiteSpace: "nowrap", fontWeight: i === 0 ? 600 : 400 }}>
                    {r.report_date}
                    {i === 0 && (
                      <Chip
                        label="Latest"
                        size="small"
                        sx={{ ml: 1, height: 18, fontSize: 10, bgcolor: "primary.main", color: "#fff" }}
                      />
                    )}
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, fontWeight: 600 }}>{fmt(r.net_worth)}</TableCell>
                  <TableCell sx={{ fontSize: 12 }}>{fmt(r.total_asset_value)}</TableCell>
                  <TableCell sx={{ fontSize: 12 }}>{fmt(r.cash_balance)}</TableCell>
                  <TableCell sx={{ fontSize: 12 }}>{fmt(r.month_income)}</TableCell>
                  <TableCell sx={{ fontSize: 12 }}>{fmt(r.month_expense)}</TableCell>
                  <TableCell
                    sx={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: r.savings_rate >= 20 ? "success.dark" : r.savings_rate > 0 ? "warning.dark" : "error.dark",
                    }}
                  >
                    {r.savings_rate?.toFixed(1)}%
                  </TableCell>
                  <TableCell sx={{ fontSize: 12, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {r.note || (
                      <Typography variant="caption" color="text.disabled">—</Typography>
                    )}
                  </TableCell>
                  <TableCell sx={{ py: 0 }}>
                    <Tooltip title="Delete snapshot">
                      <IconButton size="small" onClick={() => onDelete(r.id)} sx={{ color: "error.light" }}>
                        <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
}

// ─── Snapshot dialog ──────────────────────────────────────────────────────────

function SnapshotDialog({
  open,
  onClose,
  onConfirm,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
  loading: boolean;
}) {
  const [note, setNote] = useState("");
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Take Snapshot Now</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Captures your current net worth, portfolio, and cash flow into a timestamped report.
        </Typography>
        <TextField
          label="Note (optional)"
          placeholder="e.g. After salary credited"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          fullWidth
          size="small"
          inputProps={{ maxLength: 500 }}
          multiline
          rows={2}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={loading}>Cancel</Button>
        <Button
          variant="contained"
          disabled={loading}
          onClick={() => { onConfirm(note); setNote(""); }}
        >
          {loading ? "Saving…" : "Save Snapshot"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const [comparison, setComparison] = useState<any>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(() => {
    apiClient.getComparison().then(setComparison).catch(console.error);
    apiClient.getTimeline(36).then(setTimeline).catch(console.error);
    apiClient.listReports(100).then(setHistory).catch(console.error);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSnapshot = async (note: string) => {
    setSaving(true);
    try {
      await apiClient.generateReport(note);
      setDialogOpen(false);
      loadAll();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Delete this snapshot?")) return;
    try {
      await apiClient.deleteReport(id);
      loadAll();
    } catch (err) {
      console.error(err);
    }
  };

  const cur = comparison?.current;
  const prev = comparison?.previous;

  return (
    <Box>
      {/* Header */}
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ mb: 0.5 }}>Reports</Typography>
          <Typography variant="body2" color="text.secondary">
            Historical snapshots of your financial state — net worth, income, expenses.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddCircleOutlineRoundedIcon />}
          onClick={() => setDialogOpen(true)}
          sx={{ flexShrink: 0 }}
        >
          Take Snapshot
        </Button>
      </Stack>

      {/* Auto-snapshot info */}
      <Card
        sx={{
          mb: 3,
          bgcolor: (t: any) => alpha(t.palette.primary.main, 0.06),
          border: "1px solid",
          borderColor: (t: any) => alpha(t.palette.primary.main, 0.15),
        }}
        elevation={0}
      >
        <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <InfoOutlinedIcon sx={{ color: "primary.main", fontSize: 18, flexShrink: 0 }} />
            <Typography variant="body2" sx={{ color: "primary.dark" }}>
              A snapshot is automatically saved once per day when you load the Dashboard.
              Use the button above to save an extra snapshot at any time.
            </Typography>
          </Stack>
        </CardContent>
      </Card>

      {/* Delta cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <DeltaCard
            label="Net Worth"
            current={cur?.net_worth}
            delta={comparison?.net_worth_delta}
            deltaLabel={comparison ? `${pct(comparison.net_worth_delta_pct)} (${fmt(Math.abs(comparison.net_worth_delta))})` : undefined}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <DeltaCard
            label="Month Income"
            current={cur?.month_income}
            delta={comparison?.income_delta}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <DeltaCard
            label="Month Expenses"
            current={cur?.month_expense}
            delta={comparison?.expense_delta}
            invert
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <DeltaCard
            label="Savings Rate"
            current={cur?.savings_rate}
            delta={comparison?.savings_rate_delta}
            isCurrency={false}
          />
        </Grid>
      </Grid>

      {/* Period labels */}
      {cur && prev && (
        <Stack direction="row" spacing={2} sx={{ mb: 3 }}>
          <Chip
            label={`Current snapshot: ${cur.report_date}`}
            size="small"
            sx={{ bgcolor: (t: any) => alpha(t.palette.primary.main, 0.1), color: "primary.dark", fontWeight: 600 }}
          />
          <Chip
            label={`vs. ${prev.report_date}`}
            size="small"
            variant="outlined"
            sx={{ color: "text.secondary" }}
          />
        </Stack>
      )}

      {/* Timeline chart */}
      <Box sx={{ mb: 3 }}>
        {!timeline.length && !comparison ? (
          <Card><Skeleton variant="rectangular" height={300} /></Card>
        ) : (
          <TimelineChart data={timeline} />
        )}
      </Box>

      {/* History table */}
      {!history.length && !comparison ? (
        <Card><Skeleton variant="rectangular" height={200} /></Card>
      ) : (
        <HistoryTable rows={history} onDelete={handleDelete} />
      )}

      {/* Snapshot dialog */}
      <SnapshotDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onConfirm={handleSnapshot}
        loading={saving}
      />
    </Box>
  );
}
