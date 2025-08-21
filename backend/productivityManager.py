from werkzeug.exceptions import BadRequest
from bson.objectid import ObjectId
from database import usersCollection, groupsCollection, tasksCollection
from datetime import datetime, time, timezone, timedelta
from notifsManager import NotificationManager
import pytz

# points awarded for completing tasks based on priority
priorityPointMap = {
    "low": 1,
    "medium": 3,
    "high": 5
}

# hourly penalty rates for overdue tasks based on priority
penaltyRateMap = {
    "low": 1,
    "medium": 3,
    "high": 5
}

# interaction thresholds for determining task inactivity (smaller values mean earlier warnings)
interactionMap = {
    "low": 0.8,    # 80% of task duration can pass before considered inactive
    "medium": 0.5, # 50% of task duration can pass before considered inactive
    "high": 0.2    # 20% of task duration can pass before considered inactive
}

"""
    Manages productivity scoring, penalties, and notifications for users within groups.
"""
class ProductivityManager:    
    """
        Initialize the ProductivityManager with a notification manager instance.
    """
    def __init__(self):
        # Initialize notification manager to send relevant notifications
        self.notifsManager = NotificationManager()

    """
        Add productivity points to a user's score based on task priority and difficulty.
        
        Inputs:
            - userId (str): The ID of the user to add productivity points to
            - groupId (str): The ID of the group context
            - priority (str): Task priority level (low, medium, high)
            - difficulty (int): Task difficulty multiplier
            
        Raises:
            BadRequest: If the group is not found for the user
    """
    def addUserProductivity(self, userId, groupId, priority, difficulty):
        user = usersCollection.find_one({"_id": ObjectId(userId)})
        groups = user.get("groups", {})
        groupData = groups.get(groupId)

        if not groupData:
            raise BadRequest(f"Group {groupId} not found for user")
        
        points = priorityPointMap[priority.lower()] * difficulty
        currentProductivity = groupData.get("productivity", 0)
        updatedProductivity = currentProductivity + points

        usersCollection.update_one(
            {"_id": ObjectId(userId)},
            {"$set": {f"groups.{groupId}.productivity": updatedProductivity}}
        )

        self.sendProductivityNotification(userId, groupId, updatedProductivity)
        return
    
    """
        Apply an task inactivity penalty to a user's productivity score.
        This penalty is equal to the base penalty rate, but not multiplied
        by difficulty
        
        Inputs:
            - userId (str): The ID of the user to apply the penalty to
            - groupId (str): The ID of the group context
            - priority (str): The priority level to determine penalty amount
            
        Raises:
            BadRequest: If the group is not found for the user
    """
    def inactivePenalty(self, userId, groupId, priority):
        user = usersCollection.find_one({"_id": ObjectId(userId)})
        groups = user.get("groups", {})
        groupData = groups.get(groupId)

        if not groupData:
            raise BadRequest(f"Group {groupId} not found for user")
        
        # calcualte penalty and update user info in the database
        penalty = priorityPointMap[priority.lower()]
        currentProductivity = groupData.get("productivity", 0)
        updatedProductivity = max(currentProductivity - penalty, 0)

        usersCollection.update_one(
            {"_id": ObjectId(userId)},
            {"$set": {f"groups.{groupId}.productivity": updatedProductivity}}
        )

        self.sendProductivityNotification(userId, groupId, updatedProductivity)
        return

    """
        Send a notification to a user about their productivity level.
        
        Inputs:
            - userId (str): The ID of the user to notify
            - groupId (str): The ID of the group context
            - productivity (float): The current productivity score
    """
    def sendProductivityNotification(self, userId, groupId, productivity):
        group = groupsCollection.find_one({"_id": ObjectId(groupId)})
        groupName = group["groupName"]

        message = ""
        notifType = "prodWarning"
        
        # determine adequate productivity message
        if productivity < 20:
            message = f"Your productivity score is now Low for group: {groupName}"
        elif productivity > 50:
            message = f"Your productivity score is now High for group: {groupName}"
            notifType = "prodUpdate"
        else:
            message = f"Your productivity score is now Medium for group: {groupName}"
        
        self.notifsManager.scheduleNotification(userId, groupId, notifType, message, sendAt=None)
        return
    
    """
        Calculate the threshold date for when a task is considered inactive.
        
        This method determines when a user should be notified about inactivity on a task
        based on the task's priority and duration.
        
        Inputs:
            - startDate (str): The start date of the task in "YYYY-MM-DD" format
            - endDate (str): The end date of the task in "YYYY-MM-DD" format
            - priority (str): The priority level of the task (low, medium, high)
            
        Returns:
            datetime.date: The date when the task should be considered inactive
    """
    def getThresholdDate(self, startDate, endDate, priority):
        interactionThreshold = interactionMap[priority]

        # Create timezone-aware Start datetime objects with Sydney timezone
        startDate = datetime.strptime(startDate, "%Y-%m-%d")
        sydney_tz = pytz.timezone('Australia/Sydney')
        startDatetime = datetime.combine(startDate, time(0, 0, 0))
        startDatetime = sydney_tz.localize(startDatetime)
        
        # Create timezone-aware End datetime objects with Sydney timezone
        endDate = datetime.strptime(endDate, "%Y-%m-%d")
        endDatetime = datetime.combine(endDate, time(23, 59, 59))
        endDatetime = sydney_tz.localize(endDatetime)

        total_duration = (endDatetime - startDatetime).total_seconds()  # find the days between start and end
        threshold_duration = total_duration * interactionThreshold  # find the threshold duration on defined threshold map
        thresholdTime = startDatetime + timedelta(seconds=threshold_duration)   # find the threshold date by adding threshold duration
        thresholdDate = thresholdTime.date()

        return thresholdDate
    
    """
        Calculate and return a user's productivity score and task completion rate.
        
        This method:
        1. Retrieves the user's base productivity
        2. Applies penalties for overdue tasks
        3. Updates the user's productivity in the database
        4. Calculates the user's task completion rate
        
        Inputs:
            - userId (str): The ID of the user
            - groupId (str): The ID of the group
            
        Returns:
            tuple: (finalProductivity, userCompletionRate)
                - finalProductivity (float): The user's final productivity score
                - userCompletionRate (float): The percentage of group tasks completed by the user
    """
    @staticmethod
    def getUserProductivity(userId, groupId):
        user = usersCollection.find_one({"_id": ObjectId(userId)})
        if not user:
            print(f"No user found with ID: {userId}")
            return 0, 0
        
        # Debug output of user data
        print(f"Found user: {user.get('userName', 'Unknown')}")
        
        # Get user's group info
        groups = user.get("groups", {})
        print(f"User groups: {list(groups.keys())}")
        userGroup = groups.get(str(groupId))
        
        if not userGroup:
            print(f"Group {groupId} does not exist for user {userId}")
            return 0, 0
        
        # Debug output
        print(f"User group data: {userGroup}")
        
        # Get baseline productivity from user's group data
        baseProductivity = userGroup.get("productivity", 0.0)
        print(f"Base productivity: {baseProductivity}")
        
        # Get all tasks for this user in this group
        tasks = tasksCollection.find({
            "assignTo": str(userId), 
            "groupId": str(groupId)
        })
        
        # Calculate late penalties for overdue and incomplete tasks
        totalPenalty = 0.0
        now = datetime.now(timezone.utc)
        for task in tasks:
            # Only apply penalties to tasks that are not complete and are overdue
            if task.get("status") != "complete" and task.get("endDate"):
                taskPriority = task.get("priority")
                difficulty = task.get("difficulty", 1)  # Default to 1 if not specified
                                    
                # Calculate overdue hours and penalty
                try:
                    endDate = datetime.strptime(task.get("endDate"), "%Y-%m-%d")
                    endDateTime = datetime.combine(endDate, time(23, 59, 59)).replace(tzinfo=timezone.utc)
                except Exception as e:
                    print(f"Invalid endDate format for task {task.get('_id')}: {str(e)}")
                    continue

                if now > endDateTime:
                    overdueHours = max(0, int((now - endDateTime).total_seconds() // 3600))
                    basePoints = priorityPointMap[taskPriority] * difficulty
                    penaltyRate = penaltyRateMap[taskPriority]
                    penaltyPercent = min(100, overdueHours * penaltyRate)
                    taskPenalty = basePoints * (penaltyPercent / 100)
                    
                    print(f"Task {task.get('_id')}: Overdue by {overdueHours}h, Penalty: {taskPenalty}")
                    totalPenalty += taskPenalty
        
        # Calculate final productivity (base - penalties)
        finalProductivity = max(0, baseProductivity - totalPenalty)
        print(f"Total penalty: {totalPenalty}, Final productivity: {finalProductivity}")
        
        # Update user collection with final productivity
        usersCollection.update_one(
            {"_id": ObjectId(userId)},
            {"$set": {f"groups.{groupId}.productivity": finalProductivity}}
        )
        
        # Get user task completion rate
        group = groupsCollection.find_one({"_id": ObjectId(groupId)})
        if not group:
            print(f"Group {groupId} does not exist in groups collection")
            return finalProductivity, 0
        
        totalTasks = group.get("totalTasks", 0)
        print(f"Total tasks in group: {totalTasks}")
        
        if totalTasks <= 0:  # Prevent division by zero
            userCompletionRate = 0.0
        else:
            userCompletionRate = (userGroup.get("tasksCompleted", 0.0) / totalTasks) * 100
        
        print(f"Tasks completed: {userGroup.get('tasksCompleted', 0)}, Completion rate: {userCompletionRate}%")
        
        return finalProductivity, userCompletionRate
