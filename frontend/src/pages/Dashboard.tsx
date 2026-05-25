import React, { useEffect, useState } from "react";
import {
  Box, Card, CardContent, Typography, Stack, LinearProgress, Skeleton, Chip, Tooltip, IconButton,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import Grid from "@mui/material/Grid2";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import SavingsRoundedIcon from "@mui/icons-material/SavingsRounded";
import ShoppingCartRoundedIcon from "@mui/icons-material/ShoppingCartRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import TrendingDownRoundedIcon from "@mui/icons-material/TrendingDownRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import {
  PieChart, Pie, Cell, Tooltip as RTooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend,
  AreaChart, Area, Cell as RCell,
} from "recharts";
import { ASSET_CLASS_COLORS } from "../theme";
import apiClient from "../services/apiClient";

const CATEGORY_COLORS = ["#4F46E5", "#10B981", "#F59E0B", "#F43F5E", "#8B5CF6", "#0EA5E9", "#14B8A6", "#EC4899", "#FB923C", "#22C55E"];

const fmt = (v?: number) =>
  v !== undefined && v !== null
    ? `₹${Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
    : "—";

const pct = (v?: number) =>
  v !== undefined ? `${v >= 0 ? "+" : ""}${v.toFixed(1)}%` : "";

// ─── Stat card ───────────────────────────────────────────────────────────────

function StatCard({
  label, value, sub, trend, highlight,
}: {
  label: string; value?: number; sub?: string; trend?: number;
  highlight?: "primary" | "success" | "error";
}) {
  return (
    <Card
      sx={{
        height: "100%",
        bgcolor: highlight
          ? (t: any) => alpha(
              highlight === "primary" ? t.palette.primary.main
              : highlight === "success" ? t.palette.success.main
              : t.palette.error.main, 0.07
            )
          : "background.paper",
      }}
    >
      <CardContent sx={{ p: { xs: 1.5, sm: 2.5 } }}>
        <Typography variant="caption" sx={{ display: "block", mb: 1 }}>{label}</Typography>
        <Typography variant="h5" sx={{ fontWeight: 700, letterSpacing: "-0.02em", fontSize: { xs: "1.1rem", sm: "1.5rem" } }}>
          {value === undefined ? <Skeleton width={100} /> : fmt(value)}
        </Typography>
        {(sub || trend !== undefined) && (
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.5 }}>
            {trend !== undefined && (
              trend >= 0
                ? <TrendingUpIcon sx={{ fontSize: 14, color: "success.main" }} />
                : <TrendingDownIcon sx={{ fontSize: 14, color: "error.main" }} />
            )}
            <Typography
              variant="caption"
              sx={{
                color: trend !== undefined ? (trend >= 0 ? "success.dark" : "error.dark") : "text.secondary",
                fontWeight: trend !== undefined ? 600 : 400,
                textTransform: "none",
                letterSpacing: 0,
              }}
            >
              {trend !== undefined ? pct(trend) : sub}
            </Typography>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Allocation donut ─────────────────────────────────────────────────────────

function AllocationChart({ data }: { data: any[] }) {
  if (!data?.length) return (
    <Card sx={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Typography color="text.secondary" variant="body2">No assets yet</Typography>
    </Card>
  );
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ p: 2.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 2 }}>Portfolio Allocation</Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems="center">
          <Box sx={{ width: 180, height: 180, flexShrink: 0 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie dataKey="value" nameKey="label" data={data} cx="50%" cy="50%"
                  innerRadius={55} outerRadius={85} paddingAngle={2}>
                  {data.map((entry) => (
                    <Cell key={entry.asset_class} fill={ASSET_CLASS_COLORS[entry.asset_class] ?? "#94A3B8"} />
                  ))}
                </Pie>
                <RTooltip formatter={(v: number, name: string) =>
                  [`${fmt(v)} (${((v / total) * 100).toFixed(1)}%)`, name]} />
              </PieChart>
            </ResponsiveContainer>
          </Box>
          <Box sx={{ flex: 1 }}>
            {data.slice(0, 8).map((d) => (
              <Stack key={d.asset_class} direction="row" alignItems="center" spacing={1} sx={{ mb: 0.75 }}>
                <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: ASSET_CLASS_COLORS[d.asset_class] ?? "#94A3B8", flexShrink: 0 }} />
                <Typography variant="body2" sx={{ flex: 1, fontSize: 12 }} noWrap>{d.label}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, fontSize: 12 }}>
                  {((d.value / total) * 100).toFixed(1)}%
                </Typography>
              </Stack>
            ))}
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

// ─── Cashflow bar chart ───────────────────────────────────────────────────────

function CashflowChart({ data }: { data: any[] }) {
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ p: 2.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 2 }}>6-Month Cash Flow</Typography>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data ?? []} barCategoryGap="30%">
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
            <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: "#94A3B8" }}
              axisLine={false}
              tickLine={false}
              width={48}
              tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
            />
            <RTooltip formatter={(v: number) => fmt(v)} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="income" name="Income" fill="#10B981" radius={[4, 4, 0, 0]} />
            <Bar dataKey="expense" name="Expense" fill="#F43F5E" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

// ─── Top holdings ─────────────────────────────────────────────────────────────

function TopAssets({ assets }: { assets: any[] }) {
  if (!assets?.length) return (
    <Card sx={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Typography color="text.secondary" variant="body2">Add assets to see top holdings</Typography>
    </Card>
  );
  return (
    <Card>
      <CardContent sx={{ p: 2.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Top Holdings</Typography>
        <Stack spacing={1.5}>
          {assets.map((a) => (
            <Stack key={a.id} direction="row" alignItems="center" spacing={1.5}>
              <Box sx={{ width: 8, height: 36, borderRadius: 1, bgcolor: ASSET_CLASS_COLORS[a.asset_class] ?? "#94A3B8", flexShrink: 0 }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600} noWrap>{a.name}</Typography>
                <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0 }}>{a.label}</Typography>
              </Box>
              <Box sx={{ textAlign: "right" }}>
                <Typography variant="body2" fontWeight={700}>{fmt(a.current_value)}</Typography>
                <Typography variant="caption"
                  sx={{ color: a.pnl_pct >= 0 ? "success.dark" : "error.dark", fontWeight: 600, textTransform: "none", letterSpacing: 0 }}>
                  {pct(a.pnl_pct)}
                </Typography>
              </Box>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ─── Expense breakdown (all-time) ────────────────────────────────────────────

const DashboardCategoryTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const { name, value, pct } = payload[0].payload;
  return (
    <Box sx={{
      bgcolor: "background.paper", border: "1px solid", borderColor: "divider",
      borderRadius: 1.5, px: 1.5, py: 1, boxShadow: 3,
    }}>
      <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "none", letterSpacing: 0 }}>{name}</Typography>
      <Typography variant="body2" fontWeight={700} sx={{ mt: 0.25 }}>
        ₹{Math.abs(value).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>
        {pct?.toFixed(1)}% of total
      </Typography>
    </Box>
  );
};

function ExpenseBreakdown({ data }: { data: any[] }) {
  if (!data?.length) return (
    <Card sx={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Typography color="text.secondary" variant="body2">No expense data yet</Typography>
    </Card>
  );

  const total = data.reduce((s, d) => s + d.value, 0);
  // Separate any category literally named "Others" to avoid duplicating it
  // when we build the synthetic catch-all bucket for categories beyond top-7.
  const namedData = data.filter((d) => d.name.toLowerCase() !== "others");
  const existingOthersVal = data
    .filter((d) => d.name.toLowerCase() === "others")
    .reduce((s, d) => s + d.value, 0);
  const spillVal = namedData.length > 7 ? namedData.slice(7).reduce((s, d) => s + d.value, 0) : 0;
  const othersTotal = existingOthersVal + spillVal;
  const chartData = [
    ...namedData.slice(0, 7).map((d, i) => ({ ...d, pct: total > 0 ? (d.value / total) * 100 : 0, fill: CATEGORY_COLORS[i % CATEGORY_COLORS.length] })),
    ...(othersTotal > 0 ? [{ name: "Others", value: othersTotal, pct: (othersTotal / total) * 100, fill: "#94A3B8" }] : []),
  ];
  const top = chartData[0];

  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ p: 2.5 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
          <Typography variant="subtitle2">Expenses by Category</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>All time</Typography>
        </Stack>

        {/* Top callout */}
        <Box sx={{
          display: "flex", alignItems: "center", gap: 1,
          p: 1.25, borderRadius: 1.5, mb: 2,
          bgcolor: (t: any) => alpha(top.fill, 0.08),
          border: "1px solid", borderColor: (t: any) => alpha(top.fill, 0.2),
        }}>
          <EmojiEventsRoundedIcon sx={{ color: top.fill, fontSize: 16, flexShrink: 0 }} />
          <Typography variant="caption" sx={{ fontWeight: 600, textTransform: "none", letterSpacing: 0 }}>
            {top.name}
            <Typography component="span" variant="caption" fontWeight={400} color="text.secondary">
              {" "}· {top.pct.toFixed(0)}% · ₹{top.value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
            </Typography>
          </Typography>
        </Box>

        {/* Mini horizontal bar chart */}
        <ResponsiveContainer width="100%" height={chartData.length * 28 + 4}>
          <BarChart
            layout="vertical"
            data={chartData}
            margin={{ top: 0, right: 40, left: 0, bottom: 0 }}
            barCategoryGap="20%"
          >
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="name"
              width={82}
              tick={{ fontSize: 11, fill: "#64748B" }}
              axisLine={false}
              tickLine={false}
            />
            <RTooltip content={<DashboardCategoryTooltip />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
            <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={18}>
              {chartData.map((entry, i) => (
                <RCell key={i} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

// ─── Budget Gauge ─────────────────────────────────────────────────────────────

function BudgetGauge({ data }: { data: any[] | null }) {
  if (data === null) return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ p: 2.5 }}>
        <Skeleton variant="text" width={120} height={20} sx={{ mb: 1.5 }} />
        <Skeleton variant="rectangular" height={8} sx={{ borderRadius: 99, mb: 2 }} />
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} variant="rectangular" height={6} sx={{ borderRadius: 99, mb: 1.5 }} />
        ))}
      </CardContent>
    </Card>
  );

  const budgeted = data.filter((r: any) => r.budget != null);

  if (!budgeted.length) return (
    <Card sx={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Box sx={{ textAlign: "center", p: 2 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>Budget not set</Typography>
        <Typography variant="caption" color="text.disabled" sx={{ textTransform: "none", letterSpacing: 0 }}>
          Set monthly budgets on the Transactions page
        </Typography>
      </Box>
    </Card>
  );

  const totalBudget = budgeted.reduce((s: number, r: any) => s + r.budget, 0);
  const totalActual = budgeted.reduce((s: number, r: any) => s + r.actual, 0);
  const overallPct  = totalBudget > 0 ? Math.min((totalActual / totalBudget) * 100, 100) : 0;
  const rawPct      = totalBudget > 0 ? (totalActual / totalBudget) * 100 : 0;
  const overCount   = budgeted.filter((r: any) => r.over_budget).length;

  const gaugeColor = rawPct > 100 ? "error" : rawPct >= 80 ? "warning" : "success";
  const gaugeHex   = rawPct > 100 ? "#F43F5E" : rawPct >= 80 ? "#F59E0B" : "#10B981";

  // Top rows to display (over-budget first, then by actual)
  const displayRows = [...budgeted]
    .sort((a: any, b: any) => (b.over_budget ? 1 : 0) - (a.over_budget ? 1 : 0) || b.actual - a.actual)
    .slice(0, 4);

  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ p: 2.5 }}>
        {/* Header */}
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
          <Typography variant="subtitle2">Monthly Budget</Typography>
          {overCount > 0 && (
            <Chip
              label={`${overCount} over`}
              color="error"
              size="small"
              sx={{ height: 18, fontSize: "0.6rem", fontWeight: 700, "& .MuiChip-label": { px: 0.75 } }}
            />
          )}
        </Stack>

        {/* Overall gauge */}
        <Box sx={{ mb: 0.75 }}>
          <LinearProgress
            variant="determinate"
            value={overallPct}
            color={gaugeColor as any}
            sx={{ height: 8, borderRadius: 99 }}
          />
        </Box>
        <Stack direction="row" justifyContent="space-between" sx={{ mb: 2 }}>
          <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0 }}>
            {fmt(totalActual)} spent
          </Typography>
          <Typography
            variant="caption"
            sx={{ textTransform: "none", letterSpacing: 0, fontWeight: 700, color: `${gaugeColor}.main` }}
          >
            {rawPct.toFixed(0)}% of {fmt(totalBudget)}
          </Typography>
        </Stack>

        {/* Per-category mini bars */}
        <Box>
          {displayRows.map((row: any) => {
            const rPct = row.budget > 0 ? Math.min((row.actual / row.budget) * 100, 100) : 0;
            const rColor = row.over_budget ? "#F43F5E" : (row.actual / row.budget) >= 0.8 ? "#F59E0B" : "#10B981";
            return (
              <Box key={row.category_id} sx={{ mb: 1.25 }}>
                <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.4 }}>
                  <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0, fontWeight: 500, color: "text.secondary" }}>
                    {row.name}
                  </Typography>
                  <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0, fontWeight: 700, color: rColor }}>
                    {row.over_budget ? `▲ ` : ""}{fmt(row.actual)}
                  </Typography>
                </Stack>
                <Box sx={{ position: "relative", height: 4, borderRadius: 99, bgcolor: "action.hover" }}>
                  <Box sx={{
                    position: "absolute", left: 0, top: 0, bottom: 0,
                    width: `${rPct}%`, borderRadius: 99, bgcolor: rColor,
                    transition: "width 0.4s ease",
                  }} />
                </Box>
              </Box>
            );
          })}
        </Box>
      </CardContent>
    </Card>
  );
}

// ─── Daily insights card ──────────────────────────────────────────────────────

interface Insight {
  text: string;
  category: "savings" | "spending" | "goal" | "portfolio" | "budget";
  icon: string;
}

const INSIGHT_ACCENT: Record<string, string> = {
  savings:   "#10B981",
  goal:      "#4F46E5",
  portfolio: "#0EA5E9",
  spending:  "#F59E0B",
  budget:    "#10B981",   // overridden to red for warning icon below
};

function InsightIcon({ icon, color }: { icon: string; color: string }) {
  const sx = { fontSize: 18, color };
  switch (icon) {
    case "savings":        return <SavingsRoundedIcon sx={sx} />;
    case "shopping_cart":  return <ShoppingCartRoundedIcon sx={sx} />;
    case "flag":           return <FlagRoundedIcon sx={sx} />;
    case "trending_up":    return <TrendingUpRoundedIcon sx={sx} />;
    case "trending_down":  return <TrendingDownRoundedIcon sx={sx} />;
    case "check_circle":   return <CheckCircleOutlineRoundedIcon sx={sx} />;
    case "warning":        return <WarningAmberRoundedIcon sx={sx} />;
    case "compare_arrows": return <SwapHorizRoundedIcon sx={sx} />;
    default:               return <AutoAwesomeRoundedIcon sx={sx} />;
  }
}

function InsightsCard({ insights }: { insights: Insight[] | null }) {
  const [idx, setIdx]         = React.useState(0);
  const [visible, setVisible] = React.useState(true);

  // Reset index when insights first arrive
  React.useEffect(() => { setIdx(0); setVisible(true); }, [insights]);

  // Auto-rotate every 8 s
  React.useEffect(() => {
    if (!insights?.length || insights.length < 2) return;
    const t = setInterval(() => advance(), 8000);
    return () => clearInterval(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insights, idx]);

  const advance = React.useCallback(() => {
    if (!insights?.length) return;
    setVisible(false);
    setTimeout(() => {
      setIdx((i) => (i + 1) % insights.length);
      setVisible(true);
    }, 220);
  }, [insights]);

  // ── Loading skeleton ──
  if (insights === null) {
    return (
      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ p: 2, "&:last-child": { pb: "12px !important" } }}>
          <Stack direction="row" alignItems="center" spacing={1.5}>
            <Skeleton variant="circular" width={28} height={28} />
            <Box sx={{ flex: 1 }}>
              <Skeleton variant="text" width="65%" height={16} />
              <Skeleton variant="text" width="40%" height={14} sx={{ mt: 0.5 }} />
            </Box>
          </Stack>
        </CardContent>
      </Card>
    );
  }

  // ── No data ──
  if (!insights.length) return null;

  const current = insights[idx];
  const accent  = current.icon === "warning"
    ? "#F43F5E"
    : INSIGHT_ACCENT[current.category] ?? "#4F46E5";

  return (
    <Card
      sx={{
        mb: 3,
        position: "relative",
        overflow: "hidden",
        border: "1px solid",
        borderColor: "divider",
        "&::before": {
          content: '""',
          position: "absolute",
          left: 0, top: 0, bottom: 0,
          width: 3,
          bgcolor: accent,
          borderRadius: "4px 0 0 4px",
        },
      }}
    >
      <CardContent sx={{ pl: 2.5, pr: 1.5, py: "10px !important", "&:last-child": { pb: "10px !important" } }}>
        <Stack direction="row" alignItems="center" spacing={1.5}>

          {/* Icon */}
          <Box sx={{
            width: 32, height: 32, borderRadius: 1.5, flexShrink: 0,
            bgcolor: alpha(accent, 0.1),
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <InsightIcon icon={current.icon} color={accent} />
          </Box>

          {/* Text */}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 0.2 }}>
              <AutoAwesomeRoundedIcon sx={{ fontSize: 10, color: accent, opacity: 0.7 }} />
              <Typography variant="caption" sx={{ fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: "0.06em", fontSize: "0.6rem" }}>
                Daily Insight
              </Typography>
            </Stack>
            <Typography
              variant="body2"
              sx={{
                fontWeight: 500,
                lineHeight: 1.45,
                opacity: visible ? 1 : 0,
                transition: "opacity 0.22s ease",
                textTransform: "none",
                letterSpacing: 0,
              }}
            >
              {current.text}
            </Typography>
          </Box>

          {/* Controls */}
          <Stack direction="row" alignItems="center" spacing={0.25} sx={{ flexShrink: 0 }}>
            {/* Dot indicators */}
            {insights.length > 1 && (
              <Stack direction="row" spacing={0.4} alignItems="center" sx={{ mr: 0.5 }}>
                {insights.map((_, i) => (
                  <Box
                    key={i}
                    onClick={() => { setVisible(false); setTimeout(() => { setIdx(i); setVisible(true); }, 220); }}
                    sx={{
                      width: i === idx ? 14 : 5,
                      height: 5,
                      borderRadius: 99,
                      bgcolor: i === idx ? accent : "action.disabled",
                      cursor: "pointer",
                      transition: "width 0.25s ease, background-color 0.25s ease",
                      "&:hover": { bgcolor: i === idx ? accent : "action.active" },
                    }}
                  />
                ))}
              </Stack>
            )}

            {/* Next button */}
            {insights.length > 1 && (
              <Tooltip title="Next insight">
                <IconButton
                  size="small"
                  onClick={advance}
                  sx={{ color: "text.disabled", "&:hover": { color: accent } }}
                >
                  <NavigateNextRoundedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            )}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

// ─── Spend anomalies ─────────────────────────────────────────────────────────

interface Anomaly {
  category_id: number;
  name: string;
  current: number;
  avg_3m: number;
  delta_pct: number;
  severity: "warning" | "critical";
  months_sampled: number;
}

function SpendAnomalies({ anomalies }: { anomalies: Anomaly[] | null }) {
  // null = still loading; [] = loaded but nothing flagged — either way don't render
  if (!anomalies?.length) return null;

  const critCount = anomalies.filter((a) => a.severity === "critical").length;

  return (
    <Card
      sx={{
        mb: 3,
        border: "1px solid",
        borderColor: critCount > 0 ? "error.light" : "warning.light",
        bgcolor: (t: any) =>
          critCount > 0
            ? alpha(t.palette.error.main, 0.04)
            : alpha(t.palette.warning.main, 0.04),
      }}
    >
      <CardContent sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: "12px !important" } }}>
        {/* Header */}
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.25 }}>
          <WarningAmberRoundedIcon
            sx={{
              fontSize: 17,
              color: critCount > 0 ? "error.main" : "warning.main",
              flexShrink: 0,
            }}
          />
          <Typography
            variant="subtitle2"
            sx={{
              color: critCount > 0 ? "error.dark" : "warning.dark",
              fontWeight: 700,
            }}
          >
            Unusual Spending This Month
          </Typography>
          <Typography
            variant="caption"
            sx={{ textTransform: "none", letterSpacing: 0, color: "text.secondary", ml: "auto !important" }}
          >
            vs. 3-month avg
          </Typography>
        </Stack>

        {/* Chips */}
        <Stack direction="row" spacing={1} flexWrap="wrap" rowGap={0.75}>
          {anomalies.map((a) => (
            <Tooltip
              key={a.category_id}
              title={
                `₹${a.current.toLocaleString("en-IN", { maximumFractionDigits: 0 })} this month ` +
                `vs ₹${a.avg_3m.toLocaleString("en-IN", { maximumFractionDigits: 0 })} avg ` +
                `(${a.months_sampled}-month sample)`
              }
              arrow
            >
              <Chip
                label={`${a.name}  +${a.delta_pct.toFixed(0)}%`}
                size="small"
                color={a.severity === "critical" ? "error" : "warning"}
                variant="outlined"
                sx={{
                  fontWeight: 700,
                  fontSize: "0.72rem",
                  height: 24,
                  cursor: "default",
                  "& .MuiChip-label": { px: 1 },
                }}
              />
            </Tooltip>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ─── Goals strip ──────────────────────────────────────────────────────────────

function GoalStrip({ goals }: { goals: any[] }) {
  if (!goals?.length) return (
    <Card sx={{ display: "flex", alignItems: "center", justifyContent: "center", p: 4 }}>
      <Typography color="text.secondary" variant="body2">No goals set yet — create one in Goals</Typography>
    </Card>
  );
  return (
    <Card>
      <CardContent sx={{ p: 2.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Goals Progress</Typography>
        <Stack spacing={2}>
          {goals.map((g) => (
            <Box key={g.id}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 0.5 }} gap={1}>
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 16, flexShrink: 0 }}>{g.icon || "🎯"}</Typography>
                  <Typography variant="body2" fontWeight={600} noWrap>{g.name}</Typography>
                </Stack>
                <Typography variant="caption" sx={{ fontWeight: 600, textTransform: "none", letterSpacing: 0, flexShrink: 0, textAlign: "right" }}>
                  {fmt(g.current_saved)}<Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}> / {fmt(g.inflation_adjusted_target)}</Box>
                </Typography>
              </Stack>
              <LinearProgress variant="determinate" value={g.progress_pct}
                sx={{ "& .MuiLinearProgress-bar": { bgcolor: g.color || "primary.main" } }} />
              <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0 }}>
                {g.progress_pct.toFixed(1)}% funded
              </Typography>
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const [data, setData]           = useState<any>(null);
  const [budgets, setBudgets]     = useState<any[] | null>(null);
  const [anomalies, setAnomalies] = useState<Anomaly[] | null>(null);
  const [insights, setInsights]   = useState<Insight[] | null>(null);

  useEffect(() => {
    apiClient.getDashboardSummary().then(setData).catch(console.error);
    apiClient.getBudgetVsActual("thisMonth").then(setBudgets).catch(console.error);
    apiClient.getSpendAnomalies().then(setAnomalies).catch(console.error);
    apiClient.getDailyInsights().then(setInsights).catch(console.error);
  }, []);

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ mb: 0.5 }}>Dashboard</Typography>
        <Typography variant="body2" color="text.secondary">
          Your complete financial picture — assets, cash flow, and goals.
        </Typography>
      </Box>

      {/* Net worth hero */}
      <Card sx={{ mb: 3, background: "linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)", color: "#fff", border: "none", overflow: "hidden", position: "relative" }}>
        <CardContent sx={{ p: 3, pb: "12px !important" }}>
          <Stack direction={{ xs: "column", md: "row" }} alignItems={{ md: "flex-end" }} spacing={2}>
            {/* Left: values */}
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontSize: 12, fontWeight: 600, opacity: 0.8, mb: 0.5, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                Total Net Worth
              </Typography>
              <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap">
                {!data
                  ? <Skeleton variant="text" width={220} height={52} sx={{ bgcolor: "rgba(255,255,255,0.2)" }} />
                  : <Typography variant="h4" sx={{ fontWeight: 800, letterSpacing: "-0.03em", color: "#fff" }}>
                      {fmt(data.net_worth)}
                    </Typography>
                }
                {data?.net_worth_change_pct !== undefined && (
                  <Box
                    sx={{
                      px: 1, py: 0.25, borderRadius: 1.5,
                      bgcolor: data.net_worth_change_pct >= 0 ? "rgba(16,185,129,0.25)" : "rgba(244,63,94,0.25)",
                      display: "flex", alignItems: "center", gap: 0.5,
                    }}
                  >
                    {data.net_worth_change_pct >= 0
                      ? <TrendingUpIcon sx={{ fontSize: 14, color: "#6EE7B7" }} />
                      : <TrendingDownIcon sx={{ fontSize: 14, color: "#FDA4AF" }} />}
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: data.net_worth_change_pct >= 0 ? "#6EE7B7" : "#FDA4AF" }}>
                      {data.net_worth_change_pct >= 0 ? "+" : ""}{data.net_worth_change_pct.toFixed(1)}% MoM
                    </Typography>
                  </Box>
                )}
              </Stack>
              <Stack direction="row" spacing={{ xs: 2, sm: 4 }} sx={{ mt: 2 }} flexWrap="wrap" rowGap={1.5}>
                {[
                  { label: "Portfolio", key: "total_asset_value" },
                  { label: "Cash Balance", key: "cash_balance" },
                  { label: "Total P&L", key: "total_pnl" },
                  { label: "Savings Rate", key: "savings_rate", suffix: "%" },
                ].map(({ label, key, suffix }) => (
                  <Box key={key}>
                    <Typography sx={{ fontSize: 11, opacity: 0.65, mb: 0.25 }}>{label}</Typography>
                    <Typography sx={{ fontWeight: 700, fontSize: 14 }}>
                      {!data ? "—" : suffix ? `${data[key]?.toFixed(1)}${suffix}` : fmt(data[key])}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            </Box>

            {/* Right: mini sparkline */}
            {data?.net_worth_timeline?.length > 1 && (
              <Box sx={{ width: { xs: "100%", md: 220 }, height: 60, opacity: 0.85 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.net_worth_timeline} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#fff" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#fff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Area
                      type="monotone"
                      dataKey="net_worth"
                      stroke="rgba(255,255,255,0.8)"
                      strokeWidth={1.5}
                      fill="url(#sparkGrad)"
                      dot={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Stack>
        </CardContent>
      </Card>

      {/* Stats row */}
      <Grid container spacing={{ xs: 1.5, sm: 2 }} sx={{ mb: 3 }}>
        {[
          { label: "Total Invested", key: "total_invested" },
          { label: "Total Gains", key: "total_pnl", trend: data?.total_pnl_pct, highlight: data?.total_pnl >= 0 ? "success" : "error" },
          { label: "Month Income", key: "month_income" },
          { label: "Month Expense", key: "month_expense" },
        ].map(({ label, key, trend, highlight }: any) => (
          <Grid size={{ xs: 6, md: 3 }} key={key}>
            <StatCard label={label} value={data?.[key]} trend={trend} highlight={highlight} />
          </Grid>
        ))}
      </Grid>

      {/* Daily insights */}
      <InsightsCard insights={insights} />

      {/* Spend anomalies strip — only renders when anomalies are detected */}
      <SpendAnomalies anomalies={anomalies} />

      {/* Charts */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, md: 5 }}>
          {!data
            ? <Card sx={{ height: 260 }}><Skeleton variant="rectangular" height="100%" /></Card>
            : <AllocationChart data={data.allocation} />
          }
        </Grid>
        <Grid size={{ xs: 12, md: 7 }}>
          {!data
            ? <Card sx={{ height: 260 }}><Skeleton variant="rectangular" height="100%" /></Card>
            : <CashflowChart data={data.monthly_cashflow} />
          }
        </Grid>
      </Grid>

      {/* Bottom row 1: Top Holdings + Expense Breakdown + Budget Gauge */}
      <Grid container spacing={2} sx={{ mb: 2 }} alignItems="stretch">
        <Grid size={{ xs: 12, md: 4 }}>
          {!data ? <Card sx={{ height: "100%" }}><Skeleton variant="rectangular" height={200} /></Card> : <TopAssets assets={data.top_assets} />}
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          {!data
            ? <Card sx={{ height: "100%" }}><Skeleton variant="rectangular" height={200} /></Card>
            : <ExpenseBreakdown data={data.expenses_by_category} />
          }
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <BudgetGauge data={budgets} />
        </Grid>
      </Grid>

      {/* Bottom row 2: Goals */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          {!data ? <Card><Skeleton variant="rectangular" height={200} /></Card> : <GoalStrip goals={data.goals_summary} />}
        </Grid>
      </Grid>
    </Box>
  );
}
