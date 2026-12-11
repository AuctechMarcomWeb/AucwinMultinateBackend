import '../config/env.js';
import mongoose from 'mongoose';
import config from '../config/index.js';
import Workspace from '../models/schemas/Workspace.js';

const SUBDOMAIN_TO_DELETE = 'oliviacrm';  // Change this

async function deleteWorkspace() {
  try {
    console.log('🗑️  Deleting Workspace...');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    await mongoose.connect(config.mongoUri);
    console.log('✅ Connected to main DB');
    
    const workspace = await Workspace.findOne({ subdomain: SUBDOMAIN_TO_DELETE });
    
    if (!workspace) {
      console.log(`❌ Workspace '${SUBDOMAIN_TO_DELETE}' not found`);
      process.exit(1);
    }
    
    console.log('');
    console.log('📋 Workspace to delete:');
    console.log(`   Name: ${workspace.name}`);
    console.log(`   Subdomain: ${workspace.subdomain}`);
    console.log(`   Workspace ID: ${workspace._id}`);
    console.log(`   Database: ${workspace.dbUri}`);
    console.log('');
    console.log('⚠️  This will only delete the workspace entry.');
    console.log('   The actual database will NOT be deleted.');
    console.log('');
    
    await workspace.deleteOne();
    console.log('✅ Workspace entry deleted from main DB');
    console.log('');
    console.log('🔄 You can now create a new workspace with this subdomain');
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

deleteWorkspace();
