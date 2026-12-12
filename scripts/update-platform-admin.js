/**
 * Update platform admin profile
 * Updates the name and optionally avatar for platform admin
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import PlatformUser from '../models/schemas/PlatformUser.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/aucwin_platform';

async function updatePlatformAdmin() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const email = 'owner123@gmail.com';
    
    // Find platform admin
    const admin = await PlatformUser.findOne({ email });
    
    if (!admin) {
      console.log('❌ Platform admin not found:', email);
      return;
    }

    console.log('\n📋 Current platform admin:');
    console.log('   Email:', admin.email);
    console.log('   Name:', admin.full_name);
    console.log('   Avatar:', admin.avatar_url || 'None');
    
    // Update with better name
    const updates = {
      full_name: 'Platform Administrator',
      // Uncomment and add avatar URL if you have one:
      // avatar_url: 'https://example.com/admin-avatar.jpg'
    };
    
    await PlatformUser.updateOne({ email }, { $set: updates });
    
    console.log('\n✅ Updated platform admin:');
    console.log('   New name:', updates.full_name);
    if (updates.avatar_url) {
      console.log('   New avatar:', updates.avatar_url);
    }

    const updated = await PlatformUser.findOne({ email });
    console.log('\n📋 Verified update:');
    console.log('   Email:', updated.email);
    console.log('   Name:', updated.full_name);
    console.log('   Avatar:', updated.avatar_url || 'None');

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

updatePlatformAdmin();
