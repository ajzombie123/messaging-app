import { getAccessToken, refreshAccessToken } from "./authUtils"

/**
 * Formats a date string to a more readable format
 * @param {string} dateString - The date string to format
 * @returns {string} Formatted date string
 */
export const formatDate = (dateString) => {
  if (!dateString) return ""
  const date = new Date(dateString)
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

/**
 * Gets the avatar initial for a member
 * @param {Object} member - The member object
 * @returns {string} The first letter of the username
 */
export const getAvatarForMember = (member) => {
  if (!member || !member.userName) return "?"
  return member.userName.charAt(0).toUpperCase()
}

/**
 * Finds a member by ID in the members list
 * @param {Array} groupMembers - List of group members
 * @param {string} memberId - ID of the member to find
 * @returns {Object} The member object or a default object
 */
export const getMember = (groupMembers, memberId) => {
  if (!memberId) return { userName: "Unassigned", avatar: null }
  const member = groupMembers.find((m) => m.id === memberId)
  return member || { userName: memberId, avatar: null } // Fallback to ID if member not found
}

/**
 * Filters tasks by status
 * @param {Array} tasks - List of tasks
 * @param {string} status - Status to filter by
 * @returns {Array} Filtered tasks
 */
export const getTasksByStatus = (tasks, status) => {
  return tasks.filter((task) => task.status === status)
}

/**
 * Fetches group members from the API
 * @param {string} groupId - ID of the group
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<Array>} List of group members
 */
export const fetchGroupMembers = async (groupId, navigate, setSnackbar) => {
  if (!groupId) {
    console.error("No groupId provided for fetching members")
    return []
  }

  try {
    const token = getAccessToken()
    console.log(`Fetching members for group: ${groupId}`)

    const response = await fetch(`http://127.0.0.1:9900/api/group/${groupId}/getAllMembers`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
      mode: "cors",
    })

    if (!response.ok) {
      if (response.status === 401) {
        navigate("/login", { state: { from: { pathname: `/groups/${groupId}/tasks` } } })
        return []
      }
      throw new Error(`Failed to fetch group members: ${response.status} ${response.statusText}`)
    }

    const members = await response.json()
    console.log("Group members received:", members)

    // Map the members to the format expected by the component
    return members.map((member) => ({
      id: member.userId,
      userName: member.userName,
      email: member.email,
      avatar: null,
    }))
  } catch (error) {
    console.error("Error fetching group members:", error)
    setSnackbar({
      open: true,
      message: `Failed to load group members: ${error.message}`,
      severity: "error",
    })

    // Fallback: Use the old method to get basic group data
    try {
      const token = getAccessToken()
      const fallbackResponse = await fetch(`http://127.0.0.1:9900/api/group/${groupId}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        mode: "cors",
      })

      if (fallbackResponse.ok) {
        const data = await fallbackResponse.json()
        console.log("Fallback group data received:", data)

        if (data && data.members) {
          // Use member IDs as usernames as fallback
          return data.members.map((memberId) => ({
            id: memberId,
            userName: memberId, // Use ID as username as fallback
            avatar: null,
          }))
        }
      }
    } catch (fallbackError) {
      console.error("Fallback method also failed:", fallbackError)
    }
    return []
  }
}

/**
 * Fetches tasks from the API
 * @param {string} groupId - ID of the group
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<Array>} List of tasks
 */
export const fetchTasks = async (groupId, navigate, setSnackbar) => {
  if (!groupId) {
    console.error("No groupId provided");
    return [];
  }

  const fetchTasksFromServer = async (token) => {
    const response = await fetch(`http://127.0.0.1:9900/api/group/dashboard/${groupId}`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }
      throw new Error(`Failed to fetch tasks: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    return data;
  };

  try {
    const token = getAccessToken();
    const data = await fetchTasksFromServer(token);

    if (data.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newAccessToken = localStorage.getItem("accessToken");
        const retryData = await fetchTasksFromServer(newAccessToken);
        console.log("Tasks data received after token refresh:", retryData);
        return retryData;
      } else {
        navigate("/login", { state: { from: { pathname: `/groups/${groupId}/tasks` } } });
        return [];
      }
    }

    console.log("Tasks data received:", data);
    return data;
  } catch (error) {
    console.error("Error fetching tasks:", error);
    setSnackbar({
      open: true,
      message: `Failed to load tasks: ${error.message}`,
      severity: "error",
    });
    return [];
  }
};


/**
 * Fetches meetings from the API
 * @param {string} groupId - ID of the group
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<Array>} List of meetings
 */
export const fetchMeetings = async (groupId, navigate, setSnackbar) => {
  if (!groupId) {
    console.error("No groupId provided for fetching meetings");
    return [];
  }

  const attemptFetchMeetings = async (token) => {
    const response = await fetch(`http://127.0.0.1:9900/api/groups/${groupId}/getAllGroupMeetings`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }
      throw new Error(`Failed to fetch meetings: ${response.status} ${response.statusText}`);
    }

    return await response.json();
  };

  try {
    const token = getAccessToken();
    let data = await attemptFetchMeetings(token);

    if (data.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newToken = getAccessToken();
        data = await attemptFetchMeetings(newToken);

        if (data.status === 401) {
          navigate("/login", { state: { from: { pathname: `/groups/${groupId}/tasks` } } });
          return [];
        }
      } else {
        navigate("/login", { state: { from: { pathname: `/groups/${groupId}/tasks` } } });
        return [];
      }
    }

    console.log("Meetings data received:", data);

    // Transform the data to ensure consistent structure
    return data.map((meeting) => ({
      id: meeting._id || meeting.id,
      _id: meeting._id || meeting.id,
      title: meeting.title || "Meeting",
      date: meeting.date,
      startTime: meeting.startTime,
      endTime: meeting.endTime,
      agenda: meeting.agenda || meeting.description,
      participants: meeting.participants || [],
    }));
  } catch (error) {
    console.error("Error fetching meetings:", error);
    setSnackbar({
      open: true,
      message: `Failed to load meetings: ${error.message}`,
      severity: "error",
    });
    return [];
  }
};

/**
 * Creates a new task
 * @param {string} groupId - ID of the group
 * @param {Object} taskData - Task data
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<Object>} Created task data
 */
export const createTask = async (groupId, taskData, navigate, setSnackbar) => {
  const createTaskOnServer = async (token) => {
    const response = await fetch(`http://127.0.0.1:9900/api/group/dashboard/${groupId}/createTask`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
      body: JSON.stringify(taskData),
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }
      throw new Error("Failed to create task");
    }

    return await response.json();
  };

  try {
    const token = getAccessToken();
    const createdTask = await createTaskOnServer(token);

    if (createdTask.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newAccessToken = localStorage.getItem("accessToken");
        const retryCreatedTask = await createTaskOnServer(newAccessToken);

        setSnackbar({
          open: true,
          message: "Task created successfully",
          severity: "success",
        });

        return retryCreatedTask;
      } else {
        navigate("/login", { state: { from: { pathname: `/groups/${groupId}/tasks` } } });
        return null;
      }
    }

    setSnackbar({
      open: true,
      message: "Task created successfully",
      severity: "success",
    });

    return createdTask;
  } catch (error) {
    console.error("Error creating task:", error);
    setSnackbar({
      open: true,
      message: `Failed to create task: ${error.message}`,
      severity: "error",
    });
    return null;
  }
};


/**
 * Updates an existing task
 * @param {string} taskId - ID of the task
 * @param {Object} taskData - Updated task data
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<Object>} Updated task data
 */
export const updateTask = async (taskId, taskData, navigate, setSnackbar) => {
  const updateTaskOnServer = async (token) => {
    const response = await fetch(`http://127.0.0.1:9900/api/group/dashboard/editTask/${taskId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
      body: JSON.stringify(taskData),
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }
      throw new Error("Failed to update task");
    }

    return await response.json();
  };

  try {
    const token = getAccessToken();
    const updatedTask = await updateTaskOnServer(token);

    if (updatedTask.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newAccessToken = localStorage.getItem("accessToken");
        const retryUpdatedTask = await updateTaskOnServer(newAccessToken);

        setSnackbar({
          open: true,
          message: "Task updated successfully",
          severity: "success",
        });

        return retryUpdatedTask;
      } else {
        navigate("/login");
        return null;
      }
    }

    setSnackbar({
      open: true,
      message: "Task updated successfully",
      severity: "success",
    });

    return updatedTask;
  } catch (error) {
    console.error("Error updating task:", error);
    setSnackbar({
      open: true,
      message: `Failed to update task: ${error.message}`,
      severity: "error",
    });
    return null;
  }
};


/**
 * Deletes a task
 * @param {string} taskId - ID of the task
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<boolean>} Success status
 */
export const deleteTask = async (taskId, navigate, setSnackbar) => {
  const attemptDelete = async (token) => {
    const response = await fetch(`http://127.0.0.1:9900/api/group/dashboard/deleteTask/${taskId}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }
      throw new Error(`Failed to delete task: ${response.status} ${response.statusText}`);
    }

    return { success: true };
  };

  try {
    const token = getAccessToken();
    let result = await attemptDelete(token);

    if (result.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newToken = getAccessToken();
        result = await attemptDelete(newToken);

        if (result.status === 401) {
          navigate("/login");
          return false;
        }
      } else {
        navigate("/login");
        return false;
      }
    }

    if (result.success) {
      setSnackbar({
        open: true,
        message: "Task deleted successfully",
        severity: "info",
      });
      return true;
    } else {
      throw new Error("Unexpected error deleting task.");
    }
  } catch (error) {
    console.error("Error deleting task:", error);
    setSnackbar({
      open: true,
      message: `Failed to delete task: ${error.message}`,
      severity: "error",
    });
    return false;
  }
};


/**
 * Moves a task to a different status
 * @param {string} taskId - ID of the task
 * @param {string} status - New status
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<Object>} Updated task data
 */
export const moveTask = async (taskId, status, navigate, setSnackbar) => {
  const attemptMove = async (token) => {
    const response = await fetch(`http://127.0.0.1:9900/api/group/dashboard/moveTask/${taskId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
      body: JSON.stringify({ status }),
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }
      throw new Error(`Failed to move task: ${response.status} ${response.statusText}`);
    }

    return await response.json();
  };

  try {
    const token = getAccessToken();
    let result = await attemptMove(token);

    if (result.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newToken = getAccessToken();
        result = await attemptMove(newToken);

        if (result.status === 401) {
          navigate("/login");
          return null;
        }
      } else {
        navigate("/login");
        return null;
      }
    }

    if (result) {
      setSnackbar({
        open: true,
        message: `Task moved to ${status}`,
        severity: "success",
      });
      return result;
    } else {
      throw new Error("Unexpected error moving task.");
    }
  } catch (error) {
    console.error("Error moving task:", error);
    setSnackbar({
      open: true,
      message: `Failed to move task: ${error.message}`,
      severity: "error",
    });
    return null;
  }
};

/**
 * Creates a new meeting
 * @param {string} groupId - ID of the group
 * @param {Object} meetingData - Meeting data
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<Object>} Created meeting data
 */
export const createMeeting = async (groupId, meetingData, navigate, setSnackbar) => {
  const attemptCreateMeeting = async (token) => {
    const response = await fetch(`http://127.0.0.1:9900/api/groups/${groupId}/createMeeting`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
      body: JSON.stringify(meetingData),
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }

      // Get more detailed error information
      const errorText = await response.text();
      console.error("Error response:", errorText);

      try {
        const errorData = JSON.parse(errorText);
        throw new Error(errorData.error || `Error: ${response.status} - ${response.statusText}`);
      } catch (e) {
        throw new Error(`Error: ${response.status} - ${response.statusText}. Details: ${errorText}`);
      }
    }

    return await response.json();
  };

  try {
    const token = getAccessToken();
    let result = await attemptCreateMeeting(token);

    if (result.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newToken = getAccessToken();
        result = await attemptCreateMeeting(newToken);

        if (result.status === 401) {
          navigate("/login", { state: { from: { pathname: `/groups/${groupId}/tasks` } } });
          return null;
        }
      } else {
        navigate("/login", { state: { from: { pathname: `/groups/${groupId}/tasks` } } });
        return null;
      }
    }

    if (result) {
      setSnackbar({
        open: true,
        message: "Meeting created successfully",
        severity: "success",
      });
      return result;
    } else {
      throw new Error("Unexpected error creating meeting.");
    }
  } catch (error) {
    console.error("Error creating meeting:", error);
    setSnackbar({
      open: true,
      message: `Failed to create meeting: ${error.message}`,
      severity: "error",
    });
    return null;
  }
};
/**
 * Updates an existing meeting
 * @param {string} groupId - ID of the group
 * @param {string} meetingId - ID of the meeting
 * @param {Object} meetingData - Updated meeting data
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<Object>} Updated meeting data
 */
export const updateMeeting = async (groupId, meetingId, meetingData, navigate, setSnackbar) => {
  const attemptUpdateMeeting = async (token) => {
    const response = await fetch(`http://127.0.0.1:9900/api/groups/${groupId}/editGroupMeeting`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
      body: JSON.stringify({
        meetingId: meetingId,
        newDate: meetingData.date,
        title: meetingData.title,
        newStartTime: meetingData.startTime,
        newEndTime: meetingData.endTime,
        newAgenda: meetingData.description,
        participants: meetingData.participants,
      }),
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }

      // Get more detailed error information
      const errorText = await response.text();
      console.error("Error response:", errorText);

      try {
        const errorData = JSON.parse(errorText);
        throw new Error(errorData.error || `Error: ${response.status} - ${response.statusText}`);
      } catch (e) {
        throw new Error(`Error: ${response.status} - ${response.statusText}. Details: ${errorText}`);
      }
    }

    return await response.json();
  };

  try {
    const token = getAccessToken();
    let result = await attemptUpdateMeeting(token);

    if (result.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newToken = getAccessToken();
        result = await attemptUpdateMeeting(newToken);

        if (result.status === 401) {
          navigate("/login", { state: { from: { pathname: `/groups/${groupId}/tasks` } } });
          return null;
        }
      } else {
        navigate("/login", { state: { from: { pathname: `/groups/${groupId}/tasks` } } });
        return null;
      }
    }

    if (result) {
      setSnackbar({
        open: true,
        message: "Meeting updated successfully",
        severity: "success",
      });
      return result;
    } else {
      throw new Error("Unexpected error updating meeting.");
    }
  } catch (error) {
    console.error("Error updating meeting:", error);
    setSnackbar({
      open: true,
      message: `Failed to update meeting: ${error.message}`,
      severity: "error",
    });
    return null;
  }
};

/**
 * Deletes a meeting
 * @param {string} meetingId - ID of the meeting
 * @param {function} navigate - React Router navigate function
 * @param {function} setSnackbar - Function to set snackbar state
 * @returns {Promise<boolean>} Success status
 */
export const deleteMeeting = async (meetingId, navigate, setSnackbar) => {
  const attemptDeleteMeeting = async (token) => {
    const response = await fetch(`http://127.0.0.1:9900/api/groups/deleteGroupMeeting`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: token ? `Bearer ${token}` : "",
      },
      body: JSON.stringify({
        meetingId: meetingId,
      }),
    });

    if (!response.ok) {
      if (response.status === 401) {
        return { status: 401 };
      }
      throw new Error("Failed to delete meeting");
    }

    return await response.json();
  };

  try {
    const token = getAccessToken();
    let result = await attemptDeleteMeeting(token);

    if (result.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newToken = getAccessToken();
        result = await attemptDeleteMeeting(newToken);

        if (result.status === 401) {
          navigate("/login");
          return false;
        }
      } else {
        navigate("/login");
        return false;
      }
    }

    setSnackbar({
      open: true,
      message: "Meeting deleted successfully",
      severity: "info",
    });
    return true;
  } catch (error) {
    console.error("Error deleting meeting:", error);
    setSnackbar({
      open: true,
      message: `Failed to delete meeting: ${error.message}`,
      severity: "error",
    });
    return false;
  }
};