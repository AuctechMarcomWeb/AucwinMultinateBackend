# Two Separate CoreCase Systems Explained

## ⚠️ IMPORTANT: You Have TWO Different CoreCase Integrations

Your AucWin system integrates with **TWO separate systems** that happen to have similar names but serve different purposes:

---

## 1️⃣ CoreCase (Original) - Case Management

**Purpose**: Send complete case data when deal is WON and contract is SIGNED

**Trigger**: When you click **"Move to CoreCase"** button (manual action)

**When**: AFTER contract is signed by client

**What it does**: 
- Transfers complete lead/client information
- Creates a case/project in CoreCase system
- Marks lead as moved to case management

**Environment Variables**:
```env
CORECASE_API_URL=https://api.stansteadimmigration.com
CORECASE_INTEGRATION_SECRET=7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529
```

**Code**: 
- `controllers/contract.controller.js` → `moveToCoreCase()` function
- Uses `CORECASE_INTEGRATION_SECRET` for authentication
- Endpoint: `/api/integrations/aucwin/sale-done`

**Status**: ✅ Already working, DO NOT TOUCH!

---

## 2️⃣ CoreCase Book (NEW) - Invoice Management

**Purpose**: Send lead details for INVOICING when contract is SENT

**Trigger**: Automatically when you SEND a contract (automatic action)

**When**: As soon as contract status = "sent"

**What it does**:
- Sends client name, email, phone, cost
- CoreCase Book creates invoice
- CoreCase Book sends invoice email to client

**Environment Variables**:
```env
CORECASEBOOK_API_URL=https://api.stansteadimmigration.com
CORECASEBOOK_API_KEY=ask_corecasebook_team_for_key
```

**Code**:
- `services/corecasebook.service.js` - New integration service
- `controllers/contract.controller.js` → `sendContract()` function triggers it
- Uses `CORECASEBOOK_API_KEY` for authentication (Bearer token)
- Endpoint: `/api/integrations/aucwin/invoice`

**Status**: ✅ Code ready, waiting for correct API key from CoreCase Book team

---

## 🔄 Complete Flow Comparison

### Original CoreCase Flow:
```
1. Lead created
2. Contract sent to client
3. Client signs contract
4. You manually click "Move to CoreCase" button
5. → Sends to CoreCase (case management system)
6. Lead moved to case processing
```

### NEW CoreCase Book Flow:
```
1. Lead created
2. You send contract to client
   → Automatically sends to CoreCase Book (invoice system)
3. CoreCase Book sends invoice email to client
4. Client receives both: contract email + invoice email
5. (Later) Client signs contract
6. (Later) You click "Move to CoreCase" for case management
```

---

## 📋 Configuration Summary

### .env.development and .env.production

```env
# ========================================
# Original CoreCase (Case Management)
# ========================================
CORECASE_API_URL=https://api.stansteadimmigration.com
CORECASE_INTEGRATION_SECRET=7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529

# ========================================
# NEW CoreCase Book (Invoice Management)
# ========================================
CORECASEBOOK_API_URL=https://api.stansteadimmigration.com
CORECASEBOOK_API_KEY=ask_corecasebook_team_for_this_key
```

### config/index.js

```javascript
// Two separate configurations
{
  // Original CoreCase
  corecase: {
    apiUrl: process.env.CORECASE_API_URL,
    integrationSecret: process.env.CORECASE_INTEGRATION_SECRET,
  },
  
  // NEW CoreCase Book
  corecaseBook: {
    apiUrl: process.env.CORECASEBOOK_API_URL,
    apiKey: process.env.CORECASEBOOK_API_KEY,
    enabled: !!(process.env.CORECASEBOOK_API_URL && process.env.CORECASEBOOK_API_KEY),
  },
}
```

---

## ✅ What You Need To Do

### For Original CoreCase (Already Working):
- ✅ Nothing! Leave it as is
- ✅ Keep using `CORECASE_INTEGRATION_SECRET`
- ✅ "Move to CoreCase" button continues to work

### For NEW CoreCase Book:
1. ⏳ Ask CoreCase Book team: "What API key should we use for `/api/integrations/aucwin/invoice`?"
2. ⏳ Update `.env.development` and `.env.production`:
   ```env
   CORECASEBOOK_API_KEY=their_provided_key
   ```
3. ⏳ Restart backend
4. ✅ Test with: `node test-corecase-integration.js`

---

## 🧪 Testing

### Test Original CoreCase (Move to CoreCase):
- Already working
- Test by clicking "Move to CoreCase" button on a signed contract
- Should transfer to case management system

### Test NEW CoreCase Book (Invoice):
```bash
node test-corecase-integration.js
```

Expected result:
```json
{
  "success": true,
  "message": "Lead data received and invoice email sent",
  "project_id": "abc123"
}
```

---

## 🎯 Key Differences

| Feature | CoreCase (Original) | CoreCase Book (NEW) |
|---------|---------------------|---------------------|
| **Purpose** | Case management | Invoice management |
| **Trigger** | Manual button click | Automatic on contract send |
| **Timing** | After contract signed | When contract sent |
| **Auth** | CORECASE_INTEGRATION_SECRET | CORECASEBOOK_API_KEY |
| **Endpoint** | /api/integrations/aucwin/sale-done | /api/integrations/aucwin/invoice |
| **Data Sent** | Full case details | Invoice details only |
| **Status** | ✅ Working | ⏳ Waiting for API key |

---

## 💡 Why Two Systems?

**CoreCase**: Handles the full immigration case after the deal is won
**CoreCase Book**: Handles just the invoicing/billing aspect

They are **independent systems** that happen to both integrate with AucWin. They don't interfere with each other because:
- Different environment variables
- Different endpoints
- Different triggers
- Different purposes

---

## 🆘 Troubleshooting

**Q: Will the new CoreCase Book integration break my existing CoreCase integration?**
A: No! They use separate environment variables and separate code paths.

**Q: What if I don't have the CoreCase Book API key yet?**
A: The integration will fail silently but won't break contract sending. Your contracts will still be sent to clients.

**Q: Do I need both integrations?**
A: Depends on your workflow:
- If you want automated invoicing → Set up CoreCase Book
- If you only want case management → Keep just CoreCase
- If you want both → Set up both (they work independently)

**Q: Which one should I focus on first?**
A: The original CoreCase is already working. Focus on getting the CoreCase Book API key to enable automatic invoicing.

---

## 📞 Who To Contact

**For Original CoreCase Issues**:
- Contact your CoreCase case management team
- API endpoint issues at `/api/integrations/aucwin/sale-done`

**For NEW CoreCase Book Issues**:
- Contact your CoreCase Book invoicing/billing team  
- Ask them for the API key for `/api/integrations/aucwin/invoice`
- Tell them: "We need the API key for the AucWin integration"

---

**Bottom Line**: Two separate systems, two separate integrations, they don't interfere with each other! 🎉
