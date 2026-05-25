import React, { useEffect, useMemo, useState } from "react";
import { Box, Container, Typography, Stack, Tabs, Tab, Chip } from "@mui/material";
import TransactionList from "../components/TransactionList";
import Grid from "@mui/material/Grid2";

import StatCard from "../components/StatCard";

import apiClientService from "../services/apiClient";

enum transactionType {
    expense,
    income
}

const Transactions = () => {
    const [value, setValue] = React.useState(0);
    const [period, setPeriod] = useState("thisMonth");
    const [transactions, setTransactions] = useState({
        cash_balance: 0,
        expense_total: 0,
        income_total: 0,
        expense_average: 0,
        income_average: 0,
        expenses_by_category: [],
        income_by_category: []
    });

    useEffect(() => {
        const bootstrap = async () => {
            try {
                const summary = await apiClientService.getTransactionsSummary(period);
                setTransactions(summary);
            } catch (e) {
                console.error(e);
            }
        };

        bootstrap();
    }, [period]);

    const handleChange = (event: React.SyntheticEvent, newValue: number) => {
        setValue(newValue);
    };

    const a11yProps = (index) => {
        return {
            id: `simple-tab-${index}`,
            'aria-controls': `simple-tabpanel-${index}`,
        }
    }

    return (
        <Container maxWidth="lg" sx={{ py: 4 }}>
            <Stack spacing={2}>
                <Typography variant="h4" sx={{ fontWeight: 700, mb: 0.5 }}>
                    {`Transactions`}
                </Typography>

                <Box>
                    <Stack direction="row" spacing={2} sx={{ overflowX: 'auto', pb: 1 }}>
                        <Chip
                            label="This Week"
                            onClick={() => setPeriod("thisWeek")}
                            variant={period === "thisWeek" ? "filled" : "outlined"}
                            color={period === "thisWeek" ? "primary" : "default"}
                        />
                        <Chip
                            label="This Month"
                            onClick={() => setPeriod("thisMonth")}
                            variant={period === "thisMonth" ? "filled" : "outlined"}
                            color={period === "thisMonth" ? "primary" : "default"}
                        />
                        <Chip
                            label="Last Month"
                            onClick={() => setPeriod("lastMonth")}
                            variant={period === "lastMonth" ? "filled" : "outlined"}
                            color={period === "lastMonth" ? "primary" : "default"}
                        />
                        <Chip
                            label="Last 3 Months"
                            onClick={() => setPeriod("last3Months")}
                            variant={period === "last3Months" ? "filled" : "outlined"}
                            color={period === "last3Months" ? "primary" : "default"}
                        />
                    </Stack>
                </Box>


                <Box>
                    <Tabs value={value} onChange={handleChange} aria-label="basic tabs example">
                        <Tab label="Expenses" {...a11yProps(0)} />
                        <Tab label="Income" {...a11yProps(1)} />
                        {/* <Tab label="Item Three" {...a11yProps(2)} /> */}
                    </Tabs>

                    <Stack sx={{ p: 2 }} spacing={2}>

                        <Grid container spacing={1}>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <StatCard
                                    label={`Total ${transactionType[value]}`}
                                    value={(transactions as any)[`${transactionType[value]}_total`]}
                                    helper={period && (transactions as any)[`percentage_change_${transactionType[value]}`] !== undefined
                                        ? `${(transactions as any)[`percentage_change_${transactionType[value]}`] > 0 ? '+' : ''}${(transactions as any)[`percentage_change_${transactionType[value]}`]}% this period`
                                        : undefined}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <StatCard
                                    label={`Average ${transactionType[value]}`}
                                    value={(transactions as any)[`${transactionType[value]}_average`]}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <StatCard
                                    label={`Top ${transactionType[value]}`}
                                    value={(transactions as any)[`${transactionType[value] === "expense" ? "expenses" : "income"}_by_category`]?.[0]?.value || 0}
                                    helper={(transactions as any)[`${transactionType[value] === "expense" ? "expenses" : "income"}_by_category`]?.[0]?.name || "None"}
                                />
                            </Grid>
                        </Grid>

                        <TransactionList
                            type={transactionType[value]}
                            period={period}
                        // list={transactionType[value] === "expense" ? transactions.expenses_by_category : transactions.income_by_category}
                        />

                    </Stack>

                </Box>

            </Stack>
        </Container>
    )
}

export default Transactions;