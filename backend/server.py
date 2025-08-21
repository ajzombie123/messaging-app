from flask import Flask, request, jsonify
from flask_bcrypt import Bcrypt
from flask_cors import CORS
from flask_jwt_extended import (
    JWTManager, jwt_required, create_access_token,
    create_refresh_token, get_jwt_identity, get_jwt
)
from flask_jwt_extended.utils import decode_token
from dotenv import load_dotenv
from werkzeug.exceptions import BadRequest, Forbidden
from bson.objectid import ObjectId
from meetingsManager import MeetingsManager
from taskManager import TaskManager
from userManager import UserManager
from groupManager import GroupManager
from callManager import CallManager
from productivityManager import ProductivityManager
from chatManager import ChatManager
from notifsManager import NotificationManager
import os
import json
import tempfile
import datetime
from datetime import timedelta
import atexit
import threading
import signal
import sys
import pytz
from openai import OpenAI
from flask_socketio import SocketIO, emit, send, join_room, leave_room
from database import (
    groupsCollection, usersCollection,
    userSessionsCollection, transcriptChunksCollection,
    finalTranscriptsCollection, callCollection,
    meetingSummariesCollection, notifQueueCollection,
    notifTrackCollection, tasksCollection,
    meetingsCollection
)

from agora_src.RtcTokenBuilder2 import *

# Load environment variables
load_dotenv()

callManager = CallManager()
taskManager = TaskManager()
userManager = UserManager()
meetingsManager = MeetingsManager()
chatManager = ChatManager()
groupManager = GroupManager()
productivityManager = ProductivityManager()

app = Flask(__name__)
# Configure CORS to allow requests from your frontend
bcrypt = Bcrypt(app)
CORS(app, resources={r"/*": {"origins": "*"}}, supports_credentials=True)
socketio = SocketIO(app, cors_allowed_origins="*")
# JWT Configuration
app.config["JWT_SECRET_KEY"] = os.getenv("JWT_SECRET_KEY", "default-secret-key")
app.config["JWT_ACCESS_TOKEN_EXPIRES"] = datetime.timedelta(hours=1)
app.config["JWT_REFRESH_TOKEN_EXPIRES"] = datetime.timedelta(days=30)
app.config["JWT_TOKEN_LOCATION"] = ["headers", "cookies"]
jwt = JWTManager(app)

# Initialize the OpenAI client once
openAIClient = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# Create global NotificationManager instance
notificationManager = NotificationManager()

### ======================== HANDLING NOTIFICATION THREAD ========================
notificationThread = None
def startNotificationWatcher():
    """Start the notification watcher thread"""
    global notificationThread

    if notificationThread is not None and notificationThread.is_alive():
        print("Notification watcher thread is already running")
        return

    notificationThread = threading.Thread(
        target=notificationManager.watchScheduledNotifs,
        daemon=True,
        name="NotificationWatcher"
    )
    notificationThread.start()
    print("Notification watcher thread started")


def stopNotificationWatcher():
    """Stop the notification watcher thread gracefully"""
    global notificationThread

    if notificationThread is not None and notificationThread.is_alive():
        print("Stopping notification watcher thread...")
        notificationManager.stopWatcher()

        notificationThread.join(timeout=5)
        if notificationThread.is_alive():
            print("Warning: Notification thread did not stop gracefully")
        else:
            print("Notification watcher thread stopped successfully")


def signalHandler(sig, frame):
    """Handle shutdown signals"""
    print(f"Received signal {sig}, shutting down...")
    stopNotificationWatcher()
    sys.exit(0)

# Register signal handlers for graceful shutdown
signal.signal(signal.SIGINT, signalHandler)
signal.signal(signal.SIGTERM, signalHandler)

# Register cleanup function to be called on normal exit
atexit.register(stopNotificationWatcher)

### ======================== JWT HELPERS / ENDPOINTS ========================
@jwt.token_in_blocklist_loader
def check_if_token_in_blacklist(jwt_header, jwt_payload):
    # finds the JTI of the user
    jti = jwt_payload["jti"]
    token = userSessionsCollection.find_one({"jti": jti})
    return token and token.get("revoked", False)

# Clean up the expired tokens in the database
def clean_expired_tokens():
    current_time = datetime.datetime.now()
    userSessionsCollection.delete_many({"expires_at": {"$lt": current_time}})

# Token refresh endpoint
@app.route("/api/auth/refresh", methods=["POST"])
@jwt_required(refresh=True)
def refresh():
    """ Refresh access token """
    userId = get_jwt_identity()
    refreshJTI = get_jwt()["jti"]

    # Check if refresh token has been revoked
    token = userSessionsCollection.find_one({"jti": refreshJTI})
    if token and token.get("revoked", False):
        return jsonify({"error": "Token has been revoked"}), 401

    access_token = create_access_token(identity=userId)

    response = jsonify({
        "access_token": access_token
    })

    return response, 200

### ======================== DEBUGGING ENDPOINTS ========================
@app.route("/", methods=["GET"])
def index():
    """Test endpoint to verify server is running"""
    return jsonify({"message": "Flask server is running"}), 200

### ======================== USER ENDPOINTS ========================
@app.route("/api/auth/register", methods=["POST"])
def register():
    """ user registration """

    data = request.get_json()

    requiredFields = ["email", "nameFirst", "nameLast", "password", "userName"]
    if not all(field in data for field in requiredFields):
        raise BadRequest("Missing required fields.")

    result = userManager.register(
        email=data["email"],
        nameFirst=data["nameFirst"],
        nameLast=data["nameLast"],
        password=data["password"],
        userName=data["userName"]
    )

    return jsonify(result), 201

@app.route("/api/auth/verifyEmail", methods=["POST"])
def verifyEmail():
    """ verify email - verify the email address using the verification code """

    data = request.get_json()

    if not data or "emailVerificationCode" not in data:
        raise BadRequest("Missing required field.")

    emailVerificationCode = data.get("emailVerificationCode").strip()

    userManager.verifyEmail(emailVerificationCode)
    return jsonify({"message": "Email successfully verified."}), 200

@app.route("/api/auth/login", methods=["POST"])
def login():
    """ user login & JWT Token Generation """
    data = request.get_json()

    email = data.get("userName").strip()
    password = data.get("password").strip()

    try:
        user = userManager.login(email, password)

        access_token = create_access_token(identity=str(user["_id"]))
        refresh_token = create_refresh_token(identity=str(user["_id"]))

        refresh_token_data = decode_token(refresh_token)

        userSessionsCollection.insert_one({
            "userId": str(user["_id"]),
            "jti": refresh_token_data["jti"],
            "type": "refresh",
            "expires_at": datetime.datetime.fromtimestamp(refresh_token_data["exp"]),
            "revoked": False,
            "created_at": datetime.datetime.now()
        })

        user_data = {
            "_id": str(user["_id"]),
            "userName": user["userName"],
            "nameFirst": user["nameFirst"],
            "nameLast": user["nameLast"],
            "email": user["email"],
            "skills": user.get("skills", [])
        }

        response = jsonify({
            "user": user_data,
            "access_token": access_token,
            "refresh_token": refresh_token
        })

        return response, 200

    except Exception as e:
        return jsonify({"error": str(e)}), 401

@app.route("/api/auth/logout", methods=["POST"])
@jwt_required()
def logout():
    """ User logout - invalidate current tokens """
    jti = get_jwt()["jti"]
    userId = get_jwt_identity()

    userSessionsCollection.insert_one({
        "user_id": userId,
        "jti": jti,
        "type": "access",
        "expires_at": datetime.datetime.fromtimestamp(get_jwt()["exp"]),
        "revoked": True,
        "created_at": datetime.datetime.now()
    })

    clean_expired_tokens()

    response = jsonify({"message": "Successfully logged out"})

    return response, 200

@app.route("/api/auth/forgotPassword", methods=["POST"])
def forgotPassword():
    """ forgot password - send reset link to email """
    data = request.get_json()
    if not data or "email" not in data:
        raise BadRequest("Missing required field.")

    userManager.sendPasswordResetRequest(data.get("email").strip().lower())
    return jsonify({"message": "Password reset code sent if the email exists in our system"}), 200

### ======================== USER PROFILE ENDPOINTS ========================
@app.route("/api/profile", methods=["GET"])
@jwt_required()
def getProfile():
    userId = get_jwt_identity()
    user = userManager.getDetailsById(userId)
    user_data = {
            "_id": str(user["_id"]),
            "userName": user["userName"],
            "nameFirst": user["nameFirst"],
            "nameLast": user["nameLast"],
            "email": user["email"],
            "skills": user["skills"],
        }
    return jsonify(user_data), 200

@app.route("/api/profile/<user_id>", methods=["GET"])
@jwt_required()
def getOtherUserProfile(user_id):
    print(user_id)
    user = userManager.getDetailsById(user_id)
    if not user:
        return jsonify({"msg": "User not found"}), 404

    user_data = {
        "_id": str(user["_id"]),
        "userName": user["userName"],
        "nameFirst": user["nameFirst"],
        "nameLast": user["nameLast"],
        "email": user["email"],
        "skills": user["skills"]
    }
    return jsonify(user_data), 200

@app.route("/api/user/updatePassword", methods=["PATCH"])
def updatePassword():
    """ update user password """
    data = request.get_json()

    if "resetCode" not in data or "newPassword" not in data:
        raise BadRequest("Missing required fields.")

    userManager.updatePassword(data.get("resetCode"), data.get("newPassword"))
    return jsonify({"message": "Password successfully updated."}), 200

@app.route("/api/profile/updateDetails", methods=["PATCH"])
@jwt_required()
def updateDetails():
    """ update user details """
    userId = get_jwt_identity()
    data = request.get_json()

    newNameFirst = data.get("newNameFirst")
    newNameLast = data.get("newNameLast")
    newUserName = data.get("newUserName")

    result = userManager.updateDetails(userId, newNameFirst, newNameLast, newUserName)
    return jsonify(result), 200

@app.route("/api/profile/updateSkills", methods=["PATCH"])
@jwt_required()
def updateSkills():
    """ Append new skills to user's profile """
    userId = get_jwt_identity()
    data = request.get_json()

    newSkills = data["skills"]

    userManager.updateSkill(userId, newSkills)

    return jsonify({"message": "Skills successfully updated."}), 200

### ======================== GROUP ENDPOINTS ========================
@app.route("/api/group/create", methods=["POST"])
@jwt_required()
def createGroup():
    """create a group"""
    userId = get_jwt_identity()
    data = request.get_json()
    groupName = data["groupName"]
    groupManager.createGroup(groupName, userId)
    return jsonify({"message": f"{groupName} has been successfully created."}), 201

@app.route("/api/groups", methods=["GET"])
@jwt_required()
def getAllUserGroup():
    """ Get group information """
    userId = get_jwt_identity()

    group_data = groupManager.getAllUserGroup(userId)

    return jsonify(group_data), 200

@app.route("/api/group/<groupId>", methods=["GET"])
@jwt_required()
def getGroupInfo(groupId):
    """ Get group information """
    group = groupManager.groupsCollection.find_one({"_id": ObjectId(groupId)})

    group_data = {
            "_id": str(group["_id"]),
            "groupName": group["groupName"],
            "admin": group["admin"],
            "members": group["members"]
        }

    return jsonify(group_data), 200

@app.route("/api/group/add/<groupId>", methods=["POST"])
@jwt_required()
def addMember(groupId):
    """ add a user as a member to a group """
    data = request.get_json()
    email = data["email"].lower()
    userName = groupManager.addMember(groupId, email)
    return jsonify({"message": f'{userName} was successfully added to group.'}), 200

@app.route("/api/group/leave/<groupId>", methods=["POST"])
@jwt_required()
def leaveGroup(groupId):
    """ Leave a group """
    userId = get_jwt_identity()

    userName =  groupManager.removeMember(groupId, userId)
    return jsonify({"message": f'{userName} successfully left the group.'}), 200

@app.route("/api/group/transferLeadership/<groupId>", methods=["POST"])
@jwt_required()
def transferLeadership(groupId):
    """ Transfer group leadership to another user """
    userId = get_jwt_identity()
    data = request.get_json()
    requiredFields = ["newAdmin"]
    newAdmin = data["newAdmin"]
    if not all(field in data for field in requiredFields):
        raise BadRequest("Missing required fields.")

    newAdminUserName = groupManager.transferAdmin(groupId, userId, newAdmin)

    return jsonify({"message": f'{newAdminUserName} is now the new owner of the group.'}), 200

@app.route("/api/group/kick/<groupId>", methods=["POST"])
@jwt_required()
def kickMember(groupId):
    """ Kick a member from the group """
    userId = get_jwt_identity()
    data = request.get_json()
    requiredFields = ["kickedMember"]
    if not all(field in data for field in requiredFields):
        raise BadRequest("Missing required fields.")

    kickedMemberUserName = groupManager.kickMember(groupId, userId, data["kickedMember"])
    return jsonify({"message": f"{kickedMemberUserName} successfully kicked from the group."}), 200

@app.route("/api/group/delete/<groupId>", methods=["DELETE"])
@jwt_required()
def deleteGroup(groupId):
    """ Delete a group """
    userId = get_jwt_identity()

    groupName = groupManager.deleteGroup(userId, groupId)
    return jsonify({"message": f'Group {groupName} has been deleted, and all members have been removed.'}), 200

@app.route("/api/group/<groupId>/getAllMembers", methods=["GET"])
@jwt_required()
def getAllGroupMembers(groupId):
    """Returns all the members of a group"""
    members = groupManager.getAllGroupMembers(groupId)

    return jsonify(members), 200

### ======================== GROUP DASHBOARD ENDPOINTS ========================
@app.route("/api/group/dashboard/<groupId>", methods=["GET"])
@jwt_required()
def getTasks(groupId):
    """Return all the tasks within a specific group"""
    tasks = taskManager.listAllTasks(groupId)
    return jsonify(tasks), 200

@app.route("/api/group/dashboard/<groupId>/createTask", methods=["POST"])
@jwt_required()
def createTask(groupId):
    """create a new task within a specific group"""
    data = request.get_json()
    taskName = data.get("taskName")
    taskDescription = data.get("taskDescription")
    assignTo = data.get("assignTo")
    startDate = data.get("startDate")
    endDate = data.get("endDate")
    priority = data.get("priority")
    difficulty = data.get("difficulty")
    newTask = taskManager.createTask(
        groupId, taskName, taskDescription, assignTo, startDate, endDate, priority, difficulty
    )

    sendAt = productivityManager.getThresholdDate(startDate, endDate, priority)
    sendAt_iso = sendAt.isoformat()
    taskId = newTask["_id"]

    # Schedule notification for inactive date
    message = f"You have not interacted with the task: {taskName} in a while"

    notificationManager.scheduleNotification(data.get("assignTo"), groupId, "inactive", message, sendAt_iso, taskId=taskId)

    # Schedule notification for overdue date
    message = f"You are past the due date for task: {taskName}"
    endDate_dt = datetime.datetime.strptime(endDate, "%Y-%m-%d")

    # Get the Sydney timezone
    sydney_tz = pytz.timezone('Australia/Sydney')
    # Localize the datetime to Sydney timezone
    sydney_endDate_dt = sydney_tz.localize(endDate_dt)
    # Convert to ISO format with timezone info included
    endDate_iso = sydney_endDate_dt.isoformat()
    notificationManager.scheduleNotification(data.get("assignTo"), groupId, "overdue", message, endDate_iso, taskId=taskId)

    return newTask

@app.route("/api/group/dashboard/moveTask/<taskId>", methods=["PUT"])
@jwt_required()
def moveTask(taskId):
    """Move the status of a specific task"""
    data = request.get_json()
    newStatus = data.get("status")

    updatedTask = taskManager.moveTask(taskId, newStatus)

    userId = updatedTask["assignTo"]
    groupId = updatedTask["groupId"]

    # If inactive task exists in queue then delete it
    notificationManager.deleteScheduledNotif(userId, groupId, "inactive", taskId)

    # Updating productivty
    if newStatus == "Completed":
        # Delete the scheduled notification for overdue task if it exists
        notificationManager.deleteScheduledNotif(userId, groupId, "overdue", taskId)

    return jsonify(updatedTask), 200

@app.route("/api/group/dashboard/deleteTask/<taskId>", methods=["DELETE"])
@jwt_required()
def deleteTask(taskId):
    """Delete a specific task"""
    userId = get_jwt_identity()
    task = tasksCollection.find_one({"_id": ObjectId(taskId)})

    if task["status"].lower() == "completed":
        # The person who clicks complete task will be the one to get the
        # productivity points
        productivityManager.addUserProductivity(
            # task["assignTo"],
            userId,
            task["groupId"],
            task["priority"],
            task["difficulty"]
        )

    groupId = task["groupId"]
    userIdTemp = task["assignTo"]

    # Delete any scheduled notifications for this task
    notificationManager.deleteScheduledNotif(userIdTemp, groupId, "inactive", taskId)
    notificationManager.deleteScheduledNotif(userIdTemp, groupId, "overdue", taskId)

    result = taskManager.deleteTask(taskId, userId)

    return jsonify({"message": result}), 200

@app.route("/api/group/dashboard/editTask/<taskId>", methods=["PUT"])
@jwt_required()
def editTask(taskId):
    """Edit a specific task"""
    data = request.get_json()
    taskName = data.get("taskName")
    taskDescription = data.get("taskDescription")
    assignTo = data.get("assignTo")
    startDate = data.get("startDate")
    endDate = data.get("endDate")
    priority = data.get("priority")
    difficulty = data.get("difficulty")
    updatedTask = taskManager.editTask(
        taskId, taskName, taskDescription, assignTo, startDate, endDate, priority, difficulty
    )

    # Get new threshold date
    sendAt = productivityManager.getThresholdDate(startDate, endDate, priority)
    sendAt_iso = sendAt.isoformat()
    taskId = updatedTask["_id"]
    groupId = updatedTask["groupId"]

    # Schedule notification for inactive date
    notificationManager.updateScheduledNotif(assignTo, groupId, "inactive", sendAt_iso, taskId)

    # Schedule notification for overdue date
    endDate_dt = datetime.datetime.strptime(endDate, "%Y-%m-%d")

    # Get the Sydney timezone
    sydney_tz = pytz.timezone('Australia/Sydney')
    # Localize the datetime to Sydney timezone
    sydney_endDate_dt = sydney_tz.localize(endDate_dt)
    # Convert to ISO format with timezone info included
    endDate_iso = sydney_endDate_dt.isoformat()
    notificationManager.updateScheduledNotif(assignTo, groupId, "overdue", endDate_iso, taskId)

    return jsonify(updatedTask), 200

### ======================== CALL ENDPOINTS ========================
@app.route("/api/getCallStatus/<groupId>", methods=['GET'])
def getCallStatus(groupId):
    """This would return the status of a call"""
    """This should return True or False, True for active, False for inactive"""
    try:
        status = callManager.getCallStatus(groupId)
        return jsonify({"status": status}), 200
    except Exception as e:
        print(f"Error in getCallStatus: {e}")
        return jsonify({"error": str(e)}), 500


@app.route("/api/generateToken", methods=['POST'])
@jwt_required()
def generateToken():
    userId = get_jwt_identity()
    # Get Agora credentials from environment variables
    AGORA_APP_ID = os.getenv("AGORA_APP_ID")
    AGORA_CERT_ID = os.getenv("AGORA_CERT_ID")

    data = request.json
    if not data or 'groupId' not in data:
        return jsonify({"error": "Missing groupId in request"}), 400

    groupId = data.get('groupId')

    # Set token expiration
    expirationTimeInSeconds = 3600
    privilegeExpiredSeconds = 3600

    print(f"Generating token for userId: {userId}, groupId: {groupId}")

    # Check for existing call in this group
    existingCall = callManager.getCallStatus(groupId)

    # Check if user is already in a call (potentially stale state)
    userInCall = callManager.getUserCallStatus(userId)

    # If user has stale call state but is trying to join the same group's call,
    # we should reset their state and let them join
    if userInCall and groupId == callManager.getCallGroup(userId):
        # User is trying to rejoin the same call they were in - let them
        print(f"User {userId} is rejoining their existing call in group {groupId}")
        # We don't reset their state as they're rejoining the same call
    elif userInCall:
        # User is in a different call - handle the conflict
        print(f"User {userId} is in another call. Resetting their state.")
        callManager.resetUserCallStatus(userId)

    # Generate the Agora token
    token = RtcTokenBuilder.build_token_with_uid(
        AGORA_APP_ID,
        AGORA_CERT_ID,
        groupId,
        userId,
        Role_Publisher,
        expirationTimeInSeconds,
        privilegeExpiredSeconds
    )

    # Create a new call if one doesn't exist
    if not existingCall:
        newCall = {
            "groupId": groupId,
            "hostUserId": userId,
            "token": token,
            "status": "active",
            "createdAt": datetime.datetime.now(),
            "participants": []
        }
        callManager.createNewCall(newCall)

    # Add user to the call
    callManager.joinCall(groupId, userId)

    return jsonify({'token': token}), 200


### ======================== ERROR HANDLERS ========================
@app.errorhandler(BadRequest)
def handle_bad_request(e):
    return jsonify({"error": str(e)}), 400

@app.errorhandler(Exception)
def handle_exception(e):
    print(f"Unhandled exception: {e}")
    return jsonify({"error": "Internal server error", "details": str(e)}), 500

### ======================== GROUP CHAT ENDPOINTS ========================
@app.route("/api/<groupId>/chat", methods=["GET"])
def getAllGroupMessages(groupId):
    """Gets all the message of a specific group"""
    messages = chatManager.getAllMessages(groupId)
    return jsonify({"messages": messages}), 200

@socketio.on("join_room")
def handle_join_room(data):
    """Handle join room"""
    groupId = data["groupId"]
    print(f"User joined room: {groupId}")
    join_room(groupId)
    return {"status": "success", "message": f"Joined room {groupId}"}

@socketio.on("leave_room")
def handle_leave_room(data):
    groupId = data["groupId"]
    print(f"User left room: {groupId}")
    leave_room(groupId)
    return {"status": "success", "message": f"Left room {groupId}"}

### ======================== AI ENDPOINTS ========================
@app.route('/api/leaveCall', methods=['POST'])
@jwt_required()
def leave_call():
    """Leaves call"""
    try:
        userId = get_jwt_identity()
        data = request.json

        if not data or 'groupId' not in data:
            return jsonify({"error": "Missing groupId in request"}), 400

        groupId = data['groupId']

        # leaveCall automatically returns the summary of the call
        meetingSummary = callManager.leaveCall(groupId, userId)
        if meetingSummary["status"] == "completed":
            message = chatManager.sendMessage(groupId, meetingSummary["summary"], "AI", 
                                              userId, isAI = True, isMeeting = True, callId = meetingSummary["callId"])

            # Use socketio instance directly to emit to all users in the room
            socketio.emit("receive_message", message, room=groupId)

        return jsonify({"message": "User left the call"}), 200

    except Exception as e:
        print(f"Error in leaveCall: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/transcribeChunk', methods=['POST'])
def transcribe_chunk():
    """Transcribe an audio chunk using OpenAI's Whisper API via SDK"""

    if 'audio' not in request.files:
        return jsonify({'error': 'No audio file provided'}), 400

    # extract chunk data sent from frontend
    audioFile = request.files['audio']
    userId = request.form.get('userId')
    groupId = request.form.get('groupId')
    chunkNumber = int(request.form.get('chunkNumber'))
    chunkDuration = int(request.form.get('chunkDuration'))
    relativeChunkStart = float(request.form.get('relativeChunkStart')) / 1000  # Convert ms to seconds

    returnData = callManager.transcribeChunk(
        audioFile,
        userId,
        groupId,
        chunkNumber,
        chunkDuration,
        relativeChunkStart
    )
    if returnData["success"] == True:
        return jsonify(returnData)
    else:
        return jsonify({'error': returnData["error"]}), 500

@socketio.on("send_message")
def handle_send_message(data):
    groupId = data["groupId"]
    userName = data["userName"]
    text = data["text"]
    userId = data["userId"]

    # check if message starts with @honeypackAI
    if text.startswith("@honeypackAI"):
        # extract the actual query
        ai_query = text[len("@honeypackAI"):].strip()

        # process the regular user message first
        message = chatManager.sendMessage(groupId, text, userName, userId)
        emit("receive_message", message, room=groupId)

        # trigger the AI response after sending user message
        try:
            response = openAIClient.chat.completions.create(
                model="gpt-4-turbo",
                messages=[
                    {"role": "system", "content": """You are an helpful assistant whose role is to answer a user's questions and provide useful advice.
                    If you are unsure how to help, ask the user to resend the prompt with more context or information"""},
                    {"role": "user", "content": f"Please answer this query:\n\n{ai_query}"}
                ],
                max_tokens=1500,
                temperature=0.7
            )

            messageText = response.choices[0].message.content

            # Create an AI message
            ai_message = chatManager.sendMessage(groupId, messageText, "AI", userId, isAI=True)

            # Emit the AI response to the room
            emit("receive_message", ai_message, room=groupId)

        except Exception as e:
            print(f"Error when generating AI response: {e}")
            # send error message as AI
            error_message = chatManager.sendMessage(groupId, "Sorry, I couldn't process that request.", "AI", userId, isAI=True)
            socketio.emit("receive_message", error_message, room=groupId)
    else:
        # regular message handling
        message = chatManager.sendMessage(groupId, text, userName, userId)
        emit("receive_message", message, room=groupId)


@app.route('/api/generateTasks', methods=['POST'])
def generate_tasks():
    """Generate task assignments based on meeting summary and user skills"""

    data = request.json
    callId = data.get('callId')
    groupId = data.get('groupId')

    if not callId or not groupId:
        return jsonify({'error': 'Missing required parameters'}), 400

    # get skills of every user in the group
    userSkills = {}
    members = groupManager.getAllGroupMembers(groupId)
    for member in members:
        memberUserId = member["userId"]
        user = usersCollection.find_one({"_id":ObjectId(memberUserId)})
        userSkills[member["userName"]] = user["skills"]

    # Retrieve the existing summary
    summary = meetingSummariesCollection.find_one({"callId": callId})
    if not summary:
        return jsonify({'error': 'Meeting summary not found for this callId'}), 404

    returnData = callManager.generateTasks(groupId, userSkills, summary)

    if returnData["success"] == True:
        return jsonify(returnData)
    else:
        return jsonify({'error': returnData["error"]}), 500

@app.route("/api/<groupId>/analytics", methods=["GET"])
@jwt_required()
def retrieveUserProductivity(groupId):
    """Returns a specific productivity of a user"""
    try:
        userId = get_jwt_identity()

        group = groupsCollection.find_one({"_id": ObjectId(groupId)})
        if not group:
            raise BadRequest("group does not exist")

        memberIds = group["members"]

        userProductivityList = []
        for memberId in memberIds:
            userProductivity, userCompletionRate = ProductivityManager.getUserProductivity(memberId, groupId)
            userProductivityList.append({memberId: [userProductivity, userCompletionRate]})

        return jsonify({"productivity": userProductivityList}), 200
    except BadRequest as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        app.logger.error(f"Error retrieving productivity: {str(e)}")
        return jsonify({"error": "Internal server error"}), 500

### ======================== MEETINGS ENDPOINTS ========================
@app.route("/api/groups/<groupId>/createMeeting", methods=["POST"])
@jwt_required()
def createGroupMeeting(groupId):
    """Create a meeting within a specific group"""
    data = request.get_json()

    requiredFields = ["date", "startTime", "endTime", "agenda", "title"]
    if not all(field in data for field in requiredFields):
        raise BadRequest("Missing required fields: 'date', 'title', 'startTime', 'endTime', and 'agenda'.")

    date = data.get('date')
    startTime = data.get('startTime')
    endTime = data.get('endTime')
    agenda = data.get('agenda')
    participants = data.get('participants', [])
    title = data.get('title')

    newMeeting = meetingsManager.createMeeting(groupId, date, startTime, endTime, agenda, title, participants)
    newMeeting["_id"] = str(newMeeting["_id"])

    # Combine date and time into a datetime string
    datetime_str = f"{date} {startTime}"
    startTime_dt = datetime.datetime.strptime(datetime_str, "%Y-%m-%d %H:%M")
    # Get the Sydney timezone
    sydney_tz = pytz.timezone('Australia/Sydney')

    # Localize the datetime to Sydney timezone
    sydney_dt = sydney_tz.localize(startTime_dt)
    # send reminder 5 minutes early
    reminder_time = sydney_dt - timedelta(minutes=5)
    reminder_time_iso = reminder_time.isoformat()

    # Schedule reminder for meeting
    message = f"You have a meeting soon at {startTime}"

    for participant in participants:
        notificationManager.scheduleNotification(participant, groupId, "meeting", message, reminder_time_iso, meetingId=newMeeting["_id"])

    return jsonify(newMeeting), 200

@app.route("/api/groups/deleteGroupMeeting", methods=["DELETE"])
@jwt_required()
def deleteGroupMeeting():
    """Delete a specifc scheduled meeting"""
    data = request.get_json()

    if "meetingId" not in data:
        raise BadRequest("Missing required field: 'meetingId'.")
    meetingId = data.get('meetingId')

    # find more meeting info
    meetingOld = meetingsCollection.find_one({"_id": ObjectId(meetingId)})
    groupId = meetingOld["groupId"]
    participants = meetingOld["participants"]

    # delete scheduled reminder for meeting
    for participant in participants:
        notificationManager.deleteScheduledNotif(participant, groupId, "meeting", meetingId=meetingId)

    meetingsManager.deleteMeeting(meetingId)

    return jsonify({"message": f"Meeting {meetingId} deleted successfully."})

@app.route("/api/groups/<groupId>/getAllGroupMeetings", methods=["GET"])
@jwt_required()
def getAllGroupMeetings(groupId):
    """Returns all the scheduled meeting of a specific group"""
    return jsonify(meetingsManager.getAllMeetings(groupId)), 200

@app.route("/api/groups/<groupId>/editGroupMeeting", methods=["POST"])
@jwt_required()
def editGroupMeeting(groupId):
    """"Edit a specific group"""
    data = request.get_json()

    requiredFields = ["meetingId", "newDate", "newStartTime", "newEndTime", "newAgenda", "title"]
    if not all(field in data for field in requiredFields):
        raise BadRequest("Missing required fields: 'meetingId', 'newDate', 'newStartTime', 'newEndTime', and 'newAgenda'.")

    meetingId = data.get('meetingId')
    newDate = data.get('newDate')
    newStartTime = data.get('newStartTime')
    newEndTime = data.get('newEndTime')
    newAgenda = data.get('newAgenda')
    participants = data.get('participants')
    title = data.get('title')

    updatedMeeting = meetingsManager.editMeeting(
        meetingId,
        newDate,
        newStartTime,
        newEndTime,
        newAgenda,
        title,
        participants=participants
    )

    # Combine date and time into a datetime string
    datetime_str = f"{newDate} {newStartTime}"
    startTime_dt = datetime.datetime.strptime(datetime_str, "%Y-%m-%d %H:%M")
    # Get the Sydney timezone
    sydney_tz = pytz.timezone('Australia/Sydney')

    # Localize the datetime to Sydney timezone
    sydney_dt = sydney_tz.localize(startTime_dt)
    # send reminder 5 minutes early
    reminder_time = sydney_dt - timedelta(minutes=5)
    reminder_time_iso = reminder_time.isoformat()

    # Schedule reminder for meeting
    message = f"You have a meeting soon at {newStartTime}"

    for participant in participants:
        notificationManager.updateScheduledNotif(participant, groupId, "meeting", reminder_time_iso, meetingId=meetingId, message=message)

    return jsonify(updatedMeeting), 200


### ======================== NOTIFICATIONS ENDPOINTS ========================
@app.route('/api/notifications/schedule', methods=['POST'])
def scheduleNotifications():
    """Schedule a notification for either tasks / or meeting"""
    data = request.get_json()

    requiredFields = ["userId", "groupId", "notifType", "message", "sendAt", "taskId", "productivityChange"]
    if not all(field in data for field in requiredFields):
        raise BadRequest("Missing required fields")

    sendAt = data["sendAt"]
    taskId = data["taskId"]
    productivityChange = data["productivityChange"]

    if data["sendAt"].rstrip().upper() == "NONE": sendAt = None
    if data["taskId"].rstrip().upper() == "NONE": taskId = None
    if data["productivityChange"].rstrip().upper() == "NONE": productivityChange = None

    notificationManager.scheduleNotification(
        data['userId'],
        data['groupId'],
        data['notifType'],
        data['message'],
        sendAt,
        taskId,
        productivityChange,
    )
    return jsonify({"success": True})

@app.route('/api/notifications/user/<userId>/group/<groupId>', methods=['GET'])
def getUserNotifications(userId, groupId):
    """Returns all the notification of a specific user"""
    notifications = notificationManager.getUserGroupNotifications(userId, groupId)
    # Convert ObjectId to string for JSON serialization
    for notif in notifications:
        notif['_id'] = str(notif['_id'])
    return jsonify(notifications)

@app.route('/api/notifications/group/<groupId>', methods=['GET'])
def getAllNotifications(userId, groupId):
    """Return all notification of a specific user (used by admin)"""
    notifications = notificationManager.getGroupNotifications(userId, groupId)
    # Convert ObjectId to string for JSON serialization
    for notif in notifications:
        notif['_id'] = str(notif['_id'])
    return jsonify(notifications)

@app.route('/api/notifications/<notifId>/read', methods=['POST'])
def markRead(notifId):
    """Mark a notification as read"""
    data = request.get_json()
    notificationManager.markAsRead(notifId, data['userId'])
    return jsonify({"success": True})

@app.route('/api/notifications/<notifId>', methods=['DELETE'])
def deleteNotifications(notifId):
    """Delete a specific notification"""
    print(f"Received DELETE request for notification: {notifId}")
    data = request.get_json()
    print(f"Request body: {data}")

    notificationManager.deleteNotification(notifId, data['userId'])
    return jsonify({"success": True})


# Run the server
if __name__ == '__main__':
    # Only start the notification watcher in the main worker process
    if not os.environ.get('WERKZEUG_RUN_MAIN') or os.environ.get('WERKZEUG_RUN_MAIN') == 'true':
        startNotificationWatcher()

    socketio.run(app, host="0.0.0.0", port=9900, debug=False, allow_unsafe_werkzeug=True)