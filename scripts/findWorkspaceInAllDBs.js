/**
 * Find workspace 6b0d4a38f1bdacb429deb542 by trying different possible databases
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const TARGET_ID = '6b0d4a38f1bdacb429deb542';

// Extract base URI
const baseURI = process.env.MONGODB_URI.substring(0, process.env.MONGODB_URI.lastIndexOf('/'));

// Possible database names to try
const possibleDatabases = [
  'olivia-crm-testing',
  'aucwincompany_crm',
  'aucwin-crm',
  'aucwin_crm',
  'production',
  'crm',
  'main',
];

console.log('════════════════════════════════════════════════════════');
console.log('  SEARCHING FOR WORKSPACE IN DIFFERENT DATABASES');
console.log('════════════════════════════════════════════════════════\n');
console.log('Target Workspace ID:', TARGET_ID);
console.log('Base URI:', baseURI.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@'));
console.log('');

async function searchDatabase(dbName) {
  try {
    const uri = `${baseURI}/${dbName}`;
    const conn = await mongoose.createConnection(uri).asPromise();
    
    const Workspace = conn.collection('workspaces');
    const workspace = await Workspace.findOne({ _id: new mongoose.Types.ObjectId(TARGET_ID) });
    
    await conn.close();
    
    if (workspace) {
      console.log(`✅ FOUND in database: ${dbName}`);
      console.log('   Name:', workspace.name);
      console.log('   Subdomain:', workspace.subdomain);
      console.log('   Has admin_email:', !!workspace.admin_email);
      console.log('   Has admin_password:', !!workspace.admin_password);
      console.log('   DB URI:', workspace.dbUri);
      console.log('');
      return { found: true, dbName, workspace };
    } else {
      console.log(`❌ Not found in: ${dbName}`);
      return { found: false };
    }
  } catch (error) {
    console.log(`⚠️  Error checking ${dbName}:`, error.message);
    return { found: false };
  }
}

(async () => {
  for (const dbName of possibleDatabases) {
    const result = await searchDatabase(dbName);
    if (result.found) {
      console.log('════════════════════════════════════════════════════════');
      console.log('SUCCESS! Workspace found in:', result.dbName);
      console.log('════════════════════════════════════════════════════════\n');
      process.exit(0);
    }
  }
  
  console.log('');
  console.log('════════════════════════════════════════════════════════');
  console.log('❌ Workspace NOT FOUND in any of the tried databases');
  console.log('════════════════════════════════════════════════════════');
  console.log('');
  console.log('This workspace might be in:');
  console.log('  - A different MongoDB cluster');
  console.log('  - A database with a different name');
  console.log('  - A different environment (staging/production)');
  console.log('');
  
  process.exit(1);
})();
