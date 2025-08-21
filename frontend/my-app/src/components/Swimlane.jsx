"use client"
import {
  Box,
  Typography,
  Paper,
  Card,
  CardHeader,
  CardContent,
  Chip,
  Avatar,
  IconButton,
  Tooltip,
  CircularProgress,
  Grid,
  useTheme,
} from "@mui/material"
import MoreVertIcon from "@mui/icons-material/MoreVert"
import AccessTimeIcon from "@mui/icons-material/AccessTime"
import { formatDate, getAvatarForMember, getMember } from "../utils/TaskUtils"

// Priority colors
const priorityColors = {
  low: "#8bc34a",
  medium: "#ff9800",
  high: "#f44336",
}

/**
 * Swimlane component for displaying tasks in columns
 *
 * @param {Object} props - Component props
 * @param {Array} props.columns - Array of column definitions
 * @param {Array} props.tasks - Array of tasks
 * @param {Array} props.groupMembers - Array of group members
 * @param {boolean} props.isLoading - Loading state
 * @param {Function} props.onTaskMenuOpen - Function to handle opening task menu
 * @param {Function} props.getTasksByStatus - Function to filter tasks by status
 * @returns {React.ReactElement} Swimlane component
 */
const Swimlane = ({
  columns,
  tasks,
  groupMembers,
  isLoading,
  onTaskMenuOpen,
  getTasksByStatus = (tasks, status) => tasks.filter((task) => task.status === status),
}) => {
  const theme = useTheme()

  return (
    <Box className="swimlanes-container">
      <Grid container spacing={2}>
        {Object.values(columns).map((column) => (
          <Grid item xs={12} md={4} key={column.id}>
            <Paper
              className="swimlane"
              elevation={2}
              sx={{
                borderTop: `4px solid ${
                  column.id === "Upcoming"
                    ? theme.palette.info.main
                    : column.id === "In Progress"
                      ? theme.palette.warning.main
                      : theme.palette.success.main
                }`,
              }}
            >
              <Typography variant="h6" className="swimlane-header">
                {column.title}
                <Chip
                  label={getTasksByStatus(tasks, column.id).length}
                  size="small"
                  color={column.id === "Upcoming" ? "info" : column.id === "In Progress" ? "warning" : "success"}
                  sx={{ ml: 1 }}
                />
              </Typography>

              <Box className="tasks-list">
                {isLoading ? (
                  <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "200px" }}>
                    <CircularProgress />
                  </Box>
                ) : (
                  getTasksByStatus(tasks, column.id).map((task) => {
                    const member = getMember(groupMembers, task.assignTo)
                    return (
                      <Card key={task._id} className="task-card" elevation={1}>
                        <CardHeader
                          title={
                            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <Typography variant="subtitle1" className="task-title">
                                {task.taskName}
                              </Typography>
                              <IconButton
                                size="small"
                                onClick={(e) => onTaskMenuOpen(e, task)}
                                className="task-menu-button"
                              >
                                <MoreVertIcon fontSize="small" />
                              </IconButton>
                            </Box>
                          }
                          subheader={
                            <Box sx={{ mt: 1 }}>
                              <Chip
                                label={task.priority}
                                size="small"
                                sx={{
                                  backgroundColor: priorityColors[task.priority],
                                  color: "white",
                                  fontSize: "0.7rem",
                                  height: 20,
                                }}
                              />
                              {task.endDate && (
                                <Chip
                                  icon={<AccessTimeIcon fontSize="small" />}
                                  label={formatDate(task.endDate)}
                                  size="small"
                                  variant="outlined"
                                  sx={{ ml: 1, fontSize: "0.7rem", height: 20 }}
                                />
                              )}
                            </Box>
                          }
                          sx={{ pb: 0 }}
                        />
                        <CardContent sx={{ pt: 1 }}>
                          <Typography variant="body2" className="task-description">
                            {task.taskDescription}
                          </Typography>
                          <Box sx={{ display: "flex", alignItems: "center", mt: 2 }}>
                            {task.assignTo ? (
                              <>
                                <Tooltip title={member.userName}>
                                  <Avatar sx={{ width: 24, height: 24, mr: 1, bgcolor: "#FFC107" }}>
                                    {getAvatarForMember(member)}
                                  </Avatar>
                                </Tooltip>
                                <Typography variant="caption" color="text.secondary">
                                  {member.userName}
                                </Typography>
                              </>
                            ) : (
                              <Typography variant="caption" color="text.secondary" sx={{ fontStyle: "italic" }}>
                                Unassigned
                              </Typography>
                            )}
                          </Box>
                        </CardContent>
                      </Card>
                    )
                  })
                )}
                {!isLoading && getTasksByStatus(tasks, column.id).length === 0 && (
                  <Box
                    sx={{
                      p: 2,
                      textAlign: "center",
                      color: "text.secondary",
                      fontStyle: "italic",
                      height: "100%",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "center",
                      minHeight: "150px",
                    }}
                  >
                    <Typography variant="body2">No tasks in this column</Typography>
                    <Typography variant="caption">Create a new task or move tasks here</Typography>
                  </Box>
                )}
              </Box>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}

export default Swimlane
