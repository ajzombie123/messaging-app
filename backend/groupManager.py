from werkzeug.exceptions import BadRequest, Forbidden
from bson.objectid import ObjectId
from helperFunctions import isValidGroupName, deleteAllGroupInfo
from database import groupsCollection, usersCollection

class GroupManager:
    def __init__(self):
        self.groupsCollection = groupsCollection
        self.usersCollection = usersCollection


    """
    Creates a new group with the specified name and adds the creator as the admin and a member.

    Input:
        - groupName (str): The name of the new group.
        - userId (str): The ID of the user creating the group.
    Output:
        - dict: The data of the newly created group, including its ID as a string.
    Raises:
        - BadRequest: If the user does not exist or if the group name is invalid.
    """
    def createGroup(self, groupName, userId):
        # Check if the user exists
        if self.usersCollection.find_one({"_id": ObjectId(userId)}) is None:
            raise BadRequest("createGroup: User does not exist")

        # Validate the group name
        if not isValidGroupName(groupName):
            raise BadRequest("createGroup: Group name is not valid")

        # Insert the new group into the groups collection
        result = self.groupsCollection.insert_one({
            "groupName": groupName,
            "admin": str(userId),
            "members": [str(userId)],
            "totalTasks": 0
        })

        # Get the ID of the newly inserted group
        groupId = result.inserted_id
        newGroup = self.groupsCollection.find_one({"_id": ObjectId(groupId)})
        newGroup["_id"] = str(newGroup["_id"])

        # Update the user's data to include the new group with default settings
        updateData = {
            "$set": {
                f"groups.{str(groupId)}": {
                    "notification": "all",
                    "productivity": 0.0,
                    "tasksCompleted": 0,
                }
            }
        }

        self.usersCollection.update_one(
            {"_id": ObjectId(userId)},
            updateData
        )

        return newGroup

    """
    Retrieves all groups that a specific user is a member of.

    Input:
        - userId (str): The ID of the user.
    Output:
        - list: A list of dictionaries, where each dictionary represents a group the user belongs to.
                Each dictionary contains the group's ID (as a string), name, admin ID, and member IDs.
    """
    def getAllUserGroup(self, userId):
        # Find the user by their ID
        user = self.usersCollection.find_one({"_id": ObjectId(userId)})

        groups_data = []

        # Iterate through the user's 'groups' dictionary (if it exists)
        for groupId in user.get("groups", {}):
            # Find the group details by its ID
            group = self.groupsCollection.find_one({"_id": ObjectId(groupId)})

            # Create a dictionary with relevant group information
            group_data = {
                "_id": str(group["_id"]),
                "groupName": group.get("groupName", group.get("name", "Unnamed Group")),
                "admin": group["admin"],
                "members": group["members"]
            }
            groups_data.append(group_data)

        return groups_data

    """
    Adds a member to a group using the member's email address.

    Input:
        - groupId (str): The ID of the group to add the member to.
        - email (str): The email address of the user to add.
    Output:
        - str: The userName of the newly added member.
    Raises:
        - BadRequest: If the group ID is invalid, the user does not exist, or the user is already a member.
    """
    def addMember(self, groupId, email):
        # Find the group by its ID
        group = self.groupsCollection.find_one({"_id": ObjectId(groupId)})
        # Find the user by their email address
        user = self.usersCollection.find_one({"email": email})

        # Check if the group exists
        if not group:
            raise BadRequest("addMember: Group id is invalid.")

        # Check if the user exists
        if not user:
            raise BadRequest("addMember: User does not exist.")

        # Check if the user is already a member of the group
        if str(user["_id"]) in group.get("members", []):
            raise BadRequest("addMember: User is already a member of the group.")

        # Add the user's ID to the group's members list
        self.groupsCollection.update_one(
            {"_id": ObjectId(groupId)},
            {"$push": {"members": str(user["_id"])}}
        )

        # Update the user's data to include the new group with default settings
        updateData = {
            "$set": {
                f"groups.{str(groupId)}": {
                    "notification": "all",
                    "productivity": 0.0,
                    "tasksCompleted": 0,
                }
            }
        }

        self.usersCollection.update_one(
            {"_id": user["_id"]},
            updateData,
            upsert=True
        )

        return user["userName"]

    """
    Removes a member from a group.

    Input:
        - groupId (str): The ID of the group to remove the member from.
        - userId (str): The ID of the user to remove.
    Output:
        - str: The userName of the removed member.
    Raises:
        - BadRequest: If the group ID is invalid or the user does not exist.
        - BadRequest: If the user to be removed is the admin of the group.
    """
    def removeMember(self, groupId, userId):
        # Find the group by its ID
        group = self.groupsCollection.find_one({"_id": ObjectId(groupId)})
        # Check if the group exists
        if not group:
            raise BadRequest("removeMember: Group id is invalid.")

        # Find the user by their ID
        user = self.usersCollection.find_one({'_id': ObjectId(userId)})
        # Check if the user exists
        if user is None:
            raise BadRequest("removeMember: User does not exist.")

        # Prevent the admin from leaving the group
        if userId == group.get("admin"):
            raise BadRequest("removeMember: Admin cannot leave the group.")

        # Remove the user's ID from the group's members list
        self.groupsCollection.update_one(
            {"_id": ObjectId(groupId)},
            {"$pull": {"members": userId}}
        )

        # Remove the group information from the user's document
        self.usersCollection.update_one(
            {"_id": ObjectId(userId)},
            {"$unset": {f"groups.{groupId}": ""}}
        )

        return user["userName"]

    """
    Updates the notification settings for a specific user within a specific group.

    Input:
        - userId (str): The ID of the user whose settings are being updated.
        - groupId (str): The ID of the group.
        - notifs (str): The new notification setting.
    Raises:
        - BadRequest: If the user or group is not found, or if the user is not a member of the group.
    """
    def updateUserGroupSettings(self, userId, groupId, notifs):
        # Find the user by their ID
        user = self.usersCollection.find_one({"_id": ObjectId(userId)})
        # Check if the user exists
        if not user:
            raise BadRequest("updateUserGroupSettings: User not found")

        # Check if the user is a member of the specified group
        if groupId not in user.get("groups", {}):
            raise BadRequest("updateUserGroupSettings: User is not a member of this group")

        # Find the group by its ID
        group = self.groupsCollection.find_one({"_id": ObjectId(groupId)})
        # Check if the group exists
        if not group:
            raise BadRequest("updateUserGroupSettings: Group not found")

        # Get the current group settings for the user
        group_settings = user["groups"][str(groupId)]

        # Update the notification setting
        if notifs:
            group_settings["notification"] = notifs

        # Update the user's data with the modified group settings
        self.usersCollection.update_one(
            {"_id": ObjectId(userId)},
            {"$set": {f"groups.{str(groupId)}": group_settings}}
        )

    """
    Retrieves a list of all members in a specific group.

    Input:
        - groupId (str): The ID of the group.
    Output:
        - list: A list of dictionaries, where each dictionary represents a member with their userId, userName, and email.
    Raises:
        - BadRequest: If the group does not exist.
    """
    def getAllGroupMembers(self, groupId):
        # Find the group by its ID
        group = self.groupsCollection.find_one({"_id": ObjectId(groupId)})
        # Check if the group exists
        if not group:
            raise BadRequest("getAllGroupMembers: Group does not exist")
        membersReturn = []
        # Iterate through the member IDs in the group
        for member_id in group["members"]:
            # Find each member's details by their ID
            member = self.usersCollection.find_one({"_id": ObjectId(member_id)})
            # Add member details to the return list if the member exists
            if member:
                membersReturn.append({
                    "userId": str(member_id),
                    "userName": member["userName"],
                    "email": member["email"]
                })
        return membersReturn

    """
    Transfers the adminship of a group to a new member.

    Input:
        - groupId (str): The ID of the group.
        - userId (str): The ID of the current admin initiating the transfer.
        - newAdmin (str): The ID of the new admin.
    Output:
        - str: The userName of the new admin.
    Raises:
        - BadRequest: If the group is not found.
        - Forbidden: If the current user is not the admin of the group.
        - BadRequest: If the new admin is not a member of the group.
    """
    def transferAdmin(self, groupId, userId, newAdmin):
        # Find the group by its ID
        group = self.groupsCollection.find_one({"_id": ObjectId(groupId)})
        # Check if the group exists
        if not group:
            raise BadRequest("transferAdmidn: Group not found.")

        # Check if the current user is the admin
        self.isAdminGivenGroup(userId, group)

        # Check if the new admin is a member of the group
        if newAdmin not in group["members"]:
            raise BadRequest("transferAdmidn: The new admin must be a member of the group.")

        # Update the group's admin field
        self.groupsCollection.update_one(
            {"_id": ObjectId(groupId)},
            {"$set": {"admin": newAdmin}}
        )
        # Retrieve the userName of the new admin
        newAdminReturn = self.usersCollection.find_one({"_id": ObjectId(newAdmin)})
        return newAdminReturn["userName"]

    """
    Kicks a member from a group (only accessible to the group admin).

    Input:
        - groupId (str): The ID of the group.
        - adminId (str): The ID of the admin initiating the kick.
        - kickedMemberId (str): The ID of the member to be kicked.
    Output:
        - str: The userName of the kicked member.
    Raises:
        - BadRequest: If the group is not found.
        - Forbidden: If the current user is not the admin of the group.
    """
    def kickMember(self, groupId, adminId, kickedMemberId):
        # Find the group by its ID
        group = self.groupsCollection.find_one({"_id": ObjectId(groupId)})
        # Check if the group exists
        if group is None:
            raise BadRequest("kickMember: Group not found.")

        # Check if the current user is the admin
        self.isAdminGivenGroup(adminId, group)

        # Call the removeMember function to remove the member
        return self.removeMember(groupId, kickedMemberId)

    """
    Deletes a group (only accessible to the group admin).

    Input:
        - userId (str): The ID of the user attempting to delete the group.
        - groupId (str): The ID of the group to delete.
    Output:
        - str: The name of the deleted group.
    Raises:
        - BadRequest: If the group is not found.
        - Forbidden: If the current user is not the admin of the group.
    """
    def deleteGroup(self, userId, groupId):
        # Find the group by its ID
        group = self.groupsCollection.find_one({"_id": ObjectId(groupId)})
        # Check if the group exists
        if not group:
            raise BadRequest("deleteGroup: Group not found.")

        # Get the name of the group to return
        groupName = group["groupName"]

        # Check if the current user is the admin
        self.isAdminGivenGroup(userId, group)

        # Ensure the user deleting is the admin
        if group.get("admin") != userId:
            raise Forbidden("You are not the admin of this group.")

        # Remove all members from the group in their user documents
        allMembers = group["members"]
        for member in allMembers:
            self.removeMemberGivenGroup(member, groupId)

        # Delete the group from the groups collection
        self.groupsCollection.delete_one({"_id": ObjectId(groupId)})

        # Delete all the group info from the database
        deleteAllGroupInfo(groupId)
        return groupName

    """
    Helper function to check if a user is the admin of a given group.

    Input:
        - userId (str): The ID of the user to check.
        - group (dict): The group document.
    Raises:
        - Forbidden: If the user is not the admin of the group.
    """
    def isAdminGivenGroup(self, userId, group):
        if group.get("admin") != userId:
            raise Forbidden("You are not the admin of this group.")

    """
    Helper function to remove a group from a user's document.

    Input:
        - userId (str): The ID of the user.
        - groupId (str): The ID of the group to remove from the user's data.
    """
    def removeMemberGivenGroup(self, userId, groupId):
        # Find the user by their ID
        user = self.usersCollection.find_one({'_id': ObjectId(userId)})
        # Check if the user exists
        if user is None:
            raise BadRequest("removeMemberGivenGroup: User does not exist.")

        # Remove the group information from the user's data
        self.usersCollection.update_one(
            {"_id": ObjectId(userId)},
            {"$unset": {f"groups.{groupId}": ""}}
        )
