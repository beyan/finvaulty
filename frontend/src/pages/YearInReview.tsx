/**
 * YearInReview.tsx — Spotify Wrapped-style annual summary.
 *
 * Six stat cards on a deep-dark canvas.
 * html2canvas (loaded on-demand from cdnjs) exports the card grid as a PNG.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Box, Typography, Stack, Card, CardContent, Skeleton,
  MenuItem, Select, Button, CircularProgress, Tooltip, Chip, Alert,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import Grid from "@mui/material/Grid2";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import TrendingDownRoundedIcon from "@mui/icons-material/TrendingDownRounded";
import apiClient from "../services/apiClient";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const inr = (v: number, compact = false) => {
  const n = Math.abs(v);
  if (compact) {
    if (n >= 10_000_000) return `₹${(n / 10_000_000).toFixed(1)}Cr`;
    if (n >= 100_000)    return `₹${(n / 100_000).toFixed(1)}L`;
    if (n >= 1_000)      return `₹${(n / 1_000).toFixed(0)}K`;
    return `₹${n.toFixed(0)}`;
  }
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
};

const sign = (v: number) => (v >= 0 ? "+" : "−");
const signNum = (v: number) => (v >= 0 ? `+${inr(v, true)}` : `−${inr(Math.abs(v), true)}`);

// ─── html2canvas loader ───────────────────────────────────────────────────────

function loadHtml2Canvas(): Promise<(el: HTMLElement, opts?: Record<string, unknown>) => Promise<HTMLCanvasElement>> {
  return new Promise((resolve, reject) => {
    const w = window as any;
    if (w.html2canvas) { resolve(w.html2canvas); return; }
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
    s.crossOrigin = "anonymous";
    s.onload  = () => resolve(w.html2canvas);
    s.onerror = () => reject(new Error("Could not load html2canvas from CDN"));
    document.head.appendChild(s);
  });
}

// ─── Card theme tokens ────────────────────────────────────────────────────────

const CARD_THEMES = {
  hero:      { from: "#3730A3", to: "#7C3AED" },
  portfolio: { from: "#064E3B", to: "#059669" },
  asset:     { from: "#0C4A6E", to: "#0284C7" },
  spending:  { from: "#78350F", to: "#D97706" },
  goals:     { from: "#831843", to: "#BE185D" },
  numbers:   { from: "#1E1B4B", to: "#4338CA" },
} as const;

type CardTheme = keyof typeof CARD_THEMES;

function cardGrad(theme: CardTheme, deg = 135) {
  const { from, to } = CARD_THEMES[theme];
  return `linear-gradient(${deg}deg, ${from} 0%, ${to} 100%)`;
}

// Label on top of each card
function CardLabel({ children }: { children: React.ReactNode }) {
  return (
    <Typography sx={{
      textTransform: "uppercase", letterSpacing: "0.1em",
      fontSize: "0.62rem", fontWeight: 800,
      color: "rgba(255,255,255,0.55)", mb: 1.5, display: "block",
    }}>
      {children}
    </Typography>
  );
}

// Very large hero number
function HeroNum({ children, size = 48 }: { children: React.ReactNode; size?: number }) {
  return (
    <Typography sx={{
      fontSize: size, fontWeight: 900, color: "#fff",
      letterSpacing: "-0.04em", lineHeight: 1.05,
    }}>
      {children}
    </Typography>
  );
}

// Stat pill: small label + value side-by-side
function StatPill({ label, value, color = "rgba(255,255,255,0.85)" }: {
  label: string; value: React.ReactNode; color?: string;
}) {
  return (
    <Box sx={{
      display: "inline-flex", flexDirection: "column",
      px: 1.5, py: 1, borderRadius: 2,
      bgcolor: "rgba(0,0,0,0.25)", minWidth: 80,
    }}>
      <Typography sx={{ fontSize: "0.6rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "rgba(255,255,255,0.5)", fontWeight: 700 }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: "0.9rem", fontWeight: 800, color, letterSpacing: "-0.01em" }}>
        {value}
      </Typography>
    </Box>
  );
}

// ─── SVG ring for goal progress ───────────────────────────────────────────────

function ProgressRing({ pct, color, size = 56 }: { pct: number; color: string; size?: number }) {
  const r   = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * Math.min(pct, 100) / 100;
  return (
    <Box sx={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="rgba(255,255,255,0.12)" strokeWidth={5} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={color} strokeWidth={5}
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round" />
      </svg>
      <Box sx={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography sx={{ fontSize: "0.7rem", fontWeight: 800, color: "#fff", lineHeight: 1 }}>
          {Math.round(pct)}%
        </Typography>
      </Box>
    </Box>
  );
}

// ─── Individual stat cards ────────────────────────────────────────────────────

function HeroCard({ data, year }: { data: any; year: number }) {
  const nw  = data.net_worth;
  const chg = nw.change;
  const pos = chg === null || chg >= 0;
  return (
    <Box sx={{
      background: cardGrad("hero"),
      borderRadius: 4, p: { xs: 3, sm: 4 },
      position: "relative", overflow: "hidden",
    }}>
      {/* Decorative blobs */}
      <Box sx={{ position: "absolute", width: 280, height: 280, borderRadius: "50%", bgcolor: "rgba(255,255,255,0.04)", top: -80, right: -60, pointerEvents: "none" }} />
      <Box sx={{ position: "absolute", width: 180, height: 180, borderRadius: "50%", bgcolor: "rgba(255,255,255,0.06)", bottom: -60, left: -40, pointerEvents: "none" }} />

      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "flex-end" }} spacing={3} sx={{ position: "relative" }}>
        <Box>
          <CardLabel>✦ {year} Year in Review</CardLabel>
          <Typography sx={{ color: "rgba(255,255,255,0.65)", fontSize: "0.85rem", mb: 0.5, textTransform: "none", letterSpacing: 0 }}>
            Net Worth
          </Typography>
          <HeroNum>{inr(nw.current)}</HeroNum>

          {chg !== null && (
            <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 1.5 }}>
              {pos
                ? <TrendingUpRoundedIcon sx={{ color: "#6EE7B7", fontSize: 18 }} />
                : <TrendingDownRoundedIcon sx={{ color: "#FCA5A5", fontSize: 18 }} />}
              <Typography sx={{
                fontSize: "1rem", fontWeight: 800, letterSpacing: "-0.01em",
                color: pos ? "#6EE7B7" : "#FCA5A5",
              }}>
                {sign(chg)}{inr(Math.abs(chg), true)}
              </Typography>
              <Typography sx={{ color: "rgba(255,255,255,0.5)", fontSize: "0.8rem", textTransform: "none", letterSpacing: 0 }}>
                {nw.change_pct !== null ? `(${sign(nw.change_pct)}${Math.abs(nw.change_pct).toFixed(1)}% vs start of ${year})` : ""}
              </Typography>
            </Stack>
          )}
        </Box>

        <Stack direction="row" spacing={1} flexWrap="wrap" rowGap={1}>
          <StatPill label="Savings Rate" value={`${data.spending.savings_rate.toFixed(0)}%`} />
          <StatPill label="Active Months" value={`${data.spending.active_months}/12`} />
          <StatPill label="Assets" value={data.portfolio.asset_count} />
        </Stack>
      </Stack>
    </Box>
  );
}

function PortfolioCard({ data }: { data: any }) {
  const p = data.portfolio;
  const pos = p.total_gains >= 0;
  return (
    <Box sx={{ background: cardGrad("portfolio"), borderRadius: 4, p: 3, height: "100%" }}>
      <CardLabel>💼 Portfolio</CardLabel>
      <HeroNum size={36}>{inr(p.total_value, true)}</HeroNum>
      <Typography sx={{ color: "rgba(255,255,255,0.55)", fontSize: "0.72rem", mt: 0.25, mb: 2.5, textTransform: "none", letterSpacing: 0 }}>
        Total Portfolio Value
      </Typography>
      <Stack spacing={1.25}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography sx={{ color: "rgba(255,255,255,0.65)", fontSize: "0.78rem", textTransform: "none", letterSpacing: 0 }}>Total Gains</Typography>
          <Typography sx={{ fontWeight: 800, fontSize: "0.9rem", color: pos ? "#6EE7B7" : "#FCA5A5" }}>
            {sign(p.total_gains)}{inr(Math.abs(p.total_gains), true)}{" "}
            <Box component="span" sx={{ fontWeight: 500, fontSize: "0.75rem" }}>
              ({sign(p.gain_pct)}{Math.abs(p.gain_pct).toFixed(1)}%)
            </Box>
          </Typography>
        </Stack>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography sx={{ color: "rgba(255,255,255,0.65)", fontSize: "0.78rem", textTransform: "none", letterSpacing: 0 }}>Invested this year</Typography>
          <Typography sx={{ fontWeight: 700, fontSize: "0.88rem", color: "#fff" }}>
            {inr(p.invested_this_year, true)}
          </Typography>
        </Stack>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography sx={{ color: "rgba(255,255,255,0.65)", fontSize: "0.78rem", textTransform: "none", letterSpacing: 0 }}>Cost Basis</Typography>
          <Typography sx={{ fontWeight: 700, fontSize: "0.88rem", color: "rgba(255,255,255,0.75)" }}>
            {inr(p.total_invested, true)}
          </Typography>
        </Stack>
      </Stack>
    </Box>
  );
}

function BestAssetCard({ data }: { data: any }) {
  const ba = data.best_asset;
  if (!ba) return (
    <Box sx={{ background: cardGrad("asset"), borderRadius: 4, p: 3, height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Typography sx={{ color: "rgba(255,255,255,0.45)", fontSize: "0.85rem", textAlign: "center", textTransform: "none", letterSpacing: 0 }}>
        Add priceable assets to see your top performer
      </Typography>
    </Box>
  );
  const pos = ba.pnl_pct >= 0;
  return (
    <Box sx={{ background: cardGrad("asset"), borderRadius: 4, p: 3, height: "100%", position: "relative", overflow: "hidden" }}>
      <Box sx={{ position: "absolute", width: 160, height: 160, borderRadius: "50%", bgcolor: "rgba(255,255,255,0.05)", bottom: -50, right: -40, pointerEvents: "none" }} />
      <CardLabel>{pos ? "🏆" : "📉"} {pos ? "Top Performer" : "Watch List"}</CardLabel>
      <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: "1.1rem", mb: 0.5, lineHeight: 1.25 }} noWrap>
        {ba.name}
      </Typography>
      <HeroNum size={42}>{sign(ba.pnl_pct)}{Math.abs(ba.pnl_pct).toFixed(1)}%</HeroNum>
      <Typography sx={{ color: "rgba(255,255,255,0.6)", fontSize: "0.72rem", mt: 0.5, mb: 2, textTransform: "none", letterSpacing: 0 }}>
        Return
      </Typography>
      <StatPill label="P&L" value={`${sign(ba.pnl)}${inr(Math.abs(ba.pnl), true)}`} color={pos ? "#6EE7B7" : "#FCA5A5"} />
    </Box>
  );
}

function SpendingCard({ data }: { data: any }) {
  const sp = data.spending;
  const cats = sp.top_categories.slice(0, 4);
  const maxAmt = cats[0]?.amount ?? 1;
  return (
    <Box sx={{ background: cardGrad("spending"), borderRadius: 4, p: 3, height: "100%" }}>
      <CardLabel>🛍 Spending Story</CardLabel>
      <HeroNum size={32}>{inr(sp.total_expense, true)}</HeroNum>
      <Typography sx={{ color: "rgba(255,255,255,0.55)", fontSize: "0.72rem", mt: 0.25, mb: 2.5, textTransform: "none", letterSpacing: 0 }}>
        Total spent in {data.year}
      </Typography>

      {cats.length > 0 ? (
        <Stack spacing={1.25}>
          {cats.map((c: any, i: number) => (
            <Box key={c.name}>
              <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.4 }}>
                <Typography sx={{ color: "rgba(255,255,255,0.9)", fontSize: "0.75rem", fontWeight: i === 0 ? 700 : 500, textTransform: "none", letterSpacing: 0 }}>
                  {i === 0 ? "🥇 " : ""}{c.name}
                </Typography>
                <Typography sx={{ color: "rgba(255,255,255,0.7)", fontSize: "0.72rem", textTransform: "none", letterSpacing: 0 }}>
                  {inr(c.amount, true)} · {c.pct.toFixed(0)}%
                </Typography>
              </Stack>
              <Box sx={{ height: 4, borderRadius: 99, bgcolor: "rgba(0,0,0,0.3)" }}>
                <Box sx={{
                  height: 4, borderRadius: 99,
                  bgcolor: i === 0 ? "#FDE68A" : "rgba(255,255,255,0.45)",
                  width: `${(c.amount / maxAmt) * 100}%`,
                  transition: "width 0.4s ease",
                }} />
              </Box>
            </Box>
          ))}
        </Stack>
      ) : (
        <Typography sx={{ color: "rgba(255,255,255,0.4)", fontSize: "0.8rem", textTransform: "none", letterSpacing: 0 }}>No expense data for {data.year}</Typography>
      )}

      {sp.biggest_month && (
        <Box sx={{ mt: 2.5, p: 1.25, borderRadius: 2, bgcolor: "rgba(0,0,0,0.25)" }}>
          <Typography sx={{ color: "rgba(255,255,255,0.5)", fontSize: "0.6rem", textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 700 }}>
            Biggest Month
          </Typography>
          <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: "0.88rem", textTransform: "none", letterSpacing: 0 }}>
            {sp.biggest_month.label} — {inr(sp.biggest_month.amount, true)}
          </Typography>
        </Box>
      )}
    </Box>
  );
}

function GoalsCard({ data }: { data: any }) {
  const goals = data.goals;
  if (!goals.length) return (
    <Box sx={{ background: cardGrad("goals"), borderRadius: 4, p: 3, height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Typography sx={{ color: "rgba(255,255,255,0.45)", fontSize: "0.85rem", textTransform: "none", letterSpacing: 0 }}>
        No goals yet — create one on the Goals page
      </Typography>
    </Box>
  );

  const best = [...goals].sort((a: any, b: any) => b.progress_pct - a.progress_pct)[0];
  return (
    <Box sx={{ background: cardGrad("goals"), borderRadius: 4, p: 3, height: "100%" }}>
      <CardLabel>🎯 Goals Progress</CardLabel>

      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2.5 }}>
        <ProgressRing pct={best.progress_pct} color="#F9A8D4" size={64} />
        <Box>
          <Typography sx={{ color: "rgba(255,255,255,0.55)", fontSize: "0.7rem", textTransform: "none", letterSpacing: 0 }}>Leading goal</Typography>
          <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: "0.95rem", lineHeight: 1.2 }}>
            {best.icon} {best.name}
          </Typography>
          <Typography sx={{ color: "rgba(255,255,255,0.6)", fontSize: "0.72rem", textTransform: "none", letterSpacing: 0 }}>
            {inr(best.current_saved, true)} of {inr(best.inflation_adjusted_target, true)}
          </Typography>
        </Box>
      </Stack>

      <Stack spacing={1.25}>
        {goals.slice(0, 4).map((g: any) => (
          <Box key={g.id}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.35 }}>
              <Typography sx={{ color: "rgba(255,255,255,0.85)", fontSize: "0.75rem", textTransform: "none", letterSpacing: 0 }}>
                {g.icon} {g.name}
              </Typography>
              <Typography sx={{ color: "rgba(255,255,255,0.7)", fontSize: "0.7rem", fontWeight: 700, textTransform: "none", letterSpacing: 0 }}>
                {g.progress_pct.toFixed(0)}%
              </Typography>
            </Stack>
            <Box sx={{ height: 4, borderRadius: 99, bgcolor: "rgba(0,0,0,0.3)" }}>
              <Box sx={{
                height: 4, borderRadius: 99, bgcolor: g.color || "#F9A8D4",
                width: `${g.progress_pct}%`, transition: "width 0.4s ease",
              }} />
            </Box>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

function NumbersCard({ data, year }: { data: any; year: number }) {
  const sp = data.spending;
  const stats = [
    { icon: "💸", label: "Transactions", value: sp.transaction_count.toLocaleString("en-IN") },
    { icon: "📂", label: "Categories", value: sp.categories_used },
    { icon: "📅", label: "Active Months", value: `${sp.active_months} / 12` },
    { icon: "💰", label: "Total Income", value: inr(sp.total_income, true) },
    { icon: "🧾", label: "Total Spent", value: inr(sp.total_expense, true) },
    { icon: "🏦", label: "Net Saved", value: signNum(sp.total_income - sp.total_expense) },
  ];
  return (
    <Box sx={{ background: cardGrad("numbers"), borderRadius: 4, p: 3 }}>
      <CardLabel>📊 {year} by the Numbers</CardLabel>
      <Box sx={{
        display: "grid",
        gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(3, 1fr)", md: "repeat(6, 1fr)" },
        gap: 1.5,
      }}>
        {stats.map((s) => (
          <Box key={s.label} sx={{
            p: 1.5, borderRadius: 2.5,
            bgcolor: "rgba(0,0,0,0.3)",
            textAlign: "center",
          }}>
            <Typography sx={{ fontSize: "1.4rem", mb: 0.5, lineHeight: 1 }}>{s.icon}</Typography>
            <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: "1rem", letterSpacing: "-0.02em", textTransform: "none" }}>
              {s.value}
            </Typography>
            <Typography sx={{ color: "rgba(255,255,255,0.45)", fontSize: "0.6rem", textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 700 }}>
              {s.label}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function ReviewSkeleton() {
  return (
    <Stack spacing={2}>
      <Skeleton variant="rectangular" height={160} sx={{ borderRadius: 4, bgcolor: "rgba(255,255,255,0.06)" }} />
      <Grid container spacing={2}>
        {[1, 2, 3, 4].map((i) => (
          <Grid size={{ xs: 12, sm: 6 }} key={i}>
            <Skeleton variant="rectangular" height={220} sx={{ borderRadius: 4, bgcolor: "rgba(255,255,255,0.06)" }} />
          </Grid>
        ))}
      </Grid>
      <Skeleton variant="rectangular" height={130} sx={{ borderRadius: 4, bgcolor: "rgba(255,255,255,0.06)" }} />
    </Stack>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function YearInReviewPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear]       = useState(currentYear);
  const [data, setData]       = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const captureRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (y: number) => {
    setLoading(true);
    setData(null);
    try {
      const d = await apiClient.getYearInReview(y);
      setData(d);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(year); }, [load, year]);

  const handleExport = async () => {
    if (!captureRef.current || !data) return;
    setExporting(true);
    setExportErr(null);
    try {
      const h2c = await loadHtml2Canvas();
      const canvas = await h2c(captureRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#0D0D15",
        logging: false,
      });
      const link = document.createElement("a");
      link.download = `finvaulty-${year}-wrapped.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (e: any) {
      setExportErr(e.message ?? "Export failed — check your internet connection for CDN access.");
    } finally {
      setExporting(false);
    }
  };

  const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - i);

  return (
    <Box sx={{ bgcolor: "#0D0D15", minHeight: "100%", mx: { xs: -2, sm: -3 }, mt: -3, px: { xs: 2, sm: 3 }, pt: 3, pb: 4 }}>

      {/* ── Page header (not captured) ──────────────────────────────────── */}
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ sm: "center" }}
        spacing={1.5}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800, color: "#fff", letterSpacing: "-0.03em" }}>
            Year in Review ✦
          </Typography>
          <Typography variant="body2" sx={{ color: "rgba(255,255,255,0.4)", textTransform: "none", letterSpacing: 0 }}>
            Your financial year, wrapped.
          </Typography>
        </Box>

        <Stack direction="row" spacing={1.5} alignItems="center">
          <Select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            size="small"
            sx={{
              color: "#fff", bgcolor: "rgba(255,255,255,0.08)",
              borderRadius: 2, minWidth: 90,
              "& .MuiOutlinedInput-notchedOutline": { borderColor: "rgba(255,255,255,0.15)" },
              "& .MuiSvgIcon-root": { color: "rgba(255,255,255,0.5)" },
            }}
          >
            {yearOptions.map((y) => (
              <MenuItem key={y} value={y}>{y}</MenuItem>
            ))}
          </Select>

          <Tooltip title={exporting ? "Generating PNG…" : "Export as PNG"}>
            <span>
              <Button
                variant="contained"
                onClick={handleExport}
                disabled={loading || exporting || !data}
                startIcon={exporting ? <CircularProgress size={14} sx={{ color: "#fff" }} /> : <DownloadRoundedIcon />}
                sx={{
                  background: "linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)",
                  fontWeight: 700, textTransform: "none",
                  "&:hover": { background: "linear-gradient(135deg, #4338CA 0%, #6D28D9 100%)" },
                }}
              >
                {exporting ? "Exporting…" : "Export PNG"}
              </Button>
            </span>
          </Tooltip>
        </Stack>
      </Stack>

      {exportErr && (
        <Alert severity="error" onClose={() => setExportErr(null)} sx={{ mb: 2, bgcolor: "rgba(220,38,38,0.15)", color: "#FCA5A5", "& .MuiAlert-icon": { color: "#F87171" } }}>
          {exportErr}
        </Alert>
      )}

      {/* ── Capturable card grid ─────────────────────────────────────────── */}
      <Box
        ref={captureRef}
        sx={{ bgcolor: "#0D0D15", borderRadius: 3, p: { xs: 0, sm: 1 } }}
      >
        {loading ? (
          <ReviewSkeleton />
        ) : !data ? (
          <Box sx={{ py: 8, textAlign: "center" }}>
            <Typography sx={{ color: "rgba(255,255,255,0.35)", fontSize: "1rem" }}>
              No data found for {year}. Try a different year or add some transactions.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={2}>
            {/* Row 0: Hero (full width) */}
            <HeroCard data={data} year={year} />

            {/* Row 1: Portfolio + Best Asset */}
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <PortfolioCard data={data} />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <BestAssetCard data={data} />
              </Grid>
            </Grid>

            {/* Row 2: Spending + Goals */}
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <SpendingCard data={data} />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <GoalsCard data={data} />
              </Grid>
            </Grid>

            {/* Row 3: Numbers (full width) */}
            <NumbersCard data={data} year={year} />

            {/* Branding footer inside the capture */}
            <Stack direction="row" alignItems="center" justifyContent="center" spacing={1} sx={{ pt: 1, pb: 0.5 }}>
              <Box sx={{
                width: 22, height: 22, borderRadius: 1.5,
                background: "linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: 10 }}>F</Typography>
              </Box>
              <Typography sx={{ color: "rgba(255,255,255,0.2)", fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                FinVaulty · {year} Wrapped
              </Typography>
            </Stack>
          </Stack>
        )}
      </Box>
    </Box>
  );
}
