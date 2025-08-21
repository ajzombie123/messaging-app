"use client"

import React, { useState, useEffect } from "react"
import { 
  Typography, Paper, List, ListItem, ListItemText, ListItemIcon, 
  ListItemAvatar, Avatar, Divider, Button, Chip, IconButton, 
  Box, Tab, Tabs, Badge, Menu, MenuItem 
} from "@mui/material"
import { 
  Notifications as NotificationsIcon, 
  Info as InfoIcon, 
  Warning as WarningIcon, 
  CheckCircle as SuccessIcon, 
  Error as ErrorIcon, 
  MoreVert as MoreVertIcon, 
  Delete as DeleteIcon, 
  DoneAll as DoneAllIcon, 
  Event as EventIcon,
  AccessTime as OverdueIcon,
  DoNotDisturb as InactiveIcon,
  TrendingUp as ProdUpdateIcon
} from "@mui/icons-material"
import { useUser } from "../../UserContext"

/**
 * NotificationsPage Component
 * Displays and manages user notifications with filtering, read/unread status, and actions
 * 
 * @param {string} userId - User ID (optional, will be retrieved from localStorage if not provided)
 * @param {string} groupId - Group ID (optional, will be retrieved from user context if not provided)
 */
function NotificationsPage({ userId: propsUserId, groupId: propsGroupId }) {
  // Get user data from context
  const userData = useUser()
  
  // Use props values or fall back to stored/context values
  const userId = propsUserId || localStorage.getItem("userId")
  const groupId = propsGroupId || userData.currentGroupID
  
  // Component state
  const [notifications, setNotifications] = useState([])
  const [activeTab, setActiveTab] = useState(0) // 0: All, 1: Unread, 2: Read
  const [anchorEl, setAnchorEl] = useState(null) // For menu positioning
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [errorTimeoutId, setErrorTimeoutId] = useState(null)

  // Calculate unread notifications count for badge
  const unreadCount = notifications.filter((notification) => !notification.read).length

  // Fetch notifications when component mounts or when userId/groupId changes
  useEffect(() => {
    fetchNotifications()
  }, [userId, groupId])

  // Error display timeout handler
  useEffect(() => {
    // Clear any existing timeout when error changes
    if (errorTimeoutId) {
      clearTimeout(errorTimeoutId)
    }
    
    // Set new timeout to clear error after 5 seconds if an error exists
    if (error) {
      const timeoutId = setTimeout(() => {
        setError(null)
      }, 5000)
      setErrorTimeoutId(timeoutId)
    }
    
    // Cleanup function to clear timeout when component unmounts or error changes
    return () => {
      if (errorTimeoutId) {
        clearTimeout(errorTimeoutId)
      }
    }
  }, [error])

  /**
   * Fetches notifications from the API
   */
  const fetchNotifications = () => {
    setLoading(true)
    
    fetch(`http://127.0.0.1:9900/api/notifications/user/${userId}/group/${groupId}`)
      .then(response => {
        if (!response.ok) {
          throw new Error("Failed to fetch notifications")
        }
        return response.json()
      })
      .then(data => {
        setNotifications(data)
        setError(null)
      })
      .catch(err => {
        console.error("Failed to fetch notifications:", err)
        setError("Failed to load notifications. Please try again later.")
      })
      .finally(() => {
        setLoading(false)
      })
  }

  /**
   * Handles tab change between All/Unread/Read
   */
  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue)
  }

  /**
   * Handles opening the actions menu
   */
  const handleMenuOpen = (event) => {
    setAnchorEl(event.currentTarget)
  }

  /**
   * Handles closing the actions menu
   */
  const handleMenuClose = () => {
    setAnchorEl(null)
  }

  /**
   * Marks all unread notifications as read
   */
  const markAllAsRead = () => {
    const unreadNotifications = notifications.filter(notif => !notif.read)
    
    if (unreadNotifications.length === 0) {
      handleMenuClose()
      return
    }
    
    let processedCount = 0
    
    unreadNotifications.forEach(notification => {
      fetch(`http://127.0.0.1:9900/api/notifications/${notification._id}/read`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ userId })
      })
      .then(response => {
        if (!response.ok) {
          throw new Error("Failed to mark notification as read")
        }
        return response.json()
      })
      .then(() => {
        processedCount++
        // Update local state once all requests are done
        if (processedCount === unreadNotifications.length) {
          setNotifications(
            notifications.map((notification) => ({
              ...notification,
              read: true,
            }))
          )
        }
      })
      .catch(err => {
        console.error("Failed to mark notification as read:", err)
        setError("Failed to update notifications. Please try again.")
      })
    })
    
    handleMenuClose()
  }

  /**
   * Clears all notifications
   */
  const clearAllNotifications = () => {
    if (notifications.length === 0) {
      handleMenuClose()
      return
    }
    
    let processedCount = 0
    const totalCount = notifications.length
    
    notifications.forEach(notification => {
      fetch(`http://127.0.0.1:9900/api/notifications/${notification._id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ userId })
      })
      .then(response => {
        if (!response.ok) {
          throw new Error("Failed to delete notification")
        }
        return response.json()
      })
      .then(() => {
        processedCount++
        // Update local state once all requests are done
        if (processedCount === totalCount) {
          setNotifications([])
        }
      })
      .catch(err => {
        console.error("Failed to delete notification:", err)
        setError("Read Notifications Before Deleting")
      })
    })
    
    handleMenuClose()
  }

  /**
   * Marks a single notification as read
   * @param {string} id - Notification ID
   */
  const markAsRead = (id) => {
    fetch(`http://127.0.0.1:9900/api/notifications/${id}/read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ userId })
    })
    .then(response => {
      if (!response.ok) {
        throw new Error("Failed to mark notification as read")
      }
      return response.json()
    })
    .then(() => {
      // Update local state
      setNotifications(
        notifications.map((notification) => 
          notification._id === id ? { ...notification, read: true } : notification
        )
      )
    })
    .catch(err => {
      console.error("Failed to mark notification as read:", err)
      setError("Failed to update notification. Please try again.")
    })
  }

  /**
   * Deletes a single notification
   * @param {string} id - Notification ID
   */
  const deleteNotification = (id) => {
    fetch(`http://127.0.0.1:9900/api/notifications/${id}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ userId })
    })
    .then(response => {
      if (!response.ok) {
        throw new Error("Failed to delete notification")
      }
      return response.json()
    })
    .then(() => {
      // Update local state
      setNotifications(notifications.filter((notification) => notification._id !== id))
    })
    .catch(err => {
      console.error("Failed to delete notification:", err)
      setError("Read Notifications Before Deleting")
    })
  }

  /**
   * Returns notifications filtered by the active tab
   * @returns {Array} Filtered notifications
   */
  const getFilteredNotifications = () => {
    switch (activeTab) {
      case 0: // All
        return notifications
      case 1: // Unread
        return notifications.filter((notification) => !notification.read)
      case 2: // Read
        return notifications.filter((notification) => notification.read)
      default:
        return notifications
    }
  }

  /**
   * Returns the appropriate icon based on notification type
   * @param {string} type - Notification type
   * @returns {JSX.Element} Icon element
   */
  const getNotificationIcon = (type) => {
    switch (type) {
      case "info":
        return <InfoIcon color="primary" />
      case "warning":
      case "prodWarning":
        return <WarningIcon sx={{ color: "orange" }} />
      case "success":
        return <SuccessIcon color="success" />
      case "error":
        return <ErrorIcon color="error" />
      case "meeting":
        return <EventIcon sx={{ color: "purple" }} />
      case "overdue":
        return <OverdueIcon sx={{ color: "red" }} />
      case "inactive":
        return <InactiveIcon sx={{ color: "gray" }} />
      case "prodUpdate":
        return <ProdUpdateIcon sx={{ color: "green" }} />
      default:
        return <NotificationsIcon color="action" />
    }
  }

  // Get notifications based on current filter
  const filteredNotifications = getFilteredNotifications()

  // Render empty state message based on active tab
  const getEmptyStateMessage = () => {
    switch (activeTab) {
      case 0:
        return "You don't have any notifications yet."
      case 1:
        return "You don't have any unread notifications."
      case 2:
        return "You don't have any read notifications."
      default:
        return "No notifications to display."
    }
  }

  return (
    <div className="subpage-container">
      {/* Header with title and menu */}
      <div
        className="subpage-title"
        style={{ 
          display: "flex", 
          justifyContent: "space-between", 
          alignItems: "center", 
          marginBottom: "20px" 
        }}
      >
        <Typography variant="h4">Notifications</Typography>
        <Box>
          <IconButton onClick={handleMenuOpen} aria-label="notification options">
            <MoreVertIcon />
          </IconButton>
          <Menu 
            anchorEl={anchorEl} 
            open={Boolean(anchorEl)} 
            onClose={handleMenuClose}
            aria-label="notification actions"
          >
            <MenuItem onClick={markAllAsRead}>
              <ListItemIcon>
                <DoneAllIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Mark all as read</ListItemText>
            </MenuItem>
            <MenuItem onClick={clearAllNotifications}>
              <ListItemIcon>
                <DeleteIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Clear all notifications</ListItemText>
            </MenuItem>
          </Menu>
        </Box>
      </div>

      {/* Error alert */}
      {error && (
        <Paper sx={{ p: 2, mb: 3, bgcolor: "#FBD1D1" }} role="alert">
          <Typography color="error">{error}</Typography>
        </Paper>
      )}

      {/* Main content */}
      <Paper sx={{ mb: 3 }}>
        {/* Tab navigation */}
        <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
          <Tabs value={activeTab} onChange={handleTabChange} aria-label="notification filters">
            <Tab label="All" id="tab-all" aria-controls="tabpanel-all" />
            <Tab
              label={
                <Badge badgeContent={unreadCount} color="primary" sx={{ paddingRight: 1 }}>
                  Unread
                </Badge>
              }
              id="tab-unread"
              aria-controls="tabpanel-unread"
            />
            <Tab 
              label="Read" 
              id="tab-read" 
              aria-controls="tabpanel-read" 
            />
          </Tabs>
        </Box>

        {/* Loading state */}
        {loading ? (
          <Box sx={{ p: 4, textAlign: "center" }} role="status">
            <Typography>Loading notifications...</Typography>
          </Box>
        ) : filteredNotifications.length === 0 ? (
          // Empty state
          <Box sx={{ p: 4, textAlign: "center" }} role="status">
            <NotificationsIcon sx={{ fontSize: 60, color: "text.secondary", mb: 2 }} />
            <Typography variant="h6" color="text.secondary">
              No notifications
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {getEmptyStateMessage()}
            </Typography>
          </Box>
        ) : (
          // Notification list
          <List 
            sx={{ width: "100%", bgcolor: "background.paper" }}
            aria-label="notifications list"
          >
            {filteredNotifications.map((notification, index) => (
              <React.Fragment key={notification._id}>
                <ListItem
                  alignItems="flex-start"
                  secondaryAction={
                    <Box>
                      {!notification.read && (
                        <Button 
                          size="small" 
                          onClick={() => markAsRead(notification._id)} 
                          sx={{ mr: 1 }}
                          aria-label={`Mark notification about ${notification.message} as read`}
                        >
                          Mark as read
                        </Button>
                      )}
                      <IconButton 
                        edge="end" 
                        onClick={() => deleteNotification(notification._id)}
                        aria-label={`Delete notification about ${notification.message}`}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  }
                  sx={{
                    backgroundColor: notification.read ? "inherit" : "rgba(25, 118, 210, 0.08)",
                    "&:hover": {
                      backgroundColor: notification.read ? "rgba(0, 0, 0, 0.04)" : "rgba(25, 118, 210, 0.12)",
                    },
                  }}
                >
                  {/* Notification icon */}
                  <ListItemAvatar>
                    <Avatar sx={{ bgcolor: "background.paper" }}>
                      {getNotificationIcon(notification.type)}
                    </Avatar>
                  </ListItemAvatar>
                  
                  {/* Notification content */}
                  <ListItemText
                    primary={
                      <Box sx={{ display: "flex", alignItems: "center" }}>
                        <Typography
                          sx={{ 
                            display: "inline", 
                            fontWeight: notification.read ? "normal" : "bold" 
                          }}
                          component="span"
                          variant="body1"
                          color="text.primary"
                        >
                          {notification.message}
                        </Typography>
                        {!notification.read && (
                          <Chip
                            label="New"
                            size="small"
                            color="primary"
                            sx={{ ml: 1, height: 20, fontSize: "0.7rem" }}
                          />
                        )}
                      </Box>
                    }
                    secondary={
                      <React.Fragment>
                        <Typography 
                          sx={{ display: "block" }} 
                          component="span" 
                          variant="body2" 
                          color="text.secondary"
                        >
                          {notification.createdAt}
                        </Typography>
                        {notification.productivityChange && notification.productivityChange !== "None" && (
                          <Chip 
                            label={`Productivity: ${notification.productivityChange}`} 
                            size="small" 
                            color={notification.productivityChange > 0 ? "success" : "error"}
                            sx={{ mt: 0.5 }} 
                          />
                        )}
                      </React.Fragment>
                    }
                  />
                </ListItem>
                {index < filteredNotifications.length - 1 && (
                  <Divider variant="inset" component="li" />
                )}
              </React.Fragment>
            ))}
          </List>
        )}
      </Paper>
    </div>
  )
}

export default NotificationsPage