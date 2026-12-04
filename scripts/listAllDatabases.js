/**
 * List all databases in the MongoDB cluster
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

console.log('════════════════════════════════════════════════════════');
console.log('  LIST ALL DATABASES IN CLUSTER');
console.log('════════════════════════════════════════════════════════\n');

try {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');
  
  // Get admin access
  const admin = mongoose.connection.db.admin();
  const { databases } = await admin.listDatabases();
  
  console.log(`📊 Found ${databases.length} database(s) in cluster:\n`);
  
  for (const db of databases) {
    console.log(`📦 ${db.name}`);
    console.log(`   Size: ${(db.sizeOnDisk / 1024 / 1024).toFixed(2)} MB`);
    
    // Check if this database has our target workspace
    const dbConnection = mongoose.connection.client.db(db.name);
    const collections = await dbConnection.listCollections().toArray();
    
    const hasWorkspaces = collections.some(c => c.name === 'workspaces');
    
    if (hasWorkspaces) {
      const Workspace = dbConnection.collection('workspaces');
      const count = await Workspace.countDocuments();
      console.log(`   ✅ Has 'workspaces' collection (${count} documents)`);
      
      // Check for target workspace
      const target = await Workspace.findOne({ 
        _id: new mongoose.Types.ObjectId('6b0d4a38f1bdacb429deb542') 
      });
      
      if (target) {
        console.log(`   🎯 CONTAINS TARGET WORKSPACE!`);
        console.log(`      Name: ${target.name}`);
        console.log(`      Subdomain: ${target.subdomain}`);
        console.log(`      Has Credentials: ${!!(target.admin_email && target.admin_password)}`);
      }
    }
    console.log('');
  }
  
  console.log('════════════════════════════════════════════════════════\n');
  
  await mongoose.connection.close();
  process.exit(0);
  
} catch (error) {
  console.error('❌ Error:', error.message);
  process.exit(1);
}
