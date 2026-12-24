/**
 * Test Script to Seed Platform Admin via API
 * Usage: node test-seed-admin.js
 */

import dotenv from 'dotenv';
dotenv.config();

const API_URL = process.env.PUBLIC_API_URL || 'https://api.aucwin.ca';
const EMAIL = 'owner123@gmail.com';
const PASSWORD = 'owner123@';
const FULL_NAME = 'Platform Owner';
const SECRET = process.env.JWT_SECRET;

async function seedAdmin() {
  console.log('🚀 Seeding Platform Admin via API...\n');
  console.log(`📍 API URL: ${API_URL}/api/platform-auth/seed-admin`);
  console.log(`📧 Email: ${EMAIL}`);
  console.log(`🔑 Password: ${PASSWORD}`);
  console.log(`👤 Name: ${FULL_NAME}`);
  console.log(`🔐 Using JWT_SECRET from .env\n`);

  try {
    const response = await fetch(`${API_URL}/api/platform-auth/seed-admin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: EMAIL,
        password: PASSWORD,
        full_name: FULL_NAME,
        secret: SECRET,
      }),
    });

    const data = await response.json();

    if (response.ok) {
      console.log('✅ SUCCESS!\n');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('🎉 Platform Admin Credentials Updated!');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log(`\n📋 Login at: https://admin.aucwin.ca/login`);
      console.log(`   Email:    ${EMAIL}`);
      console.log(`   Password: ${PASSWORD}`);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
      console.log('Response:', JSON.stringify(data, null, 2));
    } else {
      console.error('❌ FAILED!\n');
      console.error('Status:', response.status, response.statusText);
      console.error('Response:', JSON.stringify(data, null, 2));
    }
  } catch (error) {
    console.error('❌ ERROR:', error.message);
  }
}

seedAdmin();
