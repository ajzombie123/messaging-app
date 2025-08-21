// Simplified version without external dependencies
class AgoraService {
  constructor() {
    this.localStream = null
    this.remoteUsers = {}
    this.callbacks = {
      userJoined: [],
      userLeft: [],
      userPublished: [],
      userUnpublished: [],
      connectionStateChanged: [],
      localTrackStateChanged: [],
    }
    this.isInitialized = false
    this.isConnected = false
    this.micEnabled = true
    this.videoEnabled = true
    this.screenSharing = false
    this.audioContext = null
    this.audioAnalyser = null
  }

  async init() {
    if (!this.isInitialized) {
      console.log("Initializing simplified Agora service")

      // Initialize audio context for audio processing
      try {
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)()
      } catch (e) {
        console.warn("AudioContext not supported in this browser")
      }

      this.isInitialized = true
      return true
    }
    return true
  }

  async join(appId, channel, token, uid) {
    console.log(`Joining channel ${channel} with uid ${uid}`)
    this.isConnected = true
    this._notifyCallbacks("connectionStateChanged", { current: "CONNECTED", previous: "CONNECTING" })
    return true
  }

  async leave() {
    try {
      if (this.localAudioTrack) {
        this.localAudioTrack.close()
        this.localAudioTrack = null
      }

      if (this.localVideoTrack) {
        this.localVideoTrack.close()
        this.localVideoTrack = null
      }

      if (this.screenTrack) {
        this.screenTrack.close()
        this.screenTrack = null
      }

      if (this.localStream) {
        this.localStream.getTracks().forEach((track) => track.stop())
        this.localStream = null
      }

      if (this.client) {
        await this.client.leave()
      }

      this.remoteUsers = {}
      console.log("Successfully left the channel")
      return true
    } catch (error) {
      console.error("Error leaving channel:", error)
      // Even if there's an error, clear local resources
      this.localAudioTrack = null
      this.localVideoTrack = null
      this.screenTrack = null
      this.remoteUsers = {}
      return false
    }
  }

  async createLocalTracks(audioConfig = {}, videoConfig = {}) {
    try {
      console.log("Creating local tracks with config:", { audioConfig, videoConfig })

      const constraints = {
        audio: audioConfig.enabled !== false,
        video:
          videoConfig.enabled !== false
            ? {
                width: { min: 320, ideal: 1280, max: 1920 },
                height: { min: 240, ideal: 720, max: 1080 },
                frameRate: { max: 30 },
              }
            : false,
      }

      // Request user media with more specific constraints
      console.log("Requesting user media with constraints:", constraints)
      const stream = await navigator.mediaDevices.getUserMedia(constraints)

      this.localStream = stream

      // Set up audio analysis if audio is enabled
      if (audioConfig.enabled !== false && this.audioContext) {
        try {
          const audioSource = this.audioContext.createMediaStreamSource(stream)
          this.audioAnalyser = this.audioContext.createAnalyser()
          audioSource.connect(this.audioAnalyser)

          // Set up audio monitoring
          this._startAudioMonitoring()
        } catch (e) {
          console.warn("Could not set up audio analysis:", e)
        }
      }

      // Create mock track objects
      const audioTrack = {
        setEnabled: (enabled) => {
          stream.getAudioTracks().forEach((track) => {
            track.enabled = enabled
            console.log(`Audio track ${track.id} enabled: ${enabled}`)
          })
          return Promise.resolve()
        },
        close: () => {
          stream.getAudioTracks().forEach((track) => track.stop())
        },
      }

      const videoTrack = {
        setEnabled: (enabled) => {
          stream.getVideoTracks().forEach((track) => {
            track.enabled = enabled
            console.log(`Video track ${track.id} enabled: ${enabled}`)
          })
          return Promise.resolve()
        },
        play: (elementId) => {
          const videoElement = document.createElement("video")
          videoElement.srcObject = stream
          videoElement.autoplay = true
          videoElement.playsInline = true
          videoElement.muted = true // Mute local video to prevent feedback

          const container = document.getElementById(elementId)
          if (container) {
            container.innerHTML = ""
            container.appendChild(videoElement)
          }
        },
        close: () => {
          stream.getVideoTracks().forEach((track) => track.stop())
        },
      }

      this._notifyCallbacks("localTrackStateChanged", {
        audio: { enabled: true, track: audioTrack },
        video: { enabled: true, track: videoTrack },
      })

      return [audioTrack, videoTrack]
    } catch (error) {
      console.error("Error creating local tracks:", error)
      throw error
    }
  }

  _startAudioMonitoring() {
    if (!this.audioAnalyser) return

    const dataArray = new Uint8Array(this.audioAnalyser.frequencyBinCount)

    const checkAudioLevel = () => {
      if (!this.audioAnalyser) return

      this.audioAnalyser.getByteFrequencyData(dataArray)

      // Calculate average volume level
      let sum = 0
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i]
      }
      const average = sum / dataArray.length

      // Log audio level for debugging (uncomment if needed)
      // console.log("Audio level:", average);

      // Check if audio is too low
      if (average < 5 && this.micEnabled) {
        console.warn("Audio level is very low. Microphone might not be working properly.")
      }

      // Continue monitoring
      if (this.isConnected) {
        requestAnimationFrame(checkAudioLevel)
      }
    }

    // Start monitoring
    requestAnimationFrame(checkAudioLevel)
  }

  async publishLocalTracks() {
    console.log("Publishing local tracks")
    return true
  }

  async toggleMicrophone(enabled) {
    console.log(`Toggling microphone: ${enabled}`)
    this.micEnabled = enabled

    if (this.localStream) {
      const audioTracks = this.localStream.getAudioTracks()

      if (audioTracks.length === 0) {
        console.warn("No audio tracks found in local stream")
        return false
      }

      audioTracks.forEach((track) => {
        track.enabled = enabled
        console.log(`Audio track ${track.id} enabled: ${enabled}`)
      })
    }

    this._notifyCallbacks("localTrackStateChanged", {
      audio: { enabled, track: null },
      video: { enabled: this.videoEnabled, track: null },
    })

    return true
  }

  async toggleCamera(enabled) {
    console.log(`Toggling camera: ${enabled}`)
    this.videoEnabled = enabled

    if (this.localStream) {
      const videoTracks = this.localStream.getVideoTracks()

      if (videoTracks.length === 0) {
        console.warn("No video tracks found in local stream")
        return false
      }

      videoTracks.forEach((track) => {
        track.enabled = enabled
        console.log(`Video track ${track.id} enabled: ${enabled}`)
      })
    }

    this._notifyCallbacks("localTrackStateChanged", {
      audio: { enabled: this.micEnabled, track: null },
      video: { enabled, track: null },
    })

    return true
  }

  async startScreenSharing() {
    try {
      console.log("Starting screen sharing")

      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        throw new Error("Screen sharing not supported in this browser")
      }

      // Stop video track if it exists
      if (this.localStream) {
        this.localStream.getVideoTracks().forEach((track) => track.stop())
      }

      // Get screen sharing stream
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
      })

      // Replace video track with screen track
      if (this.localStream) {
        const videoTracks = this.localStream.getVideoTracks()
        if (videoTracks.length > 0) {
          this.localStream.removeTrack(videoTracks[0])
        }
        screenStream.getVideoTracks().forEach((track) => this.localStream.addTrack(track))
      }

      this.screenSharing = true
      return true
    } catch (error) {
      console.error("Error starting screen sharing:", error)
      return false
    }
  }

  async stopScreenSharing() {
    try {
      console.log("Stopping screen sharing")

      if (this.localStream) {
        // Stop screen sharing tracks
        this.localStream.getVideoTracks().forEach((track) => track.stop())

        // Get new camera stream
        const cameraStream = await navigator.mediaDevices.getUserMedia({
          video: true,
        })

        // Replace screen track with camera track
        const videoTracks = this.localStream.getVideoTracks()
        if (videoTracks.length > 0) {
          this.localStream.removeTrack(videoTracks[0])
        }
        cameraStream.getVideoTracks().forEach((track) => this.localStream.addTrack(track))
      }

      this.screenSharing = false
      return true
    } catch (error) {
      console.error("Error stopping screen sharing:", error)
      return false
    }
  }

  _stopLocalTracks() {
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop())
      this.localStream = null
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
const agoraService = new AgoraService()
export default agoraService
