import React, { useEffect, useState, useCallback } from "react";
import {
  Box, Card, CardContent, Typography, Button, TextField, Stack, Chip,
  Alert, Divider, Link, CircularProgress, Stepper, Step, StepLabel,
  StepContent, IconButton, Tooltip, Collapse,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import apiClient from "../services/apiClient";

// ─── Status chip ──────────────────────────────────────────────────────────────

function StatusChip({ valid }: { valid: boolean }) {
  return (
    <Chip
      icon={valid
        ? <CheckCircleRoundedIcon sx={{ fontSize: "14px !important" }} />
        : <ErrorRoundedIcon sx={{ fontSize: "14px !important" }} />}
      label={valid ? "Connected · Token valid today" : "Not connected"}
      size="small"
      sx={{
        fontWeight: 600,
        bgcolor: valid
          ? (t: any) => alpha(t.palette.success.main, 0.12)
          : (t: any) => alpha(t.palette.error.main, 0.1),
        color: valid ? "success.dark" : "error.dark",
      }}
    />
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function KiteConnectPage() {
  const [status, setStatus] = useState<any>(null);
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [loginUrl, setLoginUrl] = useState("");
  const [requestToken, setRequestToken] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);   // which button is spinning

  const loadStatus = useCallback(() => {
    apiClient.getKiteStatus().then((s: any) => {
      setStatus(s);
      if (s.api_key) setApiKey(s.api_key);
    }).catch(console.error);
  }, []);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const run = async (label: string, fn: () => Promise<any>, onOk?: (r: any) => void) => {
    setBusy(label);
    setFeedback(null);
    try {
      const result = await fn();
      onOk?.(result);
    } catch (e: any) {
      setFeedback({ type: "error", msg: e.message || "Request failed" });
    } finally {
      setBusy(null);
    }
  };

  const handleSaveConfig = () => run(
    "config",
    () => apiClient.saveKiteConfig({ api_key: apiKey.trim(), api_secret: apiSecret.trim() }),
    () => {
      setFeedback({ type: "success", msg: "Credentials saved. Now get the login URL." });
      loadStatus();
    }
  );

  const handleGetLoginUrl = () => run(
    "loginUrl",
    () => apiClient.getKiteLoginUrl(),
    (r) => setLoginUrl(r.login_url)
  );

  const handleAuthorize = () => run(
    "session",
    () => apiClient.createKiteSession(requestToken.trim()),
    (r) => {
      setFeedback({ type: "success", msg: r.message });
      setRequestToken("");
      setLoginUrl("");
      loadStatus();
    }
  );

  const handleCopy = () => {
    navigator.clipboard.writeText(loginUrl);
  };

  const activeStep = !status?.configured ? 0
    : !status?.token_valid ? 1
    : 2;

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Stack direction="row" alignItems="center" spacing={2}>
          <Box>
            <Typography variant="h4" sx={{ mb: 0.5 }}>Kite Connect</Typography>
            <Typography variant="body2" color="text.secondary">
              Link your Zerodha account to auto-sync equity and mutual fund holdings.
            </Typography>
          </Box>
          {status && <StatusChip valid={status.token_valid} />}
        </Stack>
      </Box>

      {/* Info banner */}
      <Card
        elevation={0}
        sx={{
          mb: 3, bgcolor: (t: any) => alpha(t.palette.primary.main, 0.06),
          border: "1px solid", borderColor: (t: any) => alpha(t.palette.primary.main, 0.15),
        }}
      >
        <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
          <Stack direction="row" spacing={1.5} alignItems="flex-start">
            <InfoOutlinedIcon sx={{ color: "primary.main", fontSize: 18, mt: 0.2, flexShrink: 0 }} />
            <Typography variant="body2" sx={{ color: "primary.dark", lineHeight: 1.7 }}>
              Kite Connect requires a <strong>daily re-login</strong> — Zerodha invalidates tokens at 6 AM IST each day.
              Set your app's redirect URL to <code style={{ fontFamily: "monospace", background: "rgba(79,70,229,0.1)", padding: "1px 4px", borderRadius: 3 }}>http://localhost:5173/kite-callback</code> in the{" "}
              <Link href="https://developers.kite.trade/apps" target="_blank" rel="noopener" sx={{ color: "primary.main" }}>
                Kite Developer Console
              </Link>
              . FinVaulty will auto-capture the token from the redirect.
            </Typography>
          </Stack>
        </CardContent>
      </Card>

      {feedback && (
        <Alert
          severity={feedback.type}
          onClose={() => setFeedback(null)}
          sx={{ mb: 3 }}
        >
          {feedback.msg}
        </Alert>
      )}

      {/* Setup stepper */}
      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 3 }}>
            Setup
          </Typography>
          <Stepper activeStep={activeStep} orientation="vertical">

            {/* Step 0 — Credentials */}
            <Step completed={activeStep > 0}>
              <StepLabel>
                <Typography fontWeight={600} fontSize={14}>
                  Save API Key &amp; Secret
                </Typography>
              </StepLabel>
              <StepContent>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Get these from{" "}
                  <Link href="https://developers.kite.trade/apps" target="_blank" rel="noopener">
                    developers.kite.trade/apps
                  </Link>
                  . The API secret is only shown once — save it somewhere safe.
                </Typography>
                <Stack spacing={2} sx={{ maxWidth: 420 }}>
                  <TextField
                    label="API Key"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    size="small"
                    placeholder="kitexxxxxxxxxxx"
                    fullWidth
                  />
                  <TextField
                    label="API Secret"
                    value={apiSecret}
                    onChange={(e) => setApiSecret(e.target.value)}
                    size="small"
                    type="password"
                    placeholder="••••••••••••••••••••••••••••"
                    fullWidth
                    helperText="Stored locally. Never sent to any external server."
                  />
                  <Button
                    variant="contained"
                    onClick={handleSaveConfig}
                    disabled={!apiKey.trim() || !apiSecret.trim() || busy === "config"}
                    startIcon={busy === "config" ? <CircularProgress size={14} color="inherit" /> : undefined}
                    sx={{ alignSelf: "flex-start" }}
                  >
                    Save Credentials
                  </Button>
                </Stack>
              </StepContent>
            </Step>

            {/* Step 1 — Daily login */}
            <Step completed={activeStep > 1}>
              <StepLabel>
                <Typography fontWeight={600} fontSize={14}>
                  Authorize (daily)
                  {status?.token_date && (
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                      Last authorized: {status.token_date}
                    </Typography>
                  )}
                </Typography>
              </StepLabel>
              <StepContent>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Get the login URL, complete authorization on Kite, then paste the request token below.
                </Typography>
                <Stack spacing={2} sx={{ maxWidth: 480 }}>
                  {/* Get URL button */}
                  <Button
                    variant="outlined"
                    onClick={handleGetLoginUrl}
                    disabled={busy === "loginUrl"}
                    startIcon={busy === "loginUrl" ? <CircularProgress size={14} color="inherit" /> : <OpenInNewRoundedIcon />}
                    sx={{ alignSelf: "flex-start" }}
                  >
                    Get Login URL
                  </Button>

                  {/* Login URL display */}
                  <Collapse in={!!loginUrl}>
                    <Card elevation={0} sx={{ bgcolor: (t: any) => alpha(t.palette.primary.main, 0.04), border: "1px solid", borderColor: "divider" }}>
                      <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                        <Stack direction="row" alignItems="center" spacing={1}>
                          <Typography
                            variant="caption"
                            sx={{ fontFamily: "monospace", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                          >
                            {loginUrl}
                          </Typography>
                          <Tooltip title="Copy URL">
                            <IconButton size="small" onClick={handleCopy}>
                              <ContentCopyRoundedIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Open in browser">
                            <IconButton size="small" component="a" href={loginUrl} target="_blank" rel="noopener">
                              <OpenInNewRoundedIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </CardContent>
                    </Card>
                  </Collapse>

                  {/* Request token input */}
                  <TextField
                    label="Request Token"
                    value={requestToken}
                    onChange={(e) => setRequestToken(e.target.value)}
                    size="small"
                    placeholder="Paste from redirect URL: ?request_token=…"
                    fullWidth
                    helperText="After login, copy the request_token query param from the browser address bar."
                  />
                  <Button
                    variant="contained"
                    onClick={handleAuthorize}
                    disabled={!requestToken.trim() || busy === "session"}
                    startIcon={busy === "session" ? <CircularProgress size={14} color="inherit" /> : <CheckCircleRoundedIcon />}
                    sx={{ alignSelf: "flex-start" }}
                  >
                    Authorize
                  </Button>
                </Stack>
              </StepContent>
            </Step>

            {/* Step 2 — Connected */}
            <Step completed={activeStep === 2}>
              <StepLabel>
                <Typography fontWeight={600} fontSize={14}>Connected</Typography>
              </StepLabel>
              <StepContent>
                <Typography variant="body2" color="text.secondary">
                  Your Kite account is linked. Use the sync controls below to pull your latest holdings.
                </Typography>
              </StepContent>
            </Step>
          </Stepper>
        </CardContent>
      </Card>

      {/* Sync controls — only shown when connected */}
      {status?.token_valid && (
        <SyncControls onDone={loadStatus} />
      )}
    </Box>
  );
}

// ─── Sync controls card ───────────────────────────────────────────────────────

function SyncControls({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");

  const run = async (label: string, fn: () => Promise<any>) => {
    setBusy(label);
    setResult(null);
    setError("");
    try {
      const r = await fn();
      setResult({ label, ...r });
      onDone();
    } catch (e: any) {
      setError(e.message || "Sync failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 0.5 }}>
          Sync &amp; Price Refresh
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Pull your latest holdings from Zerodha. Existing manual assets (Gold, EPF, etc.) are never affected.
        </Typography>

        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError("")}>{error}</Alert>}

        {result && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setResult(null)}>
            {result.label === "sync" && (
              <>
                Sync complete — Equity: {result.equity?.created ?? 0} created, {result.equity?.updated ?? 0} updated
                {" · "}MF: {result.mutual_funds?.created ?? 0} created, {result.mutual_funds?.updated ?? 0} updated
              </>
            )}
            {result.label === "refresh" && (
              <>
                Prices refreshed — {result.equity_updated ?? 0} equity, {result.mf_updated ?? 0} MF updated
              </>
            )}
          </Alert>
        )}

        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <Button
            variant="contained"
            startIcon={busy === "sync" ? <CircularProgress size={14} color="inherit" /> : <SyncRoundedIcon />}
            disabled={!!busy}
            onClick={() => run("sync", () => apiClient.kiteSync(true))}
          >
            Sync All Holdings
          </Button>

          <Button
            variant="outlined"
            startIcon={busy === "syncEq" ? <CircularProgress size={14} color="inherit" /> : <SyncRoundedIcon />}
            disabled={!!busy}
            onClick={() => run("syncEq", () => apiClient.kiteSyncEquity())}
          >
            Equity Only
          </Button>

          <Button
            variant="outlined"
            startIcon={busy === "syncMF" ? <CircularProgress size={14} color="inherit" /> : <SyncRoundedIcon />}
            disabled={!!busy}
            onClick={() => run("syncMF", () => apiClient.kiteSyncMF())}
          >
            Mutual Funds Only
          </Button>

          <Divider orientation="vertical" flexItem sx={{ display: { xs: "none", sm: "block" } }} />

          <Button
            variant="text"
            startIcon={busy === "refresh" ? <CircularProgress size={14} color="inherit" /> : <SyncRoundedIcon />}
            disabled={!!busy}
            onClick={() => run("refresh", () => apiClient.kiteRefreshPrices())}
            sx={{ color: "text.secondary" }}
          >
            Prices Only (LTP)
          </Button>
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
          "Sync All Holdings" updates quantities and average prices. "Prices Only" is faster —
          it just refreshes current_price using live LTP / NAV without touching cost basis.
        </Typography>
      </CardContent>
    </Card>
  );
}
