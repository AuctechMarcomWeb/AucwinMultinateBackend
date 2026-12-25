# Backend Comparison Report

## Overview
Comparing **Aucwin-backend** (single-tenant) with **AucwinMultinateBackend** (multi-tenant)

---

## 📊 Structure Comparison

### Routes
**Aucwin-backend**: 15 route files
**AucwinMultinateBackend**: 24 route files

### Controllers  
**Aucwin-backend**: 24 controller files
**AucwinMultinateBackend**: 24 controller files

### Status: ✅ Controllers are aligned

---

## 🔍 Route Mapping

| Aucwin-backend | AucwinMultinateBackend | Status |
|---|---|---|
| auth.js | auth.routes.js | ✅ Present |
| chat.js | chat.routes.js | ✅ Present |
| clients.js | client.routes.js | ✅ Present |
| leads.js | lead.routes.js | ✅ Present |
| followups.js | followup.routes.js | ✅ Present |
| tasks.js | task.routes.js | ✅ Present |
| integrations.js | integration.routes.js | ✅ Present |
| webhooks.js | webhook.routes.js | ✅ Present |
| workspace.js | workspace.routes.js | ✅ Present |
| platform.js | platform.routes.js | ✅ Present |
| team.js | team.routes.js | ✅ Present |
| records.js | record.routes.js | ✅ Present |
| lead-stages.js | leadStage.routes.js | ✅ Present |
| masters.js | master.routes.js | ✅ Present |
| **data-sources.js** | ❌ **MISSING** | Need to add |

---

## ❌ Missing Features in AucwinMultinateBackend

### 1. Data Sources Route
**File**: `routes/data-sources.js` (needs to be created as `dataSource.routes.js`)

**Functionality**:
- GET `/api/data-sources`
- Returns lead counts grouped by:
  - Source (facebook, website, referral, etc.)
  - Imported dataset
- Provides statistics:
  - Total leads
  - Qualified leads
  - Converted leads
  - Unassigned leads

### 2. Reports Endpoints (in team.js)
**Endpoints**:
- GET `/api/reports/agent-outreach` - Agent performance report
- GET `/api/reports/calls` - Team call logs (paginated)
- GET `/api/reports/my-calls` - User's own calls

**Note**: These are already in `team.routes.js` but need to verify

---

## 🔧 Action Items

### Priority 1: Add Data Sources Route
1. Create `controllers/dataSource.controller.js`
2. Create `routes/dataSource.routes.js`
3. Register in `index.js`

### Priority 2: Verify Reports Routes
1. Check if reports endpoints exist in `team.routes.js`
2. If missing, extract from Aucwin-backend's `team.js`
3. Create separate `reports.routes.js` if needed

---

## 📝 Implementation Notes

### Data Sources Implementation
```javascript
// Should aggregate leads by:
// 1. Source field
// 2. source_dataset field (for bulk imports)
// 
// Return structure:
{
  sources: [
    { source: "facebook", total: 150, qualified: 45, converted: 20, unassigned: 10 },
    { source: "website", total: 80, qualified: 30, converted: 15, unassigned: 5 }
  ],
  datasets: [
    { 
      source: "upload", 
      dataset_name: "jan-2024-leads.csv",
      total: 500,
      qualified: 120,
      converted: 50,
      unassigned: 200,
      last_imported_at: "2024-01-15T10:30:00.000Z"
    }
  ],
  total_leads: 230
}
```

### Multi-tenant Considerations
- Use `req.db` (workspace-specific database)
- Apply workspace filter via `getLeadModel(req.db)`
- Use `scopeFilter(req.user)` for department/role restrictions

---

## ✅ Next Steps

1. **Copy data-sources.js logic** from Aucwin-backend
2. **Adapt for multi-tenant** (use req.db instead of global Lead model)
3. **Test with workspace context**
4. **Verify reports endpoints** in team.routes.js

---

Generated: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
