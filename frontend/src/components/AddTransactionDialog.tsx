import React, { useState, useEffect, useRef } from "react";
import * as XLSX from "xlsx";

import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    Box,
    Chip,
    TextField, TableBody, TableContainer, Table, TableFooter, TableCell, Paper, Typography, Stack, Divider, TableHead, TableRow
} from "@mui/material";
import apiClientService from "../services/apiClient";
// import { categorizeTransaction } from "../utils/categoryAgent";

interface Transaction {
    timestamp: string,
    type: string, // income or expense
    amount: number,
    description: string,
    category_id: number,
}

interface Category {
    id: number;
    name: string;
    type: string;
}

const AddTransactionDialog = ({
    open = false, setOpen, type = "expense", importList = []
}: { open: boolean, setOpen: (open: boolean) => void, type?: string, importList?: Partial<Transaction>[] }) => {
    // const fileInputRef = useRef<HTMLInputElement>(null);
    const [categories, setCategories] = useState<Category[]>([]);

    useEffect(() => {
        if (open) {
            apiClientService.getCategories()
                .then((data: Category[]) => setCategories(data))
                .catch(console.error);
        }
    }, [open]);
    // Helper to initialize an empty transaction row
    const getEmptyTransaction = (): Partial<Transaction> => ({
        timestamp: new Date().toISOString().split("T")[0],
        type: type,
        amount: undefined,
        description: "",
        category_id: 1,
    });

    const [transactions, setTransactions] = useState<Partial<Transaction>[]>(importList);

    useEffect(() => {
        if (open) {
            if (importList.length > 0) {
                setTransactions(importList);
                return;
            }

            // Find a default category id that matches the current type
            const defaultCat = categories.find(c => c.type === type) || categories[0];
            const defaultCatId = defaultCat ? defaultCat.id : 1;

            const initRow = (): Partial<Transaction> => ({
                ...getEmptyTransaction(),
                category_id: defaultCatId
            });

            setTransactions(Array.from({ length: 5 }, initRow));
        }
    }, [open, type, categories, importList]);

    const handleAddRow = () => {
        setTransactions([...transactions, getEmptyTransaction()]);
    };

    const handleChange = (index: number, field: keyof Transaction, value: any) => {
        const newTransactions = [...transactions];

        let newType = newTransactions[index].type;

        // If they change the category, automatically flip the "type" to match the category's type
        if (field === "category_id") {
            const selectedCat = categories.find(c => c.id === value);
            if (selectedCat) {
                newType = selectedCat.type;
            }
        }

        newTransactions[index] = {
            ...newTransactions[index],
            [field]: value,
            type: field === "category_id" ? newType : newTransactions[index].type
        };

        setTransactions(newTransactions);
    };

    // const handleImportClick = () => {
    //     fileInputRef.current?.click();
    // };

    // const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    //     const file = e.target.files?.[0];
    //     if (!file) return;

    //     const reader = new FileReader();
    //     reader.onload = (evt) => {
    //         const bstr = evt.target?.result;
    //         const wb = XLSX.read(bstr, { type: "binary" });
    //         const wsname = wb.SheetNames[0];
    //         const ws = wb.Sheets[wsname];
    //         const data = XLSX.utils.sheet_to_json(ws);

    //         const importedTransactions: Partial<Transaction>[] = data.map((row: any) => {
    //             const description = row.Narration || row.Description || row.description || "";

    //             // Use the agent to analyze the description and map it intelligently
    //             let matchedCategory = categorizeTransaction(description, categories);

    //             // Fallback: Check if the explicitly provided category matches anything literally
    //             if (!matchedCategory) {
    //                 matchedCategory = categories.find(
    //                     (c) => c.name.toLowerCase() === String(row.Category || row.category || "").toLowerCase()
    //                 );
    //             }

    //             // Excel dates might be numbers or strings. We attempt to parse them.
    //             let parsedDate = row.Date || row.date;
    //             // if (typeof parsedDate === 'number') {
    //             //     // Excel date numerical to JS Date
    //             //     parsedDate = new Date((parsedDate - (25567 + 1)) * 86400 * 1000).toISOString().split("T")[0];
    //             // } else if (parsedDate) {
    //             //     parsedDate = new Date(parsedDate).toISOString().split("T")[0];
    //             // }

    //             // Handle DD/MM/YY format (e.g. "01/03/26")
    //             if (typeof parsedDate === 'string' && parsedDate.includes('/')) {
    //                 const parts = parsedDate.split('/');
    //                 if (parts.length === 3) {
    //                     const day = parts[0].padStart(2, '0');
    //                     const month = parts[1].padStart(2, '0');
    //                     let year = parts[2];
    //                     if (year.length === 2) year = `20${year}`;
    //                     parsedDate = `${year}-${month}-${day}`;
    //                 }
    //             }

    //             let amount = parseFloat(row["Withdrawal Amt."] || row["Deposit Amt."] || row.Amount || row.amount || 0);

    //             let type = matchedCategory?.type || "expense";
    //             if (row["Withdrawal Amt."]) {
    //                 type = "expense";
    //             } else if (row["Deposit Amt."]) {
    //                 type = "income";
    //             }

    //             return {
    //                 timestamp: parsedDate || new Date().toISOString().split("T")[0],
    //                 type: type,
    //                 amount: amount,
    //                 description: description,
    //                 category_id: matchedCategory ? matchedCategory.id : (categories[0]?.id || 1),
    //             };
    //         });

    //         // Filter out existing empty rows from state and append imported ones
    //         const existingValid = transactions.filter(t => t.description || t.amount);
    //         setTransactions([...existingValid, ...importedTransactions]);
    //     };
    //     reader.readAsBinaryString(file);
    //     // Reset so the same file could be selected again if needed
    //     e.target.value = '';
    // };

    const handleSave = async () => {
        // Filter out empty rows before saving
        const validTransactions = transactions.filter(t => t.description && t.amount);

        if (validTransactions.length === 0) {
            setOpen(false);
            return;
        }

        try {
            // Note: Assuming apiClientService.createTransaction now takes an array of transactions based on recent API changes
            const summary = await apiClientService.createTransaction(validTransactions as any);
            console.log("summary", summary);
            setOpen(false);
        } catch (error) {
            console.error("Failed to save transactions", error);
        }
    }

    return (
        <Dialog open={open} fullScreen={true} onClose={() => { setOpen(false) }}>
            <DialogTitle>{importList.length > 0 ? "Imported Transaction Details" : <>Add Transaction - <Chip label={type.toUpperCase()} color={type === "income" ? "success" : "error"} size="small"></Chip></>}</DialogTitle>
            <DialogContent>
                {/* Hidden input for file upload */}
                {/* <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    ref={fileInputRef}
                    style={{ display: "none" }}
                    onChange={handleFileUpload}
                /> */}
                <TableContainer component={Paper} sx={{
                    height: "100%",
                    borderRadius: 0.5,
                    boxShadow: 0,
                    border: (theme) => `1px solid ${theme.palette.divider}`,
                }}>
                    <Divider></Divider>
                    <Table sx={{ minWidth: 650 }} size="small" aria-label="add multi-transaction table">
                        <TableHead>
                            <TableRow sx={{ background: "#f7f6f3" }}>
                                <TableCell>Date</TableCell>
                                <TableCell>Description</TableCell>
                                <TableCell align="right">Category</TableCell>
                                <TableCell align="right">Amount</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {transactions.map((tx, index) => (
                                <TableRow
                                    key={index}
                                // sx={{ backgroundColor: tx.type === 'income' ? '#e8f5e9' : '#ffebee' }}
                                >
                                    <TableCell>
                                        {importList.length > 0 ? `${tx?.timestamp && new Date(tx?.timestamp).toLocaleDateString()}` : <TextField
                                            hiddenLabel
                                            size="small"
                                            type="date"
                                            value={tx.timestamp || ""}
                                            onChange={(e) => handleChange(index, "timestamp", e.target.value)}
                                        />}
                                    </TableCell>
                                    <TableCell>
                                        {importList.length > 0 ? <><Chip label={`${tx.type}`} color={tx.type === "income" ? "success" : "error"} size="small" /> ${tx.description} </> : <TextField
                                            hiddenLabel
                                            size="small"
                                            placeholder="Description"
                                            value={tx.description || ""}
                                            onChange={(e) => handleChange(index, "description", e.target.value)}
                                        />}
                                    </TableCell>
                                    <TableCell align="right">
                                        <TextField
                                            hiddenLabel
                                            select
                                            size="small"
                                            slotProps={{
                                                select: { native: true },
                                            }}
                                            value={tx.category_id || (categories.find(c => c.type === tx.type)?.id || 1)}
                                            onChange={(e) => handleChange(index, "category_id", parseInt(e.target.value))}
                                        >
                                            {categories.filter(c => c.type === tx.type).map((category) => (
                                                <option key={category.id} value={category.id}>
                                                    {category.name}
                                                </option>
                                            ))}
                                            {categories.filter(c => c.type === tx.type).length === 0 && <option value={1}>Loading/None...</option>}
                                        </TextField>
                                    </TableCell>
                                    <TableCell align="right">
                                        {importList.length > 0 ? tx.amount : <TextField
                                            hiddenLabel
                                            size="small"
                                            type="number"
                                            placeholder="0.00"
                                            value={tx.amount === undefined ? "" : tx.amount}
                                            onChange={(e) => handleChange(index, "amount", parseFloat(e.target.value))}
                                        />}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </DialogContent>
            <DialogActions sx={{ justifyContent: 'space-between', px: 3 }}>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={handleAddRow} variant="outlined" size="small" sx={{ mr: 'auto' }}>
                        + Add Row
                    </Button>
                    {/* <Button onClick={handleImportClick} variant="outlined" size="small" sx={{ mr: 'auto' }}>
                        + Import
                    </Button> */}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={() => { setOpen(false) }} variant="outlined" size="small">Cancel</Button>
                    <Button onClick={handleSave} variant="contained" size="small">
                        Save
                    </Button>
                </Box>
            </DialogActions>
        </Dialog>
    );
}

export default AddTransactionDialog;