/**
 * Script to update existing workspaces with admin credentials
 * Run this once to populate admin_email and admin_password for existing workspaces
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB } from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import { getUserModel } from '../models/tenant/User.model.js';

dotenv.config();

async function updateWorkspaceCredentials() {
  try {
    // Connect to main database
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to main database');

    // Find all workspaces
    const workspaces = await Workspace.find({});
    console.log(`\n📋 Found ${workspaces.length} workspace(s)\n`);

    for (const workspace of workspaces) {
      console.log(`Processing: ${workspace.name} (${workspace.subdomain})`);

      if (!workspace.dbUri) {
        console.log('  ⚠️  No dbUri found, skipping...\n');
        continue;
      }

      try {
        // Connect to workspace database
        const db = await getTenantDB(workspace.dbUri);
        registerWorkspaceModels(db, workspace.software || 'crm');
        const User = getUserModel(db);

        // Find super admin
        const superAdmin = await User.findOne({ 
          role: 'super_admin', 
          is_active: true 
        }).sort({ created_at: 1 });

        if (!superAdmin) {
          console.log('  ⚠️  No super admin found in workspace DB\n');
          continue;
        }

        // Check if credentials already set
        if (workspace.admin_email && workspace.admin_password) {
          console.log('  ℹ️  Credentials already set');
          console.log(`     Email: ${workspace.admin_email}`);
          console.log(`     Password: ${workspace.admin_password}\n`);
          continue;
        }

        // For existing workspaces without stored passwords,
        // we can only store the email. Password needs to be reset.
        workspace.admin_email = superAdmin.email;
        
        // Note: We cannot retrieve the original password from bcrypt hash
        // Set a default password or prompt admin to reset
        const defaultPassword = 'Admin@123'; // Default password
        workspace.admin_password = defaultPassword;
        
        await workspace.save();

        console.log('  ✅ Updated credentials:');
        console.log(`     Email: ${superAdmin.email}`);
        console.log(`     Password: ${defaultPassword} (default - please change)`);
        console.log('');

      } catch (err) {
        console.error(`  ❌ Error processing workspace: ${err.message}\n`);
      }
    }

    console.log('\n✅ Script completed');
    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

updateWorkspaceCredentials();
