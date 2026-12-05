# AucWin CRM - Workspace Credentials

## Available Workspaces

### 1. AucWin CRM (aucwin-crm)
- **Workspace ID:** `6b0d011ea5e2b73a07383c4d`
- **Subdomain:** `aucwin-crm`
- **Software:** `crm`
- **Email:** `owner123@gmail.com`
- **Password:** `owner123@`
- **Role:** Super Admin (Owner)
- **Database:** `mongodb+srv://crmaucwin_db_user:ENFM6iuiKgd4HlFl@cluster0.rvemmxy.mongodb.net/aucwin-crm_crm`
- **Status:** Active ✅

### 2. AucwinCompany (aucwincompany)
- **Workspace ID:** `6b0d4a38f1bdacb429deb542`
- **Subdomain:** `aucwincompany`
- **Software:** `crm`
- **Email:** `inairaah@gmail.com`
- **Password:** `Admin@123`
- **Database:** `mongodb+srv://crmaucwin_db_user:ENFM6iuiKgd4HlFl@cluster0.rvemmxy.mongodb.net/aucwincompany_crm`
- **Status:** Active ✅

### 3. Testing (test)
- **Workspace ID:** `6b12a0aa4cfdf67b9fca374e`
- **Subdomain:** `test`
- **Software:** `crm`
- **Email:** `inairaah@gmail.com`
- **Password:** `Hello@123`
- **Database:** `mongodb+srv://crmaucwin_db_user:ENFM6iuiKgd4HlFl@cluster0.rvemmxy.mongodb.net/test_crm`
- **Status:** Active ✅

---

## How to Create a New Super Admin

Use the script to create or reset a super admin user:

```bash
cd AucwinMultinateBackend
node scripts/createSuperAdmin.js <workspace-id> <email> <password> [full_name]
```

**Example:**
```bash
node scripts/createSuperAdmin.js 6b0d011ea5e2b73a07383c4d admin@company.com SecurePass123! "Admin User"
```

---

## How to List All Workspaces

```bash
cd AucwinMultinateBackend
node scripts/listWorkspaces.js
```

---

## Frontend Configuration

### Admin Panel (Aucwin-admin)
Update `.env` file:
```env
VITE_API_URL=https://aucwinapis.auctech.ca
VITE_WORKSPACE_ID=aucwin-crm
```

### Mobile App (AucwinMultiSaasApp)
Update `.env` file:
```env
EXPO_PUBLIC_API_URL=https://aucwinapis.auctech.ca
EXPO_PUBLIC_WORKSPACE_ID=aucwin-crm
```

---

## Login Process

1. **Frontend sends request with headers:**
   - `Authorization: Bearer <token>`
   - `X-Workspace-Id: aucwin-crm` (or other subdomain)

2. **Backend middleware:**
   - Reads `X-Workspace-Id` header
   - Looks up workspace in main database
   - Connects to workspace-specific database
   - Authenticates user against that database

3. **Without the workspace header, the login will fail!**

---

## Troubleshooting

### "Workspace not found" Error
- Make sure `X-Workspace-Id` header is being sent
- Verify the subdomain exists in the database
- Check `.env` configuration in frontend

### "Invalid login credentials" Error
- Verify email and password are correct
- Make sure user exists in the workspace database
- Check workspace is active

### Auto-Login Not Working
- Ensure workspace ID is configured in frontend `.env`
- Verify API URL is correct
- Check browser console for network errors
- Clear localStorage and try again

---

## Security Notes

⚠️ **Important:**
- Keep these credentials secure
- Don't commit credentials to version control
- Change default passwords in production
- Use strong passwords (min 8 characters)
- Super admins have full access to all data
- The `admin_password` field in Workspace is stored in plain text for display purposes only

---

## Multi-Tenant Architecture

This system uses **database-per-tenant** architecture:
- Each workspace gets its own MongoDB database
- Main database stores workspace metadata
- Workspace databases store user data (leads, clients, etc.)
- Complete data isolation between workspaces
- Same company can run multiple software types (CRM, HR, School)

**Example:**
- `acme + crm` → database: `acme_crm`
- `acme + hr` → database: `acme_hr`
- `acme + school` → database: `acme_school`
