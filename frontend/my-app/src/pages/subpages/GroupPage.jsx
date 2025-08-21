"use client"

import "./SubPages.css"
import {
  Typography,
  Paper,
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
} from "@mui/material"
import { useNavigate } from "react-router-dom"
import { useActiveGroup } from "../HomePage" // Import the context hook
import { useEffect, useState } from "react"
import { useLocation } from "react-router-dom"
import { useUser } from "../../UserContext"
import { getAccessToken, refreshAccessToken } from "../../utils/authUtils"

function GroupPage() {
  const {updateUserContext } = useUser()
  const location = useLocation()
  const [, setGroupNames] = useState([])
  const [, setGroupIDs] = useState([])
  const [groups, setGroups] = useState([])
  const [groupsExist, setGroupsExist] = useState(true)
  // New state for modal
  const [openModal, setOpenModal] = useState(false)
  const [inviteLink, setInviteLink] = useState("")
  const [newGroupName, setNewGroupName] = useState("")
  const [modalMode, setModalMode] = useState("") // 'create' or 'join'
  const [groupsUpdated, setGroupsUpdated] = useState(false)
  const [serverError, setServerError] = useState(false)
  // const { viewingGroup, currentGroupID } = useUser()

  const navigate = useNavigate()
  const { setActiveGroup } = useActiveGroup()
  useEffect(() => {
    const fetchGroups = async (token) => {
      const response = await fetch("http://127.0.0.1:9900/api/groups", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Error: ${response.status}`);
      }

      return await response.json();
    };

    const handleFetchGroups = async () => {
      const token = getAccessToken();

      try {
        const data = await fetchGroups(token);
        setGroups(data);
        setGroupsExist(data.length !== 0);
        setGroupNames(data.map((group) => group.name));
        setGroupIDs(data.map((group) => group._id));
        setServerError(false);
      } catch (error) {
        if (error.response && error.response.status === 401) {
          const refreshed = await refreshAccessToken();
          if (refreshed) {
            try {
              const newAccessToken = localStorage.getItem("accessToken");
              const retryData = await fetchGroups(newAccessToken);
              setGroups(retryData);
              setGroupsExist(retryData.length !== 0);
              setGroupNames(retryData.map((group) => group.name));
              setGroupIDs(retryData.map((group) => group._id));
              setServerError(false);
            } catch (retryError) {
              console.error("Error fetching groups after token refresh:", retryError);
              setServerError(true);
            }
          }
        } else {
          console.error("Fetch error:", error);
          setServerError(true);
        }
      }
    };

    handleFetchGroups();
  }, [location.pathname, groupsUpdated]);

  const handleGroupClick = (group, groupID) => {
    localStorage.setItem("groupName",group.groupName)
    // Set the active group in context
    setActiveGroup(groupID)
    updateUserContext({ viewingGroup: true });
    // Navigate to tasks page or any default group page
    navigate(`${groupID}/notifications`)
  }

  // New modal handlers
  const handleOpenModal = () => {
    setOpenModal(true)
  }

  const handleCloseModal = () => {
    setOpenModal(false)
    setInviteLink("")
    setNewGroupName("")
    setModalMode("")
  }

  const handleCreateGroup = async () => {
    const createGroup = async (token) => {
      const response = await fetch("http://127.0.0.1:9900/api/group/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          groupName: newGroupName,
        }),
      });

      if (!response.ok) {
        throw new Error(`Error: ${response.status}`);
      }

      return await response.json();
    };

    try {
      const token = getAccessToken();
      await createGroup(token);
      setGroupsUpdated((prev) => !prev);
      handleCloseModal();
    } catch (error) {
      if (error.response && error.response.status === 401) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          try {
            const newAccessToken = localStorage.getItem("accessToken");
            await createGroup(newAccessToken);
            setGroupsUpdated((prev) => !prev);
            handleCloseModal();
          } catch (retryError) {
            console.error("Retry error after token refresh:", retryError);
          }
        }
      } else {
        console.error("Fetch error:", error);
      }
    }
  };

  const handleJoinGroup = () => {
    // Placeholder for group joining logic
    handleCloseModal()
  }

  return (
    <div className="subpage-container">
      <div
        className="subpage-title"
        style={{
          display: "flex",
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Typography variant="h4">Groups</Typography>
        <Button
          variant="contained"
          onClick={handleOpenModal}
          sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black" }}
        >
          New Group
        </Button>
      </div>
      {serverError && (
        <Paper
          elevation={3}
          sx={{
            p: 3,
            mb: 3,
            backgroundColor: "#ffebee",
            border: "1px solid #ef9a9a",
          }}
        >
          <Typography variant="h6" color="error" gutterBottom>
            Server Connection Error
          </Typography>
          <Typography variant="body1">
            Unable to connect to the backend server. Please make sure the server is running at http://127.0.0.1:9900.
          </Typography>
          <Box sx={{ mt: 2 }}>
            <Button variant="outlined" color="error" onClick={() => window.location.reload()}>
              Retry Connection
            </Button>
          </Box>
        </Paper>
      )}
      {!groupsExist && <Typography>No groups currently exist. Click "New Group" to create/join a group.</Typography>}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
          gap: 3,
          maxWidth: "1200px",
        }}
      >
        {groups.map((group, index) => (
          <Paper
            onClick={() => handleGroupClick(group, group._id)}
            key={index}
            elevation={2}
            sx={{
              p: 3,
              position: "relative",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              height: 150,
              cursor: "pointer",
              transition: "transform 0.2s, box-shadow 0.2s",
              "&:hover": {
                transform: "translateY(-5px)",
                boxShadow: 3,
              },
              backgroundColor: "#FEE7AA",
            }}
          >
            <Typography>{group.groupName || group.name || "Unnamed Group"}</Typography>
          </Paper>
        ))}
      </Box>

      {/* Modal for New Group */}
      <Dialog open={openModal} onClose={handleCloseModal}>
        <DialogTitle>New Group</DialogTitle>
        <DialogContent>
          {modalMode === "" ? (
            <Box sx={{ mt: 2 }}>
              <Button fullWidth variant="contained" onClick={() => setModalMode("create")} sx={{ mb: 2, backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black" }}>
                Create New Group
              </Button>
            </Box>
          ) : modalMode === "create" ? (
            <div>
              <TextField
                autoFocus
                margin="dense"
                label="Group Name"
                fullWidth
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
              />
            </div>
          ) : (
            <TextField
              autoFocus
              margin="dense"
              label="Paste Invitation Link"
              fullWidth
              value={inviteLink}
              onChange={(e) => setInviteLink(e.target.value)}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseModal}>Cancel</Button>
          {modalMode === "create" && (
            <Button onClick={handleCreateGroup} disabled={!newGroupName}>
              Create
            </Button>
          )}
          {modalMode === "join" && (
            <Button onClick={handleJoinGroup} disabled={!inviteLink}>
              Join
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </div>
  )
}

export default GroupPage