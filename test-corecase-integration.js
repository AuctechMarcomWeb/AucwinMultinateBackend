/**
 * Test script for CoreCase Book integration
 * Run this to test if the integration is working correctly
 * 
 * Usage: node test-corecase-integration.js
 */

// Configuration
const CORECASE_API_URL = process.env.CORECASEBOOK_API_URL || 'http://localhost:5001';
const CORECASE_API_KEY = process.env.CORECASEBOOK_API_KEY || '6bd1421b9574fa8564712b256effda4063a1a4a30cf50acc9a2363781198bad6';

// Test data
const testLeadData = {
  client_name: 'Test Client',
  email: 'test@example.com',
  phone: '+1 (514) 555-0123',
  cost: 2500,
  company: 'Test Company Inc.',
  address: '123 Test Street, Montreal, QC H1A 1A1',
  lead_id: 'test_' + Date.now(),
  notes: 'This is a test integration from AucWin CRM',
  source: 'aucwin',
  timestamp: new Date().toISOString(),
};

console.log('🧪 Testing CoreCase Book Integration\n');
console.log('Configuration:');
console.log(`  API URL: ${CORECASE_API_URL}`);
console.log(`  API Key: ${CORECASE_API_KEY.substring(0, 10)}...`);
console.log('\n');

console.log('Test Data:');
console.log(JSON.stringify(testLeadData, null, 2));
console.log('\n');

// Test function
async function testIntegration() {
  console.log('📤 Sending test request...\n');
  
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const response = await fetch(
      `${CORECASE_API_URL}/api/integrations/aucwin/invoice`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${CORECASE_API_KEY}`,
          'X-Integration-Source': 'AucWin-MultiSaaS'
        },
        body: JSON.stringify(testLeadData),
        signal: controller.signal,
      }
    );

    clearTimeout(timeoutId);

    const data = await response.json();

    if (response.ok) {
      console.log('✅ SUCCESS!\n');
      console.log('Response Status:', response.status);
      console.log('Response Data:');
      console.log(JSON.stringify(data, null, 2));
      console.log('\n');
      
      if (data.success) {
        console.log('🎉 Integration is working correctly!');
        console.log(`Project ID: ${data.project_id || 'N/A'}`);
      } else {
        console.log('⚠️  Request succeeded but response indicates failure');
        console.log('Message:', data.message);
      }
    } else {
      console.log('❌ FAILED!\n');
      console.log('Response Status:', response.status);
      console.log('Response Data:');
      console.log(JSON.stringify(data, null, 2));
      console.log('\n');
      
      // Provide helpful troubleshooting
      if (response.status === 401) {
        console.log('💡 Troubleshooting:');
        console.log('  - Check if the API key is correct');
        console.log('  - Verify the API key matches in both systems');
        console.log('  - Ensure the Authorization header is formatted correctly');
      } else if (response.status === 404) {
        console.log('💡 Troubleshooting:');
        console.log('  - The endpoint /api/integrations/aucwin/invoice does not exist');
        console.log('  - Check if CoreCase Book has implemented the endpoint');
        console.log('  - Verify the API URL is correct');
      } else if (response.status === 400) {
        console.log('💡 Troubleshooting:');
        console.log('  - Check if required fields are missing');
        console.log('  - Verify the request format matches the API specification');
      } else if (response.status >= 500) {
        console.log('💡 Troubleshooting:');
        console.log('  - Server error on CoreCase Book side');
        console.log('  - Check CoreCase Book logs for details');
        console.log('  - Verify database connection is working');
      }
    }
    
  } catch (error) {
    console.log('❌ FAILED!\n');
    
    if (error.name === 'AbortError') {
      console.log('Error: Request timeout (15 seconds)');
      console.log('💡 Troubleshooting:');
      console.log('  - CoreCase Book server is too slow or not responding');
      console.log('  - Check if the server is running');
      console.log('  - Verify network connectivity');
    } else {
      console.log('Error:', error.message);
      console.log('💡 Troubleshooting:');
      console.log('  - Check if CoreCase Book server is running');
      console.log('  - Verify the API URL is correct');
      console.log('  - Check network connectivity');
      console.log('  - Check firewall rules');
    }
  }
}

// Run the test
console.log('Starting integration test...\n');
testIntegration().then(() => {
  console.log('\n✅ Test completed');
}).catch((err) => {
  console.error('\n❌ Test failed:', err.message);
  process.exit(1);
});
