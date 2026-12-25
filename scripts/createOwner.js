/**
 * createOwner.js
 * Creates a platform owner user in the main database if one doesn't exist.
 * This should be run once during initial setup or on first server start.
 * 
 * Usage:
 *   node scripts/createOwner.js
 * 
 * Or set environment variables:
 *   OWNER_EMAIL=your@email.com
 *   OWNER_PASSWORD=YourPassword123
 *   OWNER_NAME="Your Name"
 */

import '../config/env.js'; // Load environment variables
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import PlatformUser from '../models/schemas/PlatformUser.js';
import connectMainDB from '../config/db.js';

async function createOwner() {
  let isStandaloneExecution = false;
  
  try {
    // Check if already connected (when called from index.js)
    if (mongoose.connection.readyState !== 1) {
      console.log('🔧 Connecting to main database...');
      await connectMainDB();
      console.log('✅ Connected to main database');
      isStandaloneExecution = true;
    } else {
      console.log('✅ Using existing database connection');
    }

    // Check if owner already exists
    const existingOwner = await PlatformUser.findOne({ is_owner: true });
    
    if (existingOwner) {
      console.log('✅ Platform owner already exists:');
      console.log(`   Email: ${existingOwner.email}`);
      console.log(`   Name: ${existingOwner.full_name}`);
      console.log(`   Role: ${existingOwner.role}`);
      return existingOwner;
    }

    // Get owner credentials from environment variables
    const ownerEmail = process.env.OWNER_EMAIL || 'owner123@gmail.com';
    const ownerPassword = process.env.OWNER_PASSWORD || 'owner123@';
    const ownerName = process.env.OWNER_NAME || 'Owner';

    console.log('📝 Creating platform owner...');
    console.log(`   Email: ${ownerEmail}`);
    console.log(`   Name: ${ownerName}`);

    // Hash the password
    const passwordHash = await bcrypt.hash(ownerPassword, 10);

    // Create the owner
    const owner = await PlatformUser.create({
      email: ownerEmail,
      password_hash: passwordHash,
      full_name: ownerName,
      role: 'platform_owner',
      is_owner: true,
      is_active: true,
    });

    console.log('✅ Platform owner created successfully!');
    console.log('');
    console.log('═══════════════════════════════════════');
    console.log('   PLATFORM OWNER CREDENTIALS');
    console.log('═══════════════════════════════════════');
    console.log(`   Email:    ${owner.email}`);
    console.log(`   Password: ${ownerPassword}`);
    console.log(`   Name:     ${owner.full_name}`);
    console.log(`   ID:       ${owner._id}`);
    console.log('═══════════════════════════════════════');
    console.log('');
    console.log('⚠️  Please save these credentials securely!');
    console.log('');

    return owner;

  } catch (error) {
    console.error('❌ Failed to create owner:', error.message);
    if (isStandaloneExecution) {
      await mongoose.connection.close().catch(() => {});
    }
    throw error;
  } finally {
    // Only close connection if running standalone (not from index.js)
    if (isStandaloneExecution) {
      await mongoose.connection.close();
      console.log('🔌 Database connection closed');
    }
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`) {
  createOwner()
    .then(() => {
      console.log('✅ Done!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Error:', error);
      process.exit(1);
    });
}

export default createOwner;
