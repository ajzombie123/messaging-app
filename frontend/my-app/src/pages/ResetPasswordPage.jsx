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
  Fade,
  Stepper,
  Step,
  StepLabel,
} from "@mui/material"
import CheckIcon from "@mui/icons-material/Check"
import CloseIcon from "@mui/icons-material/Close"
import ArrowBackIcon from "@mui/icons-material/ArrowBack"
import "./ResetPasswordPage.css"

/**
 * Reset Password Page component for password recovery
 * @returns {JSX.Element} Reset Password page UI
 */
function ResetPasswordPage() {
  const [email, setEmail] = useState("")
  const [resetCode, setResetCode] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [passwordError, setPasswordError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [activeStep, setActiveStep] = useState(0)
  const navigate = useNavigate()

  /**
   * Password validation criteria
   * @type {Object} Validation status for each password requirement
   */
  const passwordCriteria = {
    hasMinLength: password.length >= 8,
    hasLetter: /[a-zA-Z]/.test(password),
    hasNumber: /[0-9]/.test(password),
  }
  
  const isPasswordValid = Object.values(passwordCriteria).every(Boolean)
  const steps = ["Request Reset Code", "Set New Password"]

  /**
   * Validates that passwords match and meet security requirements
   * @returns {boolean} True if passwords are valid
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
   * Resets state before API calls
   */
  const resetStates = () => {
    setError("")
    setSuccess("")
    setIsLoading(true)
  }

  /**
   * Handles the request for a password reset code
   * @param {Event} e - Form submit event
   * @returns {Promise<void>}
   */
  const handleRequestReset = async (e) => {
    e.preventDefault()
    resetStates()

    try {
      const res = await fetch("http://127.0.0.1:9900/api/auth/forgotPassword", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })

      const contentType = res.headers.get("content-type")
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error("Server returned non-JSON response. Is the server running?")
      }

      const data = await res.json()
      if (!res.ok) {
        throw new Error(`${res.status} ${res.statusText}: ${data.error || "Request failed"}`)
      }

      setSuccess("Reset code sent to your email. Please check your inbox and spam folder.")
      setActiveStep(1)
    } catch (err) {
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  /**
   * Handles the password reset process
   * @param {Event} e - Form submit event
   * @returns {Promise<void>}
   */
  const handleResetPassword = async (e) => {
    e.preventDefault()
    if (!validatePasswords()) return

    resetStates()

    try {
      const res = await fetch("http://127.0.0.1:9900/api/user/updatePassword", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetCode, newPassword: password }),
      })

      const contentType = res.headers.get("content-type")
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error("Server returned non-JSON response. Is the server running?")
      }

      const data = await res.json()
      if (!res.ok) {
        throw new Error(`${res.status} ${res.statusText}: ${data.error || "Password reset failed"}`)
      }

      setSuccess("Password reset successful! Redirecting to login...")
      setTimeout(() => navigate("/login"), 2000)
    } catch (err) {
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  /**
   * Renders the app logo
   * @returns {JSX.Element} SVG logo component
   */
  const Logo = () => (
    <svg xmlns="http://www.w3.org/2000/svg" height="40px" viewBox="0 -960 960 960" width="40px" fill="#FFC001">
      <path d="m642.56-495.79-66.05-119.57 66.05-119.56h133.9l65.8 119.56-65.8 119.57h-133.9ZM413.05-360.03 347-480l66.05-119.97h133.9L613-480l-66.05 119.97h-133.9Zm0-270.84L347-750.44 413.05-870h133.9L613-750.44l-66.05 119.57h-133.9ZM183.54-495.79l-65.8-119.57 65.8-119.56h133.9l65.69 119.56-65.69 119.57h-133.9Zm0 270.71-65.8-119.56 65.8-119.57h133.9l65.69 119.57-65.69 119.56h-133.9ZM414.03-90 347-209.56l66.05-119.57h133.9L613-209.56 546.95-90H414.03Zm228.53-135.08-66.05-119.56 66.05-119.57h133.9l65.8 119.57-65.8 119.56h-133.9Z" />
    </svg>
  )

  /**
   * Renders a password validation rule with check/cross icon
   * @param {Object} props - Component props
   * @param {boolean} props.isValid - Whether the rule is satisfied
   * @param {string} props.text - Text description of the rule
   * @returns {JSX.Element} Password rule list item
   */
  const PasswordRule = ({ isValid, text }) => (
    <ListItem sx={{ py: 0 }}>
      <ListItemIcon sx={{ minWidth: 30 }}>
        {isValid ? (
          <CheckIcon color="success" fontSize="small" />
        ) : (
          <CloseIcon color="error" fontSize="small" />
        )}
      </ListItemIcon>
      <ListItemText
        primary={
          <Typography variant="caption" color={isValid ? "success.main" : "error.main"}>
            {text}
          </Typography>
        }
      />
    </ListItem>
  )

  return (
    <Container className="auth-container">
      <Paper className="auth-card" elevation={3}>
        <Box className="header">
          <Logo />
          <Typography variant="h6" component="h1" className="title">
            HoneyPackAI
          </Typography>
        </Box>

        <Paper className="form-container" elevation={0}>
          <Box className="back-link-container" sx={{ mb: 2 }}>
            <Link
              component="button"
              variant="body2"
              onClick={() => navigate("/login")}
              color="secondary"
              underline="hover"
              className="link"
              disabled={isLoading}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
            >
              <ArrowBackIcon fontSize="small" />
              Back to Login
            </Link>
          </Box>

          <Typography variant="h6" component="h2" className="form-title" gutterBottom>
            Reset Password
          </Typography>

          <Stepper activeStep={activeStep} alternativeLabel sx={{ mb: 3 }}>
            {steps.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {error && (
            <Fade in={!!error}>
              <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
            </Fade>
          )}
          
          {success && (
            <Fade in={!!success}>
              <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>
            </Fade>
          )}

          {activeStep === 0 ? (
            <Box component="form" onSubmit={handleRequestReset}>
              <Typography variant="body2" sx={{ mb: 2 }}>
                Enter your email address and we'll send you a code to reset your password.
              </Typography>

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
                sx={{ mb: 2 }}
              />

              <Button
                type="submit"
                fullWidth
                variant="contained"
                color="primary"
                size="large"
                disabled={isLoading || !email}
                className="form-field"
              >
                {isLoading ? <CircularProgress size={24} /> : "Send Reset Code"}
              </Button>
            </Box>
          ) : (
            <Box component="form" onSubmit={handleResetPassword}>
              <Typography variant="body2" sx={{ mb: 2 }}>
                Enter the reset code sent to your email and your new password.
              </Typography>

              <TextField
                fullWidth
                label="Reset Code"
                variant="outlined"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                required
                className="form-field"
                disabled={isLoading}
                sx={{ mb: 2 }}
              />

              <TextField
                fullWidth
                label="New Password"
                type="password"
                variant="outlined"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="form-field"
                disabled={isLoading}
                sx={{ mb: 1 }}
              />

              <List dense sx={{ mt: -1, mb: 1 }}>
                <PasswordRule isValid={passwordCriteria.hasMinLength} text="At least 8 characters" />
                <PasswordRule isValid={passwordCriteria.hasLetter} text="Contains at least one letter" />
                <PasswordRule isValid={passwordCriteria.hasNumber} text="Contains at least one number" />
              </List>

              <TextField
                fullWidth
                label="Confirm New Password"
                type="password"
                variant="outlined"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={!!passwordError}
                helperText={passwordError}
                required
                className="form-field"
                disabled={isLoading}
                sx={{ mb: 2 }}
              />

              <Box sx={{ display: "flex", justifyContent: "space-between", mt: 2 }}>
                <Button 
                  variant="outlined" 
                  onClick={() => setActiveStep(0)} 
                  disabled={isLoading}
                  startIcon={<ArrowBackIcon />}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  disabled={isLoading || !isPasswordValid || !resetCode}
                >
                  {isLoading ? <CircularProgress size={24} /> : "Reset Password"}
                </Button>
              </Box>
            </Box>
          )}
        </Paper>
      </Paper>
    </Container>
  )
}

export default ResetPasswordPage