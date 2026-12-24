/**
 * Update Platform Admin Credentials
 * Usage: node scripts/updatePlatformAdmin.js <email> <new-password>
 * Example: node scripts/updatePlatformAdmin.js owner123@gmail.com "owner123@"
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

import PlatformUser from '../models/schemas/PlatformUser.js';

async function updatePlatformAdmin() {
  const email = process.argv[2] || process.env.OWNER_EMAIL || 'owner123@gmail.com';
  const password = process.argv[3] || process.env.OWNER_PASSWORD || 'owner123@';
  const fullName = process.argv[4] || process.env.OWNER_NAME || 'Platform Owner';

  if (!email || !password) {
    console.error('❌ Usage: node scripts/updatePlatformAdmin.js <email> <password> [fullName]');
    process.exit(1);
  }

  try {
    console.log('🔌 Connecting to database...');
    console.log('📍 MongoDB URI:', process.env.MONGODB_URI?.replace(/\/\/[^:]+:[^@]+@/, '//***:***@'));
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to database\n');

    const normalizedEmail = email.trim().toLowerCase();
    
    // Find or create platform admin
    let adminUser = await PlatformUser.findOne({ email: normalizedEmail });

    if (adminUser) {
      console.log('✅ Found existing admin user');
      console.log(`   Email: ${adminUser.email}`);
      console.log(`   Role: ${adminUser.role}`);
      console.log(`   Active: ${adminUser.is_active}`);
      console.log('\n🔄 Updating credentials...');
      
      adminUser.password_hash = await bcrypt.hash(password, 10);
      adminUser.role = 'platform_owner';
      adminUser.is_active = true;
      adminUser.is_owner = true;
      adminUser.full_name = fullName;
      adminUser.token_version = (adminUser.token_version || 0) + 1;
      await adminUser.save();
      
      console.log('✅ Admin credentials updated successfully!');
    } else {
      console.log('➕ Admin user not found. Creating new admin...');
      
      adminUser = await PlatformUser.create({
        email: normalizedEmail,
        password_hash: await bcrypt.hash(password, 10),
        full_name: fullName,
        role: 'platform_owner',
        is_active: true,
        is_owner: true,
      });
      
      console.log('✅ New admin user created successfully!');
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🎉 Platform Admin Credentials Updated!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n📋 New Login Credentials:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`   Login URL:  https://admin.aucwin.ca/login`);
    console.log(`   Email:      ${normalizedEmail}`);
    console.log(`   Password:   ${password}`);
    console.log(`   Full Name:  ${fullName}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n✨ You can now login with these credentials!\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

updatePlatformAdmin();
