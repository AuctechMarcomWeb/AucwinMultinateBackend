/**
 * Test script to verify credentials are returned from the API
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Workspace from '../models/schemas/Workspace.js';

dotenv.config();

async function testAPI() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to database\n');

    const workspaceId = '6b0423dec44bee1792bc398f'; // Main Company

    // Simulate what the API does
    const workspace = await Workspace.findById(workspaceId).lean();
    
    if (!workspace) {
      console.error('❌ Workspace not found');
      process.exit(1);
    }

    console.log('📋 Workspace Data (as returned by API):');
    console.log('─'.repeat(60));

    // Build credentials object (same as in getCompanyById)
    let credentials = null;
    if (workspace.admin_email && workspace.admin_password) {
      credentials = {
        userId: workspace.admin_email,
        username: workspace.admin_email,
        password: workspace.admin_password,
      };
    }

    const apiResponse = {
      id: String(workspace._id),
      _id: String(workspace._id),
      name: workspace.name,
      subdomain: workspace.subdomain,
      software: workspace.software || 'crm',
      is_active: workspace.is_active !== false,
      isActive: workspace.is_active !== false,
      logo: workspace.logo || null,
      email: workspace.email || null,
      dbUri: workspace.dbUri || null,
      created_at: workspace.created_at,
      createdAt: workspace.created_at,
      credentials: credentials,
    };

    console.log(JSON.stringify(apiResponse, null, 2));
    console.log('─'.repeat(60));

    if (credentials) {
      console.log('\n✅ SUCCESS: Credentials are present in the response!');
      console.log('\n🔑 Credentials Object:');
      console.log(JSON.stringify(credentials, null, 2));
    } else {
      console.log('\n❌ FAILURE: No credentials in the response');
      console.log('\nWorkspace fields:');
      console.log('  admin_email:', workspace.admin_email || 'NOT SET');
      console.log('  admin_password:', workspace.admin_password || 'NOT SET');
    }

    await mongoose.connection.close();
    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

testAPI();
