class WebSocketService {
  constructor() {
    this.socket = null
    this.callbacks = {
      participantJoined: [],
      participantLeft: [],
      messageReceived: [],
      callEnded: [],
      connectionStateChanged: [],
      participantsList: [], // New callback for participants list
    }
    this.isConnected = false
    this.messageQueue = []
    this.connectionAttempts = 0
    this.maxConnectionAttempts = 3
  }

  async connect(groupId, userId) {
    if (this.socket) {
      this.disconnect()
    }

    this.connectionAttempts = 0
    return this._attemptConnection(groupId, userId)
  }

  async _attemptConnection(groupId, userId) {
    return new Promise((resolve, reject) => {
      try {
        this.connectionAttempts++

        // Use secure WebSocket if on HTTPS
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:"
        const url = `${protocol}//127.0.0.1:9900/ws/call/${groupId}?userId=${userId}`

        console.log(
          `Attempting WebSocket connection (${this.connectionAttempts}/${this.maxConnectionAttempts}): ${url}`,
        )

        this.socket = new WebSocket(url)

        // Set timeout for connection
        const connectionTimeout = setTimeout(() => {
          if (!this.isConnected) {
            console.log("WebSocket connection timeout")
            this.socket.close()

            if (this.connectionAttempts < this.maxConnectionAttempts) {
              console.log("Retrying connection...")
              this._attemptConnection(groupId, userId).then(resolve).catch(reject)
            } else {
              reject(new Error("Failed to connect after multiple attempts"))
            }
          }
        }, 5000)

        this.socket.onopen = () => {
          console.log("WebSocket connection established")
          this.isConnected = true
          clearTimeout(connectionTimeout)
          this._notifyCallbacks("connectionStateChanged", { connected: true })

          // Process any queued messages
          this._processQueue()

          // Request participants list immediately after connection
          this.requestParticipantsList(groupId)

          resolve()
        }

        this.socket.onclose = (event) => {
          console.log("WebSocket connection closed", event)
          this.isConnected = false
          clearTimeout(connectionTimeout)
          this._notifyCallbacks("connectionStateChanged", { connected: false })

          // Only attempt reconnect if it wasn't a normal closure
          if (event.code !== 1000 && event.code !== 1001) {
            console.log("Abnormal closure, attempting reconnect...")
            if (this.connectionAttempts < this.maxConnectionAttempts) {
              setTimeout(() => {
                this._attemptConnection(groupId, userId)
              }, 2000) // Wait 2 seconds before reconnecting
            }
          }
        }

        this.socket.onerror = (error) => {
          console.error("WebSocket error:", error)
          this._notifyCallbacks("connectionStateChanged", { connected: false, error })

          // Don't reject here, let the connection timeout handle it
          // This prevents duplicate rejection if both error and close events fire
        }

        this.socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data)
            console.log("WebSocket message received:", data)

            switch (data.type) {
              case "participant_joined":
                this._notifyCallbacks("participantJoined", data.participant)
                break
              case "participant_left":
                this._notifyCallbacks("participantLeft", data.participant)
                break
              case "call_ended":
                this._notifyCallbacks("callEnded", data)
                break
              case "message":
                this._notifyCallbacks("messageReceived", data)
                break
              case "participants_list":
                // Handle the participants list response
                this._notifyCallbacks("participantsList", data.participants || [])
                break
              default:
                console.log("Unknown message type:", data.type)
            }
          } catch (error) {
            console.error("Error parsing WebSocket message:", error)
          }
        }
      } catch (error) {
        console.error("Error setting up WebSocket:", error)
        reject(error)
      }
    })
  }

  // New method to request participants list
  requestParticipantsList(groupId) {
    this.send({
      type: "get_participants",
      groupId: groupId,
    })
  }

  disconnect() {
    if (this.socket) {
      // Use a normal closure code
      this.socket.close(1000, "Disconnecting normally")
      this.socket = null
      this.isConnected = false
      this.messageQueue = []
    }
  }

  send(message) {
    if (this.socket && this.isConnected) {
      try {
        this.socket.send(JSON.stringify(message))
      } catch (error) {
        console.error("Error sending WebSocket message:", error)
        this.messageQueue.push(message)
      }
    } else {
      console.log("WebSocket not connected, queueing message")
      this.messageQueue.push(message)

      // If we have a socket but it's not connected yet
      if (this.socket) {
        // Set up a one-time event listener for when the connection opens
        const originalOnOpen = this.socket.onopen
        this.socket.onopen = (event) => {
          // Call the original handler if it exists
          if (originalOnOpen) originalOnOpen.call(this.socket, event)

          // Process the queue
          this._processQueue()
        }
      }
    }
  }

  _processQueue() {
    if (this.messageQueue.length > 0 && this.isConnected) {
      console.log(`Processing ${this.messageQueue.length} queued messages`)

      // Process all queued messages
      while (this.messageQueue.length > 0) {
        const message = this.messageQueue.shift()
        try {
          this.socket.send(JSON.stringify(message))
        } catch (error) {
          console.error("Error sending queued message:", error)
          // Re-queue the message if sending fails
          this.messageQueue.unshift(message)
          break
        }
      }
    }
  }

  on(event, callback) {
    if (this.callbacks[event]) {
      this.callbacks[event].push(callback)
    }
    return () => this.off(event, callback)
  }

  off(event, callback) {
    if (this.callbacks[event]) {
      this.callbacks[event] = this.callbacks[event].filter((cb) => cb !== callback)
    }
  }

  _notifyCallbacks(event, data) {
    if (this.callbacks[event]) {
      this.callbacks[event].forEach((callback) => {
        try {
          callback(data)
        } catch (error) {
          console.error(`Error in ${event} callback:`, error)
        }
      })
    }
  }
}

// Create a singleton instance
const websocketService = new WebSocketService()
export default websocketService
