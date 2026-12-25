/**
 * Helper script to get Google OAuth refresh token
 * 
 * Setup:
 * 1. Get Client ID and Secret from Google Cloud Console
 * 2. Update the credentials below
 * 3. Run: node get-google-refresh-token.js
 * 4. Visit the URL shown in console
 * 5. Authorize the app
 * 6. Copy the refresh token from console
 * 7. Add it to .env.development
 */

import { google } from 'googleapis';
import http from 'http';
import { URL } from 'url';

// ⚠️ UPDATE THESE WITH YOUR GOOGLE CLOUD CREDENTIALS
const CLIENT_ID = 'your_client_id_here.apps.googleusercontent.com';
const CLIENT_SECRET = 'your_client_secret_here';
const REDIRECT_URI = 'http://localhost:3000/oauth2callback';

// Initialize OAuth2 client
const oauth2Client = new google.auth.OAuth2(
  CLIENT_ID,
  CLIENT_SECRET,
  REDIRECT_URI
);

// Scopes required for Google Calendar and Meet
const scopes = [
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.events',
];

// Generate authorization URL
const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline', // Required to get refresh token
  scope: scopes,
  prompt: 'consent', // Force consent screen to get refresh token
});

console.log('\n🔐 Google OAuth Setup\n');
console.log('📋 Instructions:');
console.log('1. Visit the authorization URL below');
console.log('2. Sign in with your Google account');
console.log('3. Grant permissions for Calendar access');
console.log('4. You will be redirected back to this app');
console.log('5. The refresh token will be displayed here\n');
console.log('🔗 Authorization URL:\n');
console.log(authUrl);
console.log('\n⏳ Waiting for authorization...\n');

// Create temporary server to receive OAuth callback
const server = http.createServer(async (req, res) => {
  try {
    if (req.url.indexOf('/oauth2callback') > -1) {
      const qs = new URL(req.url, 'http://localhost:3000').searchParams;
      const code = qs.get('code');

      if (!code) {
        res.writeHead(400, { 'Content-Type': 'text/html' });
        res.end('<h1>❌ Error: No authorization code received</h1>');
        server.close();
        return;
      }

      console.log('✅ Authorization code received');
      console.log('🔄 Exchanging code for tokens...\n');

      // Exchange authorization code for tokens
      const { tokens } = await oauth2Client.getToken(code);

      console.log('✅ SUCCESS! Tokens received\n');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('📝 Add this to your .env.development file:\n');
      console.log(`GOOGLE_CLIENT_ID=${CLIENT_ID}`);
      console.log(`GOOGLE_CLIENT_SECRET=${CLIENT_SECRET}`);
      console.log(`GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
      
      if (!tokens.refresh_token) {
        console.log('⚠️  Warning: No refresh token received!');
        console.log('💡 Tip: Revoke app access in Google account settings and try again');
        console.log('   This forces Google to issue a new refresh token\n');
      }

      console.log('✨ Setup complete! You can now close this window.\n');

      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>OAuth Success</title>
          <style>
            body { font-family: Arial, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px; }
            .success { color: #0f766e; background: #ccfbf1; padding: 20px; border-radius: 8px; }
            .token { background: #f3f4f6; padding: 10px; border-radius: 4px; margin: 10px 0; word-break: break-all; }
            h1 { margin-top: 0; }
          </style>
        </head>
        <body>
          <div class="success">
            <h1>✅ Authorization Successful!</h1>
            <p>Your refresh token has been generated.</p>
            <p><strong>Check your terminal for the credentials.</strong></p>
            <div class="token">
              <strong>Refresh Token:</strong><br>
              ${tokens.refresh_token || 'Not available - check console'}
            </div>
            <p>Add these credentials to your <code>.env.development</code> file and restart your backend.</p>
            <p>You can now close this window.</p>
          </div>
        </body>
        </html>
      `);

      server.close();
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    res.writeHead(500, { 'Content-Type': 'text/html' });
    res.end(`<h1>❌ Error: ${error.message}</h1>`);
    server.close();
  }
});

server.listen(3000, () => {
  console.log('🌐 Server listening on http://localhost:3000');
  console.log('👆 Click the authorization URL above to continue\n');
});

// Handle server errors
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error('\n❌ Error: Port 3000 is already in use');
    console.error('💡 Solution: Close any other app using port 3000 and try again\n');
  } else {
    console.error('\n❌ Server error:', error.message);
  }
  process.exit(1);
});

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n\n👋 Setup cancelled');
  server.close();
  process.exit(0);
});
