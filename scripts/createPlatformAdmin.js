/**
 * Create Platform Admin User in Main Database
 * This user will manage all companies/workspaces from CRM Management System
 * 
 * Usage: node scripts/createPlatformAdmin.js
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

import PlatformUser from '../models/schemas/PlatformUser.js';

async function createPlatformAdmin() {
  const email = process.env.OWNER_EMAIL || 'admin@platform.com';
  const password = process.env.OWNER_PASSWORD || 'Admin@123';
  const fullName = process.env.OWNER_NAME || 'Platform Admin';

  try {
    console.log('🔌 Connecting to main database...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    // Check if platform admin exists
    const normalizedEmail = email.trim().toLowerCase();
    let adminUser = await PlatformUser.findOne({ email: normalizedEmail });

    if (adminUser) {
      console.log('⚠️  Platform admin already exists. Updating...');
      adminUser.password_hash = await bcrypt.hash(password, 10);
      adminUser.role = 'platform_owner';
      adminUser.is_active = true;
      adminUser.is_owner = true;
      adminUser.full_name = fullName;
      adminUser.token_version = (adminUser.token_version || 0) + 1;
      await adminUser.save();
      console.log('✅ Admin updated');
    } else {
      console.log('➕ Creating platform admin user...');
      adminUser = await PlatformUser.create({
        email: normalizedEmail,
        password_hash: await bcrypt.hash(password, 10),
        full_name: fullName,
        role: 'platform_owner',
        is_active: true,
        is_owner: true,
      });
      console.log('✅ Platform admin created');
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🎉 Platform Admin Ready!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n📋 Login Credentials (CRM Management System):');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`   URL:      http://localhost:5181/login`);
    console.log(`   Email:    ${normalizedEmail}`);
    console.log(`   Password: ${password}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n📌 Important:');
    console.log('   - This user is stored in MAIN database (aucwinsaasMain)');
    console.log('   - Collection: platformusers');
    console.log('   - This user manages all companies/workspaces');
    console.log('   - Use this to login at http://localhost:5181');
    console.log('\n✨ Done!\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

createPlatformAdmin();
