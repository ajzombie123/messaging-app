from werkzeug.exceptions import BadRequest, Forbidden
from bson.objectid import ObjectId
from datetime import datetime, time, timezone, timedelta
import threading
from threading import Thread, Event
from database import (
    groupsCollection, usersCollection,
    tasksCollection, notifsCollection,
    notifTrackCollection, notifQueueCollection
)

# Supported notification types
# notifType = ["meeting", "overdue", "inactive", "prodUpdate", "prodWarning"]

class NotificationManager:
    """
    Manages all notification-related functionality including creation,
    scheduling, tracking, and delivery of notifications.
    """
    
    def __init__(self):
        """
        Initialize the NotificationManager with database collections, 
        productivity manager for sending relevant productivity penalties
        and create a stop event for the notification watcher thread.
        """
        # Initialize database connections
        self.notifCollection = notifsCollection
        self.tasks = tasksCollection  
        self.users = usersCollection
        self.groups = groupsCollection
        self.notifTrack = notifTrackCollection
        self.notifQueue = notifQueueCollection
        
        self.stopEvent = Event()


    """
        Schedule a notification for a specific time, or send immediately if no time is provided.

        Input:
            - userId (str): The ID of the user who will receive the notification
            - groupId (str): The ID of the group associated with the notification
            - notifType (str): Type of notification (meeting, overdue, inactive, etc.)
            - message (str): The notification message content
            - sendAt (str): ISO format datetime string when notification should be sent
            - taskId (str, optional): Associated task ID, if applicable
            - meetingId (str, optional): Associated meeting ID, if applicable

        Note:
            If sendAt is None or empty, the notification is sent immediately.
    """
    def scheduleNotification(self, userId, groupId, notifType, message, sendAt, taskId=None, meetingId=None):
        
        if not sendAt:  # send right away if no scheduled time
            trackId = None
            self.createGroupNotification(
                userId,
                groupId,
                trackId, 
                notifType,
                message,
                taskId,
                meetingId
            )
            return
        
        # extract date and time for the notification to be sent
        sendTime = datetime.fromisoformat(sendAt)

        # send tracker noitification that will expire at the scheduled time
        notifT = {
            "scheduledFor": sendTime,  # Time-To-Live field
        }
        notifTrackId = self.notifTrack.insert_one(notifT)
        trackId = str(notifTrackId.inserted_id)

        # send notification to queue, which will get sent once the tracker notification expires
        notifQ = {
            "trackId": trackId,
            "userId": userId,
            "groupId": groupId,
            "type": notifType,
            "message": message,
            "taskId": taskId,
            "meetingId": meetingId,
        }
        self.notifQueue.insert_one(notifQ)
        return

    """
    Delete a scheduled notification if it exists.

    Input:
        - userId (str): The user ID associated with the notification
        - groupId (str): The group ID associated with the notification
        - notifType (str): Type of notification to delete
        - taskId (str, optional): Task ID to identify the notification if applicable
        - meetingId (str, optional): Meeting ID to identify the notification if applicable
    """
    def deleteScheduledNotif(self, userId, groupId, notifType, taskId=None, meetingId=None):
        # find the notification in the queue
        if taskId: # for task related reminders
            notifQ = self.notifQueue.find_one({"taskId": taskId, "type": notifType})
        elif meetingId: # for meeting reminders
            notifQ = self.notifQueue.find_one({"meetingId": meetingId})
        else:   # for productivity reminders
            notifQ = self.notifQueue.find_one({"userId": userId, "groupId": groupId})

        # if noitification does not exist it was either sent or deleted earlier
        if not notifQ:
            print("notification does not exist in queue")
            return
        trackId = notifQ["trackId"]


        # we must delete from the queue frist to ensure it doesn't get sent 
        # when the deletion of the tracker is detected by the server 
        if taskId: 
            self.notifQueue.delete_one({"taskId": taskId, "type": notifType})
        elif meetingId: 
            self.notifQueue.delete_one({"userId": userId, "meetingId": meetingId})

        self.notifTrack.delete_one({"_id": ObjectId(trackId)})
        return
    
    """
        Update a scheduled notification with a new date and optionally a new message.

        Input:
            - userId (str): The user ID associated with the notification
            - groupId (str): The group ID associated with the notification
            - notifType (str): Type of notification to delete
            - newDate (str): ISO format datetime string for the new time when the notification will be sent
            - taskId (str, optional): Task ID to identify the notification if applicable
            - meetingId (str, optional): Meeting ID to identify the notification if applicable
            - message (str, optional): New message content if updating a meeting notification
    """
    def updateScheduledNotif(self, userId, groupId, notifType, newDate, taskId=None, meetingId=None, message=None):
        # extract date and time for the notification to be sent
        newScheduledDate = datetime.fromisoformat(newDate)
        
        if taskId: # for task related reminders
            notifQ = self.notifQueue.find_one({"taskId": taskId, "type": notifType})
        elif meetingId: # for meeting reminders
            notifQ = self.notifQueue.find_one({"meetingId": meetingId})
        else:   # for productivity reminders
            notifQ = self.notifQueue.find_one({"userId": userId, "groupId": groupId})

        if not notifQ:
            if meetingId:
                # reshedule a notification for the meeting
                self.scheduleNotification(userId, groupId, notifType, message, newDate, taskId=None, meetingId=meetingId)
            print("notification does not exist in queue")
            return

        # If it's a meeting notification, update the message if a new one is provided
        if meetingId and message: 
            self.notifQueue.update_one({"userId": userId, "meetingId": meetingId}, {"$set": {"message": message}})

        trackId = notifQ["trackId"]
        self.notifTrack.update_one(
            {"_id": ObjectId(trackId)},
            {
                "$set": {"scheduledFor": newScheduledDate},
            }
        )
        return
    
    """
        Monitor the notification track collection for TTL (Time-To-Live) deletions.
        
        This method watches for documents that have been automatically deleted by MongoDB's
        TTL mechanism and processes the associated notifications when their scheduled time arrives.
        
        This method is designed to run in a separate thread.
    """
    def watchScheduledNotifs(self):
        # define pipeline to watch for mongoDB deletions
        pipeline = [{"$match": {"operationType": "delete"}}]
        try:
            # being the stream in the notifTrack collection
            with self.notifTrack.watch(pipeline) as stream:
                print("[STREAM] Watching for TTL deletions...")
                while not self.stopEvent.is_set():
                    # Use next with a timeout so we can periodically check the stop event
                    try:
                        # look for changes
                        change = stream.try_next()
                        if change:  # if deletion detected then send the scheduled notification
                            notifId = change["documentKey"]["_id"]
                            print(f"[STREAM] TTL deleted checkAt field in document with _id: {notifId}")
                            self.sendScheduledNotification(str(notifId))
                    
                    except StopIteration:
                        # no changes yet so continue waiting
                        pass
                    # wait a bit before checking again to avoid high CPU usage
                    self.stopEvent.wait(timeout=1.0)
                print("[STREAM] Notification watcher stopping...")
        except Exception as e:
            print(f"[STREAM] Error in notification watcher: {e}")

    """
        Signal the notification watcher thread to stop.
        
        This method sets the stop event that the watcher thread monitors,
        causing it to terminate gracefully.
    """
    def stopWatcher(self):
        self.stopEvent.set()
        print("[STREAM] Stop signal sent to notification watcher")

    """
        Send a notification that was previously scheduled.
        
        Input:
            - trackId (str): The ID of the tracking document associated with the notification
            
        Returns:
            None
    """
    def sendScheduledNotification(self, trackId):
        # NOTE: Import has been moved into function
        # to prevent circular import and partial initiaisation
        from productivityManager import ProductivityManager
        productivityManager = ProductivityManager()

        # find the corresponding notification in the queue
        notif = self.notifQueue.find_one({"trackId": trackId})
        if not notif:
            print("notif has already been deleted")
            return 
        
        # if the notification is for being inactive for a task, add the appropriate penalty to the 
        # user's productivity
        if notif["type"] == "inactive":
            task = tasksCollection.find_one({"_id": ObjectId(notif["taskId"])})
            productivityManager.inactivePenalty(notif["userId"], notif["groupId"], task["priority"])
        
        self.createGroupNotification(
            notif["userId"],
            notif["groupId"],
            notif["trackId"], 
            notif["type"],
            notif["message"],
            notif.get("taskId"),
            notif.get("meetingId")
        )        
        self.notifQueue.delete_one({"trackId": trackId})
        return

    """
        Create and save a new notification in the database.
        
        Input:
            - userId (str): The user ID to receive the notification
            - groupId (str): The group ID associated with the notification
            - trackId (str): The id associated with the notification tracked in notifTrack.
            - can be null if notification is sent immediately
            - notifType (str): Type of notification (meeting, overdue, etc.)
            - message (str): Notification message content
            - taskId (str, optional): Associated task ID, if applicable
            - meetingId (str, optional): Associated meeting ID, if applicable
    """
    def createGroupNotification(self, userId, groupId, trackId, notifType, message, taskId=None, meetingId=None):
        # check if notification already exists
        if trackId: # if trackId is not None, i.e. is a scheduled notif
            trackIdNotif = self.notifCollection.find_one({"trackId": trackId})
            if trackIdNotif:
                print("notification has already been sent")
                return

        notification = {
            "userId": userId,
            "groupId": groupId,
            "trackId": trackId,
            "type": notifType,
            "message": message,
            "taskId": taskId,
            "meetingId": meetingId,
            "createdAt": datetime.now().date().isoformat(),
            "read": False,
        }

        print("creating notification")
        # insert notification
        self.notifCollection.insert_one(notification)
        return

    """
        Retrieve all notifications for a specific user in a specific group.
        
        Inputs:
            - userId (str): The user ID to get notifications for
            - groupId (str): The group ID to get notifications from
            
        Returns:
            list: List of notification documents sorted by creation date (newest first)
    """
    def getUserGroupNotifications(self, userId, groupId):
        return list(self.notifCollection.find(
            {"userId": userId, "groupId": groupId}).sort("createdAt", -1))

    
    """
        Mark a notification as read.
        
        Inputs:
            notifId (str): The ID of the notification to mark as read
            userId (str): The user ID attempting to mark the notification
      
        Raises:
            BadRequest: If notification doesn't exist or user doesn't have permission
    """
    def markAsRead(self, notifId, userId):
        notif = self.notifCollection.find_one({"_id": ObjectId(notifId)})
        if not notif:
            raise BadRequest("notification does not exist")
        
        if (userId != notif["userId"]):
            raise BadRequest("user does not have permissions to mark notification")
        
        return self.notifCollection.update_one(
            {"_id": ObjectId(notifId)},
            {
                "$set": {"read": True},
            }
        )

    """
        Delete a notification if the user has appropriate permissions.
        
        Inputs:
            - notifId (str): The ID of the notification to delete
            - userId (str): The user ID attempting to delete the notification

        Raises:
            BadRequest: If notification doesn't exist, group doesn't exist,
                        user doesn't have permission, or notification is unread
    """
    def deleteNotification(self, notifId, userId):
        notif = self.notifCollection.find_one({"_id": ObjectId(notifId)})
        if not notif:
            raise BadRequest("notification does not exist")
        
        group = self.groups.find_one({"_id": ObjectId(notif["groupId"])})
        if not group:
            raise BadRequest("group does not exist")

        if userId != notif["userId"] and userId != group["admin"]:
            raise BadRequest("user does not have permissions to delete notification")
        
        if(notif["read"] == False):
            raise BadRequest("user cannot delete notification before reading it")
        
        return self.notifCollection.delete_one({"_id": ObjectId(notifId)})

    """
        Get all notifications for a specific group.
        
        Input:
            groupId (str): The group ID to get notifications for
            
        Returns:
            list: List of notification documents sorted by creation date (newest first)
    """
    def getGroupNotifications(self, groupId):
        return list(self.notifCollection.find({
            "groupId": ObjectId(groupId),
        }).sort("createdAt", -1))


