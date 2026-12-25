# Contract Viewing Error Fix

## Problem
The error "Unable to load contract - Unexpected token '<'. '<!DOCTYPE'... is not valid JSON" occurred because:

1. The frontend/AJAX calls expected JSON responses
2. We changed the backend to return HTML
3. JavaScript tried to parse HTML as JSON and failed

## Solution
Separated the endpoints into two distinct routes:

### Route Structure

**For HTML Viewing (Browser):**
```
GET /api/contract/view/:workspace/:token
```
- Returns: Full HTML page with two-column layout
- Used by: Email links, direct browser access
- Response: HTML document

**For JSON Data (API/Frontend):**
```
GET /api/contract/sign/:workspace/:token
```
- Returns: JSON contract data
- Used by: Frontend applications, AJAX calls
- Response: JSON object

**For Signature Submission:**
```
POST /api/contract/sign/:workspace/:token
```
- Accepts: JSON signature data
- Returns: JSON success/error response

---

## Changes Made

### 1. Routes (`routes/contract.public.routes.js`)

**Before:**
```javascript
router.get('/sign/:workspace/:token', resolveWorkspace, viewContractForSigning);
router.post('/sign/:workspace/:token', resolveWorkspace, submitSignature);
```

**After:**
```javascript
router.get('/view/:workspace/:token', resolveWorkspace, viewContractForSigning);
router.get('/sign/:workspace/:token', resolveWorkspace, getContractData);
router.post('/sign/:workspace/:token', resolveWorkspace, submitSignature);
```

### 2. Controller (`controllers/contract.controller.js`)

**Added new function:**
```javascript
export const getContractData = asyncHandler(async (req, res) => {
  // ... Returns JSON data for API consumers
  res.json({
    success: true,
    data: {
      status: contract.status,
      template: contract.template,
      fields: contract.fields,
      sent_at: contract.sent_at,
    },
  });
});
```

**Updated existing function:**
- `viewContractForSigning()` - Now returns HTML page (unchanged functionality)
- Updated email link generation to use `/view/` instead of `/sign/`

### 3. Email Templates

**Updated signing URL in `sendContract()`:**
```javascript
const signingUrl = `${config.webAppUrl}/contract/view/${wsSubdomain}/${signingToken}`;
```

---

## URL Examples

### Old (Broken)
```
Email link: https://app.example.com/contract/sign/stanstead/abc123...
Result: JSON parsing error
```

### New (Working)
```
HTML View: https://app.example.com/contract/view/stanstead/abc123...
API Data:  https://app.example.com/contract/sign/stanstead/abc123...
Submit:    POST https://app.example.com/contract/sign/stanstead/abc123...
```

---

## Usage

### For Email Recipients (Clients)
- Click link in email → Opens `/view/` route
- See beautiful two-column layout
- Sign contract inline
- Submit signature

### For Frontend Developers
- GET `/sign/` → Receives JSON data
- Build custom UI
- POST `/sign/` → Submit signature

---

## Testing

### Test HTML View
```bash
# Should show HTML page
curl http://localhost:5173/api/contract/view/stanstead/TOKEN_HERE
```

### Test JSON API
```bash
# Should return JSON
curl http://localhost:5173/api/contract/sign/stanstead/TOKEN_HERE
```

### Test Submission
```bash
# Should accept signature
curl -X POST http://localhost:5173/api/contract/sign/stanstead/TOKEN_HERE \
  -H "Content-Type: application/json" \
  -d '{"signature_data":"John Doe","sign_method":"typed"}'
```

---

## Backwards Compatibility

**Breaking Change:** Yes
- Old `/sign/` GET requests now return JSON instead of HTML
- Email links automatically updated to use `/view/`

**Migration:**
1. All new emails will use `/view/` automatically
2. Old email links with `/sign/` will still work but show JSON data
3. Clients can manually change `sign` to `view` in URL if needed

**Recommendation:**
- Resend contracts that haven't been signed yet
- Old signed contracts are unaffected

---

## Error Handling

### Invalid Token
```
HTML: Shows error page
JSON: {"success": false, "message": "Contract not found"}
```

### Cancelled Contract
```
HTML: Shows cancellation page
JSON: {"success": false, "message": "Contract cancelled"}
```

### Already Signed
```
HTML: Shows success page with signed date
JSON: {"success": true, "data": {"status": "signed", ...}}
```

---

## Benefits

✅ **Clear Separation**: HTML rendering vs API data  
✅ **No Conflicts**: Both use cases work independently  
✅ **Better UX**: Email recipients get beautiful HTML page  
✅ **API Friendly**: Developers can still build custom UIs  
✅ **Future Proof**: Easy to add more endpoints if needed  

---

## Next Steps

1. ✅ Test the `/view/` route in browser
2. ✅ Verify email links work
3. ✅ Test signature submission
4. ✅ Check mobile responsiveness
5. ⬜ Update frontend if needed to use `/sign/` for JSON
6. ⬜ Resend any pending contracts (optional)

---

**Fixed:** December 21, 2026  
**Issue:** JSON parsing error  
**Solution:** Separate HTML and JSON endpoints  
