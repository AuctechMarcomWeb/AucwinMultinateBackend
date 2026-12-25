# 🚀 Server Deployment - Quick Guide

## Problem Fixed
- ✅ Company creation authentication issue
- ✅ Database URI automatically adds authentication parameters
- ✅ Platform owner auto-creation on server start

---

## Server Setup (One-time)

### Step 1: Deploy Code
```bash
# Server pe
cd /path/to/AucwinMultinateBackend
git pull origin main
npm install
```

### Step 2: Check Configuration
```bash
# .env file mein ye values confirm karo
nano .env
```

Required values:
```env
NODE_ENV=production
PUBLIC_API_URL=https://api.aucwin.ca
BASE_DOMAIN=aucwin.ca
MONGODB_URI=mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017/aucwinsaasMain?authSource=admin&directConnection=true
BASE_DB_URI=mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017
OWNER_EMAIL=owner123@gmail.com
OWNER_PASSWORD=owner123@
JWT_SECRET=your-secret-here
```

### Step 3: Restart Server
```bash
pm2 restart aucwin-api
pm2 logs aucwin-api --lines 50
```

Server automatically:
- ✅ Creates platform owner (if missing)
- ✅ Adds authentication to all new database URIs

---

## Test

### 1. Health Check
```bash
curl https://api.aucwin.ca/api/health
```

### 2. Owner Login
```bash
curl -X POST https://api.aucwin.ca/api/platform-auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"owner123@gmail.com","password":"owner123@"}'
```

### 3. Create Company
```bash
TOKEN="your-token-here"

curl -X POST https://api.aucwin.ca/api/platform/companies \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "company_name": "Test Company",
    "subdomain": "testco",
    "email": "admin@testco.com",
    "password": "Password123!",
    "full_name": "Admin",
    "software": "crm"
  }'
```

**New database URI will automatically include:**
`?authSource=admin&directConnection=true` ✅

---

## Useful Commands

```bash
# Check system status
npm run diagnose

# Create owner manually (if needed)
npm run create-owner

# Fix existing companies' database URIs
npm run fix-db-uris

# View logs
pm2 logs aucwin-api

# Restart
pm2 restart aucwin-api
```

---

## Troubleshooting

**Issue: Can't login**
```bash
npm run create-owner
pm2 restart aucwin-api
```

**Issue: MongoDB connection failed**
```bash
# Test connection
mongosh "mongodb://root:aucwinsaas%40123@t5h5ohvvewbbvuaxyict9jdp:27017/?authSource=admin"
```

**Issue: Check logs**
```bash
pm2 logs aucwin-api --lines 100
```

---

**Default Owner Credentials:**
- Email: `owner123@gmail.com`
- Password: `owner123@`

Change password after first login!
