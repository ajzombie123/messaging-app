from werkzeug.exceptions import BadRequest
from bson.objectid import ObjectId
from werkzeug.security import check_password_hash
from database import usersCollection
from helperFunctions import (
    findPasswordResetCode,
    findVerificationCode, getEmailVerificationCode,
    getPasswordResetCode, removePasswordResetCode, removeVerificationCode,
    getHashOf, isValidEmail, isValidName, isValidPassword, sendEmail
)

class UserManager:
    def __init__(self):
        self.usersCollection = usersCollection

    def register(self, email, nameFirst, nameLast, password, userName):
        '''
            Registers a new user with the specified information, sends a verification email, and stores the user in the database.

            Input:
                - email (str): The user's email address.
                - nameFirst (str): The user's first name.
                - nameLast (str): The user's last name.
                - password (str): The user's chosen password.
                - userName (str): The user's username or display name.

            Output:
                - dict: A success message and the ID of the newly created user as a string.

            Raises:
                - BadRequest: If the email is invalid or already in use, if the password is invalid, or if the name is invalid.
        '''
        email = email.lower()
        if not isValidEmail(email):
            raise BadRequest("Invalid email.")

        if self.usersCollection.find_one({"email": email}):
            raise BadRequest("Email already exists.")

        if not isValidPassword(password):
            raise BadRequest("Password is invalid.")

        if not isValidName(nameFirst) or not isValidName(nameLast):
            raise BadRequest("Invalid name.")

        hashed_password = getHashOf(password)

        emailVerificationCode = getEmailVerificationCode(email)
        sendEmail(emailVerificationCode, email, flag=True)

        newUser = {
            "userName": userName,
            "nameFirst": nameFirst,
            "nameLast": nameLast,
            "email": email,
            "password": hashed_password,
            "emailIsVerified": False,
            "skills": [],
        }

        result = self.usersCollection.insert_one(newUser)

        return {
            "message": "User registered successfully. Please verify your email.",
            "userId": str(result.inserted_id)  # Return the MongoDB _id
        }

    def login(self, email, password):
        '''
            Logs a user into the system by validating their email and password.

            Input:
                - email (str): The user's email address.
                - password (str): The user's password.

            Output:
                - dict: The user's data if authentication is successful.

            Raises:
                - BadRequest: If the email or password is incorrect, or if the email has not been verified.

        '''
        user = self.usersCollection.find_one({"email": email})

        if not user:
            raise BadRequest("Invalid username or password.")

        if not check_password_hash(user["password"], password):
            raise BadRequest("Invalid username or password.")

        if not user.get("isEmailVerified", True):
            raise BadRequest("Email not verified. Please verify your email before logging in.")

        return user

    def verifyEmail(self, emailVerificationCode):
        '''
            Verifies a user's email address using a verification code.

            Input:
                - emailVerificationCode (str): The email verification code provided to the user.

            Output:
                - dict: An empty dictionary upon successful verification.

            Raises:
                - BadRequest: If the verification code is invalid.
        '''
        verification = findVerificationCode(emailVerificationCode)
        if not verification:
            raise BadRequest("Invalid email verification code.")

        self.usersCollection.update_one(
            {"email": verification["email"]},
            {"$set": {"emailIsVerified": True}}
        )

        removeVerificationCode(emailVerificationCode)
        return {}

    def sendPasswordResetRequest(self, email):
        '''
            Sends a password reset request email to the user if the email exists.

            Input:
                - email (str): The user's email address.

            Output:
                - dict: An empty dictionary regardless of whether the email exists.

            Raises:
                - None
        '''
        email = email.lower()
        user = self.usersCollection.find_one({"email": email})
        if user:
            passwordResetCode = getPasswordResetCode(email)
            sendEmail(passwordResetCode, email, flag=False)
        return {}

    def updatePassword(self, resetCode, newPassword):
        '''
            Updates a user's password using a valid password reset code.

            Input:
                - resetCode (str): The password reset code provided to the user.
                - newPassword (str): The new password the user wants to set.

            Output:
                - dict: An empty dictionary upon successful password update.

            Raises:
                - BadRequest: If the reset code is invalid or if the new password does not meet requirements.
        '''
        reset = findPasswordResetCode(resetCode)
        if not reset:
            raise BadRequest("Invalid reset code.")
        if not isValidPassword(newPassword):
            raise BadRequest("Invalid new password.")

        removePasswordResetCode(resetCode)

        newPassword =  getHashOf(newPassword)

        self.usersCollection.update_one(
            {"email": reset["email"]},
            {"$set": {"password": newPassword}}
        )
        return {}

    def getDetailsById(self, userId):
        '''
            Retrieves a user's details by their user ID.

            Input:
                - userId (str): The ID of the user.

            Output:
                - dict: The user's data if found.

            Raises:
                - BadRequest: If no user with the given ID exists.
        '''
        user = self.usersCollection.find_one({"_id": ObjectId(userId)})
        if not user:
            raise BadRequest("User not found.")
        return user


    def updateDetails(self, userId, newNameFirst=None, newNameLast=None, newUserName=None):
        '''
            Updates a user's profile details (first name, last name, username).

            Input:
                - userId (str): The ID of the user whose details are being updated.
                - newNameFirst (str, optional): The new first name of the user.
                - newNameLast (str, optional): The new last name of the user.
                - newUserName (str, optional): The new username of the user.

            Output:
                - dict: The updated user profile with a success message.

            Raises:
                - BadRequest: If any of the provided names are invalid.
        '''
        updateFields = {}

        if newNameFirst and isValidName(newNameFirst):
            updateFields["nameFirst"] = newNameFirst
        elif newNameFirst:
            raise BadRequest("Invalid first name.")

        if newNameLast and isValidName(newNameLast):
            updateFields["nameLast"] = newNameLast
        elif newNameLast:
            raise BadRequest("Invalid last name.")

        if newUserName:
            updateFields["userName"] = newUserName

        if updateFields:
            self.usersCollection.update_one(
                {"_id": ObjectId(userId)},
                {"$set": updateFields}
            )
        updatedUser = self.usersCollection.find_one({"_id": ObjectId(userId)})
        result = {
            "_id": str(updatedUser["_id"]),
            "userName": updatedUser["userName"],
            "nameFirst": updatedUser["nameFirst"],
            "nameLast": updatedUser["nameLast"],
            "message": "Profile updated successfully."
        }
        return result

    def updateSkill(self, userId, newSkills):
        '''
            Updates a user's skills with the provided list of new skills.

            Input:
                - userId (str): The ID of the user whose skills are being updated.
                - newSkills (list): A list of skills to set for the user.

            Output:
                - None: This method does not return any data.

            Raises:
                - None: No specific exceptions raised, but ensure the `newSkills` is a valid list.
        '''

        self.usersCollection.update_one(
            {"_id": ObjectId(userId)},
            {"$set": {"skills": newSkills}}
        )

    def getSkill(self, userId):
        '''
            Retrieves a user's skills by their user ID.

            Input:
                - userId (str): The ID of the user whose skills are being fetched.

            Output:
                - dict: A dictionary containing the user's ID and their list of skills.

            Raises:
                - BadRequest: If the user with the provided ID is not found.
        '''
        user = self.usersCollection.find_one({"_id": ObjectId(userId)})

        if not user:
            raise BadRequest("User not found.")

        skillsObject = {
            "userId": str(userId),
            "skills": user["skills"]
        }

        return skillsObject

    def deleteUser(self, userId):
        '''
            Deletes a user from the database by their user ID.

            Input:
                - userId (str): The ID of the user to be deleted.

            Output:
                - None: This method does not return any data.

            Raises:
                - None: No specific exceptions raised, but ensure the user
        '''
        self.usersCollection.delete_one({"_id": ObjectId(userId)})

    def getSpecificUserInfoUsingId(self, userId):
        '''
            Retrieves specific user information (username, email) by their user ID.

            Input:
                - userId (str): The ID of the user whose specific information is being fetched.

            Output:
                - dict: A dictionary containing the user's ID, username, and email.

            Raises:
                - BadRequest: If no user with the provided ID is found.
        '''
        user = usersCollection.find_one({"_id":ObjectId(userId)})
        if not user:
            BadRequest("User does not exist")

        ret = {
            "userId": str(userId),
            "userName": user["userName"],
            "email": user["email"]
        }

        return ret
