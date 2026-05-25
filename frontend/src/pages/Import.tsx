import React, { useRef, useState } from "react";
import {
  Box, Typography, Button, Card, CardContent, Stack, Alert, Chip,
  Table, TableHead, TableRow, TableCell, TableBody, CircularProgress,
  Stepper, Step, StepLabel, StepContent, Paper, Link, Tabs, Tab,
  Select, MenuItem, FormControl, Tooltip,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import AutoFixHighRoundedIcon from "@mui/icons-material/AutoFixHighRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import apiClient from "../services/apiClient";

const INCOME_CATEGORIES = [
  "Salary", "Freelance", "Interest", "Dividend", "Refund", "Transfer", "Others",
];
const EXPENSE_CATEGORIES = [
  "Food & Dining", "Groceries", "Shopping", "Transport", "Utilities",
  "Entertainment", "Healthcare", "Rent", "EMI & Loans", "Investments",
  "Education", "ATM Withdrawal", "Transfer", "Others",
];

const fmt = (v?: number) =>
  v !== undefined && v !== null
    ? `₹${Math.abs(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "—";

// ─── Shared helpers ───────────────────────────────────────────────────────────

const STEPS = ["Choose & Upload File", "Preview & Verify", "Confirm Import"];

function useImportWizard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const reset = () => {
    setStep(0); setFile(null); setPreview(null); setResult(null); setError("");
    if (inputRef.current) inputRef.current.value = "";
  };

  return { inputRef, step, setStep, file, setFile, preview, setPreview, result, setResult, loading, setLoading, error, setError, reset };
}

// ─── Portfolio preview table ──────────────────────────────────────────────────

function PortfolioPreviewTable({ rows }: { rows: any[] }) {
  if (!rows?.length) return null;
  const cols = Object.keys(rows[0]).filter((k) =>
    ["name", "asset_class", "symbol", "quantity", "buy_price", "buy_date", "manual_value"].includes(k)
  );
  return (
    <Box sx={{ overflowX: "auto" }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            {cols.map((c) => <TableCell key={c} sx={{ textTransform: "capitalize" }}>{c.replace(/_/g, " ")}</TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, i) => (
            <TableRow key={i}>
              {cols.map((c) => (
                <TableCell key={c}>
                  <Typography variant="body2" noWrap sx={{ maxWidth: 160 }}>{row[c] ?? "—"}</Typography>
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}

// ─── Confidence badge ─────────────────────────────────────────────────────────

type Confidence = "high" | "medium" | "low" | "unmatched";

const CONFIDENCE_META: Record<Confidence, { label: string; color: string; bg: string; icon: React.ReactNode; tip: string }> = {
  high:      { label: "Auto",     color: "#059669", bg: "#d1fae5", icon: <AutoFixHighRoundedIcon sx={{ fontSize: 11 }} />, tip: "High-confidence auto-detect" },
  medium:    { label: "Auto",     color: "#0891b2", bg: "#e0f2fe", icon: <AutoFixHighRoundedIcon sx={{ fontSize: 11 }} />, tip: "Auto-detected" },
  low:       { label: "Guessed",  color: "#d97706", bg: "#fef3c7", icon: <WarningAmberRoundedIcon sx={{ fontSize: 11 }} />, tip: "Broad match — please verify" },
  unmatched: { label: "Manual",   color: "#94a3b8", bg: "#f1f5f9", icon: <HelpOutlineRoundedIcon sx={{ fontSize: 11 }} />, tip: "No rule matched — defaulted to Others" },
};

function ConfidenceBadge({ confidence, keyword }: { confidence: Confidence; keyword?: string }) {
  const meta = CONFIDENCE_META[confidence] ?? CONFIDENCE_META.unmatched;
  const tipText = keyword
    ? `${meta.tip} · matched "${keyword}"`
    : meta.tip;
  return (
    <Tooltip title={tipText} placement="top" arrow>
      <Box
        component="span"
        sx={{
          display: "inline-flex", alignItems: "center", gap: 0.4,
          px: 0.8, py: 0.25, borderRadius: 1,
          bgcolor: meta.bg, color: meta.color,
          fontSize: 10, fontWeight: 700, cursor: "default",
          lineHeight: 1.6, whiteSpace: "nowrap",
        }}
      >
        {meta.icon}
        {meta.label}
      </Box>
    </Tooltip>
  );
}

// ─── Category stats bar ───────────────────────────────────────────────────────

function CategoryStatsBar({ rows }: { rows: any[] }) {
  const stats = rows.reduce(
    (acc, r) => { acc[r.confidence as Confidence] = (acc[r.confidence as Confidence] ?? 0) + 1; return acc; },
    {} as Record<Confidence, number>,
  );
  const total = rows.length;
  const autoCount = (stats.high ?? 0) + (stats.medium ?? 0);
  const guessCount = stats.low ?? 0;
  const unmatchedCount = stats.unmatched ?? 0;

  return (
    <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" sx={{ mb: 1.5, p: 1.5, borderRadius: 1.5, bgcolor: (t: any) => alpha(t.palette.primary.main, 0.05), border: "1px solid", borderColor: "divider" }}>
      <Typography variant="caption" fontWeight={600} sx={{ textTransform: "none", letterSpacing: 0 }}>
        {autoCount} / {total} auto-categorized
      </Typography>
      <Box sx={{ flex: 1, height: 6, borderRadius: 3, bgcolor: "action.hover", overflow: "hidden", minWidth: 80 }}>
        <Stack direction="row" sx={{ height: "100%" }}>
          {autoCount > 0 && <Box sx={{ width: `${(autoCount / total) * 100}%`, bgcolor: "#10b981" }} />}
          {guessCount > 0 && <Box sx={{ width: `${(guessCount / total) * 100}%`, bgcolor: "#f59e0b" }} />}
          {unmatchedCount > 0 && <Box sx={{ width: `${(unmatchedCount / total) * 100}%`, bgcolor: "#e2e8f0" }} />}
        </Stack>
      </Box>
      {autoCount > 0 && <Chip icon={<AutoFixHighRoundedIcon />} label={`${autoCount} auto`} size="small" sx={{ bgcolor: "#d1fae5", color: "#059669", fontSize: 11, height: 22 }} />}
      {guessCount > 0 && <Chip icon={<WarningAmberRoundedIcon />} label={`${guessCount} guessed`} size="small" sx={{ bgcolor: "#fef3c7", color: "#d97706", fontSize: 11, height: 22 }} />}
      {unmatchedCount > 0 && <Chip icon={<HelpOutlineRoundedIcon />} label={`${unmatchedCount} manual`} size="small" sx={{ bgcolor: "#f1f5f9", color: "#64748b", fontSize: 11, height: 22 }} />}
    </Stack>
  );
}

// ─── Bank statement preview table ────────────────────────────────────────────

function BankPreviewTable({
  rows,
  onCategoryChange,
}: {
  rows: any[];
  onCategoryChange: (index: number, category: string) => void;
}) {
  if (!rows?.length) return null;
  return (
    <Box>
      <CategoryStatsBar rows={rows} />
      <Box sx={{ overflowX: "auto" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Date</TableCell>
              <TableCell>Description</TableCell>
              <TableCell sx={{ minWidth: 200 }}>Category</TableCell>
              <TableCell>Type</TableCell>
              <TableCell align="right">Amount</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, i) => {
              const options = row.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
              const isUserEdited = row._edited === true;
              const conf: Confidence = isUserEdited ? "high" : (row.confidence ?? "unmatched");
              return (
                <TableRow
                  key={i}
                  sx={{
                    bgcolor: isUserEdited
                      ? (t: any) => alpha(t.palette.primary.main, 0.03)
                      : conf === "unmatched" || conf === "low"
                        ? (t: any) => alpha(t.palette.warning.main, 0.04)
                        : "transparent",
                  }}
                >
                  <TableCell>
                    <Typography variant="caption" sx={{ textTransform: "none", letterSpacing: 0 }}>
                      {row.date}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ maxWidth: 220 }}>
                    <Typography variant="body2" noWrap>{row.description}</Typography>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      {/* Badge: edited rows show a "Edited" indicator instead */}
                      {isUserEdited ? (
                        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.4, px: 0.8, py: 0.25, borderRadius: 1, bgcolor: (t: any) => alpha(t.palette.primary.main, 0.12), color: "primary.main", fontSize: 10, fontWeight: 700, lineHeight: 1.6, whiteSpace: "nowrap" }}>
                          ✎ Edited
                        </Box>
                      ) : (
                        <ConfidenceBadge confidence={conf} keyword={row.keyword} />
                      )}
                      <FormControl size="small" sx={{ flex: 1, minWidth: 130 }}>
                        <Select
                          value={row.category ?? "Others"}
                          onChange={(e) => onCategoryChange(i, e.target.value)}
                          sx={{ fontSize: 12 }}
                        >
                          {options.map((opt) => (
                            <MenuItem key={opt} value={opt} sx={{ fontSize: 13 }}>{opt}</MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={row.type}
                      size="small"
                      color={row.type === "income" ? "success" : "error"}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      sx={{ color: row.type === "income" ? "success.dark" : "error.dark" }}
                    >
                      {row.type === "expense" ? "-" : "+"}{fmt(row.amount)}
                    </Typography>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Box>
    </Box>
  );
}

// ─── Portfolio import wizard ──────────────────────────────────────────────────

const FORMAT_LABEL: Record<string, string> = {
  zerodha: "Zerodha Holdings",
  groww: "Groww Portfolio",
  generic: "FinVaulty Template",
};

function PortfolioImport() {
  const w = useImportWizard();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    w.setFile(f);
    w.setError("");
    w.setLoading(true);
    try {
      const prev = await apiClient.previewImport(f);
      w.setPreview(prev);
      w.setStep(1);
    } catch (err: any) {
      w.setError(err.message ?? "Failed to parse file");
    } finally {
      w.setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!w.file) return;
    w.setLoading(true);
    w.setError("");
    try {
      const res = await apiClient.confirmImport(w.file);
      w.setResult(res);
      w.setStep(2);
    } catch (err: any) {
      w.setError(err.message ?? "Import failed");
    } finally {
      w.setLoading(false);
    }
  };

  return (
    <Stack direction={{ xs: "column", md: "row" }} spacing={3} alignItems="flex-start">
      <Box sx={{ flex: 1 }}>
        {w.error && <Alert severity="error" onClose={() => w.setError("")} sx={{ mb: 2 }}>{w.error}</Alert>}
        <Stepper activeStep={w.step} orientation="vertical">
          <Step>
            <StepLabel>Choose & Upload File</StepLabel>
            <StepContent>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Upload a Zerodha holdings CSV, Groww portfolio CSV, or a{" "}
                <Link href={apiClient.downloadTemplateUrl()} download>FinVaulty generic template</Link>.
              </Typography>
              <input type="file" accept=".csv,.xlsx,.xls" hidden ref={w.inputRef} onChange={handleFileChange} />
              <Button
                variant="contained"
                startIcon={w.loading ? <CircularProgress size={16} sx={{ color: "#fff" }} /> : <UploadFileRoundedIcon />}
                onClick={() => w.inputRef.current?.click()}
                disabled={w.loading}
              >
                {w.loading ? "Parsing..." : "Choose File"}
              </Button>
            </StepContent>
          </Step>

          <Step>
            <StepLabel>Preview & Verify</StepLabel>
            <StepContent>
              {w.preview && (
                <Box>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <Typography variant="body2">
                      Detected format: <strong>{FORMAT_LABEL[w.preview.format] ?? w.preview.format}</strong>
                    </Typography>
                    <Chip label={`${w.preview.total_rows} rows`} size="small" color="primary" />
                  </Stack>
                  <Typography variant="caption" sx={{ display: "block", mb: 1 }}>
                    Showing first {w.preview.preview.length} of {w.preview.total_rows} rows:
                  </Typography>
                  <Card variant="outlined" sx={{ mb: 2, maxHeight: 300, overflow: "auto" }}>
                    <PortfolioPreviewTable rows={w.preview.preview} />
                  </Card>
                  <Stack direction="row" spacing={1}>
                    <Button onClick={w.reset} disabled={w.loading}>Start Over</Button>
                    <Button
                      variant="contained"
                      onClick={handleConfirm}
                      disabled={w.loading}
                      startIcon={w.loading ? <CircularProgress size={16} sx={{ color: "#fff" }} /> : undefined}
                    >
                      {w.loading ? "Importing..." : `Import ${w.preview.total_rows} Assets`}
                    </Button>
                  </Stack>
                </Box>
              )}
            </StepContent>
          </Step>

          <Step>
            <StepLabel>Done</StepLabel>
            <StepContent>
              {w.result && (
                <Paper sx={{ p: 2.5, bgcolor: "success.light" }}>
                  <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}>
                    <CheckCircleRoundedIcon sx={{ color: "success.dark" }} />
                    <Typography fontWeight={700} color="success.dark">Import successful!</Typography>
                  </Stack>
                  <Typography variant="body2">
                    Imported <strong>{w.result.imported}</strong> assets
                    {w.result.skipped > 0 && ` (${w.result.skipped} rows skipped)`}.
                  </Typography>
                  <Button sx={{ mt: 1.5 }} onClick={w.reset}>Import Another File</Button>
                </Paper>
              )}
            </StepContent>
          </Step>
        </Stepper>
      </Box>

      {/* Guide */}
      <Box sx={{ width: { xs: "100%", md: 300 }, flexShrink: 0 }}>
        <Card>
          <CardContent sx={{ p: 2.5 }}>
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Supported Formats</Typography>
            <Stack spacing={1.5}>
              {[
                { title: "Zerodha Holdings", desc: "Console → Portfolio → Holdings → Download CSV", cols: "Symbol, ISIN, Quantity, Average Price" },
                { title: "Groww Portfolio", desc: "Groww app → Stocks → Download", cols: "Symbol, Quantity, Average Buying Price" },
                { title: "FinVaulty Generic", desc: "Works for all 20+ asset classes", cols: "name, asset_class, symbol, quantity, buy_price …", download: true },
              ].map(({ title, desc, cols, download }) => (
                <Card key={title} variant="outlined" sx={{ p: 1.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                    <Typography variant="body2" fontWeight={700}>{title}</Typography>
                    {download && (
                      <Link href={apiClient.downloadTemplateUrl()} download>
                        <DownloadRoundedIcon fontSize="small" />
                      </Link>
                    )}
                  </Stack>
                  <Typography variant="caption" color="text.secondary" sx={{ textTransform: "none", letterSpacing: 0, display: "block", mt: 0.25 }}>
                    {desc}
                  </Typography>
                  <Typography variant="caption" sx={{ fontSize: 10, color: "text.disabled", display: "block", mt: 0.5, textTransform: "none", letterSpacing: 0 }}>
                    Required columns: {cols}
                  </Typography>
                </Card>
              ))}
            </Stack>
          </CardContent>
        </Card>
      </Box>
    </Stack>
  );
}

// ─── Bank statement import wizard ─────────────────────────────────────────────

function BankStatementImport() {
  const w = useImportWizard();
  const [editableRows, setEditableRows] = useState<any[]>([]);

  const handleCategoryChange = (index: number, category: string) => {
    setEditableRows((prev) =>
      prev.map((r, i) => i === index ? { ...r, category, _edited: true } : r)
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    w.setFile(f);
    w.setError("");
    w.setLoading(true);
    try {
      const prev = await apiClient.previewBankImport(f);
      w.setPreview(prev);
      setEditableRows(prev.rows);   // store ALL rows for editing
      w.setStep(1);
    } catch (err: any) {
      w.setError(err.message ?? "Failed to parse bank statement");
    } finally {
      w.setLoading(false);
    }
  };

  const handleConfirm = async () => {
    w.setLoading(true);
    w.setError("");
    try {
      const res = await apiClient.confirmBankImport(w.preview.bank, editableRows);
      w.setResult(res);
      w.setStep(2);
    } catch (err: any) {
      w.setError(err.message ?? "Import failed");
    } finally {
      w.setLoading(false);
    }
  };

  const incomeCount = editableRows.filter((r) => r.type === "income").length;
  const expenseCount = editableRows.filter((r) => r.type === "expense").length;

  return (
    <Stack direction={{ xs: "column", md: "row" }} spacing={3} alignItems="flex-start">
      <Box sx={{ flex: 1 }}>
        {w.error && <Alert severity="error" onClose={() => w.setError("")} sx={{ mb: 2 }}>{w.error}</Alert>}
        <Stepper activeStep={w.step} orientation="vertical">
          <Step>
            <StepLabel>Choose & Upload Bank Statement</StepLabel>
            <StepContent>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Upload your bank statement CSV or Excel. Supported: HDFC, ICICI, SBI, Axis, Kotak, or use the{" "}
                <Link href={apiClient.downloadBankTemplateUrl()} download>generic template</Link>.
              </Typography>
              <input type="file" accept=".csv,.xlsx,.xls" hidden ref={w.inputRef} onChange={handleFileChange} />
              <Button
                variant="contained"
                startIcon={w.loading ? <CircularProgress size={16} sx={{ color: "#fff" }} /> : <UploadFileRoundedIcon />}
                onClick={() => w.inputRef.current?.click()}
                disabled={w.loading}
              >
                {w.loading ? "Parsing..." : "Choose File"}
              </Button>
            </StepContent>
          </Step>

          <Step>
            <StepLabel>Review & Edit Categories</StepLabel>
            <StepContent>
              {w.preview && (
                <Box>
                  <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center" sx={{ mb: 1, gap: 1 }}>
                    <Typography variant="body2">
                      Detected bank: <strong>{w.preview.bank_label}</strong>
                    </Typography>
                    <Chip label={`${editableRows.length} transactions`} size="small" color="primary" />
                    <Chip label={`${incomeCount} income`} size="small" color="success" variant="outlined" />
                    <Chip label={`${expenseCount} expense`} size="small" color="error" variant="outlined" />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
                    Categories are auto-detected — change any before importing.
                  </Typography>
                  <Card variant="outlined" sx={{ mb: 2, maxHeight: 400, overflow: "auto" }}>
                    <BankPreviewTable rows={editableRows} onCategoryChange={handleCategoryChange} />
                  </Card>
                  <Stack direction="row" spacing={1}>
                    <Button onClick={w.reset} disabled={w.loading}>Start Over</Button>
                    <Button
                      variant="contained"
                      onClick={handleConfirm}
                      disabled={w.loading}
                      startIcon={w.loading ? <CircularProgress size={16} sx={{ color: "#fff" }} /> : undefined}
                    >
                      {w.loading ? "Importing..." : `Import ${editableRows.length} Transactions`}
                    </Button>
                  </Stack>
                </Box>
              )}
            </StepContent>
          </Step>

          <Step>
            <StepLabel>Done</StepLabel>
            <StepContent>
              {w.result && (
                <Paper sx={{ p: 2.5, bgcolor: "success.light" }}>
                  <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}>
                    <CheckCircleRoundedIcon sx={{ color: "success.dark" }} />
                    <Typography fontWeight={700} color="success.dark">Import successful!</Typography>
                  </Stack>
                  <Typography variant="body2">
                    Imported <strong>{w.result.imported}</strong> transactions from{" "}
                    <strong>{w.result.bank_label}</strong>
                    {w.result.skipped > 0 && ` (${w.result.skipped} rows skipped)`}.
                  </Typography>
                  <Button sx={{ mt: 1.5 }} onClick={w.reset}>Import Another Statement</Button>
                </Paper>
              )}
            </StepContent>
          </Step>
        </Stepper>
      </Box>

      {/* Guide */}
      <Box sx={{ width: { xs: "100%", md: 300 }, flexShrink: 0 }}>
        <Card>
          <CardContent sx={{ p: 2.5 }}>
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Supported Banks</Typography>
            <Stack spacing={1.5}>
              {[
                { title: "HDFC Bank", cols: "Date, Narration, Withdrawal Amt., Deposit Amt." },
                { title: "ICICI Bank", cols: "Transaction Date, Transaction Remarks, Withdrawal Amount, Deposit Amount" },
                { title: "SBI", cols: "Txn Date, Description, Debit, Credit" },
                { title: "Axis Bank", cols: "Tran Date, Particulars, DR, CR" },
                { title: "Kotak Bank", cols: "Transaction Date, Description, Debit, Credit" },
                { title: "Generic Template", cols: "date, description, debit, credit", download: true },
              ].map(({ title, cols, download }) => (
                <Card key={title} variant="outlined" sx={{ p: 1.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                    <Typography variant="body2" fontWeight={700}>{title}</Typography>
                    {download && (
                      <Link href={apiClient.downloadBankTemplateUrl()} download>
                        <DownloadRoundedIcon fontSize="small" />
                      </Link>
                    )}
                  </Stack>
                  <Typography variant="caption" sx={{ fontSize: 10, color: "text.disabled", display: "block", mt: 0.5, textTransform: "none", letterSpacing: 0 }}>
                    {cols}
                  </Typography>
                </Card>
              ))}
            </Stack>
            <Alert severity="info" sx={{ mt: 2, fontSize: 12 }}>
              Categories are auto-detected from transaction descriptions. Review and adjust any before confirming.
            </Alert>
          </CardContent>
        </Card>
      </Box>
    </Stack>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ImportPage() {
  const [activeTab, setActiveTab] = useState(0);

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ mb: 0.25 }}>Import</Typography>
        <Typography variant="body2" color="text.secondary">
          Import your portfolio holdings or bank statement transactions into FinVaulty.
        </Typography>
      </Box>

      <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)} sx={{ mb: 3, borderBottom: 1, borderColor: "divider" }}>
        <Tab label="Portfolio / Assets" />
        <Tab label="Bank Statement" />
      </Tabs>

      {activeTab === 0 && <PortfolioImport />}
      {activeTab === 1 && <BankStatementImport />}
    </Box>
  );
}
