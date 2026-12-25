/**
 * Script to set/reset admin password for a specific workspace
 * Usage: node scripts/setWorkspacePassword.js <workspace_id> <new_password>
 */
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB } from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import { getUserModel } from '../models/tenant/User.model.js';

dotenv.config();

async function setWorkspacePassword() {
  const workspaceId = process.argv[2];
  const newPassword = process.argv[3] || 'Admin@123';

  if (!workspaceId) {
    console.error('❌ Please provide workspace ID');
    console.log('Usage: node scripts/setWorkspacePassword.js <workspace_id> [password]');
    process.exit(1);
  }

  try {
    // Connect to main database
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to main database\n');

    // Find workspace
    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      console.error('❌ Workspace not found');
      process.exit(1);
    }

    console.log(`📋 Workspace: ${workspace.name} (${workspace.subdomain})`);
    console.log(`   Software: ${workspace.software}`);
    console.log(`   DB URI: ${workspace.dbUri}\n`);

    if (!workspace.dbUri) {
      console.error('❌ No database URI configured');
      process.exit(1);
    }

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
      console.error('❌ No super admin found in workspace database');
      process.exit(1);
    }

    console.log(`👤 Super Admin: ${superAdmin.email}`);
    console.log(`   Name: ${superAdmin.full_name || 'N/A'}\n`);

    // Update password in User collection
    superAdmin.password_hash = await bcrypt.hash(newPassword, 10);
    await superAdmin.save();
    console.log('✅ Password updated in workspace database');

    // Store credentials in Workspace
    workspace.admin_email = superAdmin.email;
    workspace.admin_password = newPassword;
    await workspace.save();
    console.log('✅ Credentials stored in workspace record\n');

    console.log('═══════════════════════════════════════');
    console.log('📧 Email:    ', superAdmin.email);
    console.log('🔑 Password: ', newPassword);
    console.log('═══════════════════════════════════════\n');

    console.log('✅ Done! You can now view credentials in the UI.');
    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

setWorkspacePassword();
