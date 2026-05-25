import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useShortcuts } from "../context/ShortcutContext";

/** Maps the second key of a g+? chord to its route. */
const NAV_MAP: Record<string, string> = {
  d: "/",
  a: "/assets",
  t: "/transactions",
  g: "/goals",
  r: "/reports",
};

/**
 * Global keyboard shortcut handler. Must be rendered inside BrowserRouter
 * and inside ShortcutProvider. Call once at the Layout level.
 *
 *   g → d/a/t/g/r   Navigate to Dashboard / Assets / Transactions / Goals / Reports
 *   n               Open new-transaction dialog
 *   ?               Toggle keyboard shortcut help overlay
 */
export function useKeyboardShortcuts() {
  const navigate = useNavigate();
  const { openNewTx, toggleHelp } = useShortcuts();

  // Ref so the keydown closure always sees the latest value without re-subscribing
  const awaitingNav = useRef(false);
  const navTimer    = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Skip when the user is typing inside a field
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
      ) return;

      // Skip modifier-key combos (Ctrl+S, Cmd+K, …)
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();

      // ── g+? chord ─────────────────────────────────────────────────────────────
      if (awaitingNav.current) {
        awaitingNav.current = false;
        if (navTimer.current) clearTimeout(navTimer.current);
        if (NAV_MAP[key]) {
          e.preventDefault();
          navigate(NAV_MAP[key]);
        }
        return;
      }

      if (key === "g") {
        e.preventDefault();
        awaitingNav.current = true;
        // Reset if user doesn't press a second key within 600 ms
        navTimer.current = setTimeout(() => { awaitingNav.current = false; }, 600);
        return;
      }

      // ── Single-key actions ────────────────────────────────────────────────────
      if (key === "n") {
        e.preventDefault();
        openNewTx();
        return;
      }

      // e.key keeps the original case; "?" requires Shift+"/" — check original
      if (e.key === "?") {
        e.preventDefault();
        toggleHelp();
        return;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (navTimer.current) clearTimeout(navTimer.current);
    };
  }, [navigate, openNewTx, toggleHelp]);
}
