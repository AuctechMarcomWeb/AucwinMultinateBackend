/**
 * Test login API directly
 */
import '../config/env.js';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import connectMainDB from '../config/db.js';
import { workspaceMiddleware } from '../middleware/workspace.middleware.js';
import authRoutes from '../routes/auth.routes.js';

const app = express();
app.use(cors());
app.use(express.json());
app.use(cookieParser());

// Test endpoint
app.post('/test-login', workspaceMiddleware, async (req, res) => {
  console.log('\n=== Login Test ===');
  console.log('Headers:', {
    'x-workspace-id': req.headers['x-workspace-id'],
    'x-software': req.headers['x-software'],
  });
  console.log('Body:', req.body);
  console.log('Workspace found:', req.workspace ? req.workspace.name : 'NO');
  console.log('DB connected:', req.db ? 'YES' : 'NO');
  console.log('isMain:', req.isMain);
  
  if (!req.db) {
    return res.status(400).json({ error: 'No workspace DB connected' });
  }
  
  // Import user model and test
  const { getUserModel } = await import('../models/tenant/User.model.js');
  const User = getUserModel(req.db);
  
  const email = String(req.body.email || '').trim().toLowerCase();
  console.log('Searching for email:', email);
  
  const user = await User.findOne({ email });
  console.log('User found:', user ? user.full_name : 'NO');
  
  if (user) {
    const bcrypt = await import('bcryptjs');
    const password = String(req.body.password || '');
    const isMatch = await bcrypt.default.compare(password, user.password_hash);
    console.log('Password match:', isMatch);
    console.log('User is_active:', user.is_active);
    
    if (user.workspace_id) {
      const Workspace = (await import('../models/schemas/Workspace.js')).default;
      const ws = await Workspace.findById(user.workspace_id).select('is_active').lean();
      console.log('Workspace active:', ws ? ws.is_active : 'N/A');
    }
  }
  
  res.json({ success: true, details: 'Check console' });
});

// Use actual auth routes
app.use('/api', workspaceMiddleware);
app.use('/api/auth', authRoutes);

const PORT = 5001;

async function start() {
  await connectMainDB();
  app.listen(PORT, () => {
    console.log(`\n🧪 Test server running on http://localhost:${PORT}`);
    console.log('\nTest with:');
    console.log(`curl -X POST http://localhost:${PORT}/test-login \\`);
    console.log(`  -H "Content-Type: application/json" \\`);
    console.log(`  -H "x-workspace-id: test" \\`);
    console.log(`  -d '{"email":"inairaah@gmail.com","password":"Hello@123"}'`);
    console.log('\nOr actual login:');
    console.log(`curl -X POST http://localhost:${PORT}/api/auth/login \\`);
    console.log(`  -H "Content-Type: application/json" \\`);
    console.log(`  -H "x-workspace-id: test" \\`);
    console.log(`  -d '{"email":"inairaah@gmail.com","password":"Hello@123"}'`);
  });
}

start().catch(console.error);
