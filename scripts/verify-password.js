/**
 * Verify password for a user
 */
import '../config/env.js';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB } from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import { getUserModel } from '../models/tenant/User.model.js';

const MONGODB_URI = process.env.MONGODB_URI;
const subdomain = process.argv[2] || 'test';
const email = process.argv[3] || 'inairaah@gmail.com';
const password = process.argv[4] || 'Hello@123';

async function verifyPassword() {
  try {
    console.log('Connecting to main database...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected\n');

    // Find workspace
    const workspace = await Workspace.findOne({ subdomain });
    
    if (!workspace) {
      console.log(`❌ Workspace '${subdomain}' not found`);
      process.exit(1);
    }

    console.log(`Workspace: ${workspace.name}`);
    console.log(`Subdomain: ${workspace.subdomain}`);
    console.log(`Stored admin_password in Workspace: ${workspace.admin_password || '(not set)'}\n`);

    // Connect to tenant DB
    const db = await getTenantDB(workspace.dbUri);
    registerWorkspaceModels(db, workspace.software || 'crm');
    
    const User = getUserModel(db);
    const user = await User.findOne({ email }).lean();
    
    if (!user) {
      console.log(`❌ User '${email}' not found in this workspace`);
      process.exit(1);
    }

    console.log(`User: ${user.full_name}`);
    console.log(`Email: ${user.email}`);
    console.log(`Role: ${user.role}`);
    console.log(`Active: ${user.is_active}\n`);

    // Test password
    console.log(`Testing password: "${password}"`);
    const isMatch = await bcrypt.compare(password, user.password_hash);
    
    if (isMatch) {
      console.log('✅ Password matches! Login should work.');
    } else {
      console.log('❌ Password does NOT match.');
      console.log('\n🔧 Possible issues:');
      console.log('1. Wrong password stored in Workspace table');
      console.log('2. Password hash in User table is different');
      console.log('3. Password was changed after workspace creation');
      
      // Try common passwords
      console.log('\n🔍 Testing common passwords...');
      const commonPasswords = ['Admin@123', 'Password123!', 'admin123', 'test123'];
      for (const pw of commonPasswords) {
        const match = await bcrypt.compare(pw, user.password_hash);
        if (match) {
          console.log(`✅ Found matching password: "${pw}"`);
          break;
        }
      }
    }
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

verifyPassword();
