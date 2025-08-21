"use client"

import { useState, useEffect, useCallback } from "react"
import { useParams, useNavigate } from "react-router-dom"
import {
  Box,
  Typography,
  Button,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  Grid2,
  Avatar,
  Stack,
  Fade,
  ListItemIcon,
  ListItemText,
  Snackbar,
  Alert,
  CircularProgress,
  OutlinedInput,
  ListItemAvatar,
  Checkbox,
  Chip,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import EditIcon from "@mui/icons-material/Edit"
import DeleteIcon from "@mui/icons-material/Delete"
import ArrowForwardIcon from "@mui/icons-material/ArrowForward"
import "./DashBoardPage.css"

// Import utility functions
import {
  fetchGroupMembers,
  fetchTasks,
  fetchMeetings,
  createTask,
  updateTask,
  deleteTask,
  moveTask,
  createMeeting,
  updateMeeting,
  deleteMeeting,
  getMember,
  getTasksByStatus,
} from "../../utils/TaskUtils"

// Import components
import Swimlane from "../../components/Swimlane"
import MeetingsSection from "../../components/MeetingsSection"

// Column definitions
const columns = {
  Upcoming: {
    id: "Upcoming",
    title: "Upcoming",
    color: "#f0f0f0",
  },
  "In Progress": {
    id: "In Progress",
    title: "In Progress",
    color: "#f0f0f0",
  },
  Completed: {
    id: "Completed",
    title: "Completed",
    color: "#f0f0f0",
  },
}

const DashBoard = () => {
  const { id: groupId } = useParams() // Get groupId from URL params
  const navigate = useNavigate()

  // State variables
  const [tasks, setTasks] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [groupMembers, setGroupMembers] = useState([])
  const [loadingMembers, setLoadingMembers] = useState(true)
  const [meetings, setMeetings] = useState([])

  // State for task creation/editing modal
  const [openTaskModal, setOpenTaskModal] = useState(false)
  const [currentTask, setCurrentTask] = useState(null)
  const [newTask, setNewTask] = useState({
    taskName: "",
    taskDescription: "",
    assignTo: "",
    status: "Upcoming",
    priority: "medium",
    startDate: "",
    endDate: "",
    difficulty: 5,
  })

  // State for task menu
  const [anchorEl, setAnchorEl] = useState(null)
  const [selectedTask, setSelectedTask] = useState(null)
  const [moveToMenuAnchorEl, setMoveToMenuAnchorEl] = useState(null)

  // State for meeting creation/editing modal
  const [openMeetingModal, setOpenMeetingModal] = useState(false)
  const [currentMeeting, setCurrentMeeting] = useState(null)
  const [newMeeting, setNewMeeting] = useState({
    title: "",
    date: "",
    startTime: "",
    endTime: "",
    description: "",
    participants: [],
  })

  // State for meeting menu
  const [meetingAnchorEl, setMeetingAnchorEl] = useState(null)
  const [selectedMeeting, setSelectedMeeting] = useState(null)

  // State for notifications
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  })

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadingMembers(true);

    const membersData = await fetchGroupMembers(groupId, navigate, setSnackbar);
    setGroupMembers(membersData);
    setLoadingMembers(false);

    const tasksData = await fetchTasks(groupId, navigate, setSnackbar);
    setTasks(tasksData);
    setIsLoading(false);

    const meetingsData = await fetchMeetings(groupId, navigate, setSnackbar);
    setMeetings(meetingsData);
  }, [groupId, navigate, setSnackbar]);

  useEffect(() => {
    if (groupId) {
      loadData();
    }
  }, [groupId, loadData]);


  // Handle opening the task menu
  const handleTaskMenuOpen = (event, task) => {
    event.stopPropagation()
    setAnchorEl(event.currentTarget)
    setSelectedTask(task)
  }

  // Handle closing the task menu
  const handleTaskMenuClose = () => {
    setAnchorEl(null)
    setSelectedTask(null)
  }

  // Handle opening the "Move to" submenu
  const handleMoveToMenuOpen = (event) => {
    event.stopPropagation()
    setMoveToMenuAnchorEl(event.currentTarget)
  }

  // Handle closing the "Move to" submenu
  const handleMoveToMenuClose = () => {
    setMoveToMenuAnchorEl(null)
  }

  // Handle moving a task to a different status
  const handleMoveTask = async (status) => {
    if (selectedTask) {
      const updatedTask = await moveTask(selectedTask._id, status, navigate, setSnackbar)
      if (updatedTask) {
        // Update tasks in state
        setTasks((prevTasks) => prevTasks.map((task) => (task._id === selectedTask._id ? updatedTask : task)))
      }
    }
    handleTaskMenuClose()
    handleMoveToMenuClose()
  }

  // Handle editing a task
  const handleEditTask = () => {
    if (selectedTask) {
      setCurrentTask(selectedTask)
      setNewTask({
        taskName: selectedTask.taskName,
        taskDescription: selectedTask.taskDescription,
        assignTo: selectedTask.assignTo || "",
        status: selectedTask.status,
        priority: selectedTask.priority || "medium",
        startDate: selectedTask.startDate || "",
        endDate: selectedTask.endDate || "",
        difficulty: selectedTask.difficulty || 5,
      })
      setOpenTaskModal(true)
    }
    handleTaskMenuClose()
  }

  // Handle deleting a task
  const handleDeleteTask = async () => {
    if (selectedTask) {
      const success = await deleteTask(selectedTask._id, navigate, setSnackbar)
      if (success) {
        // Remove task from state
        setTasks((prevTasks) => prevTasks.filter((task) => task._id !== selectedTask._id))
      }
    }
    handleTaskMenuClose()
  }

  // Handle opening the task creation modal
  const handleOpenCreateTaskModal = () => {
    setCurrentTask(null)
    setNewTask({
      taskName: "",
      taskDescription: "",
      assignTo: "",
      status: "Upcoming",
      priority: "medium",
      startDate: "",
      endDate: "",
      difficulty: 5,
    })
    setOpenTaskModal(true)
  }

  // Handle closing the task modal
  const handleCloseTaskModal = () => {
    setOpenTaskModal(false)
  }

  // Handle saving a task (create or update)
  const handleSaveTask = async () => {
    if (currentTask) {
      // Update existing task
      const updatedTask = await updateTask(currentTask._id, newTask, navigate, setSnackbar)
      if (updatedTask) {
        // Update tasks in state
        setTasks((prevTasks) => prevTasks.map((task) => (task._id === currentTask._id ? updatedTask : task)))
      }
    } else {
      // Create new task
      const createdTask = await createTask(groupId, newTask, navigate, setSnackbar)
      if (createdTask) {
        // Add new task to state
        setTasks((prevTasks) => [...prevTasks, createdTask])
      }
    }
    handleCloseTaskModal()
    loadData() // Refresh tasks after saving
  }

  // Handle input changes in the task form
  const handleTaskInputChange = (e) => {
    const { name, value } = e.target

    // Convert difficulty to number
    if (name === "difficulty") {
      const numValue = Number.parseInt(value, 10)
      // Ensure value is between 1-10
      const validValue = isNaN(numValue) ? 5 : Math.min(Math.max(numValue, 1), 10)
      setNewTask((prev) => ({ ...prev, [name]: validValue }))
    } else {
      setNewTask((prev) => ({ ...prev, [name]: value }))
    }
  }

  // Handle opening the meeting creation modal
  const handleOpenCreateMeetingModal = () => {
    setCurrentMeeting(null)
    setNewMeeting({
      title: "",
      date: "",
      startTime: "",
      endTime: "",
      description: "",
      participants: [],
    })
    setOpenMeetingModal(true)
  }

  // Handle closing the meeting modal
  const handleCloseMeetingModal = () => {
    setOpenMeetingModal(false)
  }

  // Handle input changes in the meeting form
  const handleMeetingInputChange = (e) => {
    const { name, value } = e.target
    setNewMeeting((prev) => ({ ...prev, [name]: value }))
  }

  // Handle participant changes in the meeting form
  const handleParticipantChange = (event) => {
    const { value } = event.target
    console.log("Selected participants:", value)
    setNewMeeting((prev) => ({ ...prev, participants: value }))
  }

  // Handle saving a meeting (create or update)
  const handleSaveMeeting = async () => {
    // Prepare the meeting data
    const meetingData = {
      date: newMeeting.date,
      title: newMeeting.title,
      startTime: newMeeting.startTime,
      endTime: newMeeting.endTime,
      agenda: newMeeting.description,
      participants: newMeeting.participants || [],
    }

    if (currentMeeting) {
      // Update existing meeting
      const meetingId = currentMeeting._id || currentMeeting.id
      const updatedMeeting = await updateMeeting(groupId, meetingId, newMeeting, navigate, setSnackbar)
      if (updatedMeeting) {
        // Update meetings in state
        setMeetings((prevMeetings) =>
          prevMeetings.map((meeting) =>
            meeting._id === meetingId || meeting.id === meetingId ? updatedMeeting : meeting,
          ),
        )
      }
    } else {
      // Create new meeting
      const createdMeeting = await createMeeting(groupId, meetingData, navigate, setSnackbar)
      if (createdMeeting) {
        // Add new meeting to state
        setMeetings((prevMeetings) => [...prevMeetings, createdMeeting])
      }
    }
    handleCloseMeetingModal()
    loadData() // Refresh meetings after saving
  }

  // Handle opening the meeting menu
  const handleMeetingMenuOpen = (event, meeting) => {
    event.stopPropagation()
    setMeetingAnchorEl(event.currentTarget)
    setSelectedMeeting(meeting)
  }

  // Handle closing the meeting menu
  const handleMeetingMenuClose = () => {
    setMeetingAnchorEl(null)
    setSelectedMeeting(null)
  }

  // Handle editing a meeting
  const handleEditMeeting = () => {
    if (selectedMeeting) {
      console.log("Editing meeting with participants:", selectedMeeting.participants)
      setCurrentMeeting(selectedMeeting)
      setNewMeeting({
        title: selectedMeeting.title || "Meeting",
        date: selectedMeeting.date || "",
        startTime: selectedMeeting.startTime || "",
        endTime: selectedMeeting.endTime || "",
        description: selectedMeeting.agenda || selectedMeeting.description || "",
        participants: Array.isArray(selectedMeeting.participants) ? selectedMeeting.participants : [],
      })
      setOpenMeetingModal(true)
    }
    handleMeetingMenuClose()
  }

  // Handle deleting a meeting
  const handleDeleteMeeting = async () => {
    if (selectedMeeting) {
      const meetingId = selectedMeeting._id || selectedMeeting.id
      const success = await deleteMeeting(meetingId, navigate, setSnackbar)
      if (success) {
        // Remove meeting from state
        setMeetings((prevMeetings) =>
          prevMeetings.filter((meeting) => meeting._id !== meetingId && meeting.id !== meetingId),
        )
      }
    }
    handleMeetingMenuClose()
  }

  // Handle closing the snackbar
  const handleCloseSnackbar = (event, reason) => {
    if (reason === "clickaway") {
      return
    }
    setSnackbar((prev) => ({ ...prev, open: false }))
  }

  return (
    <div className="tasks-page">
      <Box className="tasks-header">
        <Typography variant="h4" component="h1" fontWeight="medium">
          Dashboard
        </Typography>
        <Box sx={{ display: "flex", gap: 2 }}>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black" }}
            onClick={handleOpenCreateTaskModal}
            className="create-task-button"
          >
            Create Task
          </Button>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={handleOpenCreateMeetingModal}
            className="create-meeting-button"
            sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black" }}
          >
            Schedule Meeting
          </Button>
        </Box>
      </Box>

      {/* Swimlane Component */}
      <Swimlane
        columns={columns}
        tasks={tasks}
        groupMembers={groupMembers}
        isLoading={isLoading}
        onTaskMenuOpen={handleTaskMenuOpen}
        getTasksByStatus={(tasks, status) => getTasksByStatus(tasks, status)}
      />

      {/* Meetings Section Component */}
      <MeetingsSection
        meetings={meetings}
        groupMembers={groupMembers}
        isLoading={isLoading}
        onMeetingMenuOpen={handleMeetingMenuOpen}
        onCreateMeeting={handleOpenCreateMeetingModal}
      />

      {/* Task Menu */}
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleTaskMenuClose} TransitionComponent={Fade}>
        <MenuItem onClick={handleMoveToMenuOpen} aria-controls="move-to-menu" aria-haspopup="true">
          <ListItemIcon>
            <ArrowForwardIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Move to</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleEditTask}>
          <ListItemIcon>
            <EditIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Edit Task</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleDeleteTask}>
          <ListItemIcon>
            <DeleteIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>
            {selectedTask && selectedTask.status === "Completed" ? "Complete Task" : "Delete Task"}
          </ListItemText>
        </MenuItem>
      </Menu>

      {/* Move To Submenu */}
      <Menu
        id="move-to-menu"
        anchorEl={moveToMenuAnchorEl}
        open={Boolean(moveToMenuAnchorEl)}
        onClose={handleMoveToMenuClose}
        TransitionComponent={Fade}
      >
        {Object.values(columns).map((column) => (
          <MenuItem
            key={column.id}
            onClick={() => handleMoveTask(column.id)}
            disabled={selectedTask && selectedTask.status === column.id}
          >
            {column.title}
          </MenuItem>
        ))}
      </Menu>

      {/* Meeting Menu */}
      <Menu
        anchorEl={meetingAnchorEl}
        open={Boolean(meetingAnchorEl)}
        onClose={handleMeetingMenuClose}
        TransitionComponent={Fade}
      >
        <MenuItem onClick={handleEditMeeting}>
          <ListItemIcon>
            <EditIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Edit Meeting</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleDeleteMeeting}>
          <ListItemIcon>
            <DeleteIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Delete Meeting</ListItemText>
        </MenuItem>
      </Menu>

      {/* Task Creation/Editing Modal */}
      <Dialog open={openTaskModal} onClose={handleCloseTaskModal} maxWidth="sm" fullWidth TransitionComponent={Fade}>
        <DialogTitle>{currentTask ? "Edit Task" : "Create New Task"}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              autoFocus
              label="Task Title"
              name="taskName"
              value={newTask.taskName}
              onChange={handleTaskInputChange}
              variant="outlined"
              fullWidth
              required
            />

            <TextField
              label="Task Description"
              name="taskDescription"
              value={newTask.taskDescription}
              onChange={handleTaskInputChange}
              variant="outlined"
              multiline
              rows={4}
              fullWidth
              required
            />

            <Grid2 container spacing={2}>
              <Grid2 item xs={12} sm={4}>
                <TextField
                  label="Difficulty (1-10)"
                  name="difficulty"
                  type="number"
                  value={newTask.difficulty}
                  onChange={handleTaskInputChange}
                  variant="outlined"
                  fullWidth
                  InputProps={{
                    inputProps: { min: 1, max: 10 },
                  }}
                  helperText="Rate from 1 (easiest) to 10 (hardest)"
                />
              </Grid2>
              <Grid2 item xs={12} sm={4}>
                <FormControl fullWidth variant="outlined">
                  <InputLabel id="priority-label">Priority</InputLabel>
                  <Select
                    labelId="priority-label"
                    name="priority"
                    value={newTask.priority}
                    onChange={handleTaskInputChange}
                    label="Priority"
                  >
                    <MenuItem value="low">Low</MenuItem>
                    <MenuItem value="medium">Medium</MenuItem>
                    <MenuItem value="high">High</MenuItem>
                  </Select>
                </FormControl>
              </Grid2>
              <Grid2 item xs={12} sm={6}>
                <TextField
                  label="Start Date"
                  name="startDate"
                  type="date"
                  value={newTask.startDate}
                  onChange={handleTaskInputChange}
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                  required
                />
              </Grid2>
              <Grid2 item xs={12} sm={6}>
                <TextField
                  label="Due Date"
                  name="endDate"
                  type="date"
                  value={newTask.endDate}
                  onChange={handleTaskInputChange}
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                  required
                />
              </Grid2>
            </Grid2>

            <FormControl fullWidth variant="outlined" sx={{ mt: 2 }}>
              <InputLabel id="assignee-label">Assigned To</InputLabel>
              <Select
                labelId="assignee-label"
                name="assignTo"
                value={newTask.assignTo}
                onChange={handleTaskInputChange}
                label="Assigned To"
                disabled={loadingMembers}
              >
                <MenuItem value="">
                  <em>Unassigned</em>
                </MenuItem>
                {loadingMembers ? (
                  <MenuItem disabled>
                    <CircularProgress size={20} sx={{ mr: 1 }} /> Loading members...
                  </MenuItem>
                ) : (
                  groupMembers.map((member) => (
                    <MenuItem key={member.id} value={member.id}>
                      <Box sx={{ display: "flex", alignItems: "center" }}>
                        <Avatar sx={{ width: 24, height: 24, mr: 1, bgcolor: "#FFC107" }}>
                          {getMember(groupMembers, member.id).userName?.charAt(0)}
                        </Avatar>
                        {member.userName}
                      </Box>
                    </MenuItem>
                  ))
                )}
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseTaskModal} color="inherit">
            Cancel
          </Button>
          <Button
            onClick={handleSaveTask}
            color="primary"
            variant="contained"
            disabled={!newTask.taskName || !newTask.taskDescription || !newTask.startDate || !newTask.endDate}
          >
            {currentTask ? "Update" : "Create"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Meeting Creation/Editing Modal */}
      <Dialog
        open={openMeetingModal}
        onClose={handleCloseMeetingModal}
        maxWidth="sm"
        fullWidth
        TransitionComponent={Fade}
      >
        <DialogTitle>{currentMeeting ? "Edit Meeting" : "Schedule New Meeting"}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              autoFocus
              label="Meeting Title"
              name="title"
              value={newMeeting.title}
              onChange={handleMeetingInputChange}
              variant="outlined"
              fullWidth
              required
            />

            <TextField
              label="Description"
              name="description"
              value={newMeeting.description}
              onChange={handleMeetingInputChange}
              variant="outlined"
              multiline
              rows={3}
              fullWidth
            />

            <TextField
              label="Date"
              name="date"
              type="date"
              value={newMeeting.date}
              onChange={handleMeetingInputChange}
              InputLabelProps={{ shrink: true }}
              fullWidth
              required
            />

            <Grid2 container spacing={2}>
              <Grid2 item xs={12} sm={6}>
                <TextField
                  label="Start Time"
                  name="startTime"
                  type="time"
                  value={newMeeting.startTime}
                  onChange={handleMeetingInputChange}
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                  required
                />
              </Grid2>
              <Grid2 item xs={12} sm={6}>
                <TextField
                  label="End Time"
                  name="endTime"
                  type="time"
                  value={newMeeting.endTime}
                  onChange={handleMeetingInputChange}
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                  required
                />
              </Grid2>
            </Grid2>

            <FormControl fullWidth>
              <InputLabel id="participants-label">Participants</InputLabel>
              <Select
                labelId="participants-label"
                multiple
                value={newMeeting.participants}
                onChange={handleParticipantChange}
                input={<OutlinedInput label="Participants" />}
                renderValue={(selected) => (
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                    {selected.map((value) => {
                      const member = getMember(groupMembers, value)
                      return (
                        <Chip
                          key={value}
                          label={member.userName}
                          size="small"
                          avatar={<Avatar sx={{ bgcolor: "#FFC107" }}>{member.userName?.charAt(0)}</Avatar>}
                        />
                      )
                    })}
                  </Box>
                )}
              >
                {loadingMembers ? (
                  <MenuItem disabled>
                    <CircularProgress size={20} sx={{ mr: 1 }} /> Loading members...
                  </MenuItem>
                ) : (
                  groupMembers.map((member) => (
                    <MenuItem key={member.id} value={member.id}>
                      <Checkbox checked={newMeeting.participants.indexOf(member.id) > -1} />
                      <ListItemAvatar>
                        <Avatar sx={{ bgcolor: "#FFC107" }}>{member.userName?.charAt(0)}</Avatar>
                      </ListItemAvatar>
                      <ListItemText primary={member.userName} secondary={member.email} />
                    </MenuItem>
                  ))
                )}
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseMeetingModal} color="inherit">
            Cancel
          </Button>
          <Button
            onClick={handleSaveMeeting}
            color="primary"
            variant="contained"
            disabled={!newMeeting.title || !newMeeting.date || !newMeeting.startTime || !newMeeting.endTime}
          >
            {currentMeeting ? "Update" : "Schedule"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar for notifications */}
      {snackbar.open && (
        <Snackbar
          open={true}
          autoHideDuration={4000}
          onClose={handleCloseSnackbar}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          sx={{ "& .MuiSnackbarContent-root": { minWidth: "200px" } }}
        >
          <Alert
            onClose={handleCloseSnackbar}
            severity={snackbar.severity}
            variant="filled"
            sx={{ width: "100%" }}
            elevation={6}
          >
            {snackbar.message}
          </Alert>
        </Snackbar>
      )}
    </div>
  )
}

export default DashBoard
