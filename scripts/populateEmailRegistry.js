/**
 * Populate Email Registry - Migration Script
 * 
 * This script populates the EmailRegistry collection from existing users
 * across all workspaces. Run this ONCE during deployment.
 * 
 * Usage: node scripts/populateEmailRegistry.js
 */

import '../config/env.js';
import mongoose from 'mongoose';
import Workspace from '../models/schemas/Workspace.js';
import EmailRegistry from '../models/schemas/EmailRegistry.js';
import { getTenantDB } from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import { getUserModel } from '../models/tenant/User.model.js';
import connectMainDB from '../config/db.js';

async function populateRegistry() {
  console.log('🔄 Starting Email Registry Population...\n');
  console.log('⚠️  This will check all users across all workspaces\n');
  
  const workspaces = await Workspace.find({ is_active: true }).sort({ subdomain: 1 });
  
  if (workspaces.length === 0) {
    console.log('❌ No active workspaces found');
    return;
  }
  
  console.log(`📦 Found ${workspaces.length} active workspaces\n`);
  
  let totalUsers = 0;
  let registered = 0;
  let skipped = 0;
  let errors = 0;
  const duplicates = [];
  
  for (const workspace of workspaces) {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`📦 Workspace: ${workspace.name} (${workspace.subdomain})`);
    console.log(`   Software: ${workspace.software || 'crm'}`);
    console.log(`${'='.repeat(60)}`);
    
    try {
      if (!workspace.dbUri) {
        console.log('   ⚠️  No dbUri configured, skipping...');
        continue;
      }
      
      const db = await getTenantDB(workspace.dbUri);
      if (!db) {
        console.log('   ❌ Failed to connect to database');
        continue;
      }
      
      registerWorkspaceModels(db, workspace.software || 'crm');
      const User = getUserModel(db);
      
      const users = await User.find({}).select('email full_name role is_active');
      totalUsers += users.length;
      
      console.log(`   Found ${users.length} users\n`);
      
      for (const user of users) {
        try {
          const email = user.email.toLowerCase().trim();
          
          // Check if already registered
          const existing = await EmailRegistry.findOne({ email });
          
          if (existing) {
            // Duplicate found
            if (existing.is_active) {
              const existingWorkspace = await Workspace.findById(existing.workspace_id).select('name subdomain');
              console.log(`   ⚠️  DUPLICATE: ${email}`);
              console.log(`       First seen in: ${existingWorkspace.name} (${existingWorkspace.subdomain})`);
              console.log(`       Also found in: ${workspace.name} (${workspace.subdomain})`);
              
              duplicates.push({
                email,
                first_workspace: existingWorkspace.subdomain,
                first_company: existingWorkspace.name,
                duplicate_workspace: workspace.subdomain,
                duplicate_company: workspace.name,
                user_active_in_first: existing.is_active,
                user_active_in_duplicate: user.is_active
              });
              skipped++;
            } else {
              // Previously deactivated, reactivate
              existing.is_active = true;
              existing.workspace_id = workspace._id;
              existing.subdomain = workspace.subdomain;
              existing.software = workspace.software || 'crm';
              existing.user_id = String(user._id);
              existing.full_name = user.full_name;
              existing.role = user.role;
              await existing.save();
              registered++;
              console.log(`   ✅ Reactivated: ${email} (${user.role})`);
            }
          } else {
            // New registration
            await EmailRegistry.create({
              email,
              workspace_id: workspace._id,
              subdomain: workspace.subdomain,
              software: workspace.software || 'crm',
              user_id: String(user._id),
              full_name: user.full_name,
              role: user.role,
              is_active: user.is_active
            });
            registered++;
            console.log(`   ✅ Registered: ${email} (${user.role}) ${!user.is_active ? '[INACTIVE]' : ''}`);
          }
        } catch (err) {
          errors++;
          console.error(`   ❌ Error processing ${user.email}: ${err.message}`);
        }
      }
    } catch (err) {
      console.error(`   ❌ Error processing workspace: ${err.message}`);
    }
  }
  
  // Summary
  console.log(`\n\n${'='.repeat(60)}`);
  console.log('📊 MIGRATION SUMMARY');
  console.log(`${'='.repeat(60)}`);
  console.log(`Total users found:         ${totalUsers}`);
  console.log(`Successfully registered:   ${registered}`);
  console.log(`Skipped (duplicates):      ${skipped}`);
  console.log(`Errors:                    ${errors}`);
  console.log(`Duplicates found:          ${duplicates.length}`);
  
  if (duplicates.length > 0) {
    console.log(`\n\n${'='.repeat(60)}`);
    console.log('⚠️  DUPLICATE EMAILS DETECTED');
    console.log(`${'='.repeat(60)}`);
    console.log('\nThe following emails exist in multiple workspaces:');
    console.log('Action required: Decide which workspace should own each email\n');
    
    console.table(duplicates);
    
    console.log('\n📝 Next Steps:');
    console.log('1. Review the duplicates above');
    console.log('2. Decide which workspace should keep each email');
    console.log('3. Manually deactivate or change emails in unwanted workspaces');
    console.log('4. Use EmailRegistry.transferEmail() if needed to move ownership\n');
    
    // Save to file
    const fs = await import('fs');
    const csvContent = 'Email,First Workspace,First Company,Duplicate Workspace,Duplicate Company,Active in First,Active in Duplicate\n' +
      duplicates.map(d => 
        `${d.email},${d.first_workspace},${d.first_company},${d.duplicate_workspace},${d.duplicate_company},${d.user_active_in_first},${d.user_active_in_duplicate}`
      ).join('\n');
    
    fs.writeFileSync('duplicate-emails-report.csv', csvContent);
    console.log('💾 Detailed report saved to: duplicate-emails-report.csv');
  }
  
  console.log(`\n✅ Migration complete!\n`);
}

// Run migration
(async () => {
  try {
    console.log('🔌 Connecting to main database...\n');
    await connectMainDB();
    
    await populateRegistry();
    
    console.log('🔌 Closing database connection...');
    await mongoose.disconnect();
    
    process.exit(0);
  } catch (err) {
    console.error('\n❌ Fatal Error:', err);
    console.error(err.stack);
    process.exit(1);
  }
})();
