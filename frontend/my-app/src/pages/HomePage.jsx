"use client"

import * as React from "react"
import { extendTheme } from "@mui/material/styles"
import GroupsIcon from "@mui/icons-material/Groups"
import NotificationsIcon from "@mui/icons-material/Notifications"
import SettingsIcon from "@mui/icons-material/Settings"
import AssignmentIcon from "@mui/icons-material/Assignment"
import ChatIcon from "@mui/icons-material/Chat"
import AnalyticsIcon from "@mui/icons-material/Analytics"
import RoomPreferencesIcon from "@mui/icons-material/RoomPreferences"
import LogoutIcon from "@mui/icons-material/Logout"
import { Box, Button } from "@mui/material"
import { Outlet, useLocation, useNavigate } from "react-router-dom"
import { AppProvider } from "@toolpad/core/AppProvider"
import { DashboardLayout } from "@toolpad/core/DashboardLayout"
import Stack from "@mui/material/Stack"
import Typography from "@mui/material/Typography"
import hive from "../icons/hive.svg"
import ProfileButton from "../components/ProfileButton"
import { useUser } from "../UserContext"
import { logout } from "../utils/authUtils"

/**
 * Context for managing the active group
 */
const ActiveGroupContext = React.createContext({
  activeGroup: null,
  setActiveGroup: () => {},
})

/**
 * Custom hook to access the active group context
 * @returns {Object} Active group context
 */
export const useActiveGroup = () => React.useContext(ActiveGroupContext)

/**
 * Extended theme configuration for the application
 */
const demoTheme = extendTheme({
  colorSchemeSelector: "class",
  breakpoints: {
    values: {
      xs: 0,
      sm: 600,
      md: 600,
      lg: 1200,
      xl: 1536,
    },
  },
  components: {
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: "#FEE7AA", // Header background
        },
      },
    },
  },
})

/**
 * Custom router adapter for AppProvider to work with react-router-dom
 * @returns {Object} Router object compatible with AppProvider
 */
function useRouterAdapter() {
  const navigate = useNavigate()
  const location = useLocation()

  const router = React.useMemo(() => {
    return {
      pathname: location.pathname,
      searchParams: new URLSearchParams(location.search),
      navigate: (path) => navigate(path),
    }
  }, [location, navigate])

  return router
}

/**
 * Main HomePage component that renders the application layout
 * @returns {JSX.Element} HomePage component
 */
export default function HomePage() {
  const { viewingGroup, currentGroupID, updateUserContext } = useUser()
  const navigate = useNavigate()
  const location = useLocation()
  const router = useRouterAdapter()
  const [activeGroup, setActiveGroup] = React.useState(null)

  // Get user data from localStorage
  const userName = localStorage.getItem("userName")
  const nameFirst = localStorage.getItem("nameFirst")
  const nameLast = localStorage.getItem("nameLast")
  const email = localStorage.getItem("email")

  // Extract group ID from the URL if present
  React.useEffect(() => {
    const match = location.pathname.match(/\/groups\/([^/]+)/)

    if (match && match[1]) {
      // Only update if the group ID has actually changed
      if (currentGroupID !== match[1]) {
        updateUserContext({ currentGroupID: match[1] })
      }
      setActiveGroup(match[1])
    }
  }, [location.pathname, updateUserContext, currentGroupID])

  /**
   * Handles navigation back to home page
   */
  const returnHome = () => {
    updateUserContext({ viewingGroup: false })
    setActiveGroup(null)
    navigate("/groups")
  }

  /**
   * Handles user logout
   */
  const handleLogout = React.useCallback(async () => {
    await logout() 
    localStorage.setItem("viewingGroup", false)
    navigate("/login")
  }, [navigate])

  // Effect that triggers logout on /logout path
  React.useEffect(() => {
    if (location.pathname === "/logout") {
      handleLogout()
    }
  }, [location.pathname, handleLogout])

  /**
   * Generates navigation items based on active group
   * @returns {Array} Navigation items configuration
   */
  const getNavigationItems = () => {
    const baseNavigation = [
      { segment: "groups", title: "Groups", icon: <GroupsIcon /> },
      { segment: "settings", title: "Settings", icon: <SettingsIcon /> },
    ]

    if (viewingGroup === true || viewingGroup === "true") {
      return [
        ...baseNavigation,
        { kind: "divider" },
        { kind: "header", title: `Group: ${localStorage.getItem("groupName")}` },
        { 
          segment: `groups/${activeGroup}/notifications`,
          title: "Notifications",
          icon: <NotificationsIcon /> },
        {
          segment: `groups/${activeGroup}/tasks`,
          title: "Dashboard",
          icon: <AssignmentIcon />,
        },
        {
          segment: `groups/${activeGroup}/chat`,
          title: "Chat",
          icon: <ChatIcon />,
        },
        {
          segment: `groups/${activeGroup}/analytics`,
          title: "Analytics",
          icon: <AnalyticsIcon />,
        },
        {
          segment: `groups/${activeGroup}/team-settings`,
          title: "Team Settings",
          icon: <RoomPreferencesIcon />,
        },
        { kind: "divider" },
        { 
          segment: "logout", 
          title: "Log Out", 
          icon: <LogoutIcon />,
          onClick: handleLogout
        },
      ]
    }
    
    return [
      ...baseNavigation,
      { kind: "divider" },
      { segment: "login", title: "Logout", icon: <LogoutIcon /> },
    ]
  }

  /**
   * Renders the application title component
   * @returns {JSX.Element} App title component
   */
  function appTitle() {
    return (
      <Stack direction="row" alignItems="center" spacing={1} sx={{ width: "100%" }}>
        <Box sx={{ display: "flex", alignItems: "center", flex: 1 }}>
          <button
            onClick={returnHome}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              margin: 0,
              cursor: "pointer",
              width: "32px",
              height: "32px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}
            aria-label="Go to home"
          >
            <img
              src={hive || "/placeholder.svg"}
              style={{ width: "32px", height: "32px" }}
              alt="HoneyPackAI Logo"
            />
          </button>
          <Typography variant="h6" sx={{ ml: 1 }}>
            HoneyPackAI
          </Typography>
        </Box>
        <ProfileButton user={{ firstName: nameFirst, lastName: nameLast, email, username: userName }} />
      </Stack>
    )
  }

  /**
   * Renders the application footer component
   * @returns {JSX.Element} App footer component
   */
  function appFooter() {
    return (
      <Box sx={{ p: 2, borderTop: "1px solid rgba(0, 0, 0, 0.12)" }}>
        <Button
          fullWidth
          startIcon={<LogoutIcon />}
          onClick={handleLogout}
          sx={{
            justifyContent: "flex-start",
            color: "text.secondary",
            "&:hover": { backgroundColor: "rgba(0, 0, 0, 0.04)" },
          }}
        >
          Logout
        </Button>
      </Box>
    )
  }

  return (
    <ActiveGroupContext.Provider value={{ activeGroup, setActiveGroup }}>
      <AppProvider theme={demoTheme} router={router}>
        <DashboardLayout
          slots={{
            appTitle,
            appFooter,
          }}
          onHomeClick={returnHome}
          navigation={getNavigationItems()}
        >
          <Box>
            <Outlet />
          </Box>
        </DashboardLayout>
      </AppProvider>
    </ActiveGroupContext.Provider>
  )
}