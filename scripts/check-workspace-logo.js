/**
 * Check workspace logo for a specific company
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Workspace from '../models/schemas/Workspace.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/aucwin_platform';

async function checkWorkspaceLogo() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Find workspace by name or subdomain
    const searchTerm = process.argv[2] || 'auctech'; // Default to 'auctech'
    
    console.log(`\n🔍 Searching for workspace: "${searchTerm}"\n`);
    
    const workspace = await Workspace.findOne({
      $or: [
        { name: new RegExp(searchTerm, 'i') },
        { subdomain: searchTerm.toLowerCase() },
        { email: new RegExp(searchTerm, 'i') }
      ]
    });

    if (!workspace) {
      console.log('❌ Workspace not found!');
      console.log('\n📋 Available workspaces:');
      const all = await Workspace.find({}).select('name subdomain logo email is_active');
      all.forEach((ws, i) => {
        console.log(`\n${i + 1}. ${ws.name}`);
        console.log(`   Subdomain: ${ws.subdomain}`);
        console.log(`   Email: ${ws.email || 'N/A'}`);
        console.log(`   Logo: ${ws.logo || 'None'}`);
        console.log(`   Active: ${ws.is_active}`);
      });
      return;
    }

    console.log('✅ Workspace found!\n');
    console.log('📋 Workspace Details:');
    console.log('   ID:', workspace._id);
    console.log('   Name:', workspace.name);
    console.log('   Subdomain:', workspace.subdomain);
    console.log('   Email:', workspace.email || 'N/A');
    console.log('   Software:', workspace.software || 'N/A');
    console.log('   Logo:', workspace.logo || '❌ No logo set');
    console.log('   Active:', workspace.is_active);
    console.log('   Created:', workspace.createdAt);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

checkWorkspaceLogo();
