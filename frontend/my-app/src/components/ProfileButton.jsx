"use client"

import * as React from "react"
import { useNavigate } from "react-router-dom"
import { 
  Avatar, 
  Box, 
  Button, 
  Popover, 
  Typography, 
  Paper, 
  Stack,
  IconButton
} from "@mui/material"
import EditIcon from "@mui/icons-material/Edit"

// Default user object for demo purposes
const defaultUser = {
  firstName: "firstname",
  lastName: "lastname",
  email: "firstname.lastname@example.com",
  username: "username",
  avatarUrl: null 
}

/**
 * ProfileButton component renders a user's avatar and displays a popover 
 * with their profile information, including options to edit the details.
 *
 * @param {Object} props - Component props
 * @param {Object} props.user - User object containing user data (first name, last name, email, etc.)
 * @returns {JSX.Element} A button with a popover containing the user's profile information.
 */
export default function ProfileButton({ user = defaultUser }) {
  const navigate = useNavigate()
  const [anchorEl, setAnchorEl] = React.useState(null)

  /**
   * Handles the click event to open the profile popover.
   * 
   * @param {React.MouseEvent<HTMLElement>} event - The click event.
   */
  const handleClick = (event) => {
    setAnchorEl(event.currentTarget)
  }

  /**
   * Closes the profile popover when called.
   */
  const handleClose = () => {
    setAnchorEl(null)
  }

  /**
   * Navigates to the settings page for editing the user's profile details.
   */
  const handleEditClick = () => {
    handleClose()
    navigate("/settings")
  }

  /**
   * Generates the initials from the user's first and last name.
   * If no avatar URL is available, it displays the initials.
   * 
   * @returns {string} The initials of the user (first letter of first name + first letter of last name).
   */
  const getInitials = () => {
    if (user.firstName !== null) {
      return `${user.firstName.charAt(0).toLocaleUpperCase()}${user.lastName.charAt(0).toLocaleUpperCase()}`
    }
    return ""
  }

  const open = Boolean(anchorEl)
  const id = open ? "user-profile-popover" : undefined

  return (
    <>
      <IconButton
        onClick={handleClick}
        sx={{
          width: 40,
          height: 40,
          padding: 0,
          ml: 2
        }}
        aria-describedby={id}
      >
        <Avatar 
          sx={{ 
            width: 40, 
            height: 40,
            bgcolor: "#FFC107" 
          }}
          src={user.avatarUrl}
          alt={`${user.firstName} ${user.lastName}`}
        >
          {!user.avatarUrl && getInitials()}
        </Avatar>
      </IconButton>

      <Popover
        id={id}
        open={open}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "right",
        }}
        transformOrigin={{
          vertical: "top",
          horizontal: "right",
        }}
      >
        <Paper sx={{ p: 3, width: 280, maxWidth: "100%" }}>
          <Stack spacing={2}>
            <Box display="flex" alignItems="center" gap={2}>
              <Avatar
                sx={{ 
                  width: 50, 
                  height: 50,
                  bgcolor: "#FFC107"
                }}
                src={user.avatarUrl}
              >
                {!user.avatarUrl && getInitials()}
              </Avatar>
              <Box>
                <Typography variant="h6" sx={{ mb: 0 }}>
                  {user.firstName} {user.lastName}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  @{user.username}
                </Typography>
              </Box>
            </Box>

            <Box>
              <Typography variant="body2" fontWeight="bold">
                Email
              </Typography>
              <Typography variant="body2">
                {user.email}
              </Typography>
            </Box>

            <Button
              variant="contained"
              startIcon={<EditIcon />}
              onClick={handleEditClick}
              fullWidth
              sx={{
                backgroundColor: "#FFC107",
                "&:hover": {
                  backgroundColor: "#FFB000",
                },
                color: "rgba(0, 0, 0, 0.87)"
              }}
            >
              Edit User Details
            </Button>
          </Stack>
        </Paper>
      </Popover>
    </>
  )
}
