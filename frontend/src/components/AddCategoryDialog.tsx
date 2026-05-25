import React, { useState } from "react";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    MenuItem
} from "@mui/material";
import apiClientService from "../services/apiClient";

interface AddCategoryDialogProps {
    open: boolean;
    setOpen: (open: boolean) => void;
    onSuccess: () => void;
    defaultType?: string;
}

const AddCategoryDialog: React.FC<AddCategoryDialogProps> = ({ open, setOpen, onSuccess, defaultType = "expense" }) => {
    const [name, setName] = useState("");
    const [type, setType] = useState(defaultType);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    // Reset state when dialog opens
    React.useEffect(() => {
        if (open) {
            setName("");
            setType(defaultType);
            setError("");
        }
    }, [open, defaultType]);

    const handleSave = async () => {
        if (!name.trim()) {
            setError("Category name is required");
            return;
        }

        setLoading(true);
        setError("");
        
        try {
            await apiClientService.createCategory({
                name: name.trim(),
                type: type
            });
            onSuccess();
            setOpen(false);
        } catch (err: any) {
            console.error("Failed to create category", err);
            setError(err.message || "Failed to create category");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
            <DialogTitle>Add New Category</DialogTitle>
            <DialogContent>
                <TextField
                    autoFocus
                    margin="dense"
                    label="Category Name"
                    type="text"
                    fullWidth
                    variant="outlined"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    error={!!error}
                    helperText={error}
                    sx={{ mb: 2, mt: 1 }}
                />
                <TextField
                    select
                    label="Type"
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    fullWidth
                    variant="outlined"
                >
                    <MenuItem value="expense">Expense</MenuItem>
                    <MenuItem value="income">Income</MenuItem>
                </TextField>
            </DialogContent>
            <DialogActions>
                <Button onClick={() => setOpen(false)} disabled={loading}>
                    Cancel
                </Button>
                <Button onClick={handleSave} variant="contained" disabled={loading}>
                    {loading ? "Saving..." : "Save"}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default AddCategoryDialog;
