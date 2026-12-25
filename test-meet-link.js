/**
 * Test script for Google Meet link generation
 * 
 * Usage:
 * 1. Update the AUTH_TOKEN and WORKSPACE_ID below
 * 2. Run: node test-meet-link.js
 */

const AUTH_TOKEN = 'your_jwt_token_here'; // Get from login response
const WORKSPACE_ID = 'your_workspace_id_here'; // Your workspace ID
const API_URL = 'http://localhost:5000';

async function testMeetLinkGeneration() {
  console.log('🧪 Testing Google Meet Link Generation...\n');

  // Calculate meeting time (1 hour from now)
  const now = new Date();
  const startTime = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour from now
  const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 hour duration

  const requestBody = {
    title: 'Test Meeting - Auto-generated Meet Link',
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    attendees: ['test@example.com'],
    description: 'This is a test meeting created by the API',
  };

  console.log('📤 Request:', JSON.stringify(requestBody, null, 2));
  console.log('\n⏱️  Sending request...\n');

  try {
    const response = await fetch(`${API_URL}/api/meetings/generate-meet-link`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${AUTH_TOKEN}`,
        'Content-Type': 'application/json',
        'X-Workspace-Id': WORKSPACE_ID,
      },
      body: JSON.stringify(requestBody),
    });

    const result = await response.json();

    if (response.ok) {
      console.log('✅ SUCCESS!\n');
      console.log('📋 Response:');
      console.log(JSON.stringify(result, null, 2));
      console.log('\n🔗 Meet Link:', result.data.meeting_link);
      console.log('📅 Calendar Event:', result.data.calendar_event_link);
    } else {
      console.log('❌ FAILED!\n');
      console.log('Status:', response.status);
      console.log('Response:', JSON.stringify(result, null, 2));
      
      if (result.message?.includes('credentials not configured')) {
        console.log('\n💡 Tip: Make sure you\'ve set up Google Calendar credentials in .env.development');
        console.log('See GOOGLE_MEET_SETUP.md for instructions');
      }
    }
  } catch (error) {
    console.log('❌ ERROR!\n');
    console.error(error.message);
    
    if (error.message.includes('fetch')) {
      console.log('\n💡 Tip: Make sure your backend is running on http://localhost:5000');
    }
  }
}

// Run the test
testMeetLinkGeneration();
