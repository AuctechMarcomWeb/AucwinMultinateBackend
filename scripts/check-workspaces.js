/**
 * Check existing workspaces and their credentials
 */
import '../config/env.js';
import mongoose from 'mongoose';
import Workspace from '../models/schemas/Workspace.js';

const MONGODB_URI = process.env.MONGODB_URI;

async function checkWorkspaces() {
  try {
    console.log('Connecting to main database...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected\n');

    const workspaces = await Workspace.find({}).sort({ createdAt: -1 });
    
    if (workspaces.length === 0) {
      console.log('❌ No workspaces found in the database.');
      console.log('\nTo create a workspace, you can:');
      console.log('1. Use the platform admin panel');
      console.log('2. Run: npm run seed');
      console.log('3. Create via API: POST /api/platform/companies');
    } else {
      console.log(`Found ${workspaces.length} workspace(s):\n`);
      workspaces.forEach((ws, i) => {
        console.log(`${i + 1}. ${ws.name}`);
        console.log(`   Subdomain: ${ws.subdomain}`);
        console.log(`   Software: ${ws.software || 'crm'}`);
        console.log(`   Status: ${ws.is_active ? '✅ Active' : '❌ Suspended'}`);
        console.log(`   Database: ${ws.dbUri}`);
        if (ws.admin_email) {
          console.log(`   Login Email: ${ws.admin_email}`);
          console.log(`   Login Password: ${ws.admin_password || '(not set)'}`);
        }
        console.log('');
      });
      
      console.log('\n📌 How to login:');
      console.log('1. Add header: x-workspace-id: <subdomain>');
      console.log('2. POST /api/auth/login with { email, password }');
      console.log('\nExample using the first workspace:');
      if (workspaces[0]) {
        console.log(`   x-workspace-id: ${workspaces[0].subdomain}`);
        if (workspaces[0].admin_email) {
          console.log(`   Email: ${workspaces[0].admin_email}`);
          console.log(`   Password: ${workspaces[0].admin_password || 'Password123!'}`);
        }
      }
    }
    
    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

checkWorkspaces();
