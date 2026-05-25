import React, { useMemo, useState } from "react";
import { Card, CardContent, Stack, Typography, Box, Button } from "@mui/material";

function StatCard({ label, value, helper }: { label: string, value: any, helper?: string }) {

  const formatedValue = useMemo(
    () => (value ? `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "—"),
    [value]
  );

  return (
    <Card
      sx={{
        height: "100%",
        borderRadius: 1,
        boxShadow: 0,
        border: (theme) => `1px solid ${theme.palette.divider}`,
        bgcolor: !value ||  value === 0 ? "background.paper" :  value > 0 ? "success.main" : "error.main",
      }}
    >
      <CardContent>
        <Stack  justifyContent="space-between" alignItems="flex-start" spacing={1}>
            <Typography variant="caption" sx={{ textTransform: "uppercase", letterSpacing: 1 }}>
              {label}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 600, }}>
              {formatedValue}
            </Typography>
            {helper && (
              <Typography variant="caption" sx={{ color: "primary.main", mt: 0.5 }}>
                {helper}
              </Typography>
            )}
     
        </Stack>
      </CardContent>
    </Card>
  );
}

export default StatCard;

