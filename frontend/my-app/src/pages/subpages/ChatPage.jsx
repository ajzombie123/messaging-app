"use client"

import { Typography, Paper, IconButton, TextField, Avatar, Button, CircularProgress } from "@mui/material"
import { useState, useRef, useEffect } from "react"
import CallIcon from "@mui/icons-material/Call"
import AssignmentIcon from "@mui/icons-material/Assignment"
import AttachFileIcon from "@mui/icons-material/AttachFile"
import ReactMarkdown from "react-markdown"
import { useUser } from "../../UserContext"
import socket, { initializeSocket, joinRoom, leaveRoom } from "../../socket"
import VideoCall from "../../components/VideoCall"


/**
 * ChatPage Component
 *
 * A real-time chat interface that supports:
 * - Text messaging between group members
 * - AI assistant integration (@honeypackAI)
 * - File sharing and content extraction
 * - Video calls
 * - Meeting summaries and task generation
 *
 * The component handles WebSocket connections for real-time updates,
 * file content extraction (including PDFs), and AI message processing.
 */
function ChatPage({ pathname, sidebarOpen, groupId }) {
  // User context and state management
  const userData = useUser()                                   // Get user data from context
  const [messages, setMessages] = useState([])                 // Store chat messages
  const [newMessage, setNewMessage] = useState("")             // Current message being typed
  const [showVideoCall, setShowVideoCall] = useState(false)    // Control video call display
  const [generatingTasks, setGeneratingTasks] = useState(false) // Task generation status
  const [uploadingFile, setUploadingFile] = useState(false)    // File upload status
  const messagesEndRef = useRef(null)                          // Reference to scroll to latest messages
  const fileInputRef = useRef(null)                            // Reference to hidden file input element
  const [aiThinking, setAiThinking] = useState(false)          // AI processing indicator
  const [selectedFile, setSelectedFile] = useState(null)       // Currently selected file

  // Get current group ID either from props or user context
  const currentGroupId = groupId || userData.currentGroupID

  // Dynamically load PDF.js library for PDF handling
  useEffect(() => {
    const script = document.createElement("script")
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js"
    script.async = true
    document.body.appendChild(script)

    // Clean up when component unmounts
    return () => {
      if (document.body.contains(script)) {
        document.body.removeChild(script)
      }
    }
  }, [])

  // Function to scroll to the bottom of the chat
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "auto" })
  }

  // Scroll to bottom when messages change or AI thinking status changes
  useEffect(() => {
    scrollToBottom();
  }, [messages, aiThinking]);

  // Fetch existing messages when group changes
  useEffect(() => {
    if (currentGroupId) {
      fetch(`http://127.0.0.1:9900/api/${currentGroupId}/chat`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
        },
      })
        .then((res) => res.json())
        .then((data) => {
          // Process messages to identify meeting summaries
          const processedMessages = data.messages.map((msg) => ({
            ...msg,
            // Add an indicator for meeting summaries based on message content or metadata
            isMeetingSummary: msg.isAI && (msg.metadata?.isSummary || msg.message?.includes("Meeting Summary")),
          }))
          setMessages(processedMessages)
        })
        .catch((err) => console.error("Error fetching messages:", err))
    }
  }, [currentGroupId])

  // Initialize WebSocket connection and handle room joining
  useEffect(() => {
    initializeSocket()

    const onConnect = () => {
      if (currentGroupId) {
        joinRoom(currentGroupId)
      }
    }

    const onConnectError = (error) => {
      console.error("Socket connection error:", error)
    }

    socket.on("connect", onConnect)
    socket.on("connect_error", onConnectError)

    // Join room if socket is already connected
    if (socket.connected && currentGroupId) {
      joinRoom(currentGroupId)
    }

    // Cleanup socket listeners when component unmounts
    return () => {
      if (currentGroupId) {
        leaveRoom(currentGroupId)
      }
      socket.off("connect", onConnect)
      socket.off("connect_error", onConnectError)
    }
  }, [currentGroupId])

  // Handle incoming messages from WebSocket
  useEffect(() => {
    const handleMessage = (message) => {
      
      // If we receive an AI message, stop showing the thinking indicator
      if (message.isAI) {
        setAiThinking(false);
      }
      
      // Process incoming messages to identify meeting summaries
      const processedMessage = {
        ...message,
        isMeetingSummary: message.isAI && (
          message.metadata?.isSummary || 
          message.message?.includes("Meeting Summary") ||
          message.text?.includes("Meeting Summary")
        )
      };
      
      setMessages(prevMessages => [...prevMessages, processedMessage]);
    };
    
    socket.on('receive_message', handleMessage);
    
    return () => {
      socket.off('receive_message', handleMessage);
    };
  }, []);

  // Function to generate tasks from meeting summary
  const generateTasks = (messageId, callId) => {
    setGeneratingTasks(true)

    // Make API call to generate tasks from meeting summary
    fetch(`http://127.0.0.1:9900/api/generateTasks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
      },
      body: JSON.stringify({
        groupId: currentGroupId,
        callId: callId,
      }),
    })
      .then((res) => res.json())
      .catch((err) => {
        console.error("Error generating tasks:", err)
      })
      .finally(() => {
        setGeneratingTasks(false)
      })
  }

  // Helper function to generate avatar initials from user's name
  const getInitials = (firstName, lastName) => {
    const firstInitial = firstName ? firstName.charAt(0).toUpperCase() : ""
    const lastInitial = lastName ? lastName.charAt(0).toUpperCase() : ""
    return `${firstInitial}${lastInitial}`
  }

  // Function to extract content from uploaded files
  const readFileContent = (file) => {
    return new Promise((resolve, reject) => {
      // Special handling for PDF files using PDF.js
      if (file.type === "application/pdf") {
        const reader = new FileReader()

        reader.onload = async (e) => {
          try {
            // Check if PDF.js is loaded and available
            if (typeof window.pdfjsLib === "undefined") {
              throw new Error("PDF.js library not loaded")
            }

            const arrayBuffer = e.target.result

            // Configure PDF.js worker
            window.pdfjsLib.GlobalWorkerOptions.workerSrc =
              "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js"

            // Load the PDF using PDF.js
            const loadingTask = window.pdfjsLib.getDocument({ data: arrayBuffer })
            const pdf = await loadingTask.promise

            // Extract text from all pages
            let fullText = `[PDF File: ${file.name}]\n\n`

            // Get the total number of pages
            const numPages = pdf.numPages

            // Extract text from each page
            for (let i = 1; i <= numPages; i++) {
              const page = await pdf.getPage(i)
              const textContent = await page.getTextContent()

              // Concatenate the text items from the page
              const pageText = textContent.items.map((item) => item.str).join(" ")
              fullText += `Page ${i}:\n${pageText}\n\n`
            }

            resolve(fullText)
          } catch (error) {
            console.error("Error extracting text from PDF:", error)
            // Fall back to a basic message if PDF.js fails
            resolve(`[PDF File: ${file.name}] - Unable to extract text content. PDF text extraction failed.`)
          }
        }

        reader.onerror = () => {
          reject(new Error("Error reading PDF file"))
        }

        reader.readAsArrayBuffer(file)
      }
      // Handle text files and other code-related formats
      else if (
        file.type.startsWith("text/") ||
        file.type === "application/json" ||
        file.type === "application/javascript" ||
        file.type === "application/xml" ||
        file.name.endsWith(".md") ||
        file.name.endsWith(".css") ||
        file.name.endsWith(".html") ||
        file.name.endsWith(".js") ||
        file.name.endsWith(".ts") ||
        file.name.endsWith(".json") ||
        file.name.endsWith(".xml") ||
        file.name.endsWith(".csv")
      ) {
        const reader = new FileReader()

        reader.onload = (e) => {
          resolve(e.target.result)
        }

        reader.onerror = (e) => {
          reject(new Error("Error reading file"))
        }

        reader.readAsText(file)
      } else {
        // For binary files, just indicate it's a binary file
        resolve(`[Binary file content - ${file.type}]`)
      }
    })
  }

  // Handle file selection from file input
  const handleFileChange = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    setUploadingFile(true)
    try {
      // Extract content from the selected file
      const fileContent = await readFileContent(file)

      // Store the file for later use
      setSelectedFile(file)

      // Update the message input to include the full file content with AI mention
      setNewMessage(`@honeypackAI ${fileContent}`)

      // Focus the text input so the user can edit the content
      setTimeout(() => {
        const textField = document.querySelector('input[type="text"], textarea')
        if (textField) {
          textField.focus()
        }
      }, 100)
    } catch (error) {
      console.error("Error reading file:", error)
      alert(`Failed to read file: ${error.message}`)
    } finally {
      setUploadingFile(false)
      // Reset the file input
      e.target.value = null
    }
  }

  // Handle sending message via form submission
  const handleSendMessage = (e) => {
    e.preventDefault()
    if (newMessage.trim() === "") return

    const userId = localStorage.getItem("userId")
    let messageText = newMessage
    let metadata = {}

    // If there's a selected file, add metadata but use the edited content directly
    if (selectedFile) {
      metadata = {
        isFileContent: true,
        fileName: selectedFile.name,
      }

      // If the message doesn't start with @honeypackAI, add it
      if (!messageText.startsWith("@honeypackAI")) {
        messageText = `@honeypackAI ${messageText}`
      }
    }

    // Check if the message is directed to the AI assistant
    if (messageText.trim().startsWith("@honeypackAI")) {
      setAiThinking(true); // Show thinking indicator when AI is mentioned
    }

    // Prepare message data for socket emission
    const messageData = {
      groupId: currentGroupId,
      userName: userData.userName,
      text: messageText,
      userId: userId,
      metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
    }

    // Clear the message input and selected file
    setNewMessage("")
    setSelectedFile(null)

    // Send message via WebSocket
    socket.emit("send_message", messageData, (response) => {
      if (response && response.error) {
        console.error("Error sending message:", response.error)
        if (messageText.trim().startsWith("@honeypackAI")) {
          setAiThinking(false); // Hide indicator if there was an error
        }
      }
    })
  }

  // Toggle video call display
  const handleStartCall = () => {
    setShowVideoCall(!showVideoCall)
  }

  // Trigger file input click
  const handleUploadClick = () => {
    fileInputRef.current.click()
  }

  return (
    <div
      style={{
        width: "100%",
        height: "calc(100vh - 65px)",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        backgroundColor: "white",
      }}
    >
      {/* Header bar with chat title and call button */}
      <Paper
        elevation={2}
        style={{
          padding: "10px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderRadius: 0,
          position: "sticky",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 5,
          backgroundColor: "#fff",
        }}
      >
        <Typography variant="h6">Chat</Typography>
        <IconButton
          color={showVideoCall ? "secondary" : "primary"}
          onClick={handleStartCall}
          style={{
            backgroundColor: showVideoCall ? "#ffebee" : "#f0f4f8",
            marginLeft: "auto",
          }}
        >
          <CallIcon />
        </IconButton>
      </Paper>

      {/* Main content area with messages and video call */}
      <div
        style={{
          display: "flex",
          flexDirection: showVideoCall ? "row" : "column",
          flex: 1,
          overflow: "hidden",
        }}
      >
        {/* Video call component - conditionally rendered */}
        {showVideoCall && (
          <div
            style={{
              width: "40%",
              height: "100%",
              borderLeft: "1px solid #e0e0e0",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <VideoCall />
          </div>
        )}

        {/* Chat message area */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            width: showVideoCall ? "60%" : "100%",
            position: "relative",
            height: "100%",
          }}
        >
          {/* Message list with scroll */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "20px",
              paddingBottom: "80px",
              backgroundColor: "#f5f5f5",
            }}
          >
            {/* Render each message with appropriate styling */}
            {messages.map((message, index) => {
              const userId = localStorage.getItem("userId")
              const isCurrentUser = message.userId === userId
              const isAI = message.isAI === true
              const isMeetingSummary = message.isMeetingSummary || message.isMeeting
              const isFileContent = message.metadata?.isFileContent === true

              // Determine user information for display
              let firstName, lastName, avatarInitials, fullName
              if (isAI) {
                firstName = "AI"
                lastName = "Assistant"
                avatarInitials = "HP"
                fullName = "HoneyPack AI"
              } else {
                firstName = message.nameFirst || message.userName?.split(" ")[0] || ""
                lastName = message.nameLast || message.userName?.split(" ")[1] || ""
                avatarInitials = getInitials(firstName, lastName)
                fullName = `${firstName} ${lastName}`
              }

              const messageText = message.message || message.text || ""
              // Extract callId from meeting summary message metadata if available
              const callId = message.metadata?.callId || message.callId
              // Extract fileName from file message metadata if available
              const fileName = message.metadata?.fileName

              return (
                <div
                  key={index}
                  style={{
                    display: "flex",
                    flexDirection: "row",
                    justifyContent: isCurrentUser ? "flex-end" : "flex-start",
                    marginBottom: "15px",
                    width: "100%",
                  }}
                >
                  {/* Avatar for other users' messages */}
                  {!isCurrentUser && (
                    <Avatar
                      style={{
                        marginRight: "10px",
                        alignSelf: "flex-end",
                        backgroundColor: isAI ? "#525252" : "#FFC100",
                      }}
                      alt={fullName}
                    >
                      {avatarInitials}
                    </Avatar>
                  )}
                  <div
                    style={{
                      maxWidth: isFileContent ? "80%" : "60%",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: isCurrentUser ? "flex-end" : "flex-start",
                    }}
                  >
                    {/* Display name for other users' messages */}
                    {!isCurrentUser && (
                      <Typography
                        variant="caption"
                        style={{
                          marginBottom: "2px",
                          fontWeight: "500",
                          alignSelf: "flex-start",
                        }}
                      >
                        {fullName}
                      </Typography>
                    )}
                    <Paper
                      style={{
                        padding: "10px 15px",
                        backgroundColor: isAI ? "#f5f5f5" : isCurrentUser ? "#1976d2" : "#fff",
                        color: isCurrentUser && !isAI ? "#fff" : "#000",
                        borderRadius: isCurrentUser && !isAI ? "18px 18px 0 18px" : "18px 18px 18px 0",
                        display: "inline-block",
                        wordBreak: "break-word",
                      }}
                    >
                      {/* Render AI messages with markdown support */}
                      {isAI ? (
                        <div className="markdown-content">
                          <ReactMarkdown>{messageText}</ReactMarkdown>
                        </div>
                      ) : isFileContent ? (
                        // Render file content with special formatting
                        <div>
                          <Typography
                            variant="subtitle2"
                            style={{
                              fontWeight: "bold",
                              marginBottom: "5px",
                              color: isCurrentUser ? "#fff" : "#1976d2",
                            }}
                          >
                            {fileName}
                          </Typography>
                          <pre
                            style={{
                              overflowX: "auto",
                              whiteSpace: "pre-wrap",
                              fontSize: "0.85rem",
                              backgroundColor: isCurrentUser ? "rgba(255,255,255,0.1)" : "#f5f5f5",
                              padding: "8px",
                              borderRadius: "4px",
                              maxHeight: "300px",
                              overflowY: "auto",
                            }}
                          >
                            {messageText.substring(messageText.indexOf("\n\n") + 2)}
                          </pre>
                        </div>
                      ) : (
                        // Regular text messages
                        <Typography variant="body1">{messageText}</Typography>
                      )}

                      {/* Add Generate Tasks button for meeting summaries */}
                      {isMeetingSummary && callId && (
                        <Button
                          variant="contained"
                          color="primary"
                          size="small"
                          startIcon={<AssignmentIcon />}
                          onClick={() => generateTasks(message.id, callId)}
                          disabled={generatingTasks}
                          style={{
                            marginTop: "10px",
                            fontSize: "12px",
                          }}
                        >
                          {generatingTasks ? "Generating..." : "Generate Tasks"}
                        </Button>
                      )}
                    </Paper>
                    <Typography
                      variant="caption"
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: isCurrentUser && !isAI ? "right" : "left",
                        marginTop: "5px",
                        color: "#757575",
                      }}
                    >
                      {message.timestamp || ""}
                    </Typography>
                  </div>
                  {/* Avatar for current user's messages */}
                  {isCurrentUser && (
                    <Avatar
                      style={{
                        marginLeft: "10px",
                        alignSelf: "flex-end",
                        backgroundColor: "#FFC100",
                      }}
                      alt={fullName}
                    >
                      {avatarInitials}
                    </Avatar>
                  )}
                </div>
              )
            })}
            
            {/* AI Thinking Indicator - displays when AI is processing */}
            {aiThinking && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  justifyContent: "flex-start",
                  marginBottom: "15px",
                  width: "100%"
                }}
              >
                <Avatar 
                  style={{ 
                    marginRight: "10px", 
                    alignSelf: "flex-end",
                    backgroundColor: "#525252" 
                  }}
                  alt="HoneyPack AI"
                >
                  HP
                </Avatar>
                <div style={{ 
                  maxWidth: "60%", 
                  display: "flex", 
                  flexDirection: "column",
                  alignItems: "flex-start"
                }}>
                  <Typography 
                    variant="caption" 
                    style={{
                      marginBottom: "2px",
                      fontWeight: "500",
                      alignSelf: "flex-start"
                    }}
                  >
                    HoneyPack AI
                  </Typography>
                  <Paper
                    style={{
                      padding: "15px",
                      backgroundColor: "#f5f5f5",
                      borderRadius: "18px 18px 18px 0",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center" }}>
                      <CircularProgress size={20} style={{ marginRight: "10px" }} />
                      <Typography variant="body2">Thinking...</Typography>
                    </div>
                  </Paper>
                </div>
              </div>
            )}
            
            {/* Reference for scrolling to bottom */}
            <div ref={messagesEndRef} />
          </div>

          {/* Message input form */}
          <Paper
            elevation={3}
            component="form"
            onSubmit={handleSendMessage}
            style={{
              padding: "15px",
              display: "flex",
              alignItems: "center",
              borderRadius: 0,
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              zIndex: 5,
              backgroundColor: "#fff",
            }}
          >
            {/* Hidden file input */}
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: "none" }}
              onChange={handleFileChange}
              accept=".txt,.json,.js,.html,.css,.pdf,.md,.xml,.csv"
            />

            {/* File upload button */}
            <IconButton
              onClick={handleUploadClick}
              disabled={uploadingFile || aiThinking}
              style={{
                marginRight: "10px",
                backgroundColor: (uploadingFile || aiThinking) ? "#e0e0e0" : "#f0f4f8",
              }}
            >
              <AttachFileIcon />
            </IconButton>

            {/* Message input field */}
            <TextField
              fullWidth
              placeholder="Type a message..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              variant="outlined"
              autoComplete="off"
              disabled={aiThinking} // Disable input while AI is thinking
              multiline
              rows={selectedFile ? 4 : 1} // Expand input when file is selected
              onKeyPress={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  handleSendMessage(e)
                }
              }}
            />
          </Paper>
        </div>
      </div>
    </div>
  )
}

export default ChatPage