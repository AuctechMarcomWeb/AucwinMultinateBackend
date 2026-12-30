# 🔗 CoreCase Book Integration - Quick Start

## What This Does

Automatically sends client information to CoreCase Book when you send a contract in AucWin, so they can send the invoice email.

**Trigger**: When contract status = "sent"  
**Data Sent**: Client name, email, phone, cost, address, company, notes  
**Result**: CoreCase Book receives the data and sends invoice email

---

## ✅ Backend (Already Done)

The AucWin backend is **100% ready**. Here's what was done:

### Files Created/Modified:
1. ✅ `services/corecasebook.service.js` - Integration service
2. ✅ `controllers/contract.controller.js` - Triggers sync when contract sent
3. ✅ `config/index.js` - CoreCase configuration
4. ✅ `.env.development` - Environment variables
5. ✅ `.env.production` - Environment variables

### Configuration:
```env
CORECASE_API_URL=https://api.stansteadimmigration.com
CORECASE_API_KEY=7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529
```

### How It Works:
```
Contract Sent → Backend Triggers Integration → CoreCase Book Receives Data
```

---

## 📋 What's Left To Do

### 1. AucWin Frontend (1-2 hours)
**Task**: Add sync status badge to contract UI

**Prompt for Frontend Developer**:
```
Add a badge that shows "✓ Synced to CoreCase Book" when contract.corecase_synced is true.

Add this to:
- Contract list
- Contract detail page
- Lead detail page

The contract object already has these fields:
- corecase_synced (boolean)
- corecase_synced_at (Date)
- corecase_project_id (string)
```

**See**: `INTEGRATION_PROMPTS.md` for complete code examples

---

### 2. CoreCase Book Backend (2-4 hours)
**Task**: Create endpoint to receive lead data from AucWin

**Endpoint**: `POST /api/integrations/aucwin/invoice`

**What it should do**:
1. Validate API key: `7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529`
2. Create project/client record
3. Send invoice email
4. Return `{ success: true, project_id: "..." }`

**Prompt for CoreCase Developer**:
See `INTEGRATION_PROMPTS.md` → "PROMPT FOR CORECASE BOOK BACKEND DEVELOPER"

**Complete Code Examples**:
See `CORECASE_BOOK_INTEGRATION.md` → "CoreCase Book Backend Implementation"

---

## 🧪 Testing

### Test AucWin Backend (Already Works)
1. Create a lead
2. Send contract
3. Check console logs

### Test CoreCase Book Endpoint (Once Implemented)
```bash
# Run test script
node test-corecase-integration.js

# Or use curl
curl -X POST https://api.stansteadimmigration.com/api/integrations/aucwin/invoice \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer 7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529" \
  -H "X-Integration-Source: AucWin-MultiSaaS" \
  -d '{"client_name":"Test","email":"test@example.com","source":"aucwin","timestamp":"2026-12-28T10:00:00Z"}'
```

---

## 📚 Documentation Files

| File | What's Inside | Who Needs It |
|------|---------------|--------------|
| **INTEGRATION_SUMMARY.md** | Complete overview | Everyone |
| **INTEGRATION_PROMPTS.md** | Copy-paste prompts | Frontend & CoreCase devs |
| **CORECASE_BOOK_INTEGRATION.md** | Full technical docs | Backend developers |
| **API_INTEGRATION_REFERENCE.md** | API specifications | Backend developers |
| **test-corecase-integration.js** | Test script | Developers, QA |

---

## 🚀 Quick Actions

### For Project Manager:
1. Share `INTEGRATION_PROMPTS.md` with frontend developer
2. Share `INTEGRATION_PROMPTS.md` and `CORECASE_BOOK_INTEGRATION.md` with CoreCase developer
3. Schedule testing once both are done

### For Frontend Developer:
1. Read `INTEGRATION_PROMPTS.md` → "PROMPT FOR AUCWIN FRONTEND DEVELOPER"
2. Add sync badges to contract UI (1-2 hours)
3. Test and deploy

### For CoreCase Developer:
1. Read `INTEGRATION_PROMPTS.md` → "PROMPT FOR CORECASE BOOK BACKEND DEVELOPER"
2. Read `CORECASE_BOOK_INTEGRATION.md` → "CoreCase Book Backend Implementation"
3. Create endpoint (2-4 hours)
4. Test with: `node test-corecase-integration.js`
5. Deploy

---

## 💡 Key Points

✅ **AucWin backend is 100% ready** - no changes needed  
⏳ **Frontend needs sync badges** - 1-2 hours work  
⏳ **CoreCase needs endpoint** - 2-4 hours work  
🔐 **API Key same on both systems**: `7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529`  
🌐 **Endpoint URL**: `https://api.stansteadimmigration.com/api/integrations/aucwin/invoice`  
📧 **Trigger**: When contract is sent (status="sent")  
✉️ **Result**: CoreCase sends invoice email to client

---

## 🆘 Need Help?

**Technical Questions**: Check the documentation files above  
**Testing Issues**: Run `node test-corecase-integration.js`  
**Integration Not Working**: See `INTEGRATION_SUMMARY.md` → "Troubleshooting"

---

## 📞 Contact

For support or questions:
- Check documentation files in this directory
- Review code in `services/corecasebook.service.js`
- Test with `node test-corecase-integration.js`
