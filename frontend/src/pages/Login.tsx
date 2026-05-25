/**
 * Login.tsx — FinVaulty auth page.
 *
 * Two tabs: Sign In / Create Account.
 * Email + password form with real API calls via AuthContext.
 * Google button is a styled stub (ready for OAuth wiring later).
 */

import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Box,
  Button,
  Divider,
  IconButton,
  InputAdornment,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
  Alert,
  CircularProgress,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { useAuth } from "../context/AuthContext";

// ── Google icon (inline SVG — no extra dep) ───────────────────────────────────
const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
      fill="#4285F4"
    />
    <path
      d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      fill="#34A853"
    />
    <path
      d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z"
      fill="#FBBC05"
    />
    <path
      d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.163 6.656 3.58 9 3.58z"
      fill="#EA4335"
    />
  </svg>
);

// ── Decorative blob ────────────────────────────────────────────────────────────
const Blob = ({ sx }: { sx?: object }) => (
  <Box
    sx={{
      position: "absolute",
      borderRadius: "50%",
      filter: "blur(60px)",
      pointerEvents: "none",
      ...sx,
    }}
  />
);

// ── Main component ─────────────────────────────────────────────────────────────

type TabValue = "signin" | "signup";

export default function LoginPage() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const { login, register } = useAuth();

  // redirect back to the page the user tried to visit
  const from = (location.state as { from?: string })?.from ?? "/";

  const [tab,         setTab]         = useState<TabValue>("signin");
  const [email,       setEmail]       = useState("");
  const [password,    setPassword]    = useState("");
  const [name,        setName]        = useState("");
  const [showPwd,     setShowPwd]     = useState(false);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState<string | null>(null);

  const isSignup = tab === "signup";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isSignup) {
        await register(email, password, name || undefined);
      } else {
        await login(email, password);
      }
      navigate(from, { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleStub = () => {
    setError("Google sign-in is coming soon. Use email & password for now.");
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: (t) => t.palette.mode === "dark" ? "#0D0D15" : "#F5F5FA",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Decorative background blobs */}
      <Blob sx={{ width: 420, height: 420, top: -100, left: -120, bgcolor: alpha("#4F46E5", 0.18) }} />
      <Blob sx={{ width: 320, height: 320, bottom: -80, right: -80, bgcolor: alpha("#7C3AED", 0.14) }} />
      <Blob sx={{ width: 200, height: 200, top: "40%", right: "25%", bgcolor: alpha("#10B981", 0.10) }} />

      {/* Card */}
      <Box
        sx={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxWidth: 440,
          mx: 2,
          borderRadius: 4,
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          boxShadow: (t) =>
            t.palette.mode === "dark"
              ? "0 24px 80px rgba(0,0,0,0.6)"
              : "0 24px 80px rgba(79,70,229,0.10)",
          overflow: "hidden",
        }}
      >
        {/* Top gradient strip */}
        <Box
          sx={{
            height: 4,
            background: "linear-gradient(90deg, #4F46E5 0%, #7C3AED 50%, #10B981 100%)",
          }}
        />

        <Box sx={{ px: { xs: 3, sm: 4 }, pt: 4, pb: 4 }}>
          {/* Brand */}
          <Stack direction="row" alignItems="center" spacing={1.5} mb={3.5}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2.5,
                background: "linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 14px rgba(79,70,229,0.4)",
              }}
            >
              <Typography sx={{ color: "#fff", fontWeight: 900, fontSize: 18, lineHeight: 1 }}>F</Typography>
            </Box>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1 }}>
                FinVaulty
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 500 }}>
                Your private finance dashboard
              </Typography>
            </Box>
          </Stack>

          {/* Tabs */}
          <Tabs
            value={tab}
            onChange={(_, v) => { setTab(v); setError(null); }}
            variant="fullWidth"
            sx={{
              mb: 3,
              "& .MuiTabs-indicator": {
                height: 2,
                borderRadius: 1,
                background: "linear-gradient(90deg, #4F46E5, #7C3AED)",
              },
              "& .MuiTab-root": {
                textTransform: "none",
                fontWeight: 600,
                fontSize: 14,
                minHeight: 40,
              },
            }}
          >
            <Tab label="Sign In" value="signin" />
            <Tab label="Create Account" value="signup" />
          </Tabs>

          {/* Google button */}
          <Button
            fullWidth
            variant="outlined"
            onClick={handleGoogleStub}
            startIcon={<GoogleIcon />}
            sx={{
              mb: 2.5,
              py: 1.2,
              textTransform: "none",
              fontWeight: 600,
              fontSize: 14,
              borderColor: "divider",
              color: "text.primary",
              "&:hover": {
                borderColor: "primary.main",
                bgcolor: (t) => alpha(t.palette.primary.main, 0.04),
              },
            }}
          >
            Continue with Google
          </Button>

          {/* Divider */}
          <Divider sx={{ mb: 2.5 }}>
            <Typography variant="caption" sx={{ color: "text.disabled", px: 1, fontWeight: 500 }}>
              or
            </Typography>
          </Divider>

          {/* Form */}
          <Box component="form" onSubmit={handleSubmit}>
            <Stack spacing={2}>
              {/* Name field — signup only */}
              {isSignup && (
                <TextField
                  label="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  fullWidth
                  size="small"
                  autoComplete="name"
                  placeholder="Joseph"
                />
              )}

              <TextField
                label="Email address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                fullWidth
                size="small"
                autoComplete="email"
                placeholder="you@example.com"
              />

              <TextField
                label="Password"
                type={showPwd ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                fullWidth
                size="small"
                autoComplete={isSignup ? "new-password" : "current-password"}
                placeholder={isSignup ? "At least 8 characters" : "••••••••"}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => setShowPwd((p) => !p)}
                        edge="end"
                        tabIndex={-1}
                        sx={{ color: "text.disabled" }}
                      >
                        {showPwd
                          ? <VisibilityOffRoundedIcon fontSize="small" />
                          : <VisibilityRoundedIcon fontSize="small" />
                        }
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />

              {error && (
                <Alert severity="error" sx={{ py: 0.5, fontSize: 13 }}>
                  {error}
                </Alert>
              )}

              <Button
                type="submit"
                fullWidth
                variant="contained"
                disabled={loading}
                sx={{
                  py: 1.25,
                  textTransform: "none",
                  fontWeight: 700,
                  fontSize: 15,
                  background: "linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)",
                  boxShadow: "0 4px 14px rgba(79,70,229,0.35)",
                  "&:hover": {
                    background: "linear-gradient(135deg, #4338CA 0%, #6D28D9 100%)",
                    boxShadow: "0 6px 20px rgba(79,70,229,0.45)",
                  },
                  "&:disabled": { opacity: 0.7 },
                }}
              >
                {loading
                  ? <CircularProgress size={20} sx={{ color: "inherit" }} />
                  : isSignup ? "Create Account" : "Sign In"
                }
              </Button>
            </Stack>
          </Box>

          {/* Footer note */}
          <Stack direction="row" alignItems="center" justifyContent="center" spacing={0.75} mt={3}>
            <LockOutlinedIcon sx={{ fontSize: 13, color: "text.disabled" }} />
            <Typography variant="caption" sx={{ color: "text.disabled", fontWeight: 500 }}>
              Local-first · your data never leaves your device
            </Typography>
          </Stack>
        </Box>
      </Box>
    </Box>
  );
}
