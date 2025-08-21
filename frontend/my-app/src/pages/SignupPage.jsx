"use client"

import { useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Link,
  Container,
  CircularProgress,
  Alert,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
} from "@mui/material"
import CheckIcon from "@mui/icons-material/Check"
import CloseIcon from "@mui/icons-material/Close"
import "./SignupPage.css"

/**
 * Signup page component for user registration
 * @returns {JSX.Element} Signup page UI
 */
function SignupPage() {
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [passwordError, setPasswordError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const navigate = useNavigate()

  const hasMinLength = password.length >= 8
  const hasLetter = /[a-zA-Z]/.test(password)
  const hasNumber = /[0-9]/.test(password)
  const isPasswordValid = hasMinLength && hasLetter && hasNumber

  /**
   * Validates that passwords match and meet security requirements
   */
  const validatePasswords = () => {
    if (password !== confirmPassword) {
      setPasswordError("Passwords don't match")
      return false
    }
    if (!isPasswordValid) {
      setPasswordError("Password doesn't meet requirements")
      return false
    }
    setPasswordError("")
    return true
  }

  /**
   * Handles the registration form submission
   */
  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validatePasswords()) return

    setError("")
    setIsLoading(true)

    try {
      const response = await fetch("http://127.0.0.1:9900/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          nameFirst: firstName,
          nameLast: lastName,
          password,
          userName: username,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || "Registration failed")
      }

      const data = await response.json()
      navigate("/verify", {
        state: {
          email,
          userName: username,
        },
      })
    } catch (error) {
      setError(error.message || "Registration failed. Please try again.")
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
          <Box className="form-header">
            <Typography variant="h6" component="h2">
              Sign Up
            </Typography>
            <Link
              component="button"
              variant="body2"
              onClick={() => navigate("/login")}
              color="secondary"
              underline="hover"
              className="link"
              disabled={isLoading}
            >
              Back to Login
            </Link>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="First Name"
              variant="outlined"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              className="form-field"
              disabled={isLoading}
            />

            <TextField
              fullWidth
              label="Last Name"
              variant="outlined"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
              className="form-field"
              disabled={isLoading}
            />

            <TextField
              fullWidth
              label="Username"
              variant="outlined"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="form-field"
              disabled={isLoading}
            />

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
              onChange={(e) => {
                setPassword(e.target.value)
                if (confirmPassword) validatePasswords()
              }}
              required
              className="form-field"
              disabled={isLoading}
            />

            <List dense sx={{ mt: -1, mb: 1 }}>
              <ListItem sx={{ py: 0 }}>
                <ListItemIcon sx={{ minWidth: 30 }}>
                  {hasMinLength ? (
                    <CheckIcon color="success" fontSize="small" />
                  ) : (
                    <CloseIcon color="error" fontSize="small" />
                  )}
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Typography variant="caption" sx={{ color: hasMinLength ? "success.main" : "error.main" }}>
                      At least 8 characters
                    </Typography>
                  }
                />
              </ListItem>

              <ListItem sx={{ py: 0 }}>
                <ListItemIcon sx={{ minWidth: 30 }}>
                  {hasLetter ? (
                    <CheckIcon color="success" fontSize="small" />
                  ) : (
                    <CloseIcon color="error" fontSize="small" />
                  )}
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Typography variant="caption" sx={{ color: hasLetter ? "success.main" : "error.main" }}>
                      Contains at least one letter
                    </Typography>
                  }
                />
              </ListItem>

              <ListItem sx={{ py: 0 }}>
                <ListItemIcon sx={{ minWidth: 30 }}>
                  {hasNumber ? (
                    <CheckIcon color="success" fontSize="small" />
                  ) : (
                    <CloseIcon color="error" fontSize="small" />
                  )}
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Typography variant="caption" sx={{ color: hasNumber ? "success.main" : "error.main" }}>
                      Contains at least one number
                    </Typography>
                  }
                />
              </ListItem>
            </List>

            <TextField
              fullWidth
              label="Re-type Password"
              type="password"
              variant="outlined"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value)
                if (password) validatePasswords()
              }}
              error={!!passwordError}
              helperText={passwordError}
              required
              className="form-field last"
              disabled={isLoading}
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              color="primary"
              size="large"
              disabled={isLoading || !isPasswordValid}
            >
              {isLoading ? <CircularProgress size={24} /> : "Sign Up"}
            </Button>
          </Box>
        </Paper>
      </Paper>
    </Container>
  )
}

export default SignupPage
