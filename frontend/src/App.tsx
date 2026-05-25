import React, { useState, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Box, CircularProgress } from "@mui/material";
import Layout from "./components/Layout";
import OnboardingWizard, { ONBOARDING_KEY } from "./components/OnboardingWizard";
import DashboardPage from "./pages/Dashboard";
import AssetsPage from "./pages/Assets";
import TransactionsPage from "./pages/Transactions";
import GoalsPage from "./pages/Goals";
import ImportPage from "./pages/Import";
import ReportsPage from "./pages/Reports";
import KiteConnectPage from "./pages/KiteConnect";
import YearInReviewPage from "./pages/YearInReview";
import LoginPage from "./pages/Login";
import { useAuth } from "./context/AuthContext";

// ── Protected route wrapper ───────────────────────────────────────────────────
function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading, isNewUser, clearNewUser } = useAuth();
  const location = useLocation();

  // Show wizard when:
  //   (a) just registered (isNewUser flag), OR
  //   (b) logged-in user has never completed onboarding (no localStorage key)
  const needsOnboarding =
    !!user &&
    (isNewUser || !localStorage.getItem(ONBOARDING_KEY(user.id)));

  const [wizardOpen, setWizardOpen] = useState(false);

  // Open wizard as soon as we know the user needs it
  useEffect(() => {
    if (needsOnboarding) setWizardOpen(true);
  }, [needsOnboarding]);

  const handleWizardClose = () => {
    setWizardOpen(false);
    clearNewUser();
    // ONBOARDING_KEY is written inside the wizard itself on "Go to Dashboard"
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return (
    <>
      {children}
      <OnboardingWizard open={wizardOpen} onClose={handleWizardClose} />
    </>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────
const App: React.FC = () => {
  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={<LoginPage />} />

      {/* Protected — all wrapped in the shell Layout */}
      <Route
        path="/*"
        element={
          <RequireAuth>
            <Layout>
              <Routes>
                <Route path="/"               element={<DashboardPage />} />
                <Route path="/assets"         element={<AssetsPage />} />
                <Route path="/transactions"   element={<TransactionsPage />} />
                <Route path="/goals"          element={<GoalsPage />} />
                <Route path="/import"         element={<ImportPage />} />
                <Route path="/reports"        element={<ReportsPage />} />
                <Route path="/kite"           element={<KiteConnectPage />} />
                <Route path="/year-in-review" element={<YearInReviewPage />} />
              </Routes>
            </Layout>
          </RequireAuth>
        }
      />
    </Routes>
  );
};

export default App;
