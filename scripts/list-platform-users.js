/**
 * List all platform users
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import PlatformUser from '../models/schemas/PlatformUser.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/aucwin_platform';

async function listPlatformUsers() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const users = await PlatformUser.find({}).select('email full_name role avatar_url is_active');
    
    console.log(`\n📋 Found ${users.length} platform user(s):\n`);
    
    users.forEach((user, index) => {
      console.log(`${index + 1}. Email: ${user.email}`);
      console.log(`   Name: ${user.full_name || '(empty)'}`);
      console.log(`   Role: ${user.role}`);
      console.log(`   Avatar: ${user.avatar_url || 'None'}`);
      console.log(`   Active: ${user.is_active}`);
      console.log('');
    });

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB');
  }
}

listPlatformUsers();
