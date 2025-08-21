import { createContext, useState, useContext, useEffect } from 'react';

/**
 * Context for storing and managing user data
 */
const UserContext = createContext(null);

/**
 * Provider component that makes user data available to all child components
 * @param {Object} props - Component props
 * @param {React.ReactNode} props.children - Child components
 */
export const UserProvider = ({ children }) => {
  // Initialize state from localStorage values
  const [userData, setUserData] = useState(() => ({
    userName: localStorage.getItem('userName') || "",
    nameFirst: localStorage.getItem('nameFirst') || "",
    nameLast: localStorage.getItem('nameLast') || "",
    email: localStorage.getItem('email') || "",
    currentGroupID: localStorage.getItem('currentGroupID') || "",
    viewingGroup: localStorage.getItem('viewingGroup') || false
  }));

  // Persist user data to localStorage whenever it changes
  useEffect(() => {
    Object.entries(userData).forEach(([key, value]) => {
      localStorage.setItem(key, value);
    });
  }, [userData]);

  /**
   * Updates user context with new data
   * @param {Object} newData - New user data to merge with existing data
   */
  const updateUserContext = (newData) => {
    setUserData(prev => ({ ...prev, ...newData }));
  };

  return (
    <UserContext.Provider value={{ ...userData, updateUserContext }}>
      {children}
    </UserContext.Provider>
  );
};

/**
 * Custom hook to access user context data and functions
 * @returns {Object} User context value
 * @throws {Error} If used outside of UserProvider
 */
export const useUser = () => {
  const context = useContext(UserContext);
  
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  
  return context;
};