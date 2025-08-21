// Authentication utility functions for JWT management
import axios from 'axios';
/**
 * Store authentication tokens in localStorage
 * @param {string} accessToken - JWT access token
 * @param {string} refreshToken - JWT refresh token
 * @param {object} userData - User data to store
 */
export const setAuthTokens = (accessToken, refreshToken, userData) => {
  localStorage.setItem("accessToken", accessToken)
  localStorage.setItem("refreshToken", refreshToken)

  // Store individual user data fields for compatibility with existing code
  if (userData) {
    localStorage.setItem("userName", userData.userName)
    localStorage.setItem("nameFirst", userData.nameFirst)
    localStorage.setItem("nameLast", userData.nameLast)
    localStorage.setItem("email", userData.email)
    localStorage.setItem("userId", userData._id)
  }
}

/**
 * Get the stored access token
 * @returns {string|null} The access token or null if not found
 */
export const getAccessToken = () => {
  return localStorage.getItem("accessToken")
}

/**
 * Get the stored refresh token
 * @returns {string|null} The refresh token or null if not found
 */
export const getRefreshToken = () => {
  return localStorage.getItem("refreshToken")
}

/**
 * Check if the user is authenticated
 * @returns {boolean} True if the user is authenticated
 */
export const isAuthenticated = () => {
  return !!getAccessToken()
}

/**
 * Clear all authentication data from localStorage
 */
export const clearAuthTokens = () => {
  localStorage.removeItem("accessToken")
  localStorage.removeItem("refreshToken")
  localStorage.removeItem("userName")
  localStorage.removeItem("nameFirst")
  localStorage.removeItem("nameLast")
  localStorage.removeItem("email")
  localStorage.removeItem("userId")
  localStorage.removeItem("viewingGroup")
  localStorage.removeItem("currentGroupID")
}

/**
 * Refresh the access token using the refresh token
 * @returns {Promise<string>} A promise that resolves to the new access token
 */
export const refreshAccessToken = async () => {
  const refreshToken = getRefreshToken()

  if (!refreshToken) {
    throw new Error("No refresh token available")
  }

  try {
    const response = await fetch("http://127.0.0.1:9900/api/auth/refresh", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${refreshToken}`,
      },
    })

    if (!response.ok) {
      throw new Error("Failed to refresh token")
    }

    const data = await response.json()
    localStorage.setItem("accessToken", data.access_token)
    return data.access_token
  } catch (error) {
    console.error("Error refreshing token:", error)
    clearAuthTokens()
    throw error
  }
}

/**
 * Make an authenticated API request with automatic token refresh
 * @param {string} url - The API endpoint URL
 * @param {object} options - Fetch options
 * @returns {Promise<Response>} The fetch response
 */
export const authenticatedFetch = async (url, options = {}) => {
  // Set up headers with access token
  const accessToken = getAccessToken()
  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  }

  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`
  }

  try {
    // Make the initial request
    const response = await fetch(url, {
      ...options,
      headers,
    })

    // If unauthorized, try to refresh the token
    if (response.status === 401) {
      try {
        const newAccessToken = await refreshAccessToken()

        // Retry the request with the new token
        headers["Authorization"] = `Bearer ${newAccessToken}`
        return fetch(url, {
          ...options,
          headers,
        })
      } catch (refreshError) {
        // If refresh fails, clear tokens and throw error
        clearAuthTokens()
        throw refreshError
      }
    }

    return response
  } catch (error) {
    console.error("API request failed:", error)
    throw error
  }
}

/**
 * Logout the user by revoking the token on the server and clearing local storage
 */
export const logout = async () => {

  const accessToken = getAccessToken();

  try {
    await fetch("http://127.0.0.1:9900/api/auth/logout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch (error) {
    if (error.response && error.response.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        try {
          const newAccessToken = localStorage.getItem('accessToken');
          await axios.post(
            'http://127.0.0.1:9900/api/auth/logout',
            {}, // Empty body since you had no body in your original fetch
            {
              headers: {
                Authorization: `Bearer ${newAccessToken}`,
                "Content-Type": "application/json",
              },
            }
          );
        } catch (retryError) {
          console.error("Error after token refresh:", retryError);
          return null;
        }
      }
    } else {
      console.error("Logout request error:", error);
    }
  } finally {
    // Clear local storage regardless of server response
    clearAuthTokens();
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("userName");
    localStorage.removeItem("nameFirst");
    localStorage.removeItem("nameLast");
    localStorage.removeItem("email");
    localStorage.removeItem("userId");
    localStorage.removeItem("currentGroupID");
  }
};
