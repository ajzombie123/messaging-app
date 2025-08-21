import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import AgoraRTC from 'agora-rtc-sdk-ng';
import RecordRTC from 'recordrtc';
import { useUser } from '../UserContext';
import './VideoCall.css';

/**
 * VideoCall component for handling video conferencing functionality
 * Manages audio/video streams, screen sharing, and audio transcription
 * @returns {JSX.Element} Video call interface
 */
const VideoCall = () => {
  const { currentGroupID } = useUser();
  const userId = localStorage.getItem('userId');

  // State for tracking call status and controls
  const [isJoined, setIsJoined] = useState(false);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteUsers, setRemoteUsers] = useState({});
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptChunks, setTranscriptChunks] = useState([]);

  // References to maintain persistent values across renders
  const clientRef = useRef(null);
  const localTracksRef = useRef([]);
  const screenTrackRef = useRef(null);
  const streamsContainerRef = useRef(null);
  const displayFrameRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordingDataRef = useRef({
    startTime: null,
    lastChunkTimestamp: null,
    chunkCounter: 0
  });

  const [userIdInDisplayFrame, setUserIdInDisplayFrame] = useState(null);

  /**
   * Refreshes authentication token
   * @returns {Promise<boolean>} Success status of token refresh
   */
  const refreshToken = async () => {
    try {
      const response = await axios.post('http://localhost:9900/api/auth/refresh', {}, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('refreshToken')}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.data.access_token) {
        localStorage.setItem('accessToken', response.data.access_token);
        return true;
      }
      return false;
    } catch (error) {
      console.error("Error refreshing token:", error);
      return false;
    }
  };

  /**
   * Fetches Agora token for the current group
   * @param {string} groupId - ID of the group for the call
   * @returns {Promise<string|null>} Agora token or null if fetch fails
   */
  const fetchToken = async (groupId) => {
    try {

      
      const response = await axios.post(
        'http://localhost:9900/api/generateToken',
        { groupId: groupId },  
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data.token;
    } catch (error) {
      if (error.response && error.response.status === 401) {
        const refreshed = await refreshToken();
        if (refreshed) {
          try {
            const response = await axios.post(
              'http://localhost:9900/api/generateToken',
              { groupId: groupId },  
              {
                headers: {
                  'Authorization': `Bearer ${localStorage.getItem('accessToken')}`, 
                  'Content-Type': 'application/json'
                }
              }
            );
            return response.data.token;
          } catch (retryError) {
            console.error("Error after token refresh:", retryError);
            return null;
          }
        }
      }
      
      if (error.response) {
        console.error("Error response data:", error.response.data);
      }
      console.error("Error fetching token:", error);
      return null;
    }
  };

  /**
   * Notifies backend when a user leaves a call
   * @param {string} groupId - ID of the group call being left
   * @returns {Promise<void>}
   */
  const notifyBackendLeaveCall = async (groupId) => {
    try {
      await axios.post('http://localhost:9900/api/leaveCall',
        { groupId: groupId },  
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
            'Content-Type': 'application/json'
          }
        }
      );

    } catch (error) {
      console.error("Error notifying backend about leaving call:", error);
    }
  };

  /**
   * Initializes and starts a video call
   * @returns {Promise<void>}
   */
  const startBasicCall = async () => {

    if (!currentGroupID || !userId) {
      console.error("Group ID or User ID is missing");
      return;
    }

    try {
      clientRef.current = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });

      const agoraToken = await fetchToken(currentGroupID);
      if (!agoraToken) {
        console.error("Failed to fetch token");
        return;
      }
      await clientRef.current.join(process.env.REACT_APP_AGORA_APP_ID, currentGroupID, agoraToken, userId);
      clientRef.current.on('user-published', handleUserPublished);
      clientRef.current.on('user-left', handleUserLeft);

      await joinStream();
      setIsJoined(true);
    } catch (error) {
      console.error("Error joining call:", error);
    }
  };

  /**
   * Joins audio/video stream and initializes local tracks
   * @returns {Promise<void>}
   */
  const joinStream = async () => {
    try {
      localTracksRef.current = await AgoraRTC.createMicrophoneAndCameraTracks(
        {},
        {
          encoderConfig: {
            width: { min: 640, ideal: 1920, max: 1920 },
            height: { min: 480, ideal: 1080, max: 1080 }
          }
        }
      );

      await clientRef.current.publish([localTracksRef.current[0], localTracksRef.current[1]]);
      startAudioRecording();
      createLocalPlayer();
    } catch (error) {
      console.error("Error joining stream:", error);
    }
  };

  /**
   * Starts recording audio for transcription
   * @returns {Promise<void>}
   */
  const startAudioRecording = async () => {
    try {
      if (!localTracksRef.current[0]) {
        console.error("No audio track available");
        return;
      }

      const audioTrack = localTracksRef.current[0].getMediaStreamTrack();
      const audioStream = new MediaStream([audioTrack]);
      
      const recorder = RecordRTC(audioStream, {
        type: 'audio',
        mimeType: 'audio/wav',
        recorderType: RecordRTC.StereoAudioRecorder,
        timeSlice: 12000, 
        desiredSampRate: 16000,
        numberOfAudioChannels: 1, 
        
        ondataavailable: async (blob) => {
          const currentTimestamp = Date.now();
          
          if (!recordingDataRef.current) {
            recordingDataRef.current = {
              startTime: currentTimestamp,
              lastChunkTimestamp: currentTimestamp,
              chunkCounter: 0
            };
          }
          
          const relativeChunkStart = recordingDataRef.current.lastChunkTimestamp 
            ? currentTimestamp - recordingDataRef.current.lastChunkTimestamp 
            : 0;
          
          recordingDataRef.current.lastChunkTimestamp = currentTimestamp;
          
          const isSilent = await checkIfSilent(blob);
          if (isSilent) {
            return; 
          }
          
          await uploadAndTranscribeChunk(
            blob, 
            recordingDataRef.current.chunkCounter, 
            12000, 
            relativeChunkStart
          );
          
          recordingDataRef.current.chunkCounter++;
        }
      });
      
      mediaRecorderRef.current = recorder;
      recorder.startRecording();
      setIsTranscribing(true);
    } catch (error) {
      console.error("Error starting audio recording:", error);
    }
  };

  /**
   * Checks if an audio blob contains mostly silence
   * @param {Blob} blob - Audio data to analyze 
   * @returns {Promise<boolean>} True if audio is silent
   */
  const checkIfSilent = async (blob) => {
    try {
      const audioCtx = new AudioContext();
      const arrayBuffer = await blob.arrayBuffer();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

      const rawData = audioBuffer.getChannelData(0); 
      let total = 0;
      for (let i = 0; i < rawData.length; i++) {
        total += Math.abs(rawData[i]);
      }
      const average = total / rawData.length;

      return average < 0.01;
    } catch (err) {
      console.error("Error checking audio silence:", err);
      return false; 
    }
  };

  /**
   * Uploads and transcribes an audio chunk
   * @param {Blob} blob - Audio data to transcribe
   * @param {number} chunkNumber - Sequence number of the chunk
   * @param {number} chunkDuration - Duration of chunk in ms
   * @param {number} relativeChunkStart - Start time relative to previous chunk
   * @returns {Promise<void>}
   */
  const uploadAndTranscribeChunk = async (blob, chunkNumber, chunkDuration, relativeChunkStart) => {
    try {
      const formData = new FormData();
      formData.append('audio', blob, `chunk-${chunkNumber}.wav`);
      formData.append('userId', userId);
      formData.append('groupId', currentGroupID);
      formData.append('chunkNumber', chunkNumber);
      formData.append('chunkDuration', chunkDuration);
      formData.append('relativeChunkStart', relativeChunkStart);
      formData.append('audioFormat', 'wav');

      const response = await fetch('http://localhost:9900/api/transcribeChunk', {
        method: 'POST',
        body: formData
      });

      const result = await response.json();

      if (result.success && result.fullText) {
        setTranscriptChunks(prev => [
          ...prev,
          {
            chunkNumber,
            start: relativeChunkStart / 1000, 
            text: result.fullText,
            timestamp: new Date().toISOString()
          }
        ]);
  
      } else {
        console.warn(`Chunk ${chunkNumber} transcription incomplete:`, result);
      }
    } catch (error) {
      console.error(`Error transcribing chunk ${chunkNumber}:`, error);
    }
  };

  /**
   * Stops audio recording and transcription
   */
  const stopAudioRecording = () => {
    try {
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.stopRecording(() => {
    
          mediaRecorderRef.current = null;
        });
        setIsTranscribing(false);
      }


    } catch (error) {
      console.error("Error stopping audio recording:", error);
    }
  };

  /**
   * Creates the local video player element
   */
  const createLocalPlayer = () => {
    const videoContainer = document.createElement('div');
    videoContainer.className = 'video__container';
    videoContainer.id = `user-container-${userId}`;

    const videoPlayer = document.createElement('div');
    videoPlayer.className = 'video-player';
    videoPlayer.id = `user-${userId}`;

    videoContainer.appendChild(videoPlayer);
    streamsContainerRef.current.appendChild(videoContainer);

    if (localTracksRef.current[1]) {
      localTracksRef.current[1].play(`user-${userId}`);
    }

    videoContainer.addEventListener('click', expandVideoFrame);
  };

  /**
   * Handles when a remote user publishes a track
   * @param {Object} user - Remote user who published a track
   * @param {string} mediaType - Type of media published (audio/video)
   * @returns {Promise<void>}
   */
  const handleUserPublished = async (user, mediaType) => {
    await clientRef.current.subscribe(user, mediaType);

    setRemoteUsers(prev => ({
      ...prev,
      [user.uid]: user
    }));

    let player = document.getElementById(`user-container-${user.uid}`);
    if (!player) {
      const videoContainer = document.createElement('div');
      videoContainer.className = 'video__container';
      videoContainer.id = `user-container-${user.uid}`;

      const videoPlayer = document.createElement('div');
      videoPlayer.className = 'video-player';
      videoPlayer.id = `user-${user.uid}`;

      videoContainer.appendChild(videoPlayer);
      streamsContainerRef.current.appendChild(videoContainer);

      videoContainer.addEventListener('click', expandVideoFrame);
    }

    if (userIdInDisplayFrame) {
      const videoFrame = document.getElementById(`user-container-${user.uid}`);
      if (videoFrame && videoFrame.id !== userIdInDisplayFrame) {
        videoFrame.style.height = '100px';
        videoFrame.style.width = '100px';
      }
    }

    if (mediaType === 'video') {
      user.videoTrack.play(`user-${user.uid}`);
    }

    if (mediaType === 'audio') {
      user.audioTrack.play();
    }
  };

  /**
   * Handles when a remote user leaves the call
   * @param {Object} user - Remote user who left
   */
  const handleUserLeft = (user) => {
    setRemoteUsers(prev => {
      const updatedUsers = { ...prev };
      delete updatedUsers[user.uid];
      return updatedUsers;
    });

    const item = document.getElementById(`user-container-${user.uid}`);
    if (item) {
      item.remove();
    }

    if (userIdInDisplayFrame === `user-container-${user.uid}`) {
      displayFrameRef.current.style.display = null;
      setUserIdInDisplayFrame(null);

      const videoFrames = document.getElementsByClassName('video__container');
      for (let i = 0; i < videoFrames.length; i++) {
        videoFrames[i].style.height = '300px';
        videoFrames[i].style.width = '300px';
      }
    }
  };

  /**
   * Expands a video frame to full display
   * @param {Event} e - Click event
   */
  const expandVideoFrame = (e) => {
    let child = displayFrameRef.current.children[0];
    if (child) {
      streamsContainerRef.current.appendChild(child);
    }

    displayFrameRef.current.style.display = 'block';
    displayFrameRef.current.appendChild(e.currentTarget);
    setUserIdInDisplayFrame(e.currentTarget.id);
    
    const videoFrames = document.getElementsByClassName('video__container');
    for (let i = 0; i < videoFrames.length; i++) {
      if (videoFrames[i].id !== e.currentTarget.id) {
        videoFrames[i].style.height = '100px';
        videoFrames[i].style.width = '100px';
      }
    }
  };

  /**
   * Hides the expanded display frame
   */
  const hideDisplayFrame = () => {
    if (userIdInDisplayFrame) {
      setUserIdInDisplayFrame(null);
      displayFrameRef.current.style.display = null;
      
      let child = displayFrameRef.current.children[0];
      if (child) {
        streamsContainerRef.current.appendChild(child);
      }
      
      const videoFrames = document.getElementsByClassName('video__container');
      for (let i = 0; i < videoFrames.length; i++) {
        videoFrames[i].style.height = '300px';
        videoFrames[i].style.width = '300px';
      }
    }
  };

  /**
   * Starts sharing the user's screen
   * @returns {Promise<void>}
   */
  const startScreenSharing = async () => {
    try {
      if (isScreenSharing) {
  
        return;
      }
      
      screenTrackRef.current = await AgoraRTC.createScreenVideoTrack({
        encoderConfig: {
          framerate: 15,
          height: 1080,
          width: 1920,
        },
      });
      
      if (localTracksRef.current[1]) {
        await clientRef.current.unpublish(localTracksRef.current[1]);
        localTracksRef.current[1].stop();
      }
      
      await clientRef.current.publish(screenTrackRef.current);

      const screenContainer = document.getElementById(`user-container-screen-${userId}`);
      if (!screenContainer) {
        const videoContainer = document.createElement('div');
        videoContainer.className = 'video__container';
        videoContainer.id = `user-container-screen-${userId}`;
        
        const videoPlayer = document.createElement('div');
        videoPlayer.className = 'video-player';
        videoPlayer.id = `user-screen-${userId}`;
        
        videoContainer.appendChild(videoPlayer);
        streamsContainerRef.current.appendChild(videoContainer);
        
        videoContainer.addEventListener('click', expandVideoFrame);
      }
      
      screenTrackRef.current.play(`user-screen-${userId}`);
      screenTrackRef.current.on('track-ended', stopScreenSharing);
      
      setIsScreenSharing(true);
    } catch (error) {
      console.error("Error sharing screen:", error);
    }
  };

  /**
   * Stops screen sharing
   * @returns {Promise<void>}
   */
  const stopScreenSharing = async () => {
    try {
      if (!isScreenSharing || !screenTrackRef.current) {
        return;
      }

      await clientRef.current.unpublish(screenTrackRef.current);
      screenTrackRef.current.close();
      
      const screenContainer = document.getElementById(`user-container-screen-${userId}`);
      if (screenContainer) {
        screenContainer.remove();
      }
      
      if (isCameraOn && localTracksRef.current[1]) {
        await clientRef.current.publish(localTracksRef.current[1]);
        localTracksRef.current[1].play(`user-${userId}`);
      }
      
      setIsScreenSharing(false);
    } catch (error) {
      console.error("Error stopping screen share:", error);
    }
  };

  /**
   * Toggles microphone mute state
   * @returns {Promise<void>}
   */
  const toggleMic = async () => {
    if (localTracksRef.current[0]) {
      if (localTracksRef.current[0].muted) {
        await localTracksRef.current[0].setMuted(false);
        setIsMicOn(true);
      } else {
        await localTracksRef.current[0].setMuted(true);
        setIsMicOn(false);
      }
    }
  };

  /**
   * Toggles camera on/off state
   * @returns {Promise<void>}
   */
  const toggleCamera = async () => {
    if (localTracksRef.current[1]) {
      if (localTracksRef.current[1].muted) {
        await localTracksRef.current[1].setMuted(false);
        setIsCameraOn(true);
      } else {
        await localTracksRef.current[1].setMuted(true);
        setIsCameraOn(false);
      }
    }
  };

  /**
   * Toggles screen sharing state
   * @returns {Promise<void>}
   */
  const toggleScreenSharing = async () => {
    if (isScreenSharing) {
      await stopScreenSharing();
    } else {
      await startScreenSharing();
    }
  };

  /**
   * Leaves the current video call
   * @returns {Promise<void>}
   */
  const leaveStream = async () => {
    try {
      stopAudioRecording();

      if (isScreenSharing) {
        await stopScreenSharing();
      }

      if (currentGroupID) {
        await notifyBackendLeaveCall(currentGroupID);
      }

      for (let i = 0; i < localTracksRef.current.length; i++) {
        localTracksRef.current[i].stop();
        localTracksRef.current[i].close();
      }

      await clientRef.current.unpublish(localTracksRef.current);

      const container = document.getElementById(`user-container-${userId}`);
      if (container) {
        container.remove();
      }

      if (userIdInDisplayFrame === `user-container-${userId}`) {
        displayFrameRef.current.style.display = null;
        setUserIdInDisplayFrame(null);

        const videoFrames = document.getElementsByClassName('video__container');
        for (let i = 0; i < videoFrames.length; i++) {
          videoFrames[i].style.height = '300px';
          videoFrames[i].style.width = '300px';
        }
      }

      setIsJoined(false);
      setRemoteUsers({});
      setTranscriptChunks([]);
    } catch (error) {
      console.error("Error leaving stream:", error);
    }
  };

  // Setup event listener for display frame
  useEffect(() => {
    if (displayFrameRef.current) {
      displayFrameRef.current.addEventListener('click', hideDisplayFrame);
    }

    return () => {
      if (displayFrameRef.current) {
        displayFrameRef.current.removeEventListener('click', hideDisplayFrame);
      }
    };
  }, []);

  // Cleanup effect for call resources
  useEffect(() => {
    return () => {
      if (isJoined && currentGroupID) {
        if (mediaRecorderRef.current) {
          mediaRecorderRef.current.stopRecording(() => {
      
            mediaRecorderRef.current = null;
          });
        }
        
        notifyBackendLeaveCall(currentGroupID);

        if (localTracksRef.current.length > 0) {
          localTracksRef.current.forEach(track => {
            track.stop();
            track.close();
          });
        }

        if (screenTrackRef.current) {
          screenTrackRef.current.close();
        }

        if (clientRef.current) {
          clientRef.current.unpublish(localTracksRef.current).then(() => {
            clientRef.current.leave();
          }).catch(error => {
            console.error("Error during cleanup:", error);
          });
        }
      }
    };
  }, [isJoined, currentGroupID]);

  return (
    <div className="video-call-container">
      <div id="stream__box" ref={displayFrameRef} className="stream__box"></div>
      <div id="streams__container" ref={streamsContainerRef} className="streams__container"></div>
      
      <div className="controls">
        {!isJoined ? (
          <button id="join-btn" className="control-button" onClick={startBasicCall}>
            Join Call
          </button>
        ) : (
          <div className="stream__actions">
            <button
              id="mic-btn"
              className={`control-button ${isMicOn ? 'active' : ''}`}
              onClick={toggleMic}
            >
              {isMicOn ? 'Mute Mic' : 'Unmute Mic'}
            </button>

            <button
              id="camera-btn"
              className={`control-button ${isCameraOn ? 'active' : ''}`}
              onClick={toggleCamera}
            >
              {isCameraOn ? 'Turn Off Camera' : 'Turn On Camera'}
            </button>

            <button
              id="screen-btn"
              className={`control-button ${isScreenSharing ? 'active' : ''}`}
              onClick={toggleScreenSharing}
            >
              {isScreenSharing ? 'Stop Sharing' : 'Share Screen'}
            </button>

            <button id="leave-btn" className="control-button leave" onClick={leaveStream}>
              Leave
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoCall;