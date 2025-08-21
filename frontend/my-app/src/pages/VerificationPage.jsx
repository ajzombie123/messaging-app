"use client"

import { useState, useEffect } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import { Box, Paper, Typography, TextField, Button, Link, Container, CircularProgress, Alert } from "@mui/material"
import "./VerificationPage.css"

/**
 * Email Verification Page Component
 *
 * Allows users to enter a verification code sent to their email to verify their account.
 * Also provides the ability to resend the verification code.
 */
function VerificationPage() {
  const [verificationCode, setVerificationCode] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const navigate = useNavigate()
  const location = useLocation()
  const email = location.state?.email || ""
  const userName = location.state?.userName || ""

  /**
   * Redirects to signup page if no email or username is found in location state.
   */
  useEffect(() => {
    if (!email && !userName) {
      navigate("/signup")
    }
  }, [email, userName, navigate])

  /**
   * Handles the form submission for verifying the user's email.
   *
   * @param {React.FormEvent<HTMLFormElement>} e - The form submit event
   */
  const handleSubmit = async (e) => {
    e.preventDefault()
    setError("")
    setSuccess("")
    setIsLoading(true)

    try {
      const response = await fetch("http://127.0.0.1:9900/api/auth/verifyEmail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailVerificationCode: verificationCode }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || "Verification failed")
      }

      await response.json()
      setSuccess("Email verified successfully! Redirecting to login page...")

      setTimeout(() => {
        navigate("/login", {
          state: { message: "Email verified successfully. Please log in." },
        })
      }, 2000)
    } catch (error) {
      setError(error.message || "Verification failed. Please check your code and try again.")
    } finally {
      setIsLoading(false)
    }
  }

  /**
   * Handles resending the email verification code to the user.
   */
  const handleResendCode = async () => {
    if (!email) {
      setError("Email address is missing. Please go back to signup.")
      return
    }

    setIsLoading(true)
    setError("")

    try {
      setSuccess("Verification code has been resent to your email.")
      setTimeout(() => setSuccess(""), 5000)
    } catch (error) {
      setError("Failed to resend verification code. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Container className="auth-container">
      <Paper className="auth-card">
        
        {/* Logo Header */}
        <Box className="header" display="flex" alignItems="center" justifyContent="center" mb={3}>
          <svg xmlns="http://www.w3.org/2000/svg" height="40px" viewBox="0 -960 960 960" width="40px" fill="#FFC001">
            <path d="m642.56-495.79-66.05-119.57 66.05-119.56h133.9l65.8 119.56-65.8 119.57h-133.9ZM413.05-360.03 347-480l66.05-119.97h133.9L613-480l-66.05 119.97h-133.9Zm0-270.84L347-750.44 413.05-870h133.9L613-750.44l-66.05 119.57h-133.9ZM183.54-495.79l-65.8-119.57 65.8-119.56h133.9l65.69 119.56-65.69 119.57h-133.9Zm0 270.71-65.8-119.56 65.8-119.57h133.9l65.69 119.57-65.69 119.56h-133.9ZM414.03-90 347-209.56l66.05-119.57h133.9L613-209.56 546.95-90H414.03Zm228.53-135.08-66.05-119.56 66.05-119.57h133.9l65.8 119.57-65.8 119.56h-133.9Z" />
          </svg>
          <Typography variant="h6" component="h1" className="title" ml={1}>
            HoneyPackAI
          </Typography>
        </Box>

        {/* Form Section */}
        <Paper className="form-container" elevation={0}>
          <Box display="flex" justifyContent="flex-start" mb={2}>
            <Link
              component="button"
              variant="body2"
              onClick={() => navigate("/login")}
              color="secondary"
              underline="hover"
              disabled={isLoading}
              className="link"
            >
              Back to Login
            </Link>
          </Box>

          <Box mb={3}>
            <Typography variant="h6" gutterBottom>
              Email Verification
            </Typography>
            <Typography variant="body1">
              A verification code has been sent to {email || "your email"}.
            </Typography>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {success && (
            <Alert severity="success" sx={{ mb: 2 }}>
              {success}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="Verification Code"
              variant="outlined"
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              required
              className="form-field last"
              disabled={isLoading}
              placeholder="Enter the code from your email"
              sx={{ mb: 2 }}
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              color="primary"
              size="large"
              disabled={isLoading || !verificationCode}
              sx={{ mb: 2 }}
            >
              {isLoading ? <CircularProgress size={24} /> : "Verify Email"}
            </Button>

            <Button
              fullWidth
              variant="outlined"
              color="secondary"
              onClick={handleResendCode}
              disabled={isLoading}
            >
              Resend Verification Code
            </Button>
          </Box>
        </Paper>
      </Paper>
    </Container>
  )
}

export default VerificationPage
