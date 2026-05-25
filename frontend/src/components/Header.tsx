import React from "react";
import {AppBar, Toolbar, IconButton, Typography } from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";


const Header = () => {
    return (
        <AppBar
        position="static"
        elevation={0}
        sx={{
          bgcolor: "primary.main",
          borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
          backdropFilter: "blur(18px)",
        }}
      >
        <Toolbar>
          <IconButton edge="start" color="inherit" sx={{ mr: 2 }}>
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 600 }}>
            FinVaulty
          </Typography>
          <Typography variant="body2" sx={{ color: "text.primary" }}>
            Local-first • Private
          </Typography>
        </Toolbar>
      </AppBar>
    )
}

export default Header;