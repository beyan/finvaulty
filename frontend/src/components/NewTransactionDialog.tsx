/**
 * NewTransactionDialog — shared "add a single transaction" dialog.
 *
 * Used by:
 *  • TransactionsPage (opens on the Add button, pre-selects Expense/Income tab)
 *  • Layout (opens on the global "N" keyboard shortcut, defaults to Expense)
 */
import React, { useEffect, useState } from "react";
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, MenuItem, Alert, CircularProgress,
  Stack, Tabs, Tab,
} from "@mui/material";
import apiClient from "../services/apiClient";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called after a successful save so the caller can refresh its list. */
  onSaved?: () => void;
  /** 0 = Expense (default), 1 = Income. */
  initialTab?: number;
}

export default function NewTransactionDialog({ open, onClose, onSaved, initialTab = 0 }: Props) {
  const [tab, setTab]         = useState(initialTab);
  const [categories, setCategories] = useState<any[]>([]);
  const [form, setForm]       = useState({ amount: "", description: "", category_id: "", timestamp: "" });
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [addingCat, setAddingCat]   = useState(false);

  const txType = tab === 0 ? "expense" : "income";

  // Reset form and load categories whenever the dialog opens
  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setForm({ amount: "", description: "", category_id: "", timestamp: "" });
    setError("");
    setNewCatName("");
  }, [open, initialTab]);

  // Re-fetch categories when the tab changes
  useEffect(() => {
    if (!open) return;
    apiClient.getCategories().then((cats: any[]) => {
      setCategories(cats.filter((c) => c.type === txType));
    }).catch(console.error);
  }, [open, txType]);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    setAddingCat(true);
    try {
      const cat = await apiClient.createCategory({ name: newCatName.trim(), type: txType });
      setCategories((prev) => [...prev, cat]);
      setForm((f) => ({ ...f, category_id: String(cat.id) }));
      setNewCatName("");
    } catch (e: any) { setError(e.message); }
    finally { setAddingCat(false); }
  };

  const handleSave = async () => {
    if (!form.amount || parseFloat(form.amount) <= 0) { setError("Enter a valid amount"); return; }
    setSaving(true);
    setError("");
    try {
      await apiClient.createTransaction([{
        type: txType,
        amount: parseFloat(form.amount),
        description: form.description || null,
        category_id: form.category_id ? parseInt(form.category_id) : null,
        timestamp: form.timestamp || null,
      }]);
      onSaved?.();
      onClose();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) handleSave();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth onKeyDown={handleKeyDown}>
      <DialogTitle sx={{ pb: 0 }}>New Transaction</DialogTitle>

      <Tabs
        value={tab}
        onChange={(_, v) => { setTab(v); setForm((f) => ({ ...f, category_id: "" })); }}
        sx={{ px: 3, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab label="Expense" />
        <Tab label="Income" />
      </Tabs>

      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error" sx={{ py: 0.5 }}>{error}</Alert>}

          <TextField
            label="Amount (₹)"
            value={form.amount}
            onChange={set("amount")}
            type="number"
            fullWidth
            required
            autoFocus
            inputProps={{ min: 0, step: "0.01" }}
          />

          <TextField
            label="Description"
            value={form.description}
            onChange={set("description")}
            fullWidth
          />

          <TextField
            select
            label="Category"
            value={form.category_id}
            onChange={set("category_id")}
            fullWidth
          >
            <MenuItem value=""><em>Uncategorized</em></MenuItem>
            {categories.map((c: any) => (
              <MenuItem key={c.id} value={String(c.id)}>{c.name}</MenuItem>
            ))}
          </TextField>

          {/* Quick add new category inline */}
          <Stack direction="row" spacing={1}>
            <TextField
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name…"
              size="small"
              fullWidth
            />
            <Button
              onClick={handleAddCategory}
              disabled={addingCat || !newCatName.trim()}
              variant="outlined"
              size="small"
              sx={{ whiteSpace: "nowrap" }}
            >
              + Add
            </Button>
          </Stack>

          <TextField
            label="Date"
            value={form.timestamp}
            onChange={set("timestamp")}
            type="date"
            InputLabelProps={{ shrink: true }}
            fullWidth
          />
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? <CircularProgress size={18} sx={{ color: "#fff" }} /> : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
