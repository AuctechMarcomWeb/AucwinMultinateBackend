/**
 * Check workspace logo URL
 * Usage: node scripts/checkWorkspaceLogo.js
 */

import '../config/env.js';
import mongoose from 'mongoose';
import Workspace from '../models/schemas/Workspace.js';
import connectMainDB from '../config/db.js';

const WORKSPACE_SUBDOMAIN = 'stanstead';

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
    
    console.log('\n✅ Workspace found!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Name:', workspace.name);
    console.log('Subdomain:', workspace.subdomain);
    console.log('Software:', workspace.software);
    console.log('Active:', workspace.is_active);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n📷 Logo Information:');
    console.log('Logo URL:', workspace.logo || '❌ NOT SET');
    console.log('Logo type:', typeof workspace.logo);
    console.log('Logo length:', workspace.logo?.length || 0);
    
    if (!workspace.logo) {
      console.log('\n⚠️  Logo is not set for this workspace!');
      console.log('💡 You can set it via Admin Panel or update directly:');
      console.log('\nExample URLs:');
      console.log('  - Cloudinary: https://res.cloudinary.com/...');
      console.log('  - Direct: https://example.com/logo.png');
      
      // Set a test logo
      console.log('\n🔧 Setting a default logo...');
      workspace.logo = 'https://ui-avatars.com/api/?name=Olivia+CRM&size=256&background=0F2F58&color=fff&bold=true';
      await workspace.save();
      console.log('✅ Default logo set!');
      console.log('New logo URL:', workspace.logo);
    } else {
      console.log('\n✅ Logo URL exists!');
      console.log('Testing if URL is accessible...');
      
      // Test if logo URL is accessible
      try {
        const response = await fetch(workspace.logo);
        if (response.ok) {
          console.log('✅ Logo URL is accessible (HTTP', response.status, ')');
        } else {
          console.log('❌ Logo URL returned error:', response.status, response.statusText);
        }
      } catch (err) {
        console.log('❌ Failed to fetch logo:', err.message);
      }
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

main();
