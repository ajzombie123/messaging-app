from bson import ObjectId
from werkzeug.exceptions import BadRequest
from database import meetingsCollection
from helperFunctions import validateDate
class MeetingsManager():
    def __init__(self):
        self.meetingsCollection = meetingsCollection

    """
    Creates a new meeting

    Input:
        - groupId (str): The groupId
        - date (str): The date
        - startTime (str): The start time
        - endTime (str): The end time
        - agenda (str): The agenda of the meeting
        - title (str): The title of the meeting
        - participants (list): List of participants, optional. Default None.
    """
    def createMeeting(self, groupId, date, startTime, endTime, agenda, title, participants=None):
        if not participants:
            participants = []

        try:
            validateDate(date, "date")
        except BadRequest as e:
            raise BadRequest("Invalid date.")

        newMeeting = {
            "groupId": groupId,
            "date": date,
            "title": title,
            "startTime": startTime,
            "endTime": endTime,
            "agenda": agenda,
            "participants": participants
        }

        result = self.meetingsCollection.insert_one(newMeeting)

        newMeeting["_id"] = str(result.inserted_id)

        return newMeeting

    """
    Delete a specfic meeting.

    Input:
        - meetingId (str): The id of the meeting.
    Raise:
        - Bad request if meeting does not exist
    """
    def deleteMeeting(self, meetingId):
        meeting = self.meetingsCollection.find_one({"_id": ObjectId(meetingId)})

        if not meeting:
            raise BadRequest(f"Meeting {meetingId} not found")

        self.meetingsCollection.delete_one({"_id": ObjectId(meetingId)})

    """
    Retrieves all the meetings of a specific group.

    Input:
        - groupId (str): The id of a specific group.
    Output:
        - list: A list of meetingId.
    """
    def getAllMeetings(self, groupId):
        meetings = self.meetingsCollection.find({"groupId": groupId})
        return [{**meeting, "_id": str(meeting["_id"])} for meeting in meetings]

    """
    Edits information of a specifc meeting.

    Input:
        - meetingId (str): The id of the meeting.
        - newDate (str): optional.
        - newStartTime (str): optional.
        - newEndTime (str): optional.
        - newAgenda (str): optional.
        - title (str): optional.
        - participants (list): List of participants, optional. Default None.
    Output:
        - list: A list of meetingId.
    """
    def editMeeting(self, meetingId, newDate, newStartTime, newEndTime, newAgenda, title, participants=None):
        meeting = self.meetingsCollection.find_one({"_id": ObjectId(meetingId)})

        if not meeting:
            raise BadRequest(f"Meeting {meetingId} not found")

        updatedFields = {}
        if newDate:
            updatedFields["date"] = newDate

        try:
            validateDate(newDate, "newDate")
        except BadRequest as e:
            raise BadRequest("Invalid date.")

        if newAgenda:
            updatedFields["agenda"] = newAgenda
        if title:
            updatedFields["title"] = title

        # Add participants to updated fields if provided
        if participants is not None:
            updatedFields["participants"] = participants

        if updatedFields:
            self.meetingsCollection.update_one({"_id": ObjectId(meetingId)}, {"$set": updatedFields})
        else:
            raise BadRequest(f"Fields can not be empty")

        updatedMeeting = self.meetingsCollection.find_one({"_id": ObjectId(meetingId)})
        updatedMeeting["_id"] = str(updatedMeeting["_id"])

        # Ensure participants field exists
        if "participants" not in updatedMeeting:
            updatedMeeting["participants"] = []

        return updatedMeeting

