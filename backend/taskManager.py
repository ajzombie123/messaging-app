from werkzeug.exceptions import BadRequest
from bson.objectid import ObjectId
from database import tasksCollection, groupsCollection, usersCollection
from helperFunctions import validateDates

class TaskManager:
    def __init__(self):
        self.tasksCollection = tasksCollection
        self.groupsCollection = groupsCollection  # Add this line
        self.usersCollection = usersCollection    # Add this line

    # create a task
    def createTask(self, groupId, taskName, taskDescription, assignTo, startDate, endDate, priority, difficulty):
        '''
            Creates a new task and assigns it to a group with the specified details.

            Input:
                - groupId (str): The ID of the group to which the task belongs.
                - taskName (str): The name of the task.
                - taskDescription (str): A description of the task.
                - assignTo (str): The user ID to whom the task is assigned.
                - startDate (str): The start date of the task in ISO format.
                - endDate (str): The end date of the task in ISO format.
                - priority (str): The priority level of the task.
                - difficulty (str): The difficulty level of the task.

            Output:
                - dict: The newly created task with its ID and other details.

            Raises:
                - BadRequest: If any required field is missing (task name, description, dates, priority, difficulty).
        '''
        if not taskName:
            raise BadRequest("Task name is required")
        if not taskDescription:
            raise BadRequest("Task description is required")

        try:
            validateDates(startDate, endDate)
        except BadRequest as e:
            raise BadRequest("Invalid date.")

        if not priority:
            raise BadRequest("priority is required")
        if not difficulty:
            raise BadRequest("difficulty is required")

        newTask = {
            "groupId" : groupId,
            "taskName": taskName,
            "taskDescription": taskDescription,
            "assignTo": assignTo,
            "startDate": startDate,
            "endDate": endDate,
            "status": "Upcoming",
            "priority": priority,
            "difficulty": int(difficulty)
        }

        print("This should not be called")
        result = self.tasksCollection.insert_one(newTask)

        newTask["_id"] = str(result.inserted_id)

        return newTask

    # move a task
    def moveTask(self, taskId, newStatus):
        '''
            Updates the status of an existing task.

            Input:
                - taskId (str): The ID of the task to update.
                - newStatus (str): The new status to set for the task (e.g., "In Progress", "Completed").

            Output:
                - dict: The updated task with its new status and other details.

            Raises:
                - BadRequest: If the task with the provided ID is not found.
        '''
        task = self.tasksCollection.find_one({"_id": ObjectId(taskId)})

        if not task:
            raise BadRequest(f"Task {taskId} not found")

        self.tasksCollection.update_one({"_id": ObjectId(taskId)}, {"$set": {"status": newStatus}})
        updatedTask = self.tasksCollection.find_one({"_id": ObjectId(taskId)})
        updatedTask["_id"] = str(updatedTask["_id"])
        return updatedTask

    # delete a task
    def deleteTask(self, taskId, userId):
        '''
            Deletes a task and updates related group and user data if the task is completed.

            Input:
                - taskId (str): The ID of the task to delete.
                - userId (str): The ID of the user performing the deletion.

            Output:
                - str: A success message indicating the task was deleted.

            Raises:
                - BadRequest: If the task is not found, the user does not exist, or any validation fails.
        '''
        task = self.tasksCollection.find_one({"_id": ObjectId(taskId)})

        if not task:
            raise BadRequest(f"Task {taskId} not found")

        if task["status"] == "Completed":
            # add to the total task count in groups
            groupId = task["groupId"]
            group = self.groupsCollection.find_one({"_id": ObjectId(groupId)})
            self.groupsCollection.update_one(
                {"_id": ObjectId(groupId)},
                {
                    "$set": {"totalTasks": int(group["totalTasks"]) + 1},
                }
            )

            # add to the user's task completion counts
            user = self.usersCollection.find_one({"_id": ObjectId(userId)})
            if not user:
                raise BadRequest(f"User does not exist")

            userGroups = user.get("groups", {})
            userGroup = userGroups.get(groupId)
            tasksCompleted = userGroup["tasksCompleted"]
            tasksCompleted += 1

            updateData = {
                "$set": {
                    f"groups.{str(groupId)}.tasksCompleted": tasksCompleted
                }
            }

            self.usersCollection.update_one({"_id": ObjectId(userId)}, updateData)

        self.tasksCollection.delete_one({"_id": ObjectId(taskId)})
        return f"Task {taskId} deleted successfully."

    def editTask(self, taskId, taskName, taskDescription, assignTo, startDate, endDate, priority, difficulty):
        '''
            Edits an existing task with the provided updates.

            Input:
                - taskId (str): The ID of the task to edit.
                - taskName (str, optional): The new name of the task.
                - taskDescription (str, optional): The new description of the task.
                - assignTo (str, optional): The new user ID to assign the task to.
                - startDate (str, optional): The new start date of the task in ISO format.
                - endDate (str, optional): The new end date of the task in ISO format.
                - priority (str, optional): The new priority of the task.
                - difficulty (str, optional): The new difficulty of the task.

            Output:
                - dict: The updated task with its new details.

            Raises:
                - BadRequest: If the task with the provided ID is not found or if no fields are provided to update.
        '''
        task = self.tasksCollection.find_one({"_id": ObjectId(taskId)})
        if not task:
            raise BadRequest(f"Task {taskId} not found")

        updatedFields = {}
        if taskName:
            updatedFields["taskName"] = taskName
        if taskDescription:
            updatedFields["taskDescription"] = taskDescription
        if assignTo:
            updatedFields["assignTo"] = assignTo

        try:
            validateDates(startDate, endDate)
        except BadRequest as e:
            raise BadRequest("Invalid date.")

        if priority:
            updatedFields["priority"] = priority
        if difficulty:
            updatedFields["difficulty"] = int(difficulty)
        if updatedFields:
            self.tasksCollection.update_one({"_id": ObjectId(taskId)}, {"$set": updatedFields})
        else:
            raise BadRequest(f"Fields can not be empty")

        updatedTask = self.tasksCollection.find_one({"_id": ObjectId(taskId)})
        updatedTask["_id"] = str(updatedTask["_id"])
        return updatedTask

    # get a task by status
    def getTaskByStatus(self, groupId, status):
        '''
            Retrieves tasks by their status within a specific group.

            Input:
                - groupId (str): The ID of the group whose tasks are being retrieved.
                - status (str): The status of the tasks to retrieve (e.g., "Completed", "In Progress").

            Output:
                - list: A list of tasks matching the specified status, with each task's ID as a string.

            Raises:
                - None: No specific exceptions are raised.
        '''
        tasks = self.tasksCollection.find({"status": status}, {"groupId": groupId})
        return [{**task, "_id": str(task["_id"])} for task in tasks]

    # list all tasks
    def listAllTasks(self, groupId):
        '''
            Retrieves all tasks within a specific group.

            Input:
                - groupId (str): The ID of the group whose tasks are being retrieved.

            Output:
                - list: A list of all tasks in the group, with each task's ID as a string.

            Raises:
                - None: No specific exceptions are raised.
        '''
        tasks = self.tasksCollection.find({"groupId": groupId})
        return [{**task, "_id": str(task["_id"])} for task in tasks]
