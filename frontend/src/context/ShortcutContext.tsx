import React, { createContext, useContext, useState, useCallback } from "react";

interface ShortcutContextValue {
  newTxOpen: boolean;
  openNewTx: () => void;
  closeNewTx: () => void;
  helpOpen: boolean;
  toggleHelp: () => void;
  closeHelp: () => void;
}

const ShortcutContext = createContext<ShortcutContextValue>({
  newTxOpen: false,
  openNewTx: () => {},
  closeNewTx: () => {},
  helpOpen: false,
  toggleHelp: () => {},
  closeHelp: () => {},
});

export const useShortcuts = () => useContext(ShortcutContext);

export function ShortcutProvider({ children }: { children: React.ReactNode }) {
  const [newTxOpen, setNewTxOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const openNewTx  = useCallback(() => setNewTxOpen(true), []);
  const closeNewTx = useCallback(() => setNewTxOpen(false), []);
  const toggleHelp = useCallback(() => setHelpOpen((v) => !v), []);
  const closeHelp  = useCallback(() => setHelpOpen(false), []);

  return (
    <ShortcutContext.Provider value={{ newTxOpen, openNewTx, closeNewTx, helpOpen, toggleHelp, closeHelp }}>
      {children}
    </ShortcutContext.Provider>
  );
}
