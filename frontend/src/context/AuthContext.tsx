/**
 * AuthContext — JWT-based authentication for FinVaulty.
 *
 * Stores the access token in localStorage under "finvaulty_token".
 * Exposes login(), register(), logout(), and the current `user` object.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";
const TOKEN_KEY = "finvaulty_token";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id:    number;
  email: string;
  name:  string | null;
}

interface AuthContextValue {
  user:         AuthUser | null;
  token:        string | null;
  loading:      boolean;           // true while verifying token on startup
  isNewUser:    boolean;           // true right after register(); cleared by clearNewUser()
  login:        (email: string, password: string) => Promise<void>;
  register:     (email: string, password: string, name?: string) => Promise<void>;
  logout:       () => void;
  clearNewUser: () => void;
}

// ── Context ───────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue>({
  user:         null,
  token:        null,
  loading:      true,
  isNewUser:    false,
  login:        async () => {},
  register:     async () => {},
  logout:       () => {},
  clearNewUser: () => {},
});

export const useAuth = () => useContext(AuthContext);

// ── Helper ────────────────────────────────────────────────────────────────────

async function authFetch(path: string, body: object): Promise<{ access_token: string; user: AuthUser }> {
  const res = await fetch(`${API_BASE}${path}`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // FastAPI validation errors have a "detail" field (string or array)
    const detail = data?.detail;
    if (Array.isArray(detail)) {
      throw new Error(detail.map((e: { msg: string }) => e.msg).join(", "));
    }
    throw new Error(detail || `Request failed (${res.status})`);
  }

  return data as { access_token: string; user: AuthUser };
}

// ── Provider ──────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user,       setUser]       = useState<AuthUser | null>(null);
  const [token,      setToken]      = useState<string | null>(null);
  const [loading,    setLoading]    = useState(true);
  const [isNewUser,  setIsNewUser]  = useState(false);

  // On mount: if a token is stored, verify it against /auth/me
  useEffect(() => {
    const stored = localStorage.getItem(TOKEN_KEY);
    if (!stored) { setLoading(false); return; }

    fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${stored}` },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((u: AuthUser) => { setToken(stored); setUser(u); })
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  const _persist = useCallback((tok: string, u: AuthUser) => {
    localStorage.setItem(TOKEN_KEY, tok);
    setToken(tok);
    setUser(u);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { access_token, user: u } = await authFetch("/auth/login", { email, password });
    _persist(access_token, u);
  }, [_persist]);

  const register = useCallback(async (email: string, password: string, name?: string) => {
    const { access_token, user: u } = await authFetch("/auth/register", { email, password, name });
    _persist(access_token, u);
    setIsNewUser(true);   // trigger onboarding wizard
  }, [_persist]);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setIsNewUser(false);
  }, []);

  const clearNewUser = useCallback(() => setIsNewUser(false), []);

  const value = useMemo(
    () => ({ user, token, loading, isNewUser, login, register, logout, clearNewUser }),
    [user, token, loading, isNewUser, login, register, logout, clearNewUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
