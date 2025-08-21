"use client"

import { Typography, Paper, Button, Modal, Box, TextField, Avatar } from "@mui/material"
import { useEffect, useState } from "react"
import { useUser } from "../../UserContext"
import crownIcon from "../../icons/crown.svg"
import { useNavigate } from "react-router-dom"
import { refreshAccessToken, getAccessToken } from "../../utils/authUtils"
function TeamSettingsPage({ pathname }) {
  const [members, setMembers] = useState([])
  const [modalOpen, setModalOpen] = useState(false)
  const [newEmail, setNewEmail] = useState("")
  const [addUserStatus, setAddUserStatus] = useState({ message: "", error: false })
  const { userName, currentGroupID, updateUserContext } = useUser()
  const [groupAdmin, setGroupAdmin] = useState("")
  const [currentUserId, ] = useState(localStorage.getItem("userId"))
  const navigate = useNavigate()
  const [processAddUserChanged, setProcessAddUserChanged] = useState(false)

  // New state for user details modal
  const [userDetailsOpen, setUserDetailsOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState(null)

  // New state for leave/delete confirmation modal
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)

  const openAddUserModal = () => {
    setModalOpen(true)
    setNewEmail("")
    setAddUserStatus({ message: "", error: false })
  }

  const closeAddUserModal = () => {
    setModalOpen(false)
  }

  const handlenewEmailChange = (e) => {
    setNewEmail(e.target.value)
  }

  const fetchAddUser = async (token, email, groupId) => {
    const response = await fetch(`http://127.0.0.1:9900/api/group/add/${groupId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ email: email }),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    return await response.json();
  };

  const processAddUser = async () => {
    setProcessAddUserChanged((prev) => !prev);
    if (!newEmail.trim()) {
      setAddUserStatus({ message: "Email cannot be empty", error: true });
      return;
    }

    const token = getAccessToken();

    try {
      const data = await fetchAddUser(token, newEmail, currentGroupID);
      setAddUserStatus({ message: data.message, error: false });

      // Add the new user to the members list without refetching
      const newMember = {
        userName: data.userName || newEmail.split('@')[0], // Use returned username or fallback to email prefix
        email: newEmail,
      };
      setMembers((prev) => [...prev, newMember]);

      // Close modal after successful addition
      setTimeout(() => {
        closeAddUserModal();
      }, 1500);
    } catch (error) {
      if (error.response && error.response.status === 401) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          const newAccessToken = localStorage.getItem("accessToken");
          try {
            const retryData = await fetchAddUser(newAccessToken, newEmail, currentGroupID);
            setAddUserStatus({ message: retryData.message, error: false });

            // Add the new user to the members list
            const newMember = {
              userName: retryData.userName || newEmail.split('@')[0],
              email: newEmail,
            };
            setMembers((prev) => [...prev, newMember]);

            // Close modal after successful addition
            setTimeout(() => {
              closeAddUserModal();
            }, 1500);
          } catch (retryError) {
            console.error("Error adding user after token refresh:", retryError);
            setAddUserStatus({ message: "Failed to add user. Please try again.", error: true });
          }
        }
      } else {
        console.error("Error adding user:", error);
        setAddUserStatus({ message: "Failed to add user. Please try again.", error: true });
      }
    }
  };



  // find admin
  // Function to fetch group data
const fetchGroupData = async (groupId, token) => {
  const response = await fetch(`http://127.0.0.1:9900/api/group/${groupId}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    if (response.status === 401) {
      return { status: 401 };
    }
    throw new Error(`Failed to fetch group data: ${response.status} ${response.statusText}`);
  }

  return await response.json();
};

// Function to fetch group members
const fetchGroupMembers = async (groupId, token) => {
  const response = await fetch(`http://127.0.0.1:9900/api/group/${groupId}/getAllMembers`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch group members: ${response.status} ${response.statusText}`);
  }

  return await response.json();
};

// Main logic inside useEffect to fetch group data and handle token refresh
useEffect(() => {
  const fetchData = async () => {
    const token = getAccessToken();
    try {
      const data = await fetchGroupData(currentGroupID, token);

      if (data.status === 401) {
        // Handle token refresh
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          const newToken = localStorage.getItem("accessToken");
          const retryData = await fetchGroupData(currentGroupID, newToken);
          setGroupAdmin(retryData.admin);
        } else {
          navigate("/login", { state: { from: { pathname: `/groups/${currentGroupID}` } } });
        }
        return;
      }

      setGroupAdmin(data.admin);
    } catch (error) {
      console.error("Error fetching group data:", error);
    }
  };

  if (currentGroupID) {
    fetchData();
  }
}, [currentGroupID, navigate]);

// Main logic to fetch group members and handle token refresh
useEffect(() => {
  const fetchMembers = async () => {
    const token = getAccessToken();
    try {
      const members = await fetchGroupMembers(currentGroupID, token);
      setMembers(members);
    } catch (error) {
      if (error.message.includes("401")) {
        // Handle token refresh if unauthorized
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          const newToken = localStorage.getItem("accessToken");
          try {
            const retryMembers = await fetchGroupMembers(currentGroupID, newToken);
            setMembers(retryMembers);
          } catch (retryError) {
            console.error("Error fetching group members after token refresh:", retryError);
          }
        }
      } else {
        console.error("Error fetching group members:", error);
      }
    }
  };

  if (currentGroupID) {
    fetchMembers();
  }
}, [currentGroupID, processAddUserChanged]);


  const modalStyle = {
    position: "absolute",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: 400,
    bgcolor: "background.paper",
    borderRadius: "8px",
    boxShadow: 24,
    p: 4,
  }

  // Open the confirmation modal instead of immediately processing leave/delete
  const confirmLeaveGroup = () => {
    setLeaveConfirmOpen(true);
  }

  // Process the actual leave/delete action after confirmation
  const sendLeaveGroupRequest = async (groupId, token, isAdmin) => {
    const url = isAdmin
      ? `http://127.0.0.1:9900/api/group/delete/${groupId}`
      : `http://127.0.0.1:9900/api/group/leave/${groupId}`;

    const method = isAdmin ? 'DELETE' : 'POST';

    const response = await fetch(url, {
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }
      throw new Error(`Failed to leave group: ${response.status} ${response.statusText}`);
    }

    return await response.json();
  };

  const processLeaveGroup = async () => {
    setLeaveConfirmOpen(false); // Close the modal first

    const token = getAccessToken();

    try {
      const data = await sendLeaveGroupRequest(currentGroupID, token, currentUserId === groupAdmin);

      if (data.status === 401) {
        // Handle token refresh or redirect to login page if necessary
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          const newToken = getAccessToken();
          const retryData = await sendLeaveGroupRequest(currentGroupID, newToken, currentUserId === groupAdmin);

          console.log(`${userName} successfully left the group:`, retryData);
          updateUserContext({ viewingGroup: false });
          navigate("/groups");
        }
        return;
      }

      console.log(`${userName} successfully left the group:`, data);
      updateUserContext({ viewingGroup: false });
      navigate("/groups");

    } catch (error) {
      console.error("Error leaving group:", error);
    }
  };


  const processUserClick = async (member) => {
    // console.log(member.userId)
    const fetchUserDetails = async (token) => {
      const response = await fetch(`http://127.0.0.1:9900/api/profile/${member.userId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }

      const userData = await response.json();
      setUserDetailsOpen(true);
      console.log('User details:', userData);
      setSelectedUser(userData);
    };

    try {
      const accessToken = localStorage.getItem("accessToken");
      await fetchUserDetails(accessToken);
    } catch (error) {
      if (error.response && error.response.status === 401) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          try {
            const newAccessToken = localStorage.getItem("accessToken");
            await fetchUserDetails(newAccessToken);
          } catch (retryError) {
            console.error("Retry error after token refresh:", retryError);
          }
        }
      } else {
        console.error('Error fetching user details:', error);
      }
    }
  };


  // Function to close the user details modal
  const closeUserDetailsModal = () => {
    setUserDetailsOpen(false);
    setSelectedUser(null);
  };

  // Function to generate avatar text
  const getAvatarText = (user) => {
    if (user.nameFirst && user.nameLast) {
      return `${user.nameFirst.charAt(0).toUpperCase()}${user.nameLast.charAt(0).toUpperCase()}`;
    } else {
      return user.userName.charAt(0).toUpperCase();
    }
  };
  const sendGroupActionRequest = async (url, body) => {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      console.error("No access token found");
      return;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`HTTP error! Status: ${response.status}, Message: ${errorData?.message || 'Failed to perform action'}`);
    }

    return await response.json();
  };

  // Manage ownership transfer
  const manageTransferOwnership = (member) => {
    const url = `http://127.0.0.1:9900/api/group/transferLeadership/${currentGroupID}`;
    const body = { newAdmin: member._id };

    sendGroupActionRequest(url, body)
      .then(data => {
        console.log("Ownership transferred successfully:", data);
        setGroupAdmin(member._id);
      })
      .catch(error => {
        console.error("Error transferring ownership:", error);
      });
  };

  // Manage member kick
  const manageKickMember = (member) => {
    const url = `http://127.0.0.1:9900/api/group/kick/${currentGroupID}`;
    const body = { kickedMember: member._id };

    sendGroupActionRequest(url, body)
      .then(data => {
        setProcessAddUserChanged(prev => !prev);
        console.log("Member kicked successfully:", data);
        setMembers(prevMembers => prevMembers.filter(m => m._id !== member._id));
        closeUserDetailsModal();
      })
      .catch(error => {
        console.error("Error kicking member:", error);
      });
  };


  return (
    <div className="subpage-container">
      <div className="subpage-title" style={{ flexDirection: "row", display: "flex", justifyContent: "space-between" }}>
        <Typography variant="h4">Team Settings</Typography>
        <div style={{display: "flex", gap: "10px"}}>
          <Button
            variant="contained"
            onClick={confirmLeaveGroup} // Changed to open confirm modal
            sx={{ backgroundColor: "#EB4746", "&:hover": { backgroundColor: "#red" }, color: "black" }}
          >
            {currentUserId === groupAdmin ? "Delete and Leave Group" : "Leave Group"}
          </Button>
          <Button
            variant="contained"
            onClick={openAddUserModal}
            sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black" }}
          >
            Add User
          </Button>
        </div>
      </div>

      <Paper elevation={3} sx={{ padding: "20px", marginBottom: "0px", backgroundColor: "#fff" }}>
        <Typography variant="body1" sx={{ marginBottom: "10px" }}>
          Members
        </Typography>
        <div style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", gap: "10px" }}>
          {members.map((member, index) => (
            <Button onClick={() => processUserClick(member)} key={index} sx={{ minWidth: "unset", padding: "0px", marginRight: "0px", textTransform: "none" }}>
              <Paper
                elevation={2}
                sx={{
                  padding: "7px",
                  width: "auto",
                  height: "auto",
                  display: "flex",
                  justifyContent: "space-evenly",
                  flexDirection: "column",
                  alignItems: "center",
                  backgroundColor: "#FFEBAB",
                }}
              >

               <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  {groupAdmin === member.userId && (
                    <div
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        background: "#a3d884",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center"
                      }}
                    >
                      <img src={crownIcon} alt="Admin" width={12} height={12} />
                    </div>
                  )}
                  <Typography sx={{ fontSize: "0.7rem", fontWeight: "bold" }}>@{member.userName}</Typography>
                  {currentUserId === member.userId && <Typography sx={{ fontSize: "0.8rem", color: "#fe464b", fontWeight: "bold"}}>(you)</Typography>}
                </div>
                <Typography sx={{ fontSize: "0.8rem", color: "text.secondary" }}>{member.email}</Typography>
              </Paper>
            </Button>
          ))}
        </div>
      </Paper>

      {/* Add User Modal */}
      <Modal
        open={modalOpen}
        onClose={closeAddUserModal}
        aria-labelledby="add-user-modal"
        aria-describedby="modal-to-add-new-user"
      >
        <Box sx={modalStyle}>
          <Typography id="add-user-modal" variant="h6" component="h2" sx={{ mb: 2 }}>
            Add User to Team
          </Typography>
          <TextField
            fullWidth
            label="Email"
            variant="outlined"
            value={newEmail}
            onChange={handlenewEmailChange}
            placeholder="Enter email"
            sx={{ mb: 2 }}
            autoFocus
          />
          {addUserStatus.message && (
            <Typography
              variant="body2"
              sx={{
                mb: 2,
                color: addUserStatus.error ? "error.main" : "success.main",
              }}
            >
              {addUserStatus.message}
            </Typography>
          )}
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 2 }}>
            <Button onClick={closeAddUserModal} variant="outlined" color="error">
              Cancel
            </Button>
            <Button
              onClick={processAddUser}
              variant="contained"
              sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black"}}
            >
              Add User
            </Button>
          </Box>
        </Box>
      </Modal>

      {/* User Details Modal */}
      <Modal
        open={userDetailsOpen}
        onClose={closeUserDetailsModal}
        aria-labelledby="user-details-modal"
        aria-describedby="modal-to-display-user-details"
      >
        <Box sx={modalStyle}>
          {selectedUser && (
            <>
              <Box sx={{ display: "flex", alignItems: "center", mb: 3 }}>
                <Avatar
                  sx={{
                    width: 64,
                    height: 64,
                    bgcolor: "#ffc007",
                    color: "#000",
                    mr: 2,
                    fontSize: "1.5rem"
                  }}
                >
                  {getAvatarText(selectedUser)}
                </Avatar>
                <Box>
                  <Typography variant="h6" component="h2">
                    {selectedUser.nameFirst && selectedUser.nameLast
                      ? `${selectedUser.nameFirst} ${selectedUser.nameLast}`
                      : `@${selectedUser.userName}`
                    }

                    <span>
                      { groupAdmin === selectedUser._id && (
                      <span style={{ marginLeft: "8px" }}>
                        <img
                          src={crownIcon}
                          alt="Admin"
                          width={16}
                          height={16}
                          style={{ display: "inline", verticalAlign: "middle" }}
                        />
                      </span>)}
                      <Typography
                        variant="body2"
                        sx={{
                          ml: 1,
                          mt: 1,
                          backgroundColor: groupAdmin === selectedUser._id ? "#a3d884" : "#FFEBAC",
                          display: "inline-block",
                          px: 1,
                          py: 0.5,
                          borderRadius: 1
                        }}
                        >
                        {groupAdmin === selectedUser._id ? "Team Admin" : "Team Member" }
                      </Typography>
                    </span>
                  </Typography>

                  <Typography variant="body2" color="text.secondary">
                    @{selectedUser.userName}
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                    <strong></strong> {selectedUser.email}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{display: "flex", justifyContent: "center", alignItems: "center"}}>
                {selectedUser.skills && selectedUser.skills.length > 0 && (
                  <Typography variant="body2" sx={{ mb: 0.5, backgroundColor: "#D1E8FF", alignSelf: "center", p: "10px", borderRadius: "7px"}}>
                    <strong>Skills:</strong> {selectedUser.skills.join(", ")}
                  </Typography>
                )}
              </Box>

              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 2, mt: 2 }}>
                {groupAdmin === currentUserId && groupAdmin !== selectedUser._id &&
                (<div style={{display: "flex", gap: "5px"}}>
                  <Button
                    onClick={() => manageKickMember(selectedUser)}
                    variant={"contained"}
                    sx={{ backgroundColor: "#EB4746", color: "black", fontSize: "0.6rem" }}
                  >
                    Kick Member
                  </Button>
                  <Button onClick={() => manageTransferOwnership(selectedUser)} variant={"contained"} sx={{ backgroundColor: "#EB4746", color: "black", fontSize: "0.6rem" }}>
                    Transfer Ownership
                  </Button>
                </div>)}
                <Button
                  onClick={closeUserDetailsModal}
                  variant={"contained"}
                  sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black" }}
                >
                  Close
                </Button>
              </Box>
            </>
          )}
        </Box>
      </Modal>

      {/* New Leave/Delete Confirmation Modal */}
      <Modal
        open={leaveConfirmOpen}
        onClose={() => setLeaveConfirmOpen(false)}
        aria-labelledby="leave-confirm-modal"
        aria-describedby="modal-to-confirm-leaving-group"
      >
        <Box sx={modalStyle}>
          <Typography id="leave-confirm-modal" variant="h6" component="h2" sx={{ mb: 2 }}>
            {currentUserId === groupAdmin ? "Delete Group Confirmation" : "Leave Group Confirmation"}
          </Typography>
          <Typography variant="body1" sx={{ mb: 3 }}>
            {currentUserId === groupAdmin
              ? "Are you sure you want to delete this group? This action cannot be undone and will remove the group for all members."
              : "Are you sure you want to leave this group? You will need to be invited again to rejoin."}
          </Typography>
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 2 }}>
            <Button
              onClick={processLeaveGroup}
              variant="contained"
              sx={{ backgroundColor: "#EB4746", "&:hover": { backgroundColor: "#d13030" }, color: "black" }}
            >
              {currentUserId === groupAdmin ? "Delete Group" : "Leave Group"}
            </Button>
            <Button
              onClick={() => setLeaveConfirmOpen(false)}
              variant="contained"
              sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black" }}
            >
              Cancel
            </Button>
          </Box>
        </Box>
      </Modal>
    </div>
  )
}

export default TeamSettingsPage