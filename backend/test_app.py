import requests
import unittest
import time
from server import app
from database import usersCollection 

class TestUserLogin(unittest.TestCase):
    BASE_URL = "http://127.0.0.1:9900"  

    def setUp(self):
        """Called before every test."""
        time.sleep(3)  
        self.test_user = {
            "email": "fokec28632@hedotu.com",
            "nameFirst": "naan",
            "nameLast": "dang",
            "password": "fokec28632@hedotu.com",
            "userName": "fokec28632@hedotu.com"
        }

    def test_01_login_logout_user(self):
        """Test user login and logout."""
        # Step 1: Login
        login_data = {
            "userName": self.test_user["userName"],
            "password": self.test_user["password"]
        }
        response = requests.post(f"{self.BASE_URL}/api/auth/login", json=login_data)
        response_json = response.json()

        print("Login Response:", response_json)

        # Validate login response
        self.assertEqual(response.status_code, 200)
        self.assertIn("access_token", response_json)
        self.assertIn("refresh_token", response_json)
        self.assertIn("user", response_json)
        self.assertEqual(response_json["user"]["userName"], self.test_user["userName"])

        access_token = response_json["access_token"]
        headers = {"Authorization": f"Bearer {access_token}"}

        # Step 2: Logout
        logout_response = requests.post(f"{self.BASE_URL}/api/auth/logout", headers=headers)
        logout_json = logout_response.json()
        print("Logout Response:", logout_json)

        self.assertEqual(logout_response.status_code, 200)
        self.assertEqual(logout_json.get("message"), "Successfully logged out")

        # Step 3: Attempt to access protected route after logout (token should be invalid)
        profile_response = requests.get(f"{self.BASE_URL}/api/profile", headers=headers)
        print("Post-Logout Profile Response:", profile_response.json())

        self.assertEqual(profile_response.status_code, 401)


    def test_03_update_skills(self):
        """Test updating user skills and verify via /api/profile."""

        # Step 1: Log in to get JWT token
        login_data = {
            "userName": self.test_user["userName"],
            "password": self.test_user["password"]
        }
        response = requests.post(f"{self.BASE_URL}/api/auth/login", json=login_data)
        self.assertEqual(response.status_code, 200)
        
        token = response.json().get("access_token")
        self.assertIsNotNone(token)

        headers = {
            "Authorization": f"Bearer {token}"
        }

        # Step 2: Update skills
        new_skills = ["Python", "Flask", "MongoDB"]
        patch_data = {
            "skills": new_skills
        }

        update_response = requests.patch(
            f"{self.BASE_URL}/api/profile/updateSkills",
            json=patch_data,
            headers=headers
        )
        
        print("Update Skills Response:", update_response.json())
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(update_response.json().get("message"), "Skills successfully updated.")

        # Step 3: Get profile and verify skills
        profile_response = requests.get(
            f"{self.BASE_URL}/api/profile",
            headers=headers
        )
        
        print("Profile After Skill Update:", profile_response.json())
        self.assertEqual(profile_response.status_code, 200)

        profile_data = profile_response.json()
        self.assertEqual(profile_data["skills"], new_skills)

        logout_response = requests.post(f"{self.BASE_URL}/api/auth/logout", headers=headers)
        logout_json = logout_response.json()
        print("Logout Response:", logout_json)

        self.assertEqual(logout_response.status_code, 200)
        self.assertEqual(logout_json.get("message"), "Successfully logged out")

        # Step 3: Attempt to access protected route after logout (token should be invalid)
        profile_response = requests.get(f"{self.BASE_URL}/api/profile", headers=headers)
        print("Post-Logout Profile Response:", profile_response.json())

        self.assertEqual(profile_response.status_code, 401)

    
    def test_05_create_and_verify_group(self):
        """Test creating a group and verifying its presence."""

        # Step 1: Log in to get token
        login_data = {
            "userName": self.test_user["userName"],
            "password": self.test_user["password"]
        }
        login_response = requests.post(f"{self.BASE_URL}/api/auth/login", json=login_data)
        self.assertEqual(login_response.status_code, 200)

        token = login_response.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Step 2: Create a new group
        group_name = "VerificationGroup"
        create_response = requests.post(
            f"{self.BASE_URL}/api/group/create",
            headers=headers,
            json={"groupName": group_name}
        )
        self.assertEqual(create_response.status_code, 201)
        print("Create Group Response:", create_response.json())

        # Step 3: Get the user's profile to retrieve their user ID
        profile_response = requests.get(f"{self.BASE_URL}/api/profile", headers=headers)
        self.assertEqual(profile_response.status_code, 200)
        user_profile = profile_response.json()
        user_id = user_profile["_id"]  # Extract the user ID from the profile
        print("User ID from Profile:", user_id)

        # Step 4: Get all groups for the user
        groups_response = requests.get(f"{self.BASE_URL}/api/groups", headers=headers)
        self.assertEqual(groups_response.status_code, 200)
        user_groups = groups_response.json()
        print("User Groups:", user_groups)

        # Step 5: Find the created group and fetch its details
        created_group = next((g for g in user_groups if g["groupName"] == group_name), None)
        self.assertIsNotNone(created_group, "Created group not found in user group list")

        group_id = created_group["_id"]
        group_info_response = requests.get(f"{self.BASE_URL}/api/group/{group_id}", headers=headers)
        self.assertEqual(group_info_response.status_code, 200)

        group_info = group_info_response.json()
        print("Fetched Group Info:", group_info)
        self.assertEqual(group_info["groupName"], group_name)
        
        # Verify user ID is in the group's members list
        self.assertIn(user_id, group_info["members"])  # Compare user_id to the group members list

        # Step 2: Logout
        logout_response = requests.post(f"{self.BASE_URL}/api/auth/logout", headers=headers)
        logout_json = logout_response.json()
        print("Logout Response:", logout_json)

        self.assertEqual(logout_response.status_code, 200)
        self.assertEqual(logout_json.get("message"), "Successfully logged out")

        # Step 3: Attempt to access protected route after logout (token should be invalid)
        profile_response = requests.get(f"{self.BASE_URL}/api/profile", headers=headers)
        print("Post-Logout Profile Response:", profile_response.json())

        self.assertEqual(profile_response.status_code, 401)


        def tearDown(self):
            pass

if __name__ == '__main__':
    unittest.main()
