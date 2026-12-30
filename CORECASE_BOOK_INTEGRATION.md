# CoreCase Book Integration - Automatic Invoice Sending

## Overview

This integration automatically sends lead data from AucWin CRM to CoreCase Book when a contract is sent (status: "sent"). When you send a contract and invoice to a lead, the system automatically forwards the client details to CoreCase Book so they can send the invoice email.

## How It Works

### Trigger Event
- **When**: A contract is marked as "sent" (when you send a contract to a lead)
- **What Happens**: The system automatically sends lead data to CoreCase Book

### Data Sent to CoreCase Book
The following information is automatically sent:
- **Client Name** - Full name of the lead
- **Email** - Lead's email address
- **Phone** - Lead's phone number
- **Cost** - Estimated value or contract value
- **Company** - Lead's company name
- **Address** - Lead's address
- **Lead ID** - Unique identifier from AucWin
- **Notes** - Any notes associated with the lead
- **Source** - Marked as 'aucwin'
- **Timestamp** - When the data was sent

## Backend Implementation (Already Done)

### Files Created/Modified:

1. **services/corecasebook.service.js** - New service for CoreCase Book integration
2. **controllers/contract.controller.js** - Updated to trigger sync when contract is sent
3. **config/index.js** - Added CoreCase Book configuration
4. **.env.development** - Added CORECASE_API_URL and CORECASE_API_KEY
5. **.env.production** - Added CORECASE_API_URL and CORECASE_API_KEY

### Environment Variables Required:

**IMPORTANT:** CoreCase Book is a separate system from your existing CoreCase integration!

```env
# Original CoreCase Integration (Move to CoreCase button - already working)
CORECASE_API_URL=https://api.stansteadimmigration.com
CORECASE_INTEGRATION_SECRET=7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529

# NEW CoreCase Book Integration (automatic invoice sending)
CORECASEBOOK_API_URL=https://api.stansteadimmigration.com
CORECASEBOOK_API_KEY=ask_corecasebook_team_for_this_key
```

### API Endpoint Used:

The integration calls the CoreCase Book API at:
```
POST {CORECASE_API_URL}/api/integrations/aucwin/invoice
```

With headers:
```
Content-Type: application/json
Authorization: Bearer {CORECASE_API_KEY}
X-Integration-Source: AucWin-MultiSaaS
```

---

## Frontend Implementation Guide

### For AucWin Frontend

You need to update your contract sending UI to show sync status.

#### Step 1: Update Contract List/Detail Component

Add a visual indicator showing CoreCase Book sync status:

```javascript
// In your contract detail or list component

const ContractCard = ({ contract }) => {
  return (
    <div className="contract-card">
      <h3>{contract.template}</h3>
      <p>Status: {contract.status}</p>
      
      {/* Add CoreCase Book sync indicator */}
      {contract.corecase_synced && (
        <div className="corecase-synced">
          <CheckCircleIcon />
          <span>Synced to CoreCase Book</span>
          <small>
            {new Date(contract.corecase_synced_at).toLocaleString()}
          </small>
        </div>
      )}
      
      {!contract.corecase_synced && contract.status === 'sent' && (
        <div className="corecase-pending">
          <InfoIcon />
          <span>Syncing to CoreCase Book...</span>
        </div>
      )}
    </div>
  );
};
```

#### Step 2: Add Sync Status to Contract API Response Handler

```javascript
// In your contract API service or component

const handleContractSent = async (contractData) => {
  try {
    const response = await fetch('/api/contracts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(contractData)
    });
    
    const result = await response.json();
    
    if (result.success) {
      // Show success message
      toast.success('Contract sent successfully!');
      
      // Check if CoreCase sync was attempted
      if (result.data.corecase_synced) {
        toast.info('Lead data synced to CoreCase Book for invoicing');
      }
    }
  } catch (error) {
    console.error('Error sending contract:', error);
    toast.error('Failed to send contract');
  }
};
```

#### Step 3: Add Status Badge Component (Optional)

```jsx
// CoreCaseSyncBadge.jsx
import React from 'react';

const CoreCaseSyncBadge = ({ contract }) => {
  if (!contract.corecase_synced) {
    return null;
  }
  
  return (
    <div className="inline-flex items-center gap-2 px-3 py-1 bg-green-50 text-green-700 rounded-full text-sm">
      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
      </svg>
      <span>Synced to CoreCase</span>
    </div>
  );
};

export default CoreCaseSyncBadge;
```

---

## CoreCase Book Backend Implementation

### For CoreCase Book API

You need to create an endpoint to receive lead data from AucWin.

#### Step 1: Create Integration Controller

```javascript
// controllers/integration.controller.js

import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse } from '../utils/apiResponse.js';

/**
 * Receive lead data from AucWin CRM when contract is sent
 * POST /api/integrations/aucwin/invoice
 */
export const receiveAucwinInvoiceData = asyncHandler(async (req, res) => {
  // Verify the request is from AucWin
  const authHeader = req.headers.authorization;
  const integrationSource = req.headers['x-integration-source'];
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized - Missing or invalid authorization header'
    });
  }
  
  const apiKey = authHeader.substring(7);
  
  // Verify API key (store this in your environment variables)
  if (apiKey !== process.env.AUCWIN_INTEGRATION_API_KEY) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized - Invalid API key'
    });
  }
  
  if (integrationSource !== 'AucWin-MultiSaaS') {
    return res.status(400).json({
      success: false,
      message: 'Invalid integration source'
    });
  }
  
  // Extract lead data
  const {
    client_name,
    email,
    phone,
    cost,
    company,
    address,
    lead_id,
    notes,
    source,
    timestamp
  } = req.body;
  
  // Validate required fields
  if (!client_name || !email) {
    return res.status(400).json({
      success: false,
      message: 'Missing required fields: client_name and email are required'
    });
  }
  
  try {
    // Create a new project/client record in CoreCase Book
    // Adjust this based on your database models
    const Project = getProjectModel(req.db); // Your model
    
    const project = await Project.create({
      client_name,
      email,
      phone: phone || '',
      cost: cost || 0,
      company: company || '',
      address: address || '',
      aucwin_lead_id: lead_id,
      notes: notes || '',
      source: 'aucwin',
      integration_timestamp: new Date(timestamp),
      status: 'invoice_pending',
      created_at: new Date()
    });
    
    // Trigger your invoice email sending logic here
    await sendInvoiceEmail({
      to: email,
      client_name,
      cost,
      project_id: project._id
    });
    
    // Log the integration activity
    console.log(`Received AucWin lead: ${client_name} (${lead_id})`);
    
    res.status(200).json({
      success: true,
      message: 'Lead data received and invoice email sent',
      project_id: String(project._id),
      data: {
        client_name,
        email,
        cost
      }
    });
    
  } catch (error) {
    console.error('Error processing AucWin lead:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process lead data',
      error: error.message
    });
  }
});

/**
 * Send invoice email (implement based on your email service)
 */
async function sendInvoiceEmail({ to, client_name, cost, project_id }) {
  // Your email sending logic here
  // Use your existing email service (NodeMailer, SendGrid, etc.)
  
  console.log(`Sending invoice email to ${to} for ${client_name} - Amount: ${cost}`);
  
  // Example with nodemailer:
  // await transporter.sendMail({
  //   from: 'invoices@stansteadimmigration.com',
  //   to: to,
  //   subject: `Invoice for Immigration Services - ${client_name}`,
  //   html: `
  //     <h2>Invoice</h2>
  //     <p>Dear ${client_name},</p>
  //     <p>Your invoice for immigration services is ready.</p>
  //     <p><strong>Amount: $${cost}</strong></p>
  //     <p>Project ID: ${project_id}</p>
  //   `
  // });
}
```

#### Step 2: Create Route

```javascript
// routes/integration.routes.js

import express from 'express';
import { receiveAucwinInvoiceData } from '../controllers/integration.controller.js';

const router = express.Router();

// Endpoint to receive lead data from AucWin
router.post('/aucwin/invoice', receiveAucwinInvoiceData);

export default router;
```

#### Step 3: Register Route in Main App

```javascript
// index.js or app.js

import integrationRoutes from './routes/integration.routes.js';

// ... other imports and middleware ...

// Register integration routes (no auth required for webhook)
app.use('/api/integrations', integrationRoutes);
```

#### Step 4: Add Environment Variable

```env
# .env
AUCWIN_INTEGRATION_API_KEY=7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529
```

#### Step 5: Create Database Model (If Needed)

```javascript
// models/Project.model.js (or similar)

import mongoose from 'mongoose';

const ProjectSchema = new mongoose.Schema({
  client_name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  phone: String,
  cost: {
    type: Number,
    default: 0
  },
  company: String,
  address: String,
  aucwin_lead_id: String, // Reference to AucWin lead ID
  notes: String,
  source: {
    type: String,
    default: 'manual'
  },
  status: {
    type: String,
    enum: ['invoice_pending', 'invoice_sent', 'paid', 'cancelled'],
    default: 'invoice_pending'
  },
  integration_timestamp: Date,
  invoice_sent_at: Date,
  created_at: {
    type: Date,
    default: Date.now
  }
});

export const getProjectModel = (connection) => {
  return connection.models.Project || connection.model('Project', ProjectSchema);
};
```

---

## Testing the Integration

### Test from AucWin:

1. Create a new lead in AucWin with complete information:
   - Name: "Test Client"
   - Email: "test@example.com"
   - Phone: "+1234567890"
   - Cost: 1500

2. Send a contract to this lead

3. Check the console logs to see if the CoreCase Book sync was triggered

4. Verify in the contract details that `corecase_synced: true`

### Test CoreCase Book Endpoint:

Use curl or Postman to test:

```bash
curl -X POST https://api.stansteadimmigration.com/api/integrations/aucwin/invoice \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer 7ec263339bf933b7599fc0432b2ccf9f9a7bbc3912702d90e85976d397dfa529" \
  -H "X-Integration-Source: AucWin-MultiSaaS" \
  -d '{
    "client_name": "John Doe",
    "email": "john@example.com",
    "phone": "+1234567890",
    "cost": 2000,
    "company": "Test Company",
    "address": "123 Test St",
    "lead_id": "507f1f77bcf86cd799439011",
    "notes": "Test integration",
    "source": "aucwin",
    "timestamp": "2026-12-28T10:00:00Z"
  }'
```

Expected response:
```json
{
  "success": true,
  "message": "Lead data received and invoice email sent",
  "project_id": "...",
  "data": {
    "client_name": "John Doe",
    "email": "john@example.com",
    "cost": 2000
  }
}
```

---

## Troubleshooting

### If Integration Fails:

1. **Check Environment Variables**:
   - Ensure `CORECASE_API_URL` and `CORECASE_API_KEY` are set in AucWin
   - Ensure `AUCWIN_INTEGRATION_API_KEY` matches in CoreCase Book

2. **Check Network Connectivity**:
   - Verify AucWin can reach CoreCase Book API
   - Check firewall rules

3. **Check Logs**:
   - AucWin: Look for "CoreCase Book integration error" in console
   - CoreCase Book: Look for "Received AucWin lead" in console

4. **Verify API Key**:
   - Both systems must use the same API key
   - Check for extra spaces or hidden characters

5. **Test Manually**:
   - Use curl or Postman to test the endpoint directly
   - Verify the endpoint returns expected response

---

## Security Considerations

1. **API Key**: Keep the API key secure and never commit to version control
2. **HTTPS**: Always use HTTPS in production
3. **Rate Limiting**: Consider adding rate limiting to prevent abuse
4. **IP Whitelisting**: Optionally whitelist AucWin's IP addresses
5. **Request Validation**: Validate all incoming data before processing
6. **Logging**: Log all integration attempts for audit purposes

---

## Future Enhancements

Possible improvements:
- Webhook callback to AucWin when invoice is paid in CoreCase Book
- Support for partial payments
- Automatic invoice PDF generation
- Invoice status synchronization
- Retry mechanism for failed syncs
- Bulk sync for existing contracts

---

## Support

For issues or questions:
- AucWin Backend: Check `services/corecasebook.service.js`
- CoreCase Book: Check your integration controller
- Email: support@aucwin.ca
