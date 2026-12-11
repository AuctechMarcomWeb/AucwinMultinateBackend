/**
 * Check or reset a user's password in a specific workspace
 * Usage: node scripts/checkUserPassword.js
 */

import '../config/env.js';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB } from '../utils/dbManager.js';
import { getUserModel } from '../models/tenant/User.model.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import connectMainDB from '../config/db.js';

const EMAIL = 'humera@stansteadimmigration.com';
const WORKSPACE_SUBDOMAIN = 'stanstead';
const NEW_PASSWORD = '786Humera@khan'; // Password from API credentials

async function main() {
  try {
    console.log('🔌 Connecting to main database...');
    await connectMainDB();
    
    console.log(`🔍 Finding workspace: ${WORKSPACE_SUBDOMAIN}`);
    const workspace = await Workspace.findOne({ subdomain: WORKSPACE_SUBDOMAIN });
    
    if (!workspace) {
      console.error('❌ Workspace not found');
      process.exit(1);
    }
    
    console.log('✅ Workspace found:', workspace.name);
    console.log('🔌 Connecting to workspace database...');
    
    const db = await getTenantDB(workspace.dbUri);
    registerWorkspaceModels(db, workspace.software || 'crm');
    const User = getUserModel(db);
    
    console.log(`🔍 Finding user: ${EMAIL}`);
    const user = await User.findOne({ email: EMAIL });
    
    if (!user) {
      console.error('❌ User not found in workspace');
      process.exit(1);
    }
    
    console.log('✅ User found:', user.full_name);
    console.log('   Email:', user.email);
    console.log('   Role:', user.role);
    console.log('   Active:', user.is_active);
    
    // Update password
    console.log(`\n🔑 Setting new password: ${NEW_PASSWORD}`);
    const passwordHash = await bcrypt.hash(NEW_PASSWORD, 10);
    user.password_hash = passwordHash;
    user.token_version = (user.token_version || 0) + 1; // Invalidate old tokens
    await user.save();
    
    console.log('✅ Password updated successfully!');
    console.log('\n📋 Login credentials:');
    console.log('   Email:', user.email);
    console.log('   Password:', NEW_PASSWORD);
    console.log('   Workspace:', WORKSPACE_SUBDOMAIN);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

main();
