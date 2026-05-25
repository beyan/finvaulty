import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  Box, Typography, Stack, Chip, Tabs, Tab, Card, CardContent,
  Button, CircularProgress, IconButton, TextField, InputAdornment,
  Table, TableHead, TableRow, TableCell, TableBody, Tooltip,
  TablePagination,
} from "@mui/material";
import NewTransactionDialog from "../components/NewTransactionDialog";
import { alpha } from "@mui/material/styles";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import AddRoundedIcon2 from "@mui/icons-material/AddCircleOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import Grid from "@mui/material/Grid2";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Cell as RCell,
  Tooltip as RTooltip, ResponsiveContainer,
} from "recharts";
import apiClient from "../services/apiClient";

const fmt = (v?: number) =>
  v !== undefined && v !== null
    ? `₹${Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "—";

const PERIOD_OPTIONS = [
  { value: "thisWeek", label: "This Week" },
  { value: "thisMonth", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
  { value: "last3Months", label: "Last 3 Months" },
];

const CATEGORY_COLORS = ["#4F46E5", "#10B981", "#F59E0B", "#F43F5E", "#8B5CF6", "#0EA5E9", "#14B8A6", "#EC4899", "#FB923C", "#22C55E"];

// ─── Spend Analysis ───────────────────────────────────────────────────────────

const CUSTOM_TOOLTIP = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const { name, value, pct } = payload[0].payload;
  return (
    <Box sx={{
      bgcolor: "background.paper", border: "1px solid", borderColor: "divider",
      borderRadius: 1.5, px: 1.5, py: 1, boxShadow: 3,
    }}>
      <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "none", letterSpacing: 0 }}>{name}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 700, mt: 0.25 }}>{fmt(value)}</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>{pct.toFixed(1)}% of total</Typography>
    </Box>
  );
};

function SpendAnalysis({ data, type, total }: { data: any[]; type: string; total: number }) {
  if (!data?.length) return (
    <Card sx={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 160 }}>
      <Typography variant="body2" color="text.secondary">
        No {type === "expense" ? "expenses" : "income"} for this period
      </Typography>
    </Card>
  );

  const total_ = total > 0 ? total : data.reduce((s, d) => s + d.value, 0);

  // Separate any category literally named "Others" so it never clashes with
  // the synthetic bucket we build for categories beyond the top-7 cutoff.
  const namedData = data.filter((d) => d.name.toLowerCase() !== "others");
  const existingOthersVal = data
    .filter((d) => d.name.toLowerCase() === "others")
    .reduce((s, d) => s + d.value, 0);

  const chartData = namedData.slice(0, 7).map((d, i) => ({
    ...d,
    pct: total_ > 0 ? (d.value / total_) * 100 : 0,
    fill: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
  }));
  const top = chartData[0];
  // Merge: any real "Others" category + any named categories beyond position 7
  const spillVal = namedData.length > 7
    ? namedData.slice(7).reduce((s, d) => s + d.value, 0)
    : 0;
  const othersTotal = existingOthersVal + spillVal;
  const allRows = othersTotal > 0
    ? [...chartData, { name: "Others", value: othersTotal, pct: (othersTotal / total_) * 100, fill: "#94A3B8" }]
    : chartData;

  return (
    <Card>
      <CardContent sx={{ p: 2.5 }}>
        {/* Header */}
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
          <Typography variant="subtitle2">
            {type === "expense" ? "Expense" : "Income"} Breakdown
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>
            {data.length} {data.length === 1 ? "category" : "categories"} · {fmt(total_)} total
          </Typography>
        </Stack>

        {/* Top-spender callout */}
        <Box sx={{
          display: "flex", alignItems: "center", gap: 1.5,
          p: 1.5, borderRadius: 1.5, mb: 2.5,
          bgcolor: (t: any) => alpha(top.fill, 0.08),
          border: "1px solid", borderColor: (t: any) => alpha(top.fill, 0.2),
        }}>
          <EmojiEventsRoundedIcon sx={{ color: top.fill, fontSize: 20, flexShrink: 0 }} />
          <Box>
            <Typography variant="body2" fontWeight={700} sx={{ lineHeight: 1.2 }}>
              {top.name}
              <Typography component="span" variant="body2" fontWeight={400} color="text.secondary">
                {" "}accounts for {top.pct.toFixed(0)}% of {type === "expense" ? "expenses" : "income"}
              </Typography>
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>
              {fmt(top.value)} this period
            </Typography>
          </Box>
        </Box>

        {/* Horizontal bar chart */}
        <Box sx={{ mb: 2 }}>
          <ResponsiveContainer width="100%" height={Math.min(allRows.length * 36 + 8, 220)}>
            <BarChart
              layout="vertical"
              data={allRows}
              margin={{ top: 0, right: 48, left: 0, bottom: 0 }}
              barCategoryGap="25%"
            >
              <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis type="number" hide tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
              <YAxis
                type="category"
                dataKey="name"
                width={88}
                tick={{ fontSize: 12, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <RTooltip content={<CUSTOM_TOOLTIP />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
              <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={22}>
                {allRows.map((entry, i) => (
                  <RCell key={i} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Box>

        {/* Ranked detail rows */}
        <Stack spacing={1}>
          {allRows.map((item, i) => (
            <Stack key={item.name} direction="row" alignItems="center" spacing={1.5}>
              {/* Rank */}
              <Typography sx={{ fontSize: 10, fontWeight: 700, color: "text.disabled", minWidth: 14, textAlign: "right" }}>
                {i + 1}
              </Typography>
              {/* Color dot */}
              <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: item.fill, flexShrink: 0 }} />
              {/* Name */}
              <Typography variant="caption" sx={{ flex: 1, fontWeight: 500, textTransform: "none", letterSpacing: 0 }} noWrap>
                {item.name}
              </Typography>
              {/* Progress bar */}
              <Box sx={{ flex: 2, height: 5, borderRadius: 3, bgcolor: "action.hover", overflow: "hidden" }}>
                <Box sx={{ height: "100%", width: `${Math.min(item.pct, 100)}%`, bgcolor: item.fill, borderRadius: 3, transition: "width 0.4s ease" }} />
              </Box>
              {/* Pct */}
              <Typography variant="caption" sx={{ fontWeight: 700, minWidth: 32, textAlign: "right", textTransform: "none", letterSpacing: 0 }}>
                {item.pct.toFixed(0)}%
              </Typography>
              {/* Amount */}
              <Typography variant="caption" sx={{ minWidth: 68, textAlign: "right", fontWeight: 600, textTransform: "none", letterSpacing: 0, color: type === "expense" ? "error.dark" : "success.dark" }}>
                {fmt(item.value)}
              </Typography>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ─── Transaction list ─────────────────────────────────────────────────────────

function TransactionTable({
  type, period, onDelete, refreshKey,
}: {
  type: string; period: string; onDelete: () => void; refreshKey: number;
}) {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);              // MUI TablePagination is 0-indexed
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [loading, setLoading] = useState(true);

  // Reset to first page whenever filters change
  useEffect(() => { setPage(0); }, [type, period, refreshKey]);

  useEffect(() => {
    setLoading(true);
    apiClient.listTransactions(type, period, page + 1, rowsPerPage)
      .then((res: any) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [type, period, page, rowsPerPage, refreshKey]);

  if (loading) return <CircularProgress sx={{ display: "block", mx: "auto", my: 4 }} />;

  if (!items.length) return (
    <Box sx={{ textAlign: "center", py: 6 }}>
      <Typography color="text.secondary">No {type}s for this period</Typography>
    </Box>
  );

  return (
    <Card>
      <Box sx={{ overflowX: "auto" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Date</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>Category</TableCell>
              <TableCell align="right">Amount</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {items.map((tx) => (
              <TableRow key={tx.id} hover>
                <TableCell>
                  <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0 }}>
                    {new Date(tx.timestamp).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" })}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2">{tx.description || "—"}</Typography>
                </TableCell>
                <TableCell>
                  {tx.category?.name
                    ? <Chip label={tx.category.name} size="small" />
                    : <Typography variant="caption" color="text.disabled">—</Typography>}
                </TableCell>
                <TableCell align="right">
                  <Typography
                    variant="body2"
                    fontWeight={600}
                    sx={{ color: type === "expense" ? "error.dark" : "success.dark" }}
                  >
                    {type === "expense" ? "-" : "+"}{fmt(tx.amount)}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Tooltip title="Delete">
                    <IconButton size="small" onClick={async () => {
                      if (!window.confirm("Delete this transaction?")) return;
                      await apiClient.deleteTransaction(tx.id);
                      onDelete();
                    }} sx={{ color: "error.main" }}>
                      <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      <TablePagination
        component="div"
        count={total}
        page={page}
        onPageChange={(_, newPage) => setPage(newPage)}
        rowsPerPage={rowsPerPage}
        onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
        rowsPerPageOptions={[10, 25, 50, 100]}
        sx={{ borderTop: "1px solid", borderColor: "divider" }}
      />
    </Card>
  );
}

// ─── Budget Chart ─────────────────────────────────────────────────────────────

interface BudgetRow {
  category_id: number;
  name: string;
  budget: number | null;
  actual: number;
  pct: number | null;
  over_budget: boolean;
}

function BudgetBarRow({
  row,
  onSaveBudget,
}: {
  row: BudgetRow;
  onSaveBudget: (id: number, val: number | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const startEdit = () => {
    setDraft(row.budget != null ? String(row.budget) : "");
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 30);
  };

  const commit = async () => {
    setEditing(false);
    const parsed = draft === "" ? null : parseFloat(draft);
    if (parsed === row.budget) return;
    await onSaveBudget(row.category_id, isNaN(parsed as number) ? null : parsed);
  };

  const pct = row.budget && row.budget > 0 ? Math.min((row.actual / row.budget) * 100, 100) : 0;
  const rawPct = row.budget && row.budget > 0 ? (row.actual / row.budget) * 100 : null;

  const barColor = row.over_budget
    ? "#F43F5E"
    : rawPct != null && rawPct >= 80
    ? "#F59E0B"
    : "#10B981";

  return (
    <Box sx={{ py: 1.25, borderBottom: "1px solid", borderColor: "divider", "&:last-child": { borderBottom: "none" } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.75 }}>
        {/* Left: category name + over-budget badge */}
        <Stack direction="row" alignItems="center" spacing={0.75}>
          <Typography variant="body2" fontWeight={600} sx={{ minWidth: 0 }}>{row.name}</Typography>
          {row.over_budget && (
            <Chip
              icon={<WarningAmberRoundedIcon sx={{ fontSize: "12px !important" }} />}
              label="Over budget"
              size="small"
              color="error"
              sx={{ height: 20, fontSize: "0.65rem", fontWeight: 700, "& .MuiChip-label": { px: 0.75 } }}
            />
          )}
        </Stack>

        {/* Right: budget editor */}
        <Stack direction="row" alignItems="center" spacing={1}>
          <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>
            {fmt(row.actual)}
          </Typography>
          <Typography variant="caption" color="text.disabled">/</Typography>
          {editing ? (
            <TextField
              inputRef={inputRef}
              size="small"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
              sx={{ width: 90 }}
              InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
              inputProps={{ type: "number", min: 0, step: 100 }}
            />
          ) : (
            <Tooltip title="Click to set budget" placement="top">
              <Box
                onClick={startEdit}
                sx={{
                  display: "flex", alignItems: "center", gap: 0.5, cursor: "pointer",
                  px: 0.75, py: 0.25, borderRadius: 1,
                  "&:hover": { bgcolor: "action.hover" },
                  color: row.budget != null ? "text.secondary" : "primary.main",
                }}
              >
                {row.budget != null ? (
                  <>
                    <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0, fontWeight: 600 }}>
                      {fmt(row.budget)}
                    </Typography>
                    <EditRoundedIcon sx={{ fontSize: 11, opacity: 0.5 }} />
                  </>
                ) : (
                  <>
                    <AddRoundedIcon2 sx={{ fontSize: 13 }} />
                    <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0, fontWeight: 600 }}>
                      Set budget
                    </Typography>
                  </>
                )}
              </Box>
            </Tooltip>
          )}
          {rawPct != null && (
            <Typography
              variant="caption"
              sx={{
                textTransform: "none", letterSpacing: 0, fontWeight: 700, minWidth: 38, textAlign: "right",
                color: row.over_budget ? "error.main" : rawPct >= 80 ? "warning.main" : "success.main",
              }}
            >
              {rawPct.toFixed(0)}%
            </Typography>
          )}
        </Stack>
      </Stack>

      {/* Bar track */}
      <Box sx={{ position: "relative", height: 6, borderRadius: 99, bgcolor: "action.hover", overflow: "hidden" }}>
        {/* Budget bar (background — full width = budget amount, shown only if budget set) */}
        {row.budget != null && (
          <Box sx={{
            position: "absolute", inset: 0, borderRadius: 99,
            bgcolor: (t) => alpha(barColor, 0.15),
          }} />
        )}
        {/* Actual bar */}
        <Box sx={{
          position: "absolute", left: 0, top: 0, bottom: 0,
          width: row.budget != null ? `${pct}%` : "100%",
          borderRadius: 99,
          bgcolor: barColor,
          transition: "width 0.4s ease",
          maxWidth: "100%",
        }} />
      </Box>
    </Box>
  );
}

function BudgetChart({
  data,
  period,
  onBudgetUpdated,
}: {
  data: BudgetRow[];
  period: string;
  onBudgetUpdated: () => void;
}) {
  const handleSaveBudget = async (id: number, val: number | null) => {
    try {
      await apiClient.updateCategoryBudget(id, val);
      onBudgetUpdated();
    } catch (e) { console.error(e); }
  };

  // Summary stats
  const totalBudget = data.reduce((s, r) => s + (r.budget ?? 0), 0);
  const totalActual = data.reduce((s, r) => s + r.actual, 0);
  const overCount   = data.filter((r) => r.over_budget).length;
  const budgetedRows = data.filter((r) => r.budget != null);

  return (
    <Card>
      <CardContent sx={{ p: 2.5 }}>
        {/* Header */}
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
          <Typography variant="subtitle2">Budget vs Actual</Typography>
          <Stack direction="row" spacing={1.5} alignItems="center">
            {overCount > 0 && (
              <Chip
                label={`${overCount} over budget`}
                color="error"
                size="small"
                sx={{ height: 20, fontSize: "0.65rem", fontWeight: 700 }}
              />
            )}
            {budgetedRows.length > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>
                {fmt(totalActual)} of {fmt(totalBudget)}
              </Typography>
            )}
          </Stack>
        </Stack>

        {data.length === 0 ? (
          <Box sx={{ py: 3, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              No expense data for this period.
            </Typography>
            <Typography variant="caption" color="text.disabled" sx={{ textTransform: "none", letterSpacing: 0 }}>
              Budgets appear once you have expense categories with spending or budgets set.
            </Typography>
          </Box>
        ) : (
          <Box>
            {data.map((row) => (
              <BudgetBarRow key={row.category_id} row={row} onSaveBudget={handleSaveBudget} />
            ))}
            {budgetedRows.length === 0 && (
              <Typography variant="caption" color="text.disabled" sx={{ display: "block", mt: 1.5, textTransform: "none", letterSpacing: 0 }}>
                Click "Set budget" next to any category to start tracking.
              </Typography>
            )}
          </Box>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function TransactionsPage() {
  const [tab, setTab] = useState(0); // 0=expense, 1=income
  const [period, setPeriod] = useState("thisMonth");
  const [summary, setSummary] = useState<any>(null);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const type = tab === 0 ? "expense" : "income";

  const loadSummary = useCallback(() => {
    setSummary(null);
    apiClient.getTransactionsSummary(period).then(setSummary).catch(console.error);
  }, [period]);

  const loadBudgets = useCallback(() => {
    apiClient.getBudgetVsActual(period).then(setBudgets).catch(console.error);
  }, [period]);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { loadBudgets(); }, [loadBudgets]);

  const handleSaved = () => { setRefreshKey((k) => k + 1); loadSummary(); loadBudgets(); };

  const catData = tab === 0 ? summary?.expenses_by_category : summary?.income_by_category;

  return (
    <Box>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} sx={{ mb: 3 }} spacing={1.5}>
        <Box>
          <Typography variant="h4" sx={{ mb: 0.25 }}>Transactions</Typography>
          <Typography variant="body2" color="text.secondary">Log income, expenses, and track your cash flow.</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setDialogOpen(true)}>
          Add {tab === 0 ? "Expense" : "Income"}
        </Button>
      </Stack>

      {/* Period filter */}
      <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: "wrap", gap: 1 }}>
        {PERIOD_OPTIONS.map((p) => (
          <Chip
            key={p.value}
            label={p.label}
            onClick={() => setPeriod(p.value)}
            variant={period === p.value ? "filled" : "outlined"}
            color={period === p.value ? "primary" : "default"}
          />
        ))}
      </Stack>

      {/* Summary cards */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { label: "Total Expense", value: summary?.expense_total, color: "error" },
          { label: "Total Income", value: summary?.income_total, color: "success" },
          { label: "Net Savings", value: summary?.cash_balance },
        ].map(({ label, value, color }: any) => (
          <Grid size={{ xs: 12, sm: 4 }} key={label}>
            <Card>
              <CardContent sx={{ p: 2 }}>
                <Typography variant="caption">{label}</Typography>
                <Typography variant="h6" fontWeight={700} sx={{ color: color === "error" ? "error.dark" : color === "success" ? "success.dark" : "text.primary" }}>
                  {fmt(value)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Tabs */}
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab label="Expenses" />
        <Tab label="Income" />
      </Tabs>

      {/* Budget vs Actual — shown on Expenses tab only */}
      {tab === 0 && (
        <Box sx={{ mb: 2 }}>
          <BudgetChart
            key={`budget-${period}`}
            data={budgets}
            period={period}
            onBudgetUpdated={loadBudgets}
          />
        </Box>
      )}

      {/* Spend analysis — full width above table */}
      <Box sx={{ mb: 2 }}>
        <SpendAnalysis
          key={`${period}-${tab}`}
          data={catData ?? []}
          type={type}
          total={type === "expense" ? (summary?.expense_total ?? 0) : (summary?.income_total ?? 0)}
        />
      </Box>

      {/* Transaction list */}
      <TransactionTable type={type} period={period} onDelete={handleSaved} refreshKey={refreshKey} />

      <NewTransactionDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSaved={handleSaved}
        initialTab={tab}
      />
    </Box>
  );
}
