import React, { useEffect, useState, useRef } from "react";
import * as XLSX from "xlsx";

import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Paper from '@mui/material/Paper';
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import Box from "@mui/material/Box";
import TablePagination from "@mui/material/TablePagination";
import TableFooter from "@mui/material/TableFooter";
import TextField from "@mui/material/TextField";
import apiClientService from "../services/apiClient";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import DeleteIcon from '@mui/icons-material/Delete';

import AddTransactionDialog from "./AddTransactionDialog";
import AddCategoryDialog from "./AddCategoryDialog";
import { categorizeTransaction } from "../utils/categoryAgent";

// import CardTitle from "@mui/ma"
enum TransactionType {
    income,
    expense
}

// interface Transaction {
//     amount: number;
//     category_id: number;
//     description: string;
//     id: number;
//     timestamp: string;
//     type: TransactionType
// }

interface Transaction {
    timestamp: string,
    type: string, // income or expense
    amount: number,
    description: string,
    category_id: number,
    id?: number
}

interface Category {
    id: number;
    name: string;
    type: string;
}


const TransactionList = ({ type, period }: { type: string, period: string }) => {
    const [add, setAdd] = useState(false);
    const [addCategory, setAddCategory] = useState(false);
    const [list, setList] = useState<Transaction[]>();
    const [categories, setCategories] = useState<Category[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [transactions, setTransactions] = useState<Partial<Transaction>[]>([]);

    // Pagination state
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);


    const fetchCategories = async () => {
        try {
            const cats = await apiClientService.getCategories();
            setCategories(cats);
        } catch (e) {
            console.error(e);
        }
    };

    const handleImportClick = () => {
        fileInputRef.current?.click();
    };

    useEffect(() => {
        const bootstrap = async () => {
            try {
                const [summary] = await Promise.all([
                    apiClientService.listTransactions(type, period),
                ]);
                setList(summary);
                await fetchCategories();
            } catch (e) {
                console.error(e);
            }
        };

        bootstrap();
    }, [type, period]);

    const handleDelete = async (id: number) => {
        try {
            await apiClientService.deleteTransaction(id);
            // manually remove from list for instant feedback
            setList(prev => prev?.filter(t => t.id !== id));
        } catch (e) {
            console.error(e);
        }
    };

    const getCategoryName = (id: number) => {
        const cat = categories.find(c => c.id === id);
        return cat ? cat.name : String(id);
    };

    const getCategoryColor = (id: number): "default" | "primary" | "secondary" | "error" | "info" => {
        const colors: Array<"primary" | "secondary" | "error" | "info"> = [
            "primary", "secondary", "error", "info"
        ];
        if (!id) return "default";
        return colors[id % colors.length];
    };

    const handleChangePage = (event: unknown, newPage: number) => {
        setPage(newPage);
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            const bstr = evt.target?.result;
            const wb = XLSX.read(bstr, { type: "binary" });
            const wsname = wb.SheetNames[0];
            const ws = wb.Sheets[wsname];
            const data = XLSX.utils.sheet_to_json(ws);

            const importedTransactions: Partial<Transaction>[] = data.map((row: any) => {
                const description = row.Narration || row.Description || row.description || "";

                let amount = parseFloat(row["Withdrawal Amt."] || row["Deposit Amt."] || row.Amount || row.amount || 0);

                let type = "expense";
                if (row["Withdrawal Amt."] !== undefined && row["Withdrawal Amt."] !== "") {
                    type = "expense";
                } else if (row["Deposit Amt."] !== undefined && row["Deposit Amt."] !== "") {
                    type = "income";
                }

                // Use the agent to analyze the description and map it intelligently
                let matchedCategory = categorizeTransaction(description, categories.filter(c => c.type === type));

                // Fallback: Check if the explicitly provided category matches anything literally
                if (!matchedCategory) {
                    matchedCategory = categories.find(
                        (c) => c.name.toLowerCase() === String(row.Category || row.category || "").toLowerCase()
                    );
                }

                // Excel dates might be numbers or strings. We attempt to parse them.
                let parsedDate = row.Date || row.date;
                // if (typeof parsedDate === 'number') {
                //     // Excel date numerical to JS Date
                //     parsedDate = new Date((parsedDate - (25567 + 1)) * 86400 * 1000).toISOString().split("T")[0];
                // } else if (parsedDate) {
                //     parsedDate = new Date(parsedDate).toISOString().split("T")[0];
                // }

                // Handle DD/MM/YY format (e.g. "01/03/26")
                if (typeof parsedDate === 'string' && parsedDate.includes('/')) {
                    const parts = parsedDate.split('/');
                    if (parts.length === 3) {
                        const day = parts[0].padStart(2, '0');
                        const month = parts[1].padStart(2, '0');
                        let year = parts[2];
                        if (year.length === 2) year = `20${year}`;
                        parsedDate = `${year}-${month}-${day}`;
                    }
                }



                return {
                    timestamp: parsedDate || new Date().toISOString().split("T")[0],
                    type: type,
                    amount: amount,
                    description: description,
                    category_id: matchedCategory ? matchedCategory.id : (categories[0]?.id || 1),
                };
            });

            // Filter out existing empty rows from state and append imported ones
            const existingValid = transactions.filter(t => t.description || t.amount);
            setTransactions([...existingValid, ...importedTransactions]);
            setAdd(true);
        };
        reader.readAsBinaryString(file);
        // Reset so the same file could be selected again if needed
        e.target.value = '';
    };

    const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
        setRowsPerPage(parseInt(event.target.value, 10));
        setPage(0);
    };

    // Calculate the rows to display for the current page
    const emptyRows = page > 0 ? Math.max(0, (1 + page) * rowsPerPage - (list?.length || 0)) : 0;
    const visibleRows = list?.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage) || [];

    return (
        <>
            <Stack direction={"row-reverse"} spacing={1} >
                {/* Hidden input for file upload */}
                <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    ref={fileInputRef}
                    style={{ display: "none" }}
                    onChange={handleFileUpload}
                />
                <Button variant="outlined" onClick={() => { setAdd(!add) }}>Add Transaction</Button>
                <Button variant="outlined" onClick={() => setAddCategory(true)}>Add Category</Button>
                <Button onClick={handleImportClick} variant="outlined" size="small" sx={{ mr: 'auto' }}>
                    + Import
                </Button>
                {/* <Button variant="outlined" color="secondary" disabled>Import</Button> */}
            </Stack>
            <TableContainer component={Paper} sx={{
                borderRadius: 0.5,
                boxShadow: 0,
                border: (theme) => `1px solid ${theme.palette.divider}`,
            }}>
                <Table sx={{ minWidth: 650 }} size="small" aria-label="a dense table">
                    <TableHead>
                        <TableRow sx={{ background: "#f7f6f3" }}>
                            <TableCell>Date</TableCell>
                            <TableCell>Description</TableCell>
                            <TableCell align="right">Category</TableCell>
                            <TableCell align="right">Amount</TableCell>
                            <TableCell align="right">Actions</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {visibleRows.map((row, index) => (
                            <TableRow
                                key={index}
                                sx={{ '&:last-child td, &:last-child th': { border: 0 } }}
                            >
                                <TableCell > {`${new Date(row?.timestamp).toLocaleDateString()}`} </TableCell>
                                <TableCell > {row?.description} </TableCell>
                                <TableCell align="right" >
                                    <Chip
                                        label={getCategoryName(row?.category_id)}
                                        size="small"
                                        variant="outlined"
                                        color={getCategoryColor(row?.category_id)}
                                    />
                                </TableCell>
                                <TableCell align="right">{row?.amount}</TableCell>
                                <TableCell align="right">
                                    <IconButton size="small" aria-label="delete" onClick={() => row?.id && handleDelete(row?.id)}>
                                        <DeleteIcon fontSize="small" />
                                    </IconButton>
                                </TableCell>
                            </TableRow>
                        ))}
                        {emptyRows > 0 && (
                            <TableRow style={{ height: 53 * emptyRows }}>
                                <TableCell colSpan={4} />
                            </TableRow>
                        )}
                    </TableBody>

                </Table>
                <Divider />
                <TablePagination
                    rowsPerPageOptions={[5, 10, 25]}
                    component="div"
                    count={list?.length || 0}
                    rowsPerPage={rowsPerPage}
                    page={page}
                    onPageChange={handleChangePage}
                    onRowsPerPageChange={handleChangeRowsPerPage}
                />
            </TableContainer>
            <AddTransactionDialog open={add} setOpen={setAdd} type={type} importList={transactions} />
            <AddCategoryDialog
                open={addCategory}
                setOpen={setAddCategory}
                defaultType={type}
                onSuccess={fetchCategories}
            />
        </>
    )
}

export default TransactionList;