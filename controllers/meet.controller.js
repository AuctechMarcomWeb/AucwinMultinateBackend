import { google } from 'googleapis';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse } from '../utils/apiResponse.js';
import config from '../config/index.js';
import Workspace from '../models/schemas/Workspace.js';

/**
 * Get Google Calendar credentials for the current workspace
 */
async function getWorkspaceGoogleCredentials(workspaceId) {
  const workspace = await Workspace.findOne({ subdomain: workspaceId }).lean();
  
  if (!workspace) {
    throw new Error('Workspace not found');
  }

  // Check if workspace has Google Calendar configured
  if (workspace.google_calendar?.enabled && 
      workspace.google_calendar?.client_id && 
      workspace.google_calendar?.client_secret && 
      workspace.google_calendar?.refresh_token) {
    return {
      clientId: workspace.google_calendar.client_id,
      clientSecret: workspace.google_calendar.client_secret,
      refreshToken: workspace.google_calendar.refresh_token,
    };
  }

  // Fallback to global .env credentials if workspace doesn't have them
  if (config.googleClientId && config.googleClientSecret && config.googleRefreshToken) {
    return {
      clientId: config.googleClientId,
      clientSecret: config.googleClientSecret,
      refreshToken: config.googleRefreshToken,
    };
  }

  return null;
}

/**
 * Initialize Google OAuth2 Client with workspace-specific or global credentials
 */
async function getGoogleAuthClient(workspaceId) {
  const credentials = await getWorkspaceGoogleCredentials(workspaceId);

  if (!credentials) {
    throw new Error('Google Calendar not configured. Please add credentials in CRM Management panel under "Edit Company" > "Google Calendar Settings".');
  }

  const oauth2Client = new google.auth.OAuth2(
    credentials.clientId,
    credentials.clientSecret
  );

  oauth2Client.setCredentials({
    refresh_token: credentials.refreshToken,
  });

  return oauth2Client;
}

/**
 * Generate Google Meet link by creating a Calendar event
 * POST /api/meetings/generate-meet-link
 */
export const generateMeetLink = asyncHandler(async (req, res) => {
  const { title, startTime, endTime, attendees, description } = req.body;

  // Validation
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    return res.status(400).json(
      new apiResponse(400, null, 'Meeting title is required')
    );
  }

  if (!startTime || !endTime) {
    return res.status(400).json(
      new apiResponse(400, null, 'Start time and end time are required')
    );
  }

  // Validate date formats
  const start = new Date(startTime);
  const end = new Date(endTime);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return res.status(400).json(
      new apiResponse(400, null, 'Invalid date format. Use ISO 8601 format (e.g., 2026-12-24T14:00:00Z)')
    );
  }

  if (end <= start) {
    return res.status(400).json(
      new apiResponse(400, null, 'End time must be after start time')
    );
  }

  // Validate attendees
  let attendeeList = [];
  if (attendees) {
    if (!Array.isArray(attendees)) {
      return res.status(400).json(
        new apiResponse(400, null, 'Attendees must be an array of email addresses')
      );
    }

    attendeeList = attendees.filter(email => {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return email && emailRegex.test(email);
    });
  }

  try {
    // Get workspace ID from header
    const workspaceId = req.headers['x-workspace-id'];
    
    if (!workspaceId) {
      return res.status(400).json(
        new apiResponse(400, null, 'Workspace ID is required (x-workspace-id header)')
      );
    }

    // Initialize Google Calendar API with workspace-specific credentials
    const auth = await getGoogleAuthClient(workspaceId);
    const calendar = google.calendar({ version: 'v3', auth });

    // Create calendar event with Google Meet conferencing
    const eventRequest = {
      calendarId: 'primary',
      conferenceDataVersion: 1,
      requestBody: {
        summary: title.trim(),
        description: description || '',
        start: {
          dateTime: start.toISOString(),
          timeZone: config.timezone || 'UTC',
        },
        end: {
          dateTime: end.toISOString(),
          timeZone: config.timezone || 'UTC',
        },
        attendees: attendeeList.map(email => ({ email })),
        conferenceData: {
          createRequest: {
            requestId: `meet-${Date.now()}-${Math.random().toString(36).substring(7)}`,
            conferenceSolutionKey: {
              type: 'hangoutsMeet',
            },
          },
        },
        reminders: {
          useDefault: true,
        },
      },
    };

    const event = await calendar.events.insert(eventRequest);

    // Extract Meet link from response
    const meetLink = event.data.hangoutLink || event.data.conferenceData?.entryPoints?.find(e => e.entryPointType === 'video')?.uri;

    if (!meetLink) {
      return res.status(500).json(
        new apiResponse(500, null, 'Failed to generate Google Meet link. Please check your Google Calendar API configuration.')
      );
    }

    res.json(
      new apiResponse(200, {
        meeting_link: meetLink,
        calendar_event_id: event.data.id,
        calendar_event_link: event.data.htmlLink,
        created_at: event.data.created,
      })
    );
  } catch (error) {
    console.error('Google Meet generation error:', error);

    // Handle specific Google API errors
    if (error.code === 401 || error.message?.includes('invalid_grant')) {
      return res.status(401).json(
        new apiResponse(
          401,
          null,
          'Google Calendar authentication failed. Please update your Google Calendar credentials in CRM Management > Edit Company > Google Calendar Settings.'
        )
      );
    }

    if (error.code === 403) {
      return res.status(403).json(
        new apiResponse(
          403,
          null,
          'Access denied to Google Calendar API. Please ensure the API is enabled in Google Cloud Console and credentials have proper permissions.'
        )
      );
    }

    if (error.message?.includes('not configured')) {
      return res.status(400).json(
        new apiResponse(
          400,
          null,
          error.message
        )
      );
    }

    if (error.code === 400) {
      return res.status(400).json(
        new apiResponse(
          400,
          null,
          `Google Calendar API error: ${error.message || 'Invalid request data'}`
        )
      );
    }

    res.status(500).json(
      new apiResponse(
        500,
        null,
        `Failed to generate Meet link: ${error.message || 'Unknown error'}. Please try again.`
      )
    );
  }
});
