/**
 * Create a super admin user for the workspace
 * Usage: node scripts/createSuperAdmin.js <workspace-id> <email> <password> [full_name]
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

// Import models
import Workspace from '../models/schemas/Workspace.js';
import { getUserModel } from '../models/tenant/User.model.js';

async function createSuperAdmin() {
  const [workspaceId, email, password, fullName] = process.argv.slice(2);

  if (!workspaceId || !email || !password) {
    console.log('Usage: node scripts/createSuperAdmin.js <workspace-id> <email> <password> [full_name]');
    console.log('\nExample: node scripts/createSuperAdmin.js 507f1f77bcf86cd799439011 admin@aucwin.com Admin123! "Super Admin"');
    console.log('\nTo list available workspaces, run: node scripts/listWorkspaces.js');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('❌ Password must be at least 8 characters');
    process.exit(1);
  }

  try {
    // Connect to main database
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      console.error('❌ MONGODB_URI not found in .env file');
      process.exit(1);
    }

    console.log('🔌 Connecting to main database...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to main database');

    // Find workspace
    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      console.error(`❌ Workspace with ID "${workspaceId}" not found`);
      console.log('\n📋 To list available workspaces, run: node scripts/listWorkspaces.js');
      process.exit(1);
    }

    console.log(`\n📦 Workspace found: ${workspace.name} (${workspace.subdomain})`);
    console.log(`   Software: ${workspace.software}`);
    console.log(`   DB URI: ${workspace.dbUri}`);

    // Connect to workspace database
    console.log('\n🔌 Connecting to workspace database...');
    const workspaceConnection = await mongoose.createConnection(workspace.dbUri).asPromise();
    console.log('✅ Connected to workspace database');

    // Get User model for this workspace
    const User = getUserModel(workspaceConnection);

    // Check if user already exists
    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    if (existingUser) {
      console.log(`\n⚠️  User with email "${normalizedEmail}" already exists`);
      console.log('   Updating to super_admin role with new password...');

      existingUser.password_hash = passwordHash;
      existingUser.role = 'super_admin';
      existingUser.is_active = true;
      existingUser.is_owner = true;
      existingUser.token_version = (existingUser.token_version || 0) + 1;
      if (fullName) existingUser.full_name = fullName;

      await existingUser.save();
      console.log('✅ User updated successfully!');
    } else {
      console.log(`\n➕ Creating new super admin user...`);

      const newUser = await User.create({
        workspace_id: workspace._id,
        email: normalizedEmail,
        password_hash: passwordHash,
        full_name: fullName || email.split('@')[0],
        role: 'super_admin',
        is_active: true,
        is_owner: true,
      });

      console.log('✅ Super admin user created successfully!');
    }

    console.log('\n📋 Login Credentials:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`   Workspace ID: ${workspaceId}`);
    console.log(`   Email:        ${normalizedEmail}`);
    console.log(`   Password:     ${password}`);
    console.log(`   Role:         super_admin`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    // Update workspace admin credentials
    workspace.admin_email = normalizedEmail;
    workspace.admin_password = password;
    await workspace.save();
    console.log('\n✅ Workspace admin credentials updated');

    // Close connections
    await workspaceConnection.close();
    await mongoose.disconnect();
    
    console.log('\n✨ Done!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

createSuperAdmin();
