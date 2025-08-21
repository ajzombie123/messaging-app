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
  Button,
  CircularProgress,
  Grid,
} from "@mui/material"
import MoreVertIcon from "@mui/icons-material/MoreVert"
import AccessTimeIcon from "@mui/icons-material/AccessTime"
import AddIcon from "@mui/icons-material/Add"
import { getAvatarForMember, getMember } from "../utils/TaskUtils"

/**
 * MeetingsSection component for displaying upcoming meetings
 *
 * @param {Object} props - Component props
 * @param {Array} props.meetings - Array of meetings
 * @param {Array} props.groupMembers - Array of group members
 * @param {boolean} props.isLoading - Loading state
 * @param {Function} props.onMeetingMenuOpen - Function to handle opening meeting menu
 * @param {Function} props.onCreateMeeting - Function to handle creating a new meeting
 * @returns {React.ReactElement} MeetingsSection component
 */
const MeetingsSection = ({
  meetings = [],
  groupMembers = [],
  isLoading = false,
  onMeetingMenuOpen,
  onCreateMeeting,
}) => {
  return (
    <Box sx={{ mt: 4 }}>
      <Typography variant="h5" component="h2" fontWeight="medium" sx={{ mb: 2, display: "flex", alignItems: "center" }}>
        Upcoming Meetings
        <Chip label={meetings.length} size="small" color="primary" sx={{ ml: 1 }} />
      </Typography>

      {isLoading ? (
        <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100px" }}>
          <CircularProgress />
        </Box>
      ) : meetings.length > 0 ? (
        <Grid container spacing={2}>
          {meetings.map((meeting) => (
            <Grid item xs={12} md={4} key={meeting._id || meeting.id}>
              <Card elevation={2}>
                <CardHeader
                  title={
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <Typography variant="subtitle1">{meeting.title || "Meeting"}</Typography>
                      <IconButton size="small" onClick={(e) => onMeetingMenuOpen(e, meeting)}>
                        <MoreVertIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  }
                  subheader={
                    <Box sx={{ mt: 1 }}>
                      <Chip
                        icon={<AccessTimeIcon fontSize="small" />}
                        label={`${meeting.date} • ${meeting.startTime} - ${meeting.endTime}`}
                        size="small"
                        variant="outlined"
                        sx={{ fontSize: "0.7rem", height: 20 }}
                      />
                    </Box>
                  }
                />
                <CardContent>
                  <Typography variant="body2" sx={{ mb: 2 }}>
                    {meeting.agenda || meeting.description || "No agenda provided"}
                  </Typography>

                  <Box sx={{ mt: 2 }}>
                    <Typography
                      variant="subtitle2"
                      color="text.primary"
                      sx={{ display: "flex", alignItems: "center", mb: 1 }}
                    >
                      Participants
                      {meeting.participants && meeting.participants.length > 0 && (
                        <Chip
                          label={meeting.participants.length}
                          size="small"
                          color="primary"
                          sx={{ ml: 1, height: 20, fontSize: "0.7rem" }}
                        />
                      )}
                    </Typography>

                    {meeting.participants && meeting.participants.length > 0 ? (
                      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
                        {meeting.participants.map((participantId) => {
                          const member = getMember(groupMembers, participantId)
                          return (
                            <Box
                              key={participantId}
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                              }}
                            >
                              <Avatar
                                sx={{
                                  width: 24,
                                  height: 24,
                                  bgcolor: "#FFC107",
                                  fontSize: "0.75rem",
                                }}
                              >
                                {getAvatarForMember(member)}
                              </Avatar>
                              <Typography variant="body2">{member.userName}</Typography>
                            </Box>
                          )
                        })}
                      </Box>
                    ) : (
                      <Typography variant="body2" color="text.secondary" sx={{ fontStyle: "italic" }}>
                        No participants added
                      </Typography>
                    )}
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      ) : (
        <Paper sx={{ p: 3, textAlign: "center", color: "text.secondary" }}>
          <Typography variant="body1" sx={{ mb: 2 }}>
            No meetings scheduled
          </Typography>
          <Button variant="outlined" startIcon={<AddIcon />} onClick={onCreateMeeting}>
            Schedule a Meeting
          </Button>
        </Paper>
      )}
    </Box>
  )
}

export default MeetingsSection
