"use client"

import { useState, useEffect } from "react"
import { Typography, Paper, Box, CircularProgress, Alert } from "@mui/material"
import { Grid, Divider, Chip } from "@mui/material"
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts"
import { useParams } from "react-router-dom"
import { useUser } from "../../UserContext"

function AnalyticsPage() {
  const { id: groupId } = useParams()
  const userId = localStorage.getItem("userId")
  const [analyticsData, setAnalyticsData] = useState({
    userProductivity: 0,
    userCompletionRate: 0,
    groupMembers: [],
    groupCompletionData: [],
    groupProductivityData: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Colors for the charts
  const COLORS = ["#4caf50", "#ffeb3b", "#f44336", "#2196f3", "#9c27b0", "#ff9800", "#795548"]

  // Fix the data processing to correctly identify the current user's productivity
  // and use actual usernames in the charts
  useEffect(() => {
    const fetchAnalyticsData = async () => {
      setLoading(true)
      setError(null)

      try {
        console.log("Current userId for analytics:", userId)
        const response = await fetch(`http://127.0.0.1:9900/api/${groupId}/analytics`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
            "Content-Type": "application/json",
          },
        })

        if (!response.ok) {
          throw new Error(`Failed to fetch analytics data: ${response.status}`)
        }

        const data = await response.json()
        console.log("Analytics data:", data)

        // Process the data for our visualizations
        if (data.productivity && Array.isArray(data.productivity)) {
          // First pass to collect user details
          const userDetails = {}
          let userProductivity = 0
          let userCompletionRate = 0

          // Process group data for charts
          const groupCompletionData = []
          const groupProductivityData = []

          // First, find the current user's data
          data.productivity.forEach((item) => {
            const memberId = Object.keys(item)[0]
            const [productivity, completionRate] = item[memberId]

            console.log(
              `Comparing memberId: ${memberId} (${typeof memberId}) with userId: ${userId} (${typeof userId})`,
            )

            // If this is the current user, save their data
            if (String(memberId) === String(userId)) {
              userProductivity = productivity
              userCompletionRate = completionRate
              console.log(`Found current user data: productivity=${productivity}, completionRate=${completionRate}`)
            }
          })

          // Then fetch user details for each member and create chart data
          await Promise.all(
            data.productivity.map(async (item) => {
              const memberId = Object.keys(item)[0]
              const [productivity, completionRate] = item[memberId]

              try {
                // Fetch user details for each member
                const response = await fetch(`http://127.0.0.1:9900/api/profile/${memberId}`, {
                  method: "GET",
                  headers: {
                    Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
                    "Content-Type": "application/json",
                  },
                })

                let userName = `User ${memberId.substring(0, 5)}...`

                if (response.ok) {
                  const userData = await response.json()
                  userName = `${userData.nameFirst} ${userData.nameLast}`
                }

                // Add to group completion pie chart data
                groupCompletionData.push({
                  name: String(memberId) === String(userId) ? "You" : userName,
                  value: Math.round(completionRate),
                  id: memberId,
                })

                // Add to group productivity bar chart data
                groupProductivityData.push({
                  name: String(memberId) === String(userId) ? "You" : userName,
                  productivity: Math.round(productivity),
                  id: memberId,
                })
              } catch (error) {
                console.error(`Error fetching details for user ${memberId}:`, error)

                // Add to charts with fallback name
                groupCompletionData.push({
                  name: String(memberId) === String(userId) ? "You" : `User ${memberId.substring(0, 5)}...`,
                  value: Math.round(completionRate),
                  id: memberId,
                })

                groupProductivityData.push({
                  name: String(memberId) === String(userId) ? "You" : `User ${memberId.substring(0, 5)}...`,
                  productivity: Math.round(productivity),
                  id: memberId,
                })
              }
            }),
          )

          setAnalyticsData({
            userProductivity,
            userCompletionRate,
            groupMembers: data.productivity,
            groupCompletionData,
            groupProductivityData,
          })
        } else {
          // For demo purposes, set sample data if the API returns unexpected format
          setAnalyticsData({
            userProductivity: 35,
            userCompletionRate: 75,
            groupMembers: [],
            groupCompletionData: [
              { name: "You", value: 75 },
              { name: "John Smith", value: 60 },
              { name: "Sarah Johnson", value: 85 },
            ],
            groupProductivityData: [
              { name: "You", productivity: 35 },
              { name: "John Smith", productivity: 28 },
              { name: "Sarah Johnson", productivity: 42 },
            ],
          })
        }
      } catch (err) {
        console.error("Error fetching analytics data:", err)
        setError(err.message)

        // For demo purposes, set sample data if the API fails
        setAnalyticsData({
          userProductivity: 35,
          userCompletionRate: 75,
          groupMembers: [],
          groupCompletionData: [
            { name: "You", value: 75 },
            { name: "John Smith", value: 60 },
            { name: "Sarah Johnson", value: 85 },
          ],
          groupProductivityData: [
            { name: "You", productivity: 35 },
            { name: "John Smith", productivity: 28 },
            { name: "Sarah Johnson", productivity: 42 },
          ],
        })
      } finally {
        setLoading(false)
      }
    }

    if (groupId) {
      fetchAnalyticsData()
    }
  }, [groupId, userId])

  // Helper function to determine productivity level
  const getProductivityLevel = (score) => {
    score = Math.round(score) // Round the score for level determination
    if (score > 50) return { level: "High", color: "#4caf50" }
    if (score > 20) return { level: "Medium", color: "#ffeb3b" }
    return { level: "Low", color: "#f44336" }
  }

  // Custom label for pie chart
  const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5
    const x = cx + radius * Math.cos((-midAngle * Math.PI) / 180)
    const y = cy + radius * Math.sin((-midAngle * Math.PI) / 180)

    return (
      <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central">
        {`${(percent * 100).toFixed(0)}%`}
      </text>
    )
  }

  // Custom tooltip for bar chart
  const CustomBarTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{ backgroundColor: "#fff", padding: "10px", border: "1px solid #ccc" }}>
          <p>{`User: ${payload[0].payload.name}`}</p>
          <p>{`Productivity: ${payload[0].value} points`}</p>
        </div>
      )
    }
    return null
  }

  // Custom tooltip for pie chart
  const CustomPieTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{ backgroundColor: "#fff", padding: "10px", border: "1px solid #ccc" }}>
          <p>{`User: ${payload[0].name}`}</p>
          <p>{`Completion Rate: ${payload[0].value}%`}</p>
        </div>
      )
    }
    return null
  }

  if (loading) {
    return (
      <div className="subpage-container">
        <div className="subpage-title">
          <Typography variant="h4">Productivity Analytics</Typography>
        </div>
        <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
          <CircularProgress />
        </Box>
      </div>
    )
  }

  if (error) {
    return (
      <div className="subpage-container">
        <div className="subpage-title">
          <Typography variant="h4">Productivity Analytics</Typography>
        </div>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      </div>
    )
  }

  const { userProductivity, userCompletionRate, groupCompletionData, groupProductivityData } = analyticsData
  const { level, color } = getProductivityLevel(userProductivity)

  return (
    <div className="subpage-container">
      <div className="subpage-title">
        <Typography variant="h4">Productivity Analytics</Typography>
      </div>

      {/* Individual User Stats */}
      <Paper elevation={3} sx={{ p: 3, mb: 3, backgroundColor: "#fff" }}>
        <Typography variant="h6" gutterBottom>
          Your Productivity Stats
        </Typography>

        <Grid container spacing={4}>
          <Grid item xs={12} md={6}>
            <Box sx={{ textAlign: "center", p: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                Productivity Score
              </Typography>
              <Box
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 120,
                  height: 120,
                  borderRadius: "50%",
                  bgcolor: color,
                  color: color === "#ffeb3b" ? "black" : "white",
                  mb: 1,
                }}
              >
                <Typography variant="h4">{Math.round(userProductivity)}</Typography>
              </Box>
              <Typography variant="body1">{level} Productivity Level</Typography>
            </Box>
          </Grid>

          <Grid item xs={12} md={6}>
            <Box sx={{ textAlign: "center", p: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                Task Completion Rate
              </Typography>
              <Box
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 120,
                  height: 120,
                  borderRadius: "50%",
                  bgcolor: userCompletionRate > 70 ? "#4caf50" : userCompletionRate > 40 ? "#ffeb3b" : "#f44336",
                  color: userCompletionRate > 40 && userCompletionRate <= 70 ? "black" : "white",
                  mb: 1,
                }}
              >
                <Typography variant="h4">{Math.round(userCompletionRate)}%</Typography>
              </Box>
              <Typography variant="body1">Tasks Completed On Time</Typography>
            </Box>
          </Grid>
        </Grid>
      </Paper>

      {/* Group Stats */}
      <Paper elevation={3} sx={{ p: 3, mb: 3, backgroundColor: "#fff" }}>
        <Typography variant="h6" gutterBottom>
          Group Performance
        </Typography>

        <Grid container spacing={3}>
          {/* Pie Chart - Group Completion Rates */}
          <Grid item xs={12} md={6}>
            <Typography variant="subtitle1" align="center" gutterBottom>
              Group Task Completion Rates
            </Typography>
            <Box sx={{ width: "100%", height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={groupCompletionData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={renderCustomizedLabel}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {groupCompletionData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomPieTooltip />} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Box>
          </Grid>

          {/* Bar Chart - Group Productivity */}
          <Grid item xs={12} md={6}>
            <Typography variant="subtitle1" align="center" gutterBottom>
              Group Productivity Scores
            </Typography>
            <Box sx={{ width: "100%", height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groupProductivityData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip content={<CustomBarTooltip />} />
                  <Bar dataKey="productivity" fill="#FFC107">
                    {groupProductivityData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Box>
          </Grid>
        </Grid>
      </Paper>

      {/* Productivity Scoring System */}
      <Paper elevation={3} sx={{ p: 3, backgroundColor: "#fff" }}>
        <Typography variant="h6" gutterBottom>
          Productivity Scoring System
        </Typography>
        <Typography variant="body1">
          Your productivity score increases when you complete tasks and is affected by:
        </Typography>
        <ul>
          <li>
            <strong>Task Priority:</strong> Higher priority tasks are worth more points
          </li>
          <li>
            <strong>Task Difficulty:</strong> More difficult tasks earn more points
          </li>
          <li>
            <strong>Timeliness:</strong> Late task completion results in point deductions
          </li>
        </ul>
        <Divider sx={{ my: 2 }} />
        <Typography variant="body1">Productivity levels:</Typography>
        <Box sx={{ display: "flex", gap: 2, mt: 1 }}>
          <Chip label="High: >50 points" sx={{ bgcolor: "#4caf50", color: "white" }} />
          <Chip label="Medium: 20-50 points" sx={{ bgcolor: "#ffeb3b", color: "black" }} />
          <Chip label="Low: <20 points" sx={{ bgcolor: "#f44336", color: "white" }} />
        </Box>
      </Paper>
    </div>
  )
}

export default AnalyticsPage
