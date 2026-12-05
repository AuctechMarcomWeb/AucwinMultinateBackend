import '../config/env.js';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../config/index.js';
import PlatformUser from '../models/schemas/PlatformUser.js';

const NEW_PASSWORD = 'Admin@123'; // Change this to your desired password
const EMAIL = 'owner123@gmail.com';

async function updatePassword() {
  try {
    console.log('🔌 Connecting to main database...');
    await mongoose.connect(config.mongoUri);
    console.log('✅ Connected');

    const user = await PlatformUser.findOne({ email: EMAIL });
    if (!user) {
      console.log('❌ Platform user not found');
      process.exit(1);
    }

    console.log('🔐 Updating password...');
    user.password_hash = await bcrypt.hash(NEW_PASSWORD, 10);
    user.token_version = (user.token_version || 0) + 1; // Invalidate existing tokens
    await user.save();

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ Password Updated Successfully!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📋 New Login Credentials:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`   Email:    ${EMAIL}`);
    console.log(`   Password: ${NEW_PASSWORD}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

updatePassword();
