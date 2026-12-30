# CoreCase Book API Integration Reference

## Quick Reference for Integration Between AucWin and CoreCase Book

---

## 📤 What AucWin Sends to CoreCase Book

### Endpoint
```
POST https://api.stansteadimmigration.com/api/integrations/aucwin/invoice
```

### Headers
```http
Content-Type: application/json
Authorization: Bearer 7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529
X-Integration-Source: AucWin-MultiSaaS
```

### Request Body
```json
{
  "client_name": "John Smith",
  "email": "john.smith@example.com",
  "phone": "+1 (514) 555-0123",
  "cost": 2500,
  "company": "Smith Consulting Inc.",
  "address": "123 Main Street, Montreal, QC H1A 1A1",
  "lead_id": "674a3f5e8c9d1b2a3c4d5e6f",
  "notes": "Immigration consultation for family of 4",
  "source": "aucwin",
  "timestamp": "2026-12-28T14:30:00.000Z"
}
```

### Field Descriptions

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| client_name | string | Yes | Full name of the client |
| email | string | Yes | Client's email address (for invoice) |
| phone | string | No | Client's phone number |
| cost | number | No | Estimated or contract value (invoice amount) |
| company | string | No | Client's company name |
| address | string | No | Client's full address |
| lead_id | string | No | AucWin's unique lead identifier |
| notes | string | No | Additional notes about the lead |
| source | string | Yes | Always "aucwin" |
| timestamp | string | Yes | ISO 8601 timestamp when data was sent |

---

## 📥 What CoreCase Book Should Return

### Success Response (200 OK)
```json
{
  "success": true,
  "message": "Lead data received and invoice email sent",
  "project_id": "abc123xyz456",
  "data": {
    "client_name": "John Smith",
    "email": "john.smith@example.com",
    "cost": 2500
  }
}
```

### Error Response - Missing API Key (401 Unauthorized)
```json
{
  "success": false,
  "message": "Unauthorized - Missing or invalid authorization header"
}
```

### Error Response - Invalid API Key (401 Unauthorized)
```json
{
  "success": false,
  "message": "Unauthorized - Invalid API key"
}
```

### Error Response - Missing Required Fields (400 Bad Request)
```json
{
  "success": false,
  "message": "Missing required fields: client_name and email are required"
}
```

### Error Response - Processing Error (500 Internal Server Error)
```json
{
  "success": false,
  "message": "Failed to process lead data",
  "error": "Database connection failed"
}
```

---

## 🔄 Complete Flow Diagram

```
┌─────────────┐                    ┌──────────────┐
│   AucWin    │                    │  CoreCase    │
│     CRM     │                    │     Book     │
└──────┬──────┘                    └──────┬───────┘
       │                                  │
       │  1. User sends contract         │
       │     to lead                      │
       │                                  │
       │  2. Backend creates             │
       │     contract with                │
       │     status="sent"                │
       │                                  │
       │  3. Trigger integration          │
       ├─────────────────────────────────>│
       │  POST /api/integrations/aucwin/  │
       │       invoice                    │
       │  Headers:                        │
       │    - Authorization: Bearer key   │
       │    - X-Integration-Source        │
       │  Body:                           │
       │    - client_name                 │
       │    - email                       │
       │    - phone                       │
       │    - cost                        │
       │    - etc.                        │
       │                                  │
       │                                  │  4. Validate API key
       │                                  │
       │                                  │  5. Create project/client
       │                                  │
       │                                  │  6. Send invoice email
       │                                  │     to client
       │                                  │
       │  7. Return success              │
       │<─────────────────────────────────┤
       │  Response:                       │
       │    - success: true               │
       │    - project_id                  │
       │                                  │
       │  8. Update contract              │
       │     corecase_synced=true         │
       │     corecase_project_id          │
       │                                  │
       │                                  │
┌──────▼──────┐                    ┌──────▼───────┐
│   Client    │                    │   Client     │
│  receives   │                    │  receives    │
│  contract   │                    │   invoice    │
│    email    │                    │    email     │
└─────────────┘                    └──────────────┘
```

---

## 🧪 Testing Examples

### Example 1: Minimal Required Fields

```bash
curl -X POST https://api.stansteadimmigration.com/api/integrations/aucwin/invoice \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer 7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529" \
  -H "X-Integration-Source: AucWin-MultiSaaS" \
  -d '{
    "client_name": "Jane Doe",
    "email": "jane@example.com",
    "source": "aucwin",
    "timestamp": "2026-12-28T10:00:00Z"
  }'
```

### Example 2: Complete Data

```bash
curl -X POST https://api.stansteadimmigration.com/api/integrations/aucwin/invoice \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer 7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529" \
  -H "X-Integration-Source: AucWin-MultiSaaS" \
  -d '{
    "client_name": "Robert Johnson",
    "email": "robert.johnson@techcorp.com",
    "phone": "+1 (514) 555-7890",
    "cost": 3500,
    "company": "TechCorp Solutions",
    "address": "456 Innovation Drive, Suite 200, Laval, QC H7L 3N2",
    "lead_id": "674b8c1d9e2f3a4b5c6d7e8f",
    "notes": "Express immigration processing requested. Family of 3.",
    "source": "aucwin",
    "timestamp": "2026-12-28T15:45:30.123Z"
  }'
```

### Example 3: Testing Error Handling (Missing Email)

```bash
curl -X POST https://api.stansteadimmigration.com/api/integrations/aucwin/invoice \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer 7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529" \
  -H "X-Integration-Source: AucWin-MultiSaaS" \
  -d '{
    "client_name": "Test User",
    "source": "aucwin",
    "timestamp": "2026-12-28T10:00:00Z"
  }'
```

Expected: 400 Bad Request with error message

### Example 4: Testing Invalid API Key

```bash
curl -X POST https://api.stansteadimmigration.com/api/integrations/aucwin/invoice \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer WRONG_KEY" \
  -H "X-Integration-Source: AucWin-MultiSaaS" \
  -d '{
    "client_name": "Test User",
    "email": "test@example.com",
    "source": "aucwin",
    "timestamp": "2026-12-28T10:00:00Z"
  }'
```

Expected: 401 Unauthorized

---

## 📊 Database Schema Examples

### AucWin Contract Model (Already Exists)

```javascript
{
  _id: ObjectId("674a3f5e8c9d1b2a3c4d5e6f"),
  workspace_id: ObjectId("..."),
  lead_id: ObjectId("..."),
  template: "service_agreement",
  status: "sent",
  fields: {
    client_name: "John Smith",
    client_email: "john@example.com",
    // ... other fields
  },
  signing_token: "abc123...",
  sent_at: ISODate("2026-12-28T14:30:00Z"),
  sent_by: ObjectId("..."),
  
  // CoreCase Book Integration Fields
  corecase_synced: true,
  corecase_synced_at: ISODate("2026-12-28T14:30:05Z"),
  corecase_project_id: "abc123xyz456",
  
  created_at: ISODate("2026-12-28T14:30:00Z"),
  updated_at: ISODate("2026-12-28T14:30:05Z")
}
```

### Suggested CoreCase Book Project/Client Model

```javascript
{
  _id: ObjectId("674c9d2e8f3a4b5c6d7e8f90"),
  
  // Client Information
  client_name: "John Smith",
  email: "john.smith@example.com",
  phone: "+1 (514) 555-0123",
  company: "Smith Consulting Inc.",
  address: "123 Main Street, Montreal, QC H1A 1A1",
  
  // Financial
  cost: 2500,
  status: "invoice_sent", // or "invoice_pending", "paid", "cancelled"
  
  // Integration Data
  source: "aucwin",
  aucwin_lead_id: "674a3f5e8c9d1b2a3c4d5e6f",
  integration_timestamp: ISODate("2026-12-28T14:30:00Z"),
  
  // Additional
  notes: "Immigration consultation for family of 4",
  invoice_sent_at: ISODate("2026-12-28T14:30:05Z"),
  
  // Timestamps
  created_at: ISODate("2026-12-28T14:30:05Z"),
  updated_at: ISODate("2026-12-28T14:30:05Z")
}
```

---

## 🔍 Monitoring & Debugging

### What to Log in AucWin

```javascript
// Success
console.log('✓ CoreCase Book sync successful:', {
  contract_id: contract._id,
  lead_id: lead._id,
  client_name: lead.name,
  project_id: result.data.project_id
});

// Failure
console.error('✗ CoreCase Book sync failed:', {
  contract_id: contract._id,
  lead_id: lead._id,
  error: error.message,
  status: error.response?.status
});
```

### What to Log in CoreCase Book

```javascript
// Success
console.log('✓ Received AucWin lead:', {
  client_name: req.body.client_name,
  email: req.body.email,
  aucwin_lead_id: req.body.lead_id,
  project_id: project._id
});

// Failure
console.error('✗ Failed to process AucWin lead:', {
  error: error.message,
  request_body: req.body
});
```

---

## 🛡️ Security Checklist

- [ ] API key stored in environment variable (not hardcoded)
- [ ] HTTPS used in production
- [ ] API key validated on every request
- [ ] Request body validated (required fields)
- [ ] Integration source header validated
- [ ] Rate limiting implemented (optional but recommended)
- [ ] All integration attempts logged
- [ ] Error messages don't expose sensitive info
- [ ] Database queries use parameterized queries
- [ ] Input sanitized before database insert

---

## 🚀 Deployment Notes

### AucWin Production Deployment

1. Ensure environment variables are set:
   ```
   CORECASE_API_URL=https://api.stansteadimmigration.com
   CORECASE_API_KEY=7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529
   ```

2. Restart the application

3. Test with a real contract send

### CoreCase Book Production Deployment

1. Create the endpoint: `/api/integrations/aucwin/invoice`

2. Set environment variable:
   ```
   AUCWIN_INTEGRATION_API_KEY=7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529
   ```

3. Deploy and restart

4. Test endpoint with curl

5. Monitor logs for incoming requests

---

## 📞 Contact & Support

**Integration Issues:**
- Check logs on both systems
- Verify API keys match
- Test endpoint manually with curl
- Review CORECASE_BOOK_INTEGRATION.md for detailed docs

**Questions:**
- Technical: See documentation files
- Business: Contact system administrators
