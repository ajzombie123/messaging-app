"use client"

import { useEffect, useState } from "react"
import { Navigate, useLocation } from "react-router-dom"
import { isAuthenticated } from "../utils/authUtils"
import { CircularProgress, Box } from "@mui/material"

/**
 * AuthGuard component to protect routes that require authentication
 * @param {object} props - Component props
 * @param {React.ReactNode} props.children - Child components to render if authenticated
 * @returns {React.ReactElement} The protected route or redirect
 */
const AuthGuard = ({ children }) => {
  const [checking, setChecking] = useState(true)
  const [authenticated, setAuthenticated] = useState(false)
  const location = useLocation()

  useEffect(() => {
    // Check authentication status
    const checkAuth = async () => {
      const auth = isAuthenticated()
      setAuthenticated(auth)
      setChecking(false)
    }

    checkAuth()
  }, [])

  if (checking) {
    // Show loading spinner while checking authentication
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}>
        <CircularProgress />
      </Box>
    )
  }

  if (!authenticated) {
    // Redirect to login if not authenticated
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  // Render children if authenticated
  return children
}

export default AuthGuard

