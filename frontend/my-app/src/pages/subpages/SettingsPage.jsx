import { useEffect, useState } from 'react';
import { Paper, Typography, Button, Avatar, Modal, Box, TextField, Stack, Checkbox, FormControlLabel, FormGroup, Chip, Alert, Tabs, Tab } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { useUser } from '../../UserContext';
import {refreshAccessToken} from "../../utils/authUtils"

function SettingsPage({ pathname, user }) {
  const navigate = useNavigate();
  const userData = useUser();
  const nameFirst = userData.nameFirst
  const nameLast = userData.nameLast
  const userName = userData.userName
  const email = userData.email
  const [userSkills, setUserSkills] = useState([]);

  // State for modal
  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    userName: userName,
    newNameFirst: nameFirst,
    newNameLast: nameLast,
    newUserName: userName
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  // Skills modal state
  const [skillsModalOpen, setSkillsModalOpen] = useState(false);
  const [selectedHardSkills, setSelectedHardSkills] = useState([]);
  const [selectedSoftSkills, setSelectedSoftSkills] = useState([]);
  const [skillsUpdateStatus, setSkillsUpdateStatus] = useState({ success: false, message: "" });
  const [skillsUpdateLoading, setSkillsUpdateLoading] = useState(false);
  const [activeTab, setActiveTab] = useState(0);

  // Lists of available skills to choose from
  const availableHardSkills = [
    "JavaScript", "React", "Node.js", "Python", "Java", "C#", "C++",
    "TypeScript", "HTML", "CSS", "SQL", "MongoDB", "AWS", "Azure",
    "Docker", "Kubernetes", "Git", "PHP", "Laravel", "WordPress",
    "Flutter", "React Native", "Angular", "Vue.js", "Express", "Django",
    "Flask", "Spring Boot", "Ruby on Rails", "Unity", "Swift", "Kotlin"
  ];

  const availableSoftSkills = [
    "Communication", "Teamwork", "Problem Solving", "Time Management",
    "Critical Thinking", "Leadership", "Adaptability", "Creativity",
    "Emotional Intelligence", "Conflict Resolution", "Decision Making",
    "Negotiation", "Public Speaking", "Active Listening", "Empathy",
    "Mentoring", "Networking", "Patience", "Flexibility", "Organization"
  ];

  const handleModalOpen = () => setModalOpen(true);
  const handleModalClose = () => {
    setModalOpen(false);
    setError("");
  };

  const handleSkillsModalOpen = () => {
    // Sort user skills into hard and soft categories for the UI
    const hardSkills = userSkills.filter(skill => availableHardSkills.includes(skill));
    const softSkills = userSkills.filter(skill => availableSoftSkills.includes(skill));

    setSelectedHardSkills(hardSkills);
    setSelectedSoftSkills(softSkills);
    setSkillsModalOpen(true);
    setSkillsUpdateStatus({ success: false, message: "" });
  };

  const handleSkillsModalClose = () => {
    setSkillsModalOpen(false);
    setSkillsUpdateStatus({ success: false, message: "" });
  };

  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value
    });
  };

  const handleHardSkillChange = (skill) => {
    setSelectedHardSkills(prev => {
      // If skill is already selected, remove it
      if (prev.includes(skill)) {
        return prev.filter(s => s !== skill);
      }
      // If skill is not selected and we have less than 4 skills, add it
      else if (prev.length < 4) {
        return [...prev, skill];
      }
      // If already 4 skills are selected, don't add more
      return prev;
    });
  };

  const handleSoftSkillChange = (skill) => {
    setSelectedSoftSkills(prev => {
      // If skill is already selected, remove it
      if (prev.includes(skill)) {
        return prev.filter(s => s !== skill);
      }
      // If skill is not selected and we have less than 4 skills, add it
      else if (prev.length < 4) {
        return [...prev, skill];
      }
      // If already 4 skills are selected, don't add more
      return prev;
    });
  };
  const performUpdateProfile = async (token) => {
    const response = await fetch("http://127.0.0.1:9900/api/profile/updateDetails", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(formData),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Failed to update profile");
    }

    const { updateUserContext } = userData;
    if (updateUserContext) {
      updateUserContext({
        userName: formData.newUserName,
        nameFirst: formData.newNameFirst,
        nameLast: formData.newNameLast,
      });
    }

    handleModalClose();
    navigate("/login", {
      state: { message: "Profile updated successfully. Please log in again." },
    });

    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("userName");
    localStorage.removeItem("nameFirst");
    localStorage.removeItem("nameLast");
    localStorage.removeItem("email");
    localStorage.removeItem("userId");
    localStorage.removeItem("viewingGroup");
    localStorage.removeItem("currentGroupID");
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");
    try {
      const accessToken = localStorage.getItem("accessToken");
      await performUpdateProfile(accessToken);
    } catch (error) {
      if (error.response && error.response.status === 401) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          try {
            const newAccessToken = localStorage.getItem("accessToken");
            await performUpdateProfile(newAccessToken);
          } catch (retryError) {
            console.error("Retry error after token refresh:", retryError);
            setError(retryError.message);
          }
        }
      } else {
        console.error("Error updating profile:", error);
        setError(error.message);
      }
    } finally {
      setIsLoading(false);
    }
  };


  // Replace your existing processEditProfile function
  const processEditProfile = () => {
    handleModalOpen();
  };

  // Modal style
  const modalStyle = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: 400,
    bgcolor: 'background.paper',
    boxShadow: 24,
    p: 4,
    borderRadius: 2
  };

  // Skills modal style - making it wider and scrollable
  const skillsModalStyle = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: 600,
    maxHeight: '80vh',
    bgcolor: 'background.paper',
    boxShadow: 24,
    p: 4,
    borderRadius: 2,
    overflow: 'auto'
  };

  // fetch skills
  useEffect(() => {
    const fetchProfileData = async (token) => {
      const response = await fetch("http://127.0.0.1:9900/api/profile", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        console.error("Failed to fetch user profile", response.status);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data && data.skills) {
        if (Array.isArray(data.skills)) {
          setUserSkills(data.skills);
        } else if (data.skills.hardSkills && data.skills.softSkills) {
          setUserSkills([...data.skills.hardSkills, ...data.skills.softSkills]);
        } else {
          setUserSkills([]);
        }
      } else {
        setUserSkills([]);
      }
    };

    const fetchUserProfile = async () => {
      try {
        const accessToken = localStorage.getItem("accessToken");
        await fetchProfileData(accessToken);
      } catch (error) {
        if (error.response && error.response.status === 401) {
          const refreshed = await refreshAccessToken();
          if (refreshed) {
            try {
              const newAccessToken = localStorage.getItem("accessToken");
              await fetchProfileData(newAccessToken);
            } catch (retryError) {
              console.error("Error fetching user profile after token refresh:", retryError);
            }
          }
        } else {
          console.error("Error fetching user profile:", error);
        }
      }
    };

    fetchUserProfile();
  }, []);

  const updateSkills = async () => {
    setSkillsUpdateLoading(true);

    const updatedSkills = [...selectedHardSkills, ...selectedSoftSkills];
    console.log(updatedSkills);

    const performUpdateSkills = async (token) => {
      const response = await fetch("http://127.0.0.1:9900/api/profile/updateSkills", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ skills: updatedSkills }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to update skills");
      }


      setSkillsUpdateStatus({
        success: true,
        message: "Skills updated successfully!",
      });

      setUserSkills([...selectedHardSkills, ...selectedSoftSkills]);

      // Close modal after a delay to show success message
      setTimeout(() => {
        handleSkillsModalClose();
      }, 1500);
    };

    try {
      const accessToken = localStorage.getItem("accessToken");
      await performUpdateSkills(accessToken);
    } catch (error) {
      if (error.response && error.response.status === 401) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          try {
            const newAccessToken = localStorage.getItem("accessToken");
            await performUpdateSkills(newAccessToken);
          } catch (retryError) {
            console.error("Retry error after token refresh:", retryError);
            setSkillsUpdateStatus({
              success: false,
              message: retryError.message || "Error updating skills after token refresh.",
            });
          }
        }
      } else {
        console.error("Error updating skills:", error);
        setSkillsUpdateStatus({
          success: false,
          message: error.message || "Error updating skills. Please try again.",
        });
      }
    } finally {
      setSkillsUpdateLoading(false);
    }
  };

  // Get hard skills from the combined array
  const hardSkills = userSkills.filter(skill => availableHardSkills.includes(skill));

  // Get soft skills from the combined array
  const softSkills = userSkills.filter(skill => availableSoftSkills.includes(skill));

  return (
    <div className="subpage-container">
      <div className="subpage-header" style={{marginBottom: "20px"}}>
        <Typography variant="h4">Settings</Typography>
      </div>

      <Paper elevation={3} sx={{ padding: "20px", marginBottom: "20px", backgroundColor: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: "20px" }}>
          <div
            style={{
              width: "80px",
              height: "80px",
              borderRadius: "50%",
              backgroundColor: "#f0f0f0",
              marginRight: "20px",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              overflow: "hidden",
            }}
          >
            {user?.profileImage ? (
              <img
                src={user.profileImage || "/placeholder.svg"}
                alt="Profile"
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <Avatar
                sx={{
                  width: "100%",
                  height: "100%",
                  bgcolor: "#FFC107" // Matches honey theme
                }}
              >
              {nameFirst && nameLast ?
                nameFirst.charAt(0).toLocaleUpperCase() + nameLast.charAt(0).toLocaleUpperCase() :
              'U'}
              </Avatar>
            )}
          </div>
          <div>
            <Typography variant="h5">{nameFirst} {nameLast}</Typography>
            <Typography variant="h6">{"@" + userName}</Typography>
            <Typography variant="body1" color="textSecondary">
              {email}
            </Typography>
          </div>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <Button onClick={processEditProfile} variant="contained" size="small"
          sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black"}}>
            Edit Profile
          </Button>
        </div>
      </Paper>

      <Paper elevation={3} sx={{ padding: "20px", marginBottom: "20px", backgroundColor: "#fff" }}>
        <Typography variant="h6">Your Skills</Typography>
        <Typography sx={{marginBottom: "10px", color: "grey"}} variant="body2">
          These will be used by our AI to create the most efficient groupwork experience
        </Typography>

        {/* Hard Skills Section */}
        <Typography variant="subtitle1" sx={{ mt: 2, fontWeight: 'medium' }}>Hard Skills</Typography>
        <Paper elevation={1} sx={{flexWrap: "wrap", border:"0.5px solid #CCCCCC", mb: "20px", mt: "10px", p: "10px", display: "flex", gap: "10px"}}>
          {hardSkills && hardSkills.length > 0 ? (
            hardSkills.map((skill) => (
              <Paper key={skill} sx={{p: "10px", backgroundColor: "#FFEBAC"}}>{skill}</Paper>
            ))
          ) : (
            <Typography variant="body2" color="text.secondary">No hard skills selected yet</Typography>
          )}
        </Paper>

        {/* Soft Skills Section */}
        <Typography variant="subtitle1" sx={{ mt: 2, fontWeight: 'medium' }}>Soft Skills</Typography>
        <Paper elevation={1} sx={{flexWrap: "wrap", border:"0.5px solid #CCCCCC", mb: "20px", mt: "10px", p: "10px", display: "flex", gap: "10px"}}>
          {softSkills && softSkills.length > 0 ? (
            softSkills.map((skill) => (
              <Paper key={skill} sx={{p: "10px", backgroundColor: "#D1E8FF"}}>{skill}</Paper>
            ))
          ) : (
            <Typography variant="body2" color="text.secondary">No soft skills selected yet</Typography>
          )}
        </Paper>

        <Button variant="contained" size="small" onClick={handleSkillsModalOpen}
         sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black"}}>
          Edit Skills
        </Button>
      </Paper>

      {/* Edit Profile Modal */}
      <Modal
        open={modalOpen}
        onClose={handleModalClose}
        aria-labelledby="edit-profile-modal"
      >
        <Box sx={modalStyle}>
          <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
            Edit Profile
          </Typography>

          {error && (
            <Typography color="error" sx={{ mb: 2 }}>
              {error}
            </Typography>
          )}

          <form onSubmit={handleUpdateProfile}>
            <Stack spacing={2}>
              <TextField
                label="New Username"
                name="newUserName"
                value={formData.newUserName}
                onChange={handleInputChange}
                fullWidth
                required
              />
              <TextField
                label="New First Name"
                name="newNameFirst"
                value={formData.newNameFirst}
                onChange={handleInputChange}
                fullWidth
                required
              />
              <TextField
                label="New Last Name"
                name="newNameLast"
                value={formData.newNameLast}
                onChange={handleInputChange}
                fullWidth
                required
              />
              <TextField
                label="Email"
                value={email}
                disabled
                fullWidth
                helperText="Email cannot be changed"
              />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2 }}>
                <Button
                  variant="outlined"
                  onClick={handleModalClose}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  disabled={isLoading}
                >
                  {isLoading ? 'Updating...' : 'Update Profile'}
                </Button>
              </Box>
            </Stack>
          </form>
        </Box>
      </Modal>

      {/* Skills Selection Modal */}
      <Modal
        open={skillsModalOpen}
        onClose={handleSkillsModalClose}
        aria-labelledby="skills-modal"
      >
        <Box sx={skillsModalStyle}>
          <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
            Select Your Skills
          </Typography>

          <Tabs value={activeTab} onChange={handleTabChange} sx={{ mb: 3 }}>
            <Tab label="Hard Skills" />
            <Tab label="Soft Skills" />
          </Tabs>

          {/* Status message */}
          {skillsUpdateStatus.message && (
            <Alert
              severity={skillsUpdateStatus.success ? "success" : "error"}
              sx={{ mb: 2 }}
            >
              {skillsUpdateStatus.message}
            </Alert>
          )}

          {/* Hard Skills Tab */}
          {activeTab === 0 && (
            <>
              {/* Counter for selected hard skills */}
              <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="body2">
                  Selected: {selectedHardSkills.length}/4
                </Typography>
                {selectedHardSkills.length === 4 && (
                  <Typography variant="body2" color="warning.main">
                    Maximum limit reached
                  </Typography>
                )}
              </Box>

              {/* Display selected hard skills as chips */}
              {selectedHardSkills.length > 0 && (
                <Box sx={{ mb: 3, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {selectedHardSkills.map(skill => (
                    <Chip
                      key={skill}
                      label={skill}
                      onDelete={() => handleHardSkillChange(skill)}
                      color="primary"
                      sx={{ bgcolor: "#FFEBAC", color: "black" }}
                    />
                  ))}
                </Box>
              )}

              {/* Hard skills selection grid */}
              <Typography variant="subtitle2" sx={{ mb: 1, mt: 2 }}>
                Available Hard Skills:
              </Typography>
              <FormGroup sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1 }}>
                {availableHardSkills.map((skill) => (
                  <FormControlLabel
                    key={skill}
                    control={
                      <Checkbox
                        checked={selectedHardSkills.includes(skill)}
                        onChange={() => handleHardSkillChange(skill)}
                        disabled={!selectedHardSkills.includes(skill) && selectedHardSkills.length >= 4}
                      />
                    }
                    label={skill}
                  />
                ))}
              </FormGroup>
            </>
          )}

          {/* Soft Skills Tab */}
          {activeTab === 1 && (
            <>
              {/* Counter for selected soft skills */}
              <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="body2">
                  Selected: {selectedSoftSkills.length}/4
                </Typography>
                {selectedSoftSkills.length === 4 && (
                  <Typography variant="body2" color="warning.main">
                    Maximum limit reached
                  </Typography>
                )}
              </Box>

              {/* Display selected soft skills as chips */}
              {selectedSoftSkills.length > 0 && (
                <Box sx={{ mb: 3, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {selectedSoftSkills.map(skill => (
                    <Chip
                      key={skill}
                      label={skill}
                      onDelete={() => handleSoftSkillChange(skill)}
                      color="primary"
                      sx={{ bgcolor: "#D1E8FF", color: "black" }}
                    />
                  ))}
                </Box>
              )}

              {/* Soft skills selection grid */}
              <Typography variant="subtitle2" sx={{ mb: 1, mt: 2 }}>
                Available Soft Skills:
              </Typography>
              <FormGroup sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1 }}>
                {availableSoftSkills.map((skill) => (
                  <FormControlLabel
                    key={skill}
                    control={
                      <Checkbox
                        checked={selectedSoftSkills.includes(skill)}
                        onChange={() => handleSoftSkillChange(skill)}
                        disabled={!selectedSoftSkills.includes(skill) && selectedSoftSkills.length >= 4}
                      />
                    }
                    label={skill}
                  />
                ))}
              </FormGroup>
            </>
          )}

          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 3 }}>
            <Button
              variant="outlined"
              onClick={handleSkillsModalClose}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              onClick={updateSkills}
              disabled={skillsUpdateLoading}
              sx={{ backgroundColor: "#ffc007", "&:hover": { backgroundColor: "#e0a600" }, color: "black"}}
            >
              {skillsUpdateLoading ? 'Updating...' : 'Save Skills'}
            </Button>
          </Box>
        </Box>
      </Modal>
    </div>
  );
}

export default SettingsPage;