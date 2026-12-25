/**
 * Check which MongoDB database is being used
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

console.log('═══════════════════════════════════════════════════════');
console.log('  DATABASE CONNECTION CHECK');
console.log('═══════════════════════════════════════════════════════\n');

console.log('📋 Environment Variables:');
console.log('   MONGODB_URI:', process.env.MONGODB_URI);
console.log('   NODE_ENV:', process.env.NODE_ENV);
console.log('   PORT:', process.env.PORT);
console.log('');

try {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');
  
  const dbName = mongoose.connection.db.databaseName;
  console.log('📊 Database Name:', dbName);
  console.log('🔗 Connection String:', process.env.MONGODB_URI.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@'));
  console.log('');
  
  // List all workspaces
  const Workspace = mongoose.connection.collection('workspaces');
  const workspaces = await Workspace.find({}).toArray();
  
  console.log(`📦 Found ${workspaces.length} workspace(s):\n`);
  
  workspaces.forEach((w, i) => {
    console.log(`${i + 1}. ID: ${w._id}`);
    console.log(`   Name: ${w.name}`);
    console.log(`   Subdomain: ${w.subdomain || 'NOT SET'}`);
    console.log(`   Has Credentials: ${!!(w.admin_email && w.admin_password)}`);
    console.log('');
  });
  
  console.log('═══════════════════════════════════════════════════════\n');
  
  await mongoose.connection.close();
  process.exit(0);
  
} catch (error) {
  console.error('❌ Connection Error:', error.message);
  process.exit(1);
}
