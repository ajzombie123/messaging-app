from werkzeug.exceptions import BadRequest
from bson.objectid import ObjectId
from database import (
    callCollection, 
    groupsCollection, 
    usersCollection, 
    transcriptChunksCollection, 
    finalTranscriptsCollection, 
    meetingSummariesCollection
)
from datetime import datetime
from taskManager import TaskManager
from openai import OpenAI
import os
import json
import tempfile

class CallManager:
    def __init__(self):
        self.callCollection = callCollection
        self.groupCollection = groupsCollection
        self.userCollection = usersCollection
        self.transcriptChunkCollection = transcriptChunksCollection
        self.finalTranscriptCollection = finalTranscriptsCollection
        self.meetingSummaryCollection = meetingSummariesCollection
        self.taskManager = TaskManager()

        self.openAIClient = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))


    """
    Updates a user's inCall status.

    Input:
        - userId (str)
        - status (bool)
    """
    def updateUserCallStatus(self, userId, status):
        self.userCollection.update_one(
            {"_id": ObjectId(str(userId))},
            {"$set": {"inCall": status}}
        )

    """
    Adds a user to the participants list of an active call.

    Input:
        - groupId (str)
        - userId (str)
    """
    def joinCall(self, groupId, userId):
        # This updates the user status to be in call
        self.updateUserCallStatus(userId, True)

        # This adds the user to the callSession array
        call = self.callCollection.find_one({"groupId": groupId, "status": "active"})
        if call:
            # Only add the user if they're not already in the participants list
            if userId not in call["participants"]:
                updatedParticipants = call["participants"] + [userId]
                self.callCollection.update_one(
                    {"_id": call["_id"]},
                    {"$set": {"participants": updatedParticipants}}
                )

    """
    Creates a new call record in the database.

    Input:
        - newCall (dict)
    """
    def createNewCall(self, newCall):
        self.callCollection.insert_one(newCall)

    """
    Retrieves a user's current call status.

    Input:
        - userId (str)
    Output:
        - bool (True if in call, False otherwise)
    """
    def getUserCallStatus(self, userId):
        user = self.userCollection.find_one({"_id": ObjectId(str(userId))})
        return user and user.get("inCall", False)  # Returns True if user is in call, otherwise False

    """
    Retrieves the status of a specific call.

    Input:
        - groupId (str)
    Output:
        - bool (True if active, False otherwise)
    """
    def getCallStatus(self, groupId):
        call = self.callCollection.find_one({"groupId": groupId, "status": "active"})
        return bool(call)  # Returns True if call found, otherwise False

    """
    Resets a user's call status and removes them from any active calls.

    Input:
        - userId (str)
    """
    def resetUserCallStatus(self, userId):
        self.updateUserCallStatus(userId, False)

        # Also remove the user from any active calls they might be in
        active_calls = self.callCollection.find({"status": "active", "participants": userId})
        for call in active_calls:
            updatedParticipants = [u for u in call["participants"] if u != userId]
            if updatedParticipants:
                self.callCollection.update_one(
                    {"_id": call["_id"]},
                    {"$set": {"participants": updatedParticipants}}
                )
            else:
                self.callCollection.delete_one({"_id": call["_id"]})


    """
    Handles a user leaving a call, updating participant lists and potentially returning the meeting summary.

    Input:
        - groupId (str)
        - userId (str)
    Output:
        - dict (meeting summary or {"status": "call_done"})
    """
    def leaveCall(self, groupId, userId):
        call = self.callCollection.find_one({"groupId": groupId, "status": "active"})

        if call:
            # remove the user from the participants
            updatedParticipants = [u for u in call["participants"] if u != userId]
            # Changes the status of the user to be no longer in call
            self.updateUserCallStatus(userId, False)

            # if the call has no more participants, we can delete the call from the database
            if updatedParticipants:
                self.callCollection.update_one(
                    {"_id": call["_id"]},
                    {"$set": {"participants": updatedParticipants}}
                )
            else:
                self.callCollection.delete_one({"_id": call["_id"]})

            # return the meeting summary
            summary, transcript = self.fetchTranscriptAndSummary(groupId, len(updatedParticipants), str(call["_id"]))
            return summary
        else:
            # even if there's no active call, make sure the user is marked as not in a call
            self.updateUserCallStatus(userId, False)
            return {"status": "call_done"}


    """
    Fetches the transcript and summary for a given call ID, generating them if they don't exist.

    Input:
        - groupId (str)
        - memberCount (int)
        - callId (str)
    Output:
        - tuple (dict (summary), dict (transcript))
    """
    def fetchTranscriptAndSummary(self, groupId, memberCount, callId):
        # we can just check if that callId even gives us anything!, instead of member count

        if memberCount > 0:
            summary = {"status": "pending"}
            transcript = {"status": "pending"}

            return summary, transcript

        # try to fetch existing summary and transcript --> we can probably skip this if there is no other get route
        summary = self.meetingSummaryCollection.find_one({"callId": callId})
        transcript = self.finalTranscriptCollection.find_one({"callId": callId})

        if not summary:
            # fetch the transcript
            if not transcript:
                transcript = self.finaliseTranscript(groupId, callId)

            summary = self.generateSummary(groupId, callId, transcript["plainText"])

        summary["_id"] = str(summary["_id"])
        transcript["_id"] = str(transcript["_id"])

        return summary, transcript


    """
    Finalizes the transcript by combining all chunks, sorting them, and storing the complete transcript.

    Input:
        - groupId (str)
        - callId (str)
    Output:
        - dict (final transcript data)
    """
    def finaliseTranscript(self, groupId, callId):
        allChunks = []
        plainText = ""

        allChunks = list(self.transcriptChunkCollection.find({"groupId": groupId}))

        if len(allChunks) > 0:
            # Sort by start time
            allChunks.sort(key=lambda x: x["start"])
            plainText = " ".join(chunk["text"] for chunk in allChunks)

            # Delete the individual chunks in mongoDB
            self.transcriptChunkCollection.delete_many({"groupId": groupId})

        # Create the final transcript
        finalTranscript = {
            "groupId": groupId,
            "callId": callId,
            "startTime": min(chunk["processedAt"] for chunk in allChunks) if allChunks else None,
            "endTime": datetime.now().isoformat(),
            "transcript": allChunks,
            "plainText": plainText,
            "status": "completed"
        }

        # Store the final transcript
        transcriptId = self.finalTranscriptCollection.insert_one(finalTranscript)

        finalTranscript["_id"] = str(transcriptId.inserted_id)
        return finalTranscript


    """
    Generates a meeting summary and analyzes user contributions using the OpenAI API and stores it in the database.

    Input:
        - groupId (str)
        - callId (str)
        - plainText (str)
    Output:
        - dict (meeting summary and analysis data)
    Raises:
        - BadRequest: If there is an error generating the summary and analysis.
     """
    def generateSummary(self, groupId, callId, plainText):
        """Generate a meeting summary and analyze user contributions"""
        try:
            # check if a summary already exists
            existing_summary = self.meetingSummaryCollection.find_one({"callId": callId})
            if existing_summary:
                existing_summary["_id"] = str(existing_summary["_id"])
                return existing_summary

            # call the OpenAi API to generate summary and analyse user contributions
            response = self.openAIClient.chat.completions.create(
                model="gpt-4-turbo",
                messages=[
                    {"role": "system", "content": """You analyze meeting transcripts to:
                    1. Create a concise summary in markdown format with: 1. key points, 2. action items, and 3. decisions made
                    2. Identify the meeting purpose/objective
                    3. Extract all usernames from the transcript (in format "[username]: message")
                    4. Analyze if each user contributed sufficiently to the meeting purpose

                    Format your response as JSON with the following structure:
                    {
                        "summary": "The markdown meeting summary",
                        "meetingPurpose": "Brief description of meeting purpose",
                        "userContributions": {
                            "username1": "yes",
                            "username2": "no"
                        }
                    }

                    A "yes" means the user made meaningful contributions related to the meeting purpose.
                    A "no" means the user didn't contribute enough to the meeting objective."""},
                    {"role": "user", "content": f"Please analyze this meeting transcript:\n\n{plainText}"}
                ],
                response_format={"type": "json_object"},
                max_tokens=1500,
                temperature=0.7
            )

            # extract the analysis from the response
            analysis = json.loads(response.choices[0].message.content)

            # add summary to the database
            summary_data = {
                "groupId": groupId,
                "callId": callId,
                "summary": analysis["summary"],
                "meetingPurpose": analysis["meetingPurpose"],
                "userContributions": analysis["userContributions"],
                "createdAt": datetime.now().isoformat(),
                "status": "completed",
            }
            self.meetingSummaryCollection.insert_one(summary_data)

            summary_data["_id"] = str(summary_data["_id"])
            return summary_data

        except Exception as e:
            raise BadRequest(f"Error generating summary and analysis: {e}")


    """
    Retrieves the group ID of the active call a user is currently in.

    Input:
        - userId (str)
    Output:
        - str or None (groupId if in a call, None otherwise)
    """
    def getCallGroup(self, userId):
        # Find any active call that has this user as a participant
        call = self.callCollection.find_one({"status": "active", "participants": userId})
        return call["groupId"] if call else None
    

    """
    Transcribe's an audio chunk by temporarily saving it locally and then uses
    OpenAI's Whisper API via SDK for transcription

    Input:
        - audioFile (file object): Audio file to transcribe
        - userId (str): ID of user who recorded the audio
        - groupId (str): ID of group the audio belongs to
        - chunkNumber (int): Sequential number of this audio chunk
        - chunkDuration (float): Duration of the audio chunk in seconds
        - relativeChunkStart (float): Start time of chunk relative to recording start
    Output:
        - dict: Contains success status and transcription data or error message
    """
    def transcribeChunk(self, audioFile, userId, groupId, chunkNumber, chunkDuration, relativeChunkStart):
        # get user info to find username
        user =  self.userCollection.find_one({"_id": ObjectId(userId)})

        # Save audio to temporary file
        with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
            audioFile.save(tmp.name)
            tmpPath = tmp.name
        try:
            # open the file in binary mode for the SDK
            with open(tmpPath, "rb") as audioFile:
                print(f"filepath = {tmpPath}")
                print(os.path.getsize(tmpPath))
                try:
                    # call Whisper API through the SDK
                    response = self.openAIClient.audio.transcriptions.create(
                        model="whisper-1",
                        file=audioFile,
                        response_format="verbose_json",
                        timestamp_granularities=["segment"]
                    )

                    # convert the response to a dictionary
                    result = json.loads(response.model_dump_json())
                    
                    # format data and upload chunk
                    fullText = f"[{user['userName']}]: {result['text']}"
                    transcriptChunkData = {
                        "start": relativeChunkStart,
                        "end": relativeChunkStart + result["duration"],
                        "text": fullText,
                        "userId": userId,
                        "groupId": groupId,
                        "chunkNumber": chunkNumber,
                        "processedAt": datetime.now().isoformat()
                    }

                    self.transcriptChunkCollection.insert_one(transcriptChunkData)
                    returnData = {
                        'success': True,
                        'fullText': fullText
                    }
                    return returnData

                except Exception as api_error:
                    print(f"Error from OpenAI API: {api_error}")
                    returnData = {
                        'success': False,
                        'error': str(api_error)
                    }
                    return returnData
        except Exception as e:
            print(f"Error in transcription process: {e}")
            returnData = {
                'success': False,
                'error': str(e)
            }
            return returnData

        finally:
            # clean up temp file
            if os.path.exists(tmpPath):
                os.remove(tmpPath)


    """
    Generates task assignments based on meeting summary and user skills.

    Input:
        - groupId (str): ID of the group the tasks belong to
        - userSkills (dict): Dictionary mapping usernames to their skills
        - summary (dict): Meeting summary containing 'summary' and 'meetingPurpose' keys
    Output:
        - dict: Contains success status and list of created tasks or error message
    """
    def generateTasks(self, groupId, userSkills, summary):
        try:
            meetingSummary = summary.get('summary', '')
            meetingPurpose = summary.get('meetingPurpose', '')

            current_date = datetime.now().date().isoformat()

            # Generate task assignments by sending prompt to openAI
            response = self.openAIClient.chat.completions.create(
                model="gpt-4-turbo",
                messages=[
                    {"role": "system", "content": f"""You analyze meeting summaries to identify action items and assign tasks to users.

    For each action item, create a task with these fields:
    - taskName: A concise name for the task
    - taskDescription: A clear description of what needs to be done
    - assignTo: Username of the most suitable person based on their skills
    - startDate: Start date in YYYY-MM-DD format (use a realistic date after today)
    - endDate: End date in YYYY-MM-DD format (reasonable deadline based on task complexity)
    - priority: Either "Low", "Medium", or "High" based on importance
    - difficulty: A difficulty rating from 1 to 10

    Format your response as a JSON array of tasks like this example:
    [
    {{
        "taskName": "First task name",
        "taskDescription": "Description of first task",
        "assignTo": "username1",
        "startDate": "YYYY-MM-DD",
        "endDate": "YYYY-MM-DD",
        "priority": "High"
        "difficulty": "8",
    }},
    {{
        "taskName": "Second task name",
        "taskDescription": "Description of second task",
        "assignTo": "username2",
        "startDate": "YYYY-MM-DD",
        "endDate": "YYYY-MM-DD",
        "priority": "Medium",
        "difficulty": "4",
    }}
    ]

    Only create tasks for clear action items mentioned in the meeting.
    Assign tasks to distribute work fairly and align with a user's skills if possible.
    Return ONLY the JSON array, with no additional wrapping object.
    """},
                    {"role": "user", "content": f"""Please create task assignments based on this meeting summary:

    Meeting Purpose: {meetingPurpose}

    Summary:
    {meetingSummary}

    Available users and their skills:
    {userSkills}
    Data Today:
    {current_date}

    Return ONLY the JSON array of task objects, with no additional wrapping object.
    """}
                ],
                response_format={"type": "json_object"},
                max_tokens=1500,
                temperature=0.7
            )

            # extract the tasks from the response
            responseContent = response.choices[0].message.content

            # parse extracted AI message to handle both array format and single object format
            try:
                pasrsedResponse = json.loads(responseContent)

                # check if response is a single json object 
                if isinstance(pasrsedResponse, dict) and all(key in pasrsedResponse for key in ["taskName", "taskDescription", "assignTo"]):
                    tasks = [pasrsedResponse]
                # check if response is an array of objects
                elif isinstance(pasrsedResponse, list):
                    tasks = pasrsedResponse
                else:
                    # it might be wrapped in another object so try to extract just the first object if nothing else works
                    tasks = pasrsedResponse.get('tasks', [])
                    if not tasks and isinstance(pasrsedResponse, dict):
                        for key, value in pasrsedResponse.items():
                            if isinstance(value, dict) and "taskName" in value:
                                tasks.append(value)
                                break
            except json.JSONDecodeError:
                returnData = {
                    'success': False,
                    'error': 'Failed to parse model response as JSON'
                }
                return returnData

            # store the tasks in MongoDB and create them through taskManager
            newTasks = []
            for task in tasks:
                taskName = task["taskName"]
                taskDescription = task["taskDescription"]

                # find the user ID from the username
                userAssignedTo = self.userCollection.find_one({"userName": task["assignTo"]})
                assignTo = str(userAssignedTo["_id"])

                startDate = task["startDate"]
                endDate = task["endDate"]
                priority = task["priority"].lower()
                difficulty = task["difficulty"]

                newTask = self.taskManager.createTask(
                    groupId, taskName, taskDescription, assignTo, 
                    startDate, endDate, priority, difficulty
                )
                newTasks.append(newTask)
            
            returnData = {
                'success': True,
                'tasks': newTasks
            }
            return returnData
        
        except Exception as e:
            print(f"Error generating tasks: {e}")
            returnData = {
                'success': False,
                'error': str(e)
            }
            return returnData
