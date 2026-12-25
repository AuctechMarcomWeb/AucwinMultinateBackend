# Google Meet Link Generation Setup Guide

## Overview
Your CRM now has an API endpoint that automatically generates Google Meet links for meetings. This eliminates manual Meet link creation.

## API Endpoint
- **URL**: `POST /api/meetings/generate-meet-link`
- **Authentication**: Required (Bearer token)
- **Purpose**: Creates a Google Calendar event with auto-generated Meet link

## Setup Steps

### 1. Enable Google Calendar API

1. Go to: https://console.cloud.google.com/
2. Create a new project (or select existing one)
3. Navigate to **APIs & Services** > **Library**
4. Search for "Google Calendar API"
5. Click **Enable**

### 2. Create OAuth 2.0 Credentials

1. Go to: https://console.cloud.google.com/apis/credentials
2. Click **Create Credentials** > **OAuth 2.0 Client ID**
3. Configure OAuth consent screen if prompted:
   - User Type: Internal (for workspace) or External
   - Add app name, email, etc.
   - Add scope: `https://www.googleapis.com/auth/calendar`
4. Application type: **Web application**
5. Add Authorized redirect URIs:
   - For testing: `http://localhost:5000/oauth2callback`
   - For production: `https://api.aucwin.ca/oauth2callback`
6. Click **Create**
7. Copy the **Client ID** and **Client Secret**

### 3. Get Refresh Token

#### Option A: Using Google OAuth Playground (Easiest)

1. Go to: https://developers.google.com/oauthplayground/
2. Click the **Settings** gear icon (top right)
3. Check "Use your own OAuth credentials"
4. Enter your **Client ID** and **Client Secret**
5. In left panel, find "Google Calendar API v3"
6. Select: `https://www.googleapis.com/auth/calendar`
7. Click **Authorize APIs**
8. Sign in with Google account that will create meetings
9. Click **Exchange authorization code for tokens**
10. Copy the **Refresh token** (looks like `1//0gXXX...`)

#### Option B: Using Node.js Script

Create `get-refresh-token.js`:

```javascript
import { google } from 'googleapis';
import http from 'http';
import url from 'url';

const oauth2Client = new google.auth.OAuth2(
  'YOUR_CLIENT_ID',
  'YOUR_CLIENT_SECRET',
  'http://localhost:5000/oauth2callback'
);

const scopes = ['https://www.googleapis.com/auth/calendar'];

const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: scopes,
  prompt: 'consent',
});

console.log('Visit this URL to authorize:', authUrl);

const server = http.createServer(async (req, res) => {
  if (req.url.indexOf('/oauth2callback') > -1) {
    const qs = new url.URL(req.url, 'http://localhost:5000').searchParams;
    const code = qs.get('code');
    
    const { tokens } = await oauth2Client.getToken(code);
    console.log('\n✅ Refresh Token:', tokens.refresh_token);
    
    res.end('Authentication successful! Check console for refresh token.');
    server.close();
  }
});

server.listen(5000, () => {
  console.log('Server listening on http://localhost:5000');
});
```

Run: `node get-refresh-token.js`

### 4. Update .env.development

Add the credentials to your `.env.development` file:

```env
GOOGLE_CLIENT_ID=123456789-abcdefg.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-your_secret_here
GOOGLE_REFRESH_TOKEN=1//0gXXXXXXXXXXXXXXXX
```

### 5. Restart Backend

```bash
npm start
```

## API Usage

### Request Example

```bash
curl -X POST http://localhost:5000/api/meetings/generate-meet-link \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -H "X-Workspace-Id: YOUR_WORKSPACE_ID" \
  -d '{
    "title": "Client Consultation",
    "startTime": "2026-12-24T14:00:00Z",
    "endTime": "2026-12-24T15:00:00Z",
    "attendees": ["client@example.com", "team@example.com"],
    "description": "Discuss immigration case details"
  }'
```

### Request Body

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `title` | string | Yes | Meeting title |
| `startTime` | string (ISO 8601) | Yes | Start date/time (e.g., `2026-12-24T14:00:00Z`) |
| `endTime` | string (ISO 8601) | Yes | End date/time |
| `attendees` | array | No | Array of email addresses |
| `description` | string | No | Meeting notes/description |

### Success Response (200)

```json
{
  "statusCode": 200,
  "success": true,
  "message": "Success",
  "data": {
    "meeting_link": "https://meet.google.com/abc-defg-hij",
    "calendar_event_id": "event123abc",
    "calendar_event_link": "https://calendar.google.com/event?eid=...",
    "created_at": "2026-12-23T10:30:00Z"
  }
}
```

### Error Responses

#### 400 - Bad Request
```json
{
  "statusCode": 400,
  "success": false,
  "message": "Meeting title is required",
  "data": null
}
```

#### 401 - Authentication Failed
```json
{
  "statusCode": 401,
  "success": false,
  "message": "Google Calendar authentication failed. Please refresh your OAuth token or check your credentials.",
  "data": null
}
```

#### 403 - Access Denied
```json
{
  "statusCode": 403,
  "success": false,
  "message": "Access denied to Google Calendar API. Please ensure the API is enabled and credentials have proper permissions.",
  "data": null
}
```

#### 500 - Server Error
```json
{
  "statusCode": 500,
  "success": false,
  "message": "Failed to generate Meet link: [error details]",
  "data": null
}
```

## Frontend Integration Example

```javascript
async function createMeetingWithLink(meetingData) {
  try {
    const response = await fetch('/api/meetings/generate-meet-link', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json',
        'X-Workspace-Id': workspaceId,
      },
      body: JSON.stringify({
        title: meetingData.title,
        startTime: meetingData.startTime,
        endTime: meetingData.endTime,
        attendees: meetingData.attendees,
        description: meetingData.description,
      }),
    });

    const result = await response.json();

    if (result.success) {
      // Auto-fill the meeting_link field in your form
      setMeetingLink(result.data.meeting_link);
      console.log('Meet link generated:', result.data.meeting_link);
    } else {
      console.error('Failed to generate Meet link:', result.message);
    }
  } catch (error) {
    console.error('Error:', error);
  }
}
```

## Troubleshooting

### "Google Calendar credentials not configured"
- Make sure you've added all three environment variables to `.env.development`
- Restart your backend after adding credentials

### "Authentication failed" (401)
- Refresh token may be expired
- Get a new refresh token using OAuth Playground
- Make sure the Google account used for the refresh token still has access

### "Access denied" (403)
- Ensure Google Calendar API is enabled in Google Cloud Console
- Check OAuth consent screen is properly configured
- Verify the refresh token has calendar permissions

### "Invalid date format"
- Use ISO 8601 format: `2026-12-24T14:00:00Z`
- Times must be in UTC or include timezone offset
- End time must be after start time

## Security Notes

- Keep your credentials secure - never commit them to version control
- Use `.env` files and add them to `.gitignore`
- Refresh tokens don't expire but can be revoked
- Consider using service accounts for production
- Restrict API key usage by IP/domain in Google Cloud Console

## Production Deployment

For production:
1. Use service account instead of OAuth (more secure for backend services)
2. Store credentials in environment variables on your server
3. Update authorized redirect URIs to production domain
4. Consider rate limiting the endpoint to prevent abuse
5. Add logging for all Meet link generations
6. Set up monitoring/alerts for API failures

## Support

If you encounter issues:
1. Check backend console for detailed error messages
2. Verify Google Calendar API is enabled
3. Test credentials using OAuth Playground
4. Ensure the Google account has calendar access
5. Check API quota limits in Google Cloud Console

## Files Created

- `controllers/meet.controller.js` - Main controller logic
- `routes/meet.routes.js` - API routes
- Updated `config/index.js` - Added Google credentials
- Updated `index.js` - Registered meet routes
- Updated `.env.development` - Added credential placeholders
