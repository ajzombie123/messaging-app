from pymongo import MongoClient
from dotenv import load_dotenv
import os

# Load environment variables
load_dotenv()
MONGO_URI = os.getenv("MONGO_URI")
DB_NAME = os.getenv("DB_NAME")

# found in .env file
client = MongoClient(MONGO_URI)
db = client[DB_NAME]
# collections
usersCollection = db["users"]
groupsCollection = db["groups"]
emailVerificationCodesCollection = db["emailVerification"]
passwordResetCodesCollection = db["passwordReset"]
tasksCollection = db["tasks"]
meetingsCollection = db["meetings"]
messagesCollection = db["messages"]
userSessionsCollection = db["userSessions"]
callCollection = db["calls"]
transcriptChunksCollection = db['transcriptChunks']
finalTranscriptsCollection = db['finalTranscripts']
meetingSummariesCollection = db['meetingSummaries']
notifsCollection = db['notifications']
notifTrackCollection = db["notifTracks"]
notifQueueCollection = db["notifQueues"]
# Ensure TTL index on scheduledFor
notifTrackCollection.create_index("scheduledFor", expireAfterSeconds=0)