import { io } from 'socket.io-client';

/**
 * Socket.io client instance configured with auto-connect disabled
 */
const socket = io('http://127.0.0.1:9900', {
  autoConnect: false,
});

/**
 * Initializes the socket connection with authentication
 * @returns {Socket} The connected socket instance
 */
const initializeSocket = () => {
  socket.auth = {
    token: `Bearer ${localStorage.getItem('accessToken')}`
  };

  if (!socket.connected) {
    socket.connect();
  }

  return socket;
};

/**
 * Joins a socket.io room for the specified group
 * @param {string} groupId - The group ID to join
 */
const joinRoom = (groupId) => {
  if (socket.connected) {
    socket.emit('join_room', { groupId });
  } else {
    initializeSocket();
    setTimeout(() => {
      if (socket.connected) {
        socket.emit('join_room', { groupId });
      }
    }, 500);
  }
};

/**
 * Leaves a socket.io room for the specified group
 * @param {string} groupId - The group ID to leave
 */
const leaveRoom = (groupId) => {
  if (socket.connected) {
    socket.emit('leave_room', { groupId });
  }
};

export { socket as default, initializeSocket, joinRoom, leaveRoom };