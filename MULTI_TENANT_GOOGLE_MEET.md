# Multi-Tenant Google Meet Integration

## Overview
Google Calendar/Meet credentials are now **workspace-specific**, just like SMTP settings. Each company in your multi-tenant SaaS can have their own Google Meet integration configured through the CRM Management panel.

## ✅ What Changed

### 1. Database Schema Updated
Added `google_calendar` field to Workspace model (similar to `smtp`):

```javascript
google_calendar: {
  client_id: String,        // Google OAuth Client ID
  client_secret: String,    // Google OAuth Client Secret  
  refresh_token: String,    // Google OAuth Refresh Token
  enabled: Boolean,         // Enable/disable Meet integration
}
```

### 2. API Endpoints Updated

#### `PUT /api/platform/companies/:id` - Update Company
Now accepts `google_calendar` in request body:

```json
{
  "google_calendar": {
    "client_id": "123-abc.apps.googleusercontent.com",
    "client_secret": "GOCSPX-your_secret",
    "refresh_token": "1//0gXXXXXXXXXX",
    "enabled": true
  }
}
```

#### `GET /api/platform/companies/:id` - Get Company Details
Returns Google Calendar configuration:

```json
{
  "google_calendar": {
    "client_id": "123-abc.apps.googleusercontent.com",
    "enabled": true,
    "has_client_secret": true,
    "has_refresh_token": true
  }
}
```

**Note**: Client secret and refresh token are never returned, only indicators if they're set.

#### `POST /api/meetings/generate-meet-link` - Generate Meet Link
Now uses workspace-specific credentials automatically:
- Checks workspace's Google Calendar settings first
- Falls back to global .env credentials if workspace doesn't have them

## Frontend Integration

### Add Google Calendar Fields to Edit Company Form

Add these fields alongside SMTP settings in your CRM Management panel:

```javascript
// In Edit Company modal/form

<div className="google-calendar-settings">
  <h3>Google Calendar / Meet Integration</h3>
  
  <div className="form-group">
    <label>
      <input 
        type="checkbox"
        checked={formData.google_calendar?.enabled}
        onChange={(e) => setFormData({
          ...formData,
          google_calendar: {
            ...formData.google_calendar,
            enabled: e.target.checked
          }
        })}
      />
      Enable Google Meet Link Generation
    </label>
  </div>

  {formData.google_calendar?.enabled && (
    <>
      <div className="form-group">
        <label>Google Client ID</label>
        <input
          type="text"
          value={formData.google_calendar?.client_id || ''}
          onChange={(e) => setFormData({
            ...formData,
            google_calendar: {
              ...formData.google_calendar,
              client_id: e.target.value
            }
          })}
          placeholder="123-abc.apps.googleusercontent.com"
        />
      </div>

      <div className="form-group">
        <label>Google Client Secret</label>
        <input
          type="password"
          value={formData.google_calendar?.client_secret || ''}
          onChange={(e) => setFormData({
            ...formData,
            google_calendar: {
              ...formData.google_calendar,
              client_secret: e.target.value
            }
          })}
          placeholder="GOCSPX-your_secret"
        />
        {companyData.google_calendar?.has_client_secret && (
          <small className="text-success">✓ Client secret configured</small>
        )}
      </div>

      <div className="form-group">
        <label>Google Refresh Token</label>
        <input
          type="password"
          value={formData.google_calendar?.refresh_token || ''}
          onChange={(e) => setFormData({
            ...formData,
            google_calendar: {
              ...formData.google_calendar,
              refresh_token: e.target.value
            }
          })}
          placeholder="1//0gXXXXXXXXXX"
        />
        {companyData.google_calendar?.has_refresh_token && (
          <small className="text-success">✓ Refresh token configured</small>
        )}
      </div>

      <div className="help-text">
        <a href="/docs/google-calendar-setup" target="_blank">
          How to get Google Calendar credentials →
        </a>
      </div>
    </>
  )}
</div>
```

### Update Company API Call

```javascript
async function updateCompany(companyId, formData) {
  const response = await fetch(`/api/platform/companies/${companyId}`, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      address: formData.address,
      website: formData.website,
      smtp: {
        host: formData.smtp.host,
        port: formData.smtp.port,
        secure: formData.smtp.secure,
        user: formData.smtp.user,
        pass: formData.smtp.pass,
        from: formData.smtp.from,
      },
      google_calendar: {
        client_id: formData.google_calendar.client_id,
        client_secret: formData.google_calendar.client_secret,
        refresh_token: formData.google_calendar.refresh_token,
        enabled: formData.google_calendar.enabled,
      },
    }),
  });

  return response.json();
}
```

## How It Works

### 1. Admin Configures Credentials
1. Admin opens CRM Management panel
2. Clicks "Edit Company" for a workspace (e.g., Stanstead Immigration)
3. Enables Google Calendar integration
4. Enters Google OAuth credentials (Client ID, Secret, Refresh Token)
5. Saves changes

### 2. Credentials Stored Per-Workspace
- Each company/workspace has its own Google Calendar credentials
- Stored securely in MongoDB (Workspace collection)
- Never exposed in API responses (only "has_*" indicators)

### 3. Meet Link Generation Uses Workspace Credentials
- When user creates a meeting, frontend calls `/api/meetings/generate-meet-link`
- Backend reads workspace ID from `x-workspace-id` header
- Loads Google Calendar credentials from that workspace's database record
- If workspace doesn't have credentials, falls back to global .env
- Creates calendar event with Meet link
- Returns Meet link to frontend

## Setup Guide for Each Company

### Step 1: Get Google OAuth Credentials

Each company needs their own Google Cloud project:

1. Go to: https://console.cloud.google.com/
2. Create a new project (name it after the company, e.g., "Stanstead Immigration CRM")
3. Enable Google Calendar API
4. Create OAuth 2.0 Client ID:
   - Application type: Web application
   - Authorized redirect URIs: `http://localhost:3000/oauth2callback`
5. Copy Client ID and Client Secret

### Step 2: Get Refresh Token

Use the helper script:

```bash
# Update credentials in the script
node get-google-refresh-token.js

# Follow the instructions:
# 1. Visit the authorization URL
# 2. Sign in with the company's Google account
# 3. Grant permissions
# 4. Copy the refresh token
```

Alternatively, use Google OAuth Playground:
1. Go to: https://developers.google.com/oauthplayground/
2. Use your own OAuth credentials
3. Authorize Google Calendar API
4. Get refresh token

### Step 3: Add Credentials to CRM

1. Open CRM Management (admin panel)
2. Find the company (e.g., Stanstead Immigration)
3. Click "Edit Company"
4. Scroll to "Google Calendar / Meet Integration"
5. Enable the integration
6. Enter:
   - Client ID: `123-abc.apps.googleusercontent.com`
   - Client Secret: `GOCSPX-your_secret`
   - Refresh Token: `1//0gXXXXXXXXXX`
7. Click "Save Changes"

### Step 4: Test

1. Log into the company's CRM workspace
2. Go to Meetings
3. Create a new meeting
4. Click "Generate Meet Link" button
5. Meet link should be auto-generated!

## Security & Best Practices

### ✅ Security Features
- Credentials stored per-workspace in MongoDB
- Secrets never returned in API responses
- Only authenticated admin users can edit credentials
- Workspace isolation enforced
- Fallback to global credentials for testing

### 🔒 Best Practices
1. **Use service accounts** for production (more secure than OAuth)
2. **Rotate credentials** periodically
3. **Restrict API key usage** in Google Cloud Console
4. **Monitor API quota** to prevent abuse
5. **Log all Meet link generations** for audit trail

## Fallback Behavior

If a workspace doesn't have Google Calendar configured:
1. Backend checks workspace credentials first
2. If not found or incomplete, falls back to global .env credentials
3. If neither exists, returns error: "Google Calendar not configured"

This allows:
- **Testing** with global credentials
- **Gradual migration** (enable per workspace when ready)
- **Shared credentials** (if all companies use same Google account)

## Migration from Global to Workspace-Specific

If you currently have credentials in `.env`:

1. Keep them in `.env` as fallback
2. Add credentials to each workspace individually
3. Once all workspaces configured, remove from `.env`
4. Backend automatically uses workspace credentials when available

## Troubleshooting

### "Google Calendar not configured" Error
- Check if workspace has credentials in Edit Company form
- Verify credentials are correct (try in OAuth Playground)
- Check if integration is enabled

### "Invalid credentials" Error
- Refresh token may be expired
- Get new refresh token using setup script
- Update credentials in CRM Management

### Meet Link Not Generated
- Check backend logs for detailed errors
- Verify Google Calendar API is enabled
- Check API quota hasn't been exceeded
- Ensure workspace ID is passed in headers

## Files Modified

```
✅ models/schemas/Workspace.js          - Added google_calendar schema
✅ controllers/platform.controller.js   - Added google_calendar handling
✅ controllers/meet.controller.js       - Updated to use workspace credentials
✅ MULTI_TENANT_GOOGLE_MEET.md         - This documentation
```

## Example: Complete Workspace Configuration

```json
{
  "name": "Stanstead Immigration",
  "subdomain": "stanstead",
  "smtp": {
    "host": "smtp.gmail.com",
    "port": 587,
    "user": "humera@stansteadimmigration.com",
    "pass": "app_password_here",
    "from": "Humera Khan <humera@stansteadimmigration.com>"
  },
  "google_calendar": {
    "client_id": "123-abc.apps.googleusercontent.com",
    "client_secret": "GOCSPX-secret_here",
    "refresh_token": "1//0gXXXXXXXXXX",
    "enabled": true
  }
}
```

Each company can now have:
- ✅ Their own SMTP server
- ✅ Their own Google Calendar/Meet integration
- ✅ Independent configuration
- ✅ Full workspace isolation

---

**Status**: ✅ Multi-tenant Google Meet integration complete!
**Next**: Update frontend to add Google Calendar fields to Edit Company form
