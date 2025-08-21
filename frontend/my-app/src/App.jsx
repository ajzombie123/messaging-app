"use client"
import { ThemeProvider, createTheme } from "@mui/material/styles"
import CssBaseline from "@mui/material/CssBaseline"
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom"
import LoginPage from "./pages/LoginPage"
import SignupPage from "./pages/SignupPage"
import VerificationPage from "./pages/VerificationPage"
import ResetPasswordPage from "./pages/ResetPasswordPage"
import HomePage from "./pages/HomePage"
import GroupPage from "./pages/subpages/GroupPage"
import NotificationsPage from "./pages/subpages/NotificationsPage"
import SettingsPage from "./pages/subpages/SettingsPage"
import DashBoard from "./pages/subpages/DashBoardPage"
import ChatPage from "./pages/subpages/ChatPage"
import AnalyticsPage from "./pages/subpages/AnalyticsPage"
import TeamSettingsPage from "./pages/subpages/TeamSettingsPage"
import { UserProvider } from "./UserContext"

const theme = createTheme({
  palette: {
    primary: {
      main: "#F8C537",
      contrastText: "#333",
    },
    secondary: {
      main: "#4A6FFF",
    },
    background: {
      default: "#fff",
      paper: "#fff",
    },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 50,
          textTransform: "none",
          fontWeight: 500,
        },
      },
    },
  },
})

function App() {
  return (
    <UserProvider>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Router>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/verify" element={<VerificationPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/" element={<HomePage />}>
              <Route path="groups" element={<GroupPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="groups/:id/notifications" element={<NotificationsPage />} />
              <Route path="groups/:id/tasks" element={<DashBoard />} />
              <Route path="groups/:id/chat" element={<ChatPage />} />
              <Route path="groups/:id/analytics" element={<AnalyticsPage />} />
              <Route path="groups/:id/team-settings" element={<TeamSettingsPage />} />
              <Route path="logout" element={<LoginPage />} />
              <Route path="home" element={<Navigate to="/groups" replace />} />
            </Route>
            <Route index element={<Navigate to="/login" replace />} />
          </Routes>
        </Router>
      </ThemeProvider>
    </UserProvider>
  )
}

export default App