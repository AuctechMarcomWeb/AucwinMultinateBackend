/**
 * Check user's workspace association
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB } from '../utils/dbManager.js';
import { getUserModel } from '../models/tenant/User.model.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/aucwin_platform';

async function checkUserWorkspace() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const email = process.argv[2] || 'auctech@gmail.com';
    
    console.log(`\n🔍 Searching for user: "${email}"\n`);

    // Find all workspaces and check each one
    const workspaces = await Workspace.find({ is_active: true });
    
    console.log(`📋 Found ${workspaces.length} active workspace(s)\n`);

    let foundUser = null;
    let foundWorkspace = null;

    for (const ws of workspaces) {
      const tenantDb = await getTenantDB(ws.dbUri);
      if (!tenantDb) continue;
      
      const User = getUserModel(tenantDb);
      
      const user = await User.findOne({ email: email.toLowerCase() }).lean();
      
      if (user) {
        foundUser = user;
        foundWorkspace = ws;
        break;
      }
    }

    if (!foundUser) {
      console.log('❌ User not found in any workspace!');
      console.log('\n💡 Tip: Make sure user is created in the workspace');
      return;
    }

    console.log('✅ User found!\n');
    console.log('👤 User Details:');
    console.log('   Email:', foundUser.email);
    console.log('   Name:', foundUser.full_name);
    console.log('   Role:', foundUser.role);
    console.log('   Active:', foundUser.is_active);
    console.log('   Avatar:', foundUser.avatar_url || 'None');
    console.log('   Department ID:', foundUser.department_id || 'None');
    
    console.log('\n🏢 Workspace Details:');
    console.log('   ID:', foundWorkspace._id);
    console.log('   Name:', foundWorkspace.name);
    console.log('   Subdomain:', foundWorkspace.subdomain);
    console.log('   Logo:', foundWorkspace.logo || 'None');
    console.log('   Software:', foundWorkspace.software);
    
    console.log('\n🔗 User workspace_id field:', foundUser.workspace_id);
    
    if (String(foundUser.workspace_id) === String(foundWorkspace._id)) {
      console.log('✅ workspace_id matches workspace!');
    } else {
      console.log('⚠️  workspace_id does NOT match! This might cause issues.');
      console.log('   Expected:', foundWorkspace._id);
      console.log('   Got:', foundUser.workspace_id);
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

checkUserWorkspace();
