# 🚨 Auto-Login Issue Fix - Production Safe Summary

## ⚠️ **IMPORTANT: Production Code Ko Touch Mat Karo!**

Yeh document sirf troubleshooting ke liye hai. Production code mein koi changes nahi karne.

---

## 🔍 Issues Identified

### 1. Environment Variables Issue
**Problem:**
- GitLab/Docker mein `BASE_DB_URI` set hai jo code mein use nahi ho raha
- Confusion create kar sakta hai

**Solution:**
```bash
# GitLab → Settings → CI/CD → Variables
# Delete kar do: BASE_DB_URI

# Keep only this:
MONGODB_URI=mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017/aucwinsaasMain?authSource=admin
```

---

### 2. Workspace Database URIs Missing (Potential)
**Problem:**
- Har workspace ko apna `dbUri` chahiye
- Agar missing hai to login fail hoga

**Check karo:**
```javascript
// MongoDB main database mein
db.workspaces.find({}, { 
  subdomain: 1, 
  dbUri: 1, 
  is_active: 1 
})

// Output should show:
// {
//   "_id": "...",
//   "subdomain": "acme-crm",
//   "dbUri": "mongodb://root:pass@host:27017/workspace_acme_crm?authSource=admin",
//   "is_active": true
// }
```

**Fix (if needed):**
```javascript
// Agar koi workspace ka dbUri missing hai:
db.workspaces.updateOne(
  { subdomain: "your-workspace-subdomain" },
  { 
    $set: { 
      dbUri: "mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017/workspace_yourworkspace_crm?authSource=admin"
    }
  }
)
```

---

### 3. MongoDB Host Not Accessible Locally
**Problem:**
- `t5h5ohvvewbbvuaxyict9jdp` sirf production container network ke andar accessible hai
- Local development se connect nahi hoga

**Solution:**
```bash
# Local development ke liye .env mein:
MONGODB_URI=mongodb://127.0.0.1:27017/aucwinsaasMain

# Production keeps using:
MONGODB_URI=mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017/aucwinsaasMain?authSource=admin
```

---

## 🧪 Testing Auto-Login

### Test 1: Check if user exists
```bash
curl -X POST https://your-domain.com/api/auth/check-email \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com"}'
```

### Test 2: Try auto-login
```bash
curl -X POST https://your-domain.com/api/auth/login-auto \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com", "password": "yourpassword"}'
```

**Expected Success Response:**
```json
{
  "statusCode": 200,
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "eyJhbGc...",
    "user": { ... },
    "workspace": {
      "subdomain": "acme-crm",
      "name": "Acme Corp",
      "software": "crm"
    }
  }
}
```

---

## 🚫 Common Errors

### "Invalid login credentials"
**Causes:**
- Wrong password
- User doesn't exist
- User is inactive

**Check:**
```javascript
// Connect to workspace DB and check user
db.users.findOne({ email: "test@example.com" })
// Make sure: is_active: true
```

---

### "Workspace not found"
**Causes:**
- Workspace doesn't exist
- Workspace is inactive
- dbUri is missing or wrong

**Check:**
```javascript
// In main DB
db.workspaces.findOne({ subdomain: "your-workspace" })
// Make sure: is_active: true, dbUri is set
```

---

### "Database connection failed"
**Causes:**
- dbUri is wrong
- MongoDB not accessible
- Network/firewall issue

**Check:**
```bash
# Try connecting manually
mongosh "mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017/workspace_name?authSource=admin"
```

---

## ✅ Quick Checklist

Production troubleshooting:

- [ ] Check GitLab CI/CD variables
  - [ ] `MONGODB_URI` is set correctly
  - [ ] `BASE_DB_URI` is **removed**
  - [ ] `JWT_SECRET` is set (not "CHANGE_ME")
  - [ ] `NODE_ENV=production`

- [ ] Check MongoDB Main Database
  - [ ] All workspaces have `dbUri` set
  - [ ] All workspaces have `is_active: true`
  - [ ] dbUri format is correct

- [ ] Check Workspace Databases
  - [ ] User exists in correct workspace
  - [ ] User has `is_active: true`
  - [ ] Password hash is valid

- [ ] Check Application Logs
  - [ ] No connection errors
  - [ ] "Login attempt" logs show correct data
  - [ ] No "Database not configured" errors

- [ ] Test Endpoints
  - [ ] `/api/health` returns OK
  - [ ] `/api/auth/check-email` finds user
  - [ ] `/api/auth/login-auto` returns token

---

## 🔧 Manual Database Fixes

### Add Missing dbUri to Workspace
```javascript
// Connect to main DB
mongosh "mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017/aucwinsaasMain?authSource=admin"

// Update workspace
db.workspaces.updateOne(
  { subdomain: "your-workspace" },
  { $set: { 
    dbUri: "mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017/workspace_yourworkspace_crm?authSource=admin",
    is_active: true
  }}
)
```

### Activate User
```javascript
// Connect to workspace DB
mongosh "mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017/workspace_name?authSource=admin"

// Activate user
db.users.updateOne(
  { email: "user@example.com" },
  { $set: { is_active: true } }
)
```

### Reset User Password
```javascript
// In Node.js (or mongosh with bcrypt)
const bcrypt = require('bcryptjs');
const newPassword = 'TempPassword123!';
const hash = bcrypt.hashSync(newPassword, 10);

// In workspace DB
db.users.updateOne(
  { email: "user@example.com" },
  { 
    $set: { 
      password_hash: hash,
      token_version: (user.token_version || 0) + 1
    }
  }
)
```

---

## 📞 Support

Agar issue resolve nahi ho raha:

1. **Collect logs:**
   - Application server logs
   - MongoDB connection logs
   - API request/response from browser DevTools

2. **Check specific user:**
   - User email
   - Which workspace they belong to
   - User is active?
   - Workspace is active?

3. **Test manually:**
   - Can you connect to MongoDB?
   - Does workspace exist?
   - Does user exist in that workspace DB?

---

## 🎯 Key Points

1. **Production code ko touch mat karo** - Only environment variables aur database configuration check karo

2. **Environment variables check karo:**
   - Remove `BASE_DB_URI`
   - Verify `MONGODB_URI` is correct

3. **Database configuration check karo:**
   - Every workspace has `dbUri`
   - All URIs are accessible from backend container

4. **Test from production environment:**
   - curl commands
   - Check logs
   - Verify responses

5. **Don't guess** - Use logs and actual database queries to find root cause

---

## 📚 Code References

Relevant files (DO NOT MODIFY in production):
- `controllers/auth.controller.js` - loginAuto function (line 234)
- `middleware/workspace.middleware.js` - Workspace resolution
- `utils/dbManager.js` - Database connection pooling
- `config/index.js` - Environment variable loading

---

**Last Updated:** Jan 2025
**Status:** Troubleshooting Guide Only - No Production Changes Required
