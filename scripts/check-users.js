/**
 * Check users in a specific workspace
 */
import '../config/env.js';
import mongoose from 'mongoose';
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB } from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import { getUserModel } from '../models/tenant/User.model.js';

const MONGODB_URI = process.env.MONGODB_URI;
const subdomain = process.argv[2] || 'test';

async function checkUsers() {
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

    console.log(`Found workspace: ${workspace.name}`);
    console.log(`Database: ${workspace.dbUri}\n`);

    // Connect to tenant DB
    const db = await getTenantDB(workspace.dbUri);
    registerWorkspaceModels(db, workspace.software || 'crm');
    
    const User = getUserModel(db);
    const users = await User.find({}).select('email full_name role is_active').lean();
    
    if (users.length === 0) {
      console.log('❌ No users found in this workspace.');
    } else {
      console.log(`Found ${users.length} user(s):\n`);
      users.forEach((user, i) => {
        console.log(`${i + 1}. ${user.full_name || 'No Name'}`);
        console.log(`   Email: ${user.email}`);
        console.log(`   Role: ${user.role}`);
        console.log(`   Status: ${user.is_active ? '✅ Active' : '❌ Inactive'}`);
        console.log(`   ID: ${user._id}`);
        console.log('');
      });
    }
    
    // Check specific email
    const email = 'inairaah@gmail.com';
    console.log(`\n🔍 Checking for email: ${email}`);
    const specificUser = await User.findOne({ email }).lean();
    
    if (specificUser) {
      console.log('✅ User found!');
      console.log(`   Name: ${specificUser.full_name}`);
      console.log(`   Role: ${specificUser.role}`);
      console.log(`   Active: ${specificUser.is_active}`);
      console.log(`   Has password hash: ${specificUser.password_hash ? 'Yes' : 'No'}`);
    } else {
      console.log('❌ User with this email not found in this workspace');
    }
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

checkUsers();
