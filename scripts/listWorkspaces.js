/**
 * Script to list all workspaces
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Workspace from '../models/schemas/Workspace.js';

dotenv.config();

async function listWorkspaces() {
  try {
    // Connect to main database
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to main database\n');

    // Find all workspaces
    const workspaces = await Workspace.find({}).lean();
    console.log(`📋 Found ${workspaces.length} workspace(s)\n`);

    if (workspaces.length === 0) {
      console.log('No workspaces found.');
      process.exit(0);
    }

    console.log('═══════════════════════════════════════════════════════════════');
    for (const workspace of workspaces) {
      console.log(`ID:         ${workspace._id}`);
      console.log(`Name:       ${workspace.name}`);
      console.log(`Subdomain:  ${workspace.subdomain}`);
      console.log(`Software:   ${workspace.software || 'crm'}`);
      console.log(`Active:     ${workspace.is_active !== false}`);
      console.log(`Email:      ${workspace.admin_email || 'NOT SET'}`);
      console.log(`Password:   ${workspace.admin_password || 'NOT SET'}`);
      console.log(`DB URI:     ${workspace.dbUri || 'N/A'}`);
      console.log(`Created:    ${workspace.created_at || 'N/A'}`);
      console.log('───────────────────────────────────────────────────────────────');
    }

    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

listWorkspaces();
