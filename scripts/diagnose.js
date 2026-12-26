/**
 * diagnose.js
 * Quick diagnostic script to check if server is properly configured
 * 
 * Usage: node scripts/diagnose.js
 */

import '../config/env.js';
import mongoose from 'mongoose';
import PlatformUser from '../models/schemas/PlatformUser.js';
import Workspace from '../models/schemas/Workspace.js';
import connectMainDB from '../config/db.js';

const REQUIRED_ENV_VARS = [
  'MONGODB_URI',
  'BASE_DB_URI',
  'JWT_SECRET',
  'OWNER_EMAIL',
  'OWNER_PASSWORD',
  'PUBLIC_API_URL',
  'WEB_APP_URL',
  'BASE_DOMAIN',
];

function printHeader(text) {
  console.log('\n' + '='.repeat(60));
  console.log(`  ${text}`);
  console.log('='.repeat(60) + '\n');
}

function printSuccess(text) {
  console.log(`✅ ${text}`);
}

function printError(text) {
  console.log(`❌ ${text}`);
}

function printWarning(text) {
  console.log(`⚠️  ${text}`);
}

function printInfo(text) {
  console.log(`ℹ️  ${text}`);
}

async function diagnose() {
  let hasErrors = false;

  try {
    printHeader('AucWin CRM - System Diagnostics');

    // 1. Check Environment Variables
    printHeader('1. Environment Variables');
    
    console.log(`Node Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`Port: ${process.env.PORT || '3000'}\n`);

    for (const envVar of REQUIRED_ENV_VARS) {
      if (process.env[envVar]) {
        const value = envVar.includes('PASSWORD') || envVar.includes('SECRET')
          ? '***hidden***'
          : process.env[envVar];
        printSuccess(`${envVar} = ${value}`);
      } else {
        printError(`${envVar} is NOT SET`);
        hasErrors = true;
      }
    }

    // Check optional but recommended
    printInfo('\nOptional Configuration:');
    const optional = ['CLIENT_URL', 'TIMEZONE', 'AI_PROVIDER'];
    for (const envVar of optional) {
      if (process.env[envVar]) {
        printSuccess(`${envVar} = ${process.env[envVar]}`);
      } else {
        printWarning(`${envVar} is not set (optional)`);
      }
    }

    // 2. Database Connection
    printHeader('2. Database Connection');
    
    try {
      printInfo('Attempting to connect to MongoDB...');
      await connectMainDB();
      printSuccess('Connected to MongoDB successfully');
      
      // Check database name
      const dbName = mongoose.connection.db.databaseName;
      printInfo(`Database name: ${dbName}`);
      
      // List collections
      const collections = await mongoose.connection.db.listCollections().toArray();
      printSuccess(`Found ${collections.length} collections`);
      collections.forEach(col => {
        console.log(`   - ${col.name}`);
      });
      
    } catch (err) {
      printError(`Failed to connect to MongoDB: ${err.message}`);
      hasErrors = true;
      return; // Can't continue without DB
    }

    // 3. Platform Owner
    printHeader('3. Platform Owner');
    
    try {
      const owner = await PlatformUser.findOne({ is_owner: true });
      
      if (owner) {
        printSuccess('Platform owner exists');
        console.log(`   Email: ${owner.email}`);
        console.log(`   Name: ${owner.full_name}`);
        console.log(`   Role: ${owner.role}`);
        console.log(`   Active: ${owner.is_active}`);
        console.log(`   ID: ${owner._id}`);
        
        // Verify credentials match env
        if (owner.email !== process.env.OWNER_EMAIL) {
          printWarning(`Owner email (${owner.email}) doesn't match OWNER_EMAIL env var (${process.env.OWNER_EMAIL})`);
        } else {
          printSuccess('Owner email matches OWNER_EMAIL env var');
        }
      } else {
        printError('No platform owner found!');
        printInfo('Run: node scripts/createOwner.js');
        hasErrors = true;
      }
      
      // Check total platform users
      const totalPlatformUsers = await PlatformUser.countDocuments();
      printInfo(`Total platform users: ${totalPlatformUsers}`);
      
    } catch (err) {
      printError(`Failed to check platform owner: ${err.message}`);
      hasErrors = true;
    }

    // 4. Workspaces
    printHeader('4. Workspaces');
    
    try {
      const workspaces = await Workspace.find().lean();
      
      if (workspaces.length === 0) {
        printWarning('No workspaces found (this is normal for fresh installation)');
      } else {
        printSuccess(`Found ${workspaces.length} workspace(s):`);
        
        for (const ws of workspaces) {
          console.log(`\n   📁 ${ws.name}`);
          console.log(`      Subdomain: ${ws.subdomain}`);
          console.log(`      Software: ${ws.software || 'crm'}`);
          console.log(`      Active: ${ws.is_active !== false ? 'Yes' : 'No'}`);
          console.log(`      Database: ${ws.dbUri || 'Not configured'}`);
          console.log(`      Admin Email: ${ws.admin_email || ws.email || 'N/A'}`);
          console.log(`      Created: ${new Date(ws.created_at).toLocaleDateString()}`);
        }
      }
      
      // Check for active workspaces
      const activeWorkspaces = workspaces.filter(w => w.is_active !== false);
      printInfo(`Active workspaces: ${activeWorkspaces.length}`);
      
    } catch (err) {
      printError(`Failed to check workspaces: ${err.message}`);
      hasErrors = true;
    }

    // 5. Configuration Summary
    printHeader('5. Configuration Summary');
    
    console.log('API Configuration:');
    console.log(`   Public API URL: ${process.env.PUBLIC_API_URL || 'NOT SET'}`);
    console.log(`   Web App URL: ${process.env.WEB_APP_URL || 'NOT SET'}`);
    console.log(`   Base Domain: ${process.env.BASE_DOMAIN || 'NOT SET'}`);
    console.log(`   CORS Origins: ${process.env.CLIENT_URL || 'NOT SET'}`);
    console.log('');
    console.log('Database Configuration:');
    console.log(`   Main DB: ${process.env.MONGODB_URI ? 'Configured' : 'NOT SET'}`);
    console.log(`   Base DB URI: ${process.env.BASE_DB_URI ? 'Configured' : 'NOT SET'}`);
    console.log('');
    console.log('Security Configuration:');
    console.log(`   JWT Secret: ${process.env.JWT_SECRET ? 'Set (' + process.env.JWT_SECRET.length + ' chars)' : 'NOT SET'}`);
    console.log(`   JWT Expires: ${process.env.JWT_EXPIRES_IN || '30d'}`);
    
    // 6. Final Status
    printHeader('Final Status');
    
    if (!hasErrors) {
      printSuccess('All checks passed! ✨');
      printInfo('Server should be ready to run.');
      console.log('\nNext steps:');
      console.log('   1. Start the server: npm start');
      console.log('   2. Test health: curl http://localhost:3000/api/health');
      console.log('   3. Login as owner: POST /api/platform-auth/login');
      console.log('   4. Create a company: POST /api/platform/companies');
    } else {
      printError('Some checks failed. Please fix the issues above.');
      printInfo('\nCommon fixes:');
      console.log('   - Set missing environment variables in .env file');
      console.log('   - Run: node scripts/createOwner.js');
      console.log('   - Check MongoDB connection string');
      console.log('   - Verify MongoDB is running and accessible');
    }

    printHeader('Diagnostic Complete');
    
  } catch (error) {
    printError(`Unexpected error during diagnostics: ${error.message}`);
    console.error(error);
    hasErrors = true;
  } finally {
    await mongoose.connection.close();
    process.exit(hasErrors ? 1 : 0);
  }
}

// Run diagnostics
diagnose().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
