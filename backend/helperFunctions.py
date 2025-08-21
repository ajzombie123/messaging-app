import re
from datetime import datetime
from email_validator import validate_email, EmailNotValidError
from werkzeug.security import generate_password_hash
from werkzeug.exceptions import BadRequest
from bson.objectid import ObjectId
import smtplib
import uuid
from database import (
    meetingsCollection,
    tasksCollection,
    transcriptChunksCollection,
    finalTranscriptsCollection,
    notifsCollection,
    notifQueueCollection,
    notifTrackCollection,
    meetingSummariesCollection,
    callCollection,
    messagesCollection,
    emailVerificationCodesCollection,
    usersCollection,
    passwordResetCodesCollection
    )

# ============================================================================
# ============================= HELPER FUNCTIONS =============================
# ============================================================================

"""
Returns the email verification code

Input:
    - email (str)
Output:
    - code (str): The verification code attached to the email
"""
def getEmailVerificationCode(email):
    code = str(uuid.uuid4())
    emailVerificationCodesCollection.insert_one({"code": code, "email": email})
    return code

"""
Returns the verification code

Input:
    - verificationCode (str)
Output:
    - code (str): The verification code
"""
def findVerificationCode(verificationCode):
    return emailVerificationCodesCollection.find_one({"code": verificationCode})


"""
Removes the verification code

Input:
    - verificationCode (str)
"""
def removeVerificationCode(verificationCode):
    emailVerificationCodesCollection.delete_one({"code": verificationCode})

"""
Returns the password reset code

Input:
    - email (str): The email of the user requesting for a password reset
Output:
    - code (str)
"""
def getPasswordResetCode(email):
    code = str(uuid.uuid4())
    passwordResetCodesCollection.insert_one({"code": code, "email": email})
    return code

"""
Returns the password reset code

Input:
    - resetCode (str)
Output:
    - code (str)
"""
def findPasswordResetCode(resetCode):
    return passwordResetCodesCollection.find_one({"code": resetCode})

"""
Removes the password reset code

Input:
    - reset code (str)
"""
def removePasswordResetCode(resetCode):
    passwordResetCodesCollection.delete_one({"code": resetCode})

"""
Checks if a given name is valid based on length and format.

Input:
    - name (str): The name to validate.
Output:
    - bool: True if the name is valid, False otherwise.
"""
def isValidName(name):
    correct_length = 2 <= len(name) <= 20
    correct_format = bool(re.fullmatch(r"^[a-zA-Z \-']+$", name))

    return correct_length and correct_format

"""
Checks if a given group name is valid based on length and format.

Input:
    - name (str): The group name to validate.
Output:
    - bool: True if the group name is valid, False otherwise.
"""
def isValidGroupName(name):
    correct_length = 2 <= len(name) <= 20
    correct_format = bool(re.fullmatch(r"^[a-zA-Z0-9 \-']+$", name))

    return correct_length and correct_format

"""
Checks if a given password is valid based on length and format (at least 8 characters with letters and numbers).

Input:
    - password (str): The password to validate.
Output:
    - bool: True if the password is valid, False otherwise.
"""
def isValidPassword(password):
    correct_length = len(password) >= 8
    correct_format = bool(re.search(r"[a-zA-Z]", password)) and bool(re.search(r"[0-9]", password))

    return correct_length and correct_format

"""
Checks if a given email address is valid using the email-validator library.

Input:
    - email (str): The email address to validate.
Output:
    - bool: True if the email is valid, False otherwise.
"""
def isValidEmail(email):
    try:
        validate_email(email, check_deliverability=False)  # Set to True if you want an actual mail server check
        return True
    except EmailNotValidError:
        return False

"""
Generates a secure hash of a given plaintext string using passlib's default algorithm.

Input:
    - plaintext (str): The string to hash.
Output:
    - str: The generated password hash.
"""
def getHashOf(plaintext):
    return generate_password_hash(plaintext)
# flag = True is for email verification codes
# flag = False is for password reset codes
def sendEmail(message, email, flag):
    subject = "Your Secure Code"
    body_type = "Email Verification Code" if flag else "Password Reset Code"

    text = f"""\
Subject: {subject}

Hello,

Here is your {body_type}: {message}

If you did not request this, please ignore this email.

Best regards,
Honeypack AI Team
"""

    server = smtplib.SMTP("smtp.gmail.com", 587)
    server.starttls()

    server.login("honeypack.ai@gmail.com", "jxltskgjakqcnymm")

    server.sendmail("honeypack.ai@gmail.com", email, text)

"""
Deletes all information related to a specific groupId.

Input:
    - groupId (str): The ID of the group to delete.
"""
def deleteAllGroupInfo(groupId):
    meetingsCollection.delete_many({"groupId": groupId})
    tasksCollection.delete_many({"groupId": groupId})
    transcriptChunksCollection.delete_many({"groupId": groupId})
    finalTranscriptsCollection.delete_many({"groupId": groupId})
    notifsCollection.delete_many({"groupId": groupId})
    meetingSummariesCollection.delete_many({"groupId": groupId})
    callCollection.delete_many({"groupId": groupId})
    messagesCollection.delete_many({"_id": ObjectId(groupId)})

    # delete notifications that are currently scheduled
    notifQs = notifQueueCollection.find({"groupId": groupId})
    for notifQ in notifQs:
        trackId = notifQ.get("trackId")
        notifTrackCollection.delete_one({"_id": ObjectId(trackId)})


def validateDate(dateStr, fieldName):
    """
    Check a specific date is valid or not
    Input:
        - dateStr (str): The date in string format.
        - fieldName (str): the name of the field.
    Raise:
        - BadRequest if date is not of correct format
    """
    try:
        # Try to parse the date string with the required format
        datetime.strptime(dateStr, '%Y-%m-%d')
    except ValueError:
        # Raise an error if the date does not match the format
        raise BadRequest(f"{fieldName} must be in format YYYY-MM-DD")

def validateDates(startDate, endDate):
    """
    Check if startDate and endDate is valid
    Input:
        - startDate (str): The start date.
        - endDate (str): The end date.
    Raise:
        - BadRequest if either of the date date is not of correct format
    """
    if not startDate:
        raise BadRequest("Start date is required")
    validateDate(startDate, "Start date")

    if not endDate:
        raise BadRequest("End date is required")
    validateDate(endDate, "End date")
