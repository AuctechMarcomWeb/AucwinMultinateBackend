# Integration Setup Prompts

## Copy-Paste Prompts for Quick Implementation

---

## 🎯 PROMPT FOR AUCWIN FRONTEND DEVELOPER

```
Add CoreCase Book sync indicator to contract UI:

REQUIREMENT:
When viewing contracts, show a badge/indicator if the contract has been synced to CoreCase Book.

IMPLEMENTATION:
1. Add a visual badge component that shows "✓ Synced to CoreCase Book" when contract.corecase_synced is true
2. Show sync timestamp from contract.corecase_synced_at
3. Add this badge to:
   - Contract list items
   - Contract detail page
   - Lead detail page (in contracts section)

DATA FROM API:
The contract object already includes these fields:
- corecase_synced: boolean
- corecase_synced_at: Date
- corecase_project_id: string

EXAMPLE COMPONENT (React):
```jsx
{contract.corecase_synced && (
  <div className="inline-flex items-center gap-2 px-3 py-1 bg-green-50 text-green-700 rounded-full text-sm">
    <CheckCircleIcon className="w-4 h-4" />
    <span>Synced to CoreCase Book</span>
    <small className="text-xs text-green-600">
      {new Date(contract.corecase_synced_at).toLocaleString()}
    </small>
  </div>
)}
```

STYLING SUGGESTIONS:
- Use green color scheme for synced status
- Icon: Checkmark or check-circle
- Position: Below contract status or in metadata section
- Make it subtle but noticeable

NO API CHANGES NEEDED - Backend is already ready!
```

---

## 🎯 PROMPT FOR CORECASE BOOK BACKEND DEVELOPER

```
Create webhook endpoint to receive lead data from AucWin CRM:

REQUIREMENT:
When AucWin sends a contract to a client, it should automatically send client details to CoreCase Book so you can send the invoice email.

ENDPOINT TO CREATE:
POST /api/integrations/aucwin/invoice

AUTHENTICATION:
- Header: Authorization: Bearer {API_KEY}
- Header: X-Integration-Source: AucWin-MultiSaaS
- API Key to use: 6bd1421b9574fa8564712b256effda4063a1a4a30cf50acc9a2363781198bad6

REQUEST BODY (JSON):
{
  "client_name": "John Doe",           // Required
  "email": "john@example.com",          // Required
  "phone": "+1234567890",               // Optional
  "cost": 2000,                         // Invoice amount
  "company": "Test Company",            // Optional
  "address": "123 Test St",             // Optional
  "lead_id": "507f1f77bcf86cd799439011", // AucWin lead ID
  "notes": "Additional notes",          // Optional
  "source": "aucwin",                   // Always "aucwin"
  "timestamp": "2026-12-28T10:00:00Z"   // When sent
}

EXPECTED RESPONSE (JSON):
{
  "success": true,
  "message": "Lead data received and invoice email sent",
  "project_id": "your_project_id",
  "data": {
    "client_name": "John Doe",
    "email": "john@example.com",
    "cost": 2000
  }
}

WHAT TO DO WITH THE DATA:
1. Verify API key matches: 6bd1421b9574fa8564712b256effda4063a1a4a30cf50acc9a2363781198bad6
2. Create a new project/client record in your database
3. Store aucwin_lead_id for reference
4. Trigger your invoice email sending logic
5. Return success response with your project_id

IMPLEMENTATION STEPS:
1. Create controller: controllers/integration.controller.js
2. Add function: receiveAucwinInvoiceData(req, res)
3. Create route: routes/integration.routes.js
4. Register route: app.use('/api/integrations', integrationRoutes)
5. Add env variable: AUCWIN_INTEGRATION_API_KEY=6bd1421b9574fa8564712b256effda4063a1a4a30cf50acc9a2363781198bad6

TEST WITH CURL:
curl -X POST https://api.stansteadimmigration.com/api/integrations/aucwin/invoice \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer 6bd1421b9574fa8564712b256effda4063a1a4a30cf50acc9a2363781198bad6" \
  -H "X-Integration-Source: AucWin-MultiSaaS" \
  -d '{
    "client_name": "Test Client",
    "email": "test@example.com",
    "phone": "+1234567890",
    "cost": 1500,
    "lead_id": "test123",
    "source": "aucwin",
    "timestamp": "2026-12-28T12:00:00Z"
  }'

SECURITY:
- Validate API key on every request
- Validate required fields (client_name, email)
- Log all integration attempts
- Use HTTPS only in production

See CORECASE_BOOK_INTEGRATION.md for complete code examples!
```

---

## 🔧 Quick Setup Checklist

### AucWin Backend (Already Done ✅)
- [x] Created corecasebook.service.js
- [x] Updated contract.controller.js to trigger sync
- [x] Added config/index.js corecase settings
- [x] Updated .env.development with API URL and key
- [x] Updated .env.production with API URL and key
- [x] Contract model already has corecase_synced fields

### AucWin Frontend (To Do)
- [ ] Add sync badge to contract list
- [ ] Add sync badge to contract detail
- [ ] Add sync badge to lead page
- [ ] Style the badge with green theme
- [ ] Show sync timestamp

### CoreCase Book Backend (To Do)
- [ ] Create integration controller
- [ ] Create integration routes
- [ ] Add API key to .env
- [ ] Create project/client model (if needed)
- [ ] Implement invoice email sending
- [ ] Test endpoint with curl

---

## 🧪 Testing Instructions

### Test End-to-End Flow:

1. **In AucWin**:
   - Create a test lead with name, email, phone, cost
   - Send a contract to the lead
   - Check console logs for "Successfully synced to CoreCase Book"
   - Verify contract shows corecase_synced: true in database

2. **In CoreCase Book**:
   - Check logs for "Received AucWin lead"
   - Verify project/client was created in database
   - Verify invoice email was sent
   - Check that project has aucwin_lead_id

3. **Verify**:
   - Client receives contract email from AucWin
   - Client receives invoice email from CoreCase Book
   - Both systems have matching records

---

## 📞 Support

If you need help:
- Full documentation: CORECASE_BOOK_INTEGRATION.md
- Backend code: services/corecasebook.service.js
- Contract controller: controllers/contract.controller.js
