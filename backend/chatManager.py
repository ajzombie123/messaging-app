from werkzeug.exceptions import BadRequest
from bson.objectid import ObjectId
from userManager import UserManager
from database import messagesCollection, groupsCollection
from datetime import datetime

class ChatManager:
    def __init__(self):
        self.messagesCollection = messagesCollection
        self.groupsCollection = groupsCollection
        self.userManager = UserManager()  # Create an instance of the class

    """
    Sends a message to a specific group.

    Input:
        - groupId (str): The ID of the group to send the message to.
        - text (str): The content of the message.
        - userName (str): The name of the user sending the message.
        - userId (str): The ID of the user sending the message.
        - isAI (bool, optional): Indicates if the message is from an AI. Defaults to False.
        - isMeeting (bool, optional): Indicates if the message is the meeting summary of a meeting. Defaults to False.
        - callId (str, optional): The ID of the call, used to identify specific meeting messages. Defaults to None.
    Output:
         - dict: The newly created message object.
    Raises:
        - BadRequest: If the group does not exist.
    """
    def sendMessage(self, groupId, text, userName, userId, isAI = False, isMeeting = False, callId = None):
        # Find the group's pre-existing messages in the database
        group = self.messagesCollection.find_one({"_id": ObjectId(groupId)})

        now = datetime.now()
        formattedDatetime = now.strftime("%d-%m-%Y %H:%M:%S")

        if isAI:
            # Specific format for AI messages
            newMessage = {
                "isAI": True,
                "timestamp": formattedDatetime,
                "message": text,
            }
            if isMeeting: 
                # Specfic format for message containing meeting summary
                newMessage["isMeeting"] = True
                newMessage["callId"] = callId
        else:
            user = self.userManager.getDetailsById(userId)  # Call method on the instance
            newMessage = {
                    "userId": userId,
                    "userName": userName,
                    "timestamp": formattedDatetime,
                    "message": text,
                    "nameFirst": user["nameFirst"],
                    "nameLast": user["nameLast"]
            }
        # if no messages for the group, add a new entry into the collection for the specific group
        if not group:
            # find the group name to create new messages entry into the database
            groupName = self.groupsCollection.find_one({"_id": ObjectId(groupId)})["groupName"]
            if not groupName:
                raise BadRequest("Group does not exist")
                        
            newGroup = {
                "_id": ObjectId(groupId),
                "name": groupName,
                "creation": formattedDatetime,
                "messages": [newMessage]
            }
            self.messagesCollection.insert_one(newGroup)
        else: # update group messages if group already exists
            self.messagesCollection.update_one(
                {"_id": ObjectId(groupId)},
                {"$push": {"messages": newMessage}}
            )

        return newMessage

    """
    Retrieves all messages for a specific group.

    Input:
        - groupId (str): The ID of the group to retrieve messages from.
    Output:
        - list: A list of message objects for the group.
    Raises:
        - BadRequest: If the group does not exist.
    """
    def getAllMessages(self, groupId):
        group = self.messagesCollection.find_one({"_id": ObjectId(groupId)})

        if not group:
            raise BadRequest("Group not found.")

        return group["messages"]

