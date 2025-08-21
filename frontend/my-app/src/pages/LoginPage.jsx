"use client"

import { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Link,
  Container,
  Stack,
  CircularProgress,
  Alert,
} from "@mui/material"
import "./LoginPage.css"
import { useUser } from "../UserContext"
import { setAuthTokens } from "../utils/authUtils"

/**
 * Login page component for user authentication
 * @returns {JSX.Element} Login page UI
 */
function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const navigate = useNavigate()
  const location = useLocation()
  const { updateUserContext } = useUser()
  const message = location.state?.message || ""

  /**
   * Handles form submission for user login
   * @param {React.FormEvent} e - Form submission event
   */
  const handleSubmit = async (e) => {
    e.preventDefault()
    setError("")
    setIsLoading(true)

    try {
      const response = await fetch("http://127.0.0.1:9900/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userName: email, 
          password: password,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || "Login failed")
      }

      const data = await response.json()
      setAuthTokens(data.access_token, data.refresh_token, data.user)

      updateUserContext({
        userName: data.user.userName,
        nameFirst: data.user.nameFirst,
        nameLast: data.user.nameLast,
        email: data.user.email,
        userId: data.user._id,
        viewingGroup: false
      })
      navigate("/groups", { replace: true });
    } catch (error) {
      setError(error.message || "Failed to login. Please check your credentials.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Container className="auth-container">
      <Paper className="auth-card">
        <Box className="header">
          <svg xmlns="http://www.w3.org/2000/svg" height="40px" viewBox="0 -960 960 960" width="40px" fill="#FFC001">
            <path d="m642.56-495.79-66.05-119.57 66.05-119.56h133.9l65.8 119.56-65.8 119.57h-133.9ZM413.05-360.03 347-480l66.05-119.97h133.9L613-480l-66.05 119.97h-133.9Zm0-270.84L347-750.44 413.05-870h133.9L613-750.44l-66.05 119.57h-133.9ZM183.54-495.79l-65.8-119.57 65.8-119.56h133.9l65.69 119.56-65.69 119.57h-133.9Zm0 270.71-65.8-119.56 65.8-119.57h133.9l65.69 119.57-65.69 119.56h-133.9ZM414.03-90 347-209.56l66.05-119.57h133.9L613-209.56 546.95-90H414.03Zm228.53-135.08-66.05-119.56 66.05-119.57h133.9l65.8 119.57-65.8 119.56h-133.9Z" />
          </svg>
          <Box>
            <Typography variant="h6" component="h1" className="title">
              HoneyPackAI
            </Typography>
          </Box>
        </Box>

        <Paper className="form-container">
          <Typography variant="h6" component="h2" align="center" className="form-title">
            Sign In
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {message && (
            <Alert severity="info" sx={{ mb: 2 }}>
              {message}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="Email"
              type="email"
              variant="outlined"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="form-field"
              disabled={isLoading}
            />

            <TextField
              fullWidth
              label="Password"
              type="password"
              variant="outlined"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="form-field"
              disabled={isLoading}
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              color="primary"
              size="large"
              className="submit-button"
              disabled={isLoading}
            >
              {isLoading ? <CircularProgress size={24} /> : "Login"}
            </Button>
          </Box>

          <Stack 
            direction="row" 
            justifyContent="space-between" 
            className="links-container"
          >
            <Link
              component="button"
              variant="body2"
              onClick={() => navigate("/signup")}
              color="secondary"
              underline="hover"
              className="link"
              disabled={isLoading}
            >
              Sign up
            </Link>
            
            <Link
              component="button"
              variant="body2"
              onClick={() => navigate("/reset-password")}
              color="secondary"
              underline="hover"
              className="link"
              disabled={isLoading}
            >
              Forgot my password
            </Link>
          </Stack>
        </Paper>
      </Paper>
    </Container>
  )
}

export default LoginPage