import { getLeadModel } from "../models/tenant/Lead.model.js";
import { getLeadStageModel } from "../models/tenant/LeadStage.model.js";
import { getClientModel } from "../models/tenant/Client.model.js";
import { getActivityModel } from "../models/tenant/Activity.model.js";
import { getUserModel } from "../models/tenant/User.model.js";
import { getContractModel } from "../models/tenant/Contract.model.js";
import { EMAIL_RE, digits } from "../models/tenant/Lead.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";
import {
  bad,
  forbidden,
  idParam,
  oid,
  pick,
  blankToNull,
  escapeRegex,
  sameId,
  json,
} from "../utils/http.js";
import {
  isAdmin,
  isSuper,
  scopeFilter,
  canAssignTo,
  stampOwnership,
  loadAccessible,
} from "../services/access.service.js";
import { logActivity } from "../services/activity.service.js";
import { deleteLeadCascade } from "../services/cascade.service.js";
import { emitChange } from "../utils/realtime.js";
import { masterKeySet } from "../utils/masters.js";
import { sendToCorecaseBook } from "../services/corecasebook.service.js";
import config from "../config/index.js";

const FIELDS = [
  "name",
  "phone",
  "email",
  "company",
  "address",
  "source",
  "source_dataset",
  "status",
  "estimated_value",
  "notes",
  "assigned_to",
];
const TEXT = ["phone", "email", "company", "address", "notes"];
const SORTABLE = [
  "created_at",
  "updated_at",
  "name",
  "status",
  "source",
  "estimated_value",
  "company",
  "last_contacted_at",
  "email",
];
const ASSIGNEE = { path: "assignee", select: "full_name" };
const SHARED = { path: "shared_with", select: "full_name" };

// ── Stage helpers ────────────────────────────────────────────────────────────
async function stageKeySet(db, ws) {
  const LeadStage = getLeadStageModel(db);
  const rows = await LeadStage.find({ workspace_id: ws }).select("key").lean();
  return new Set(rows.map((r) => r.key));
}
async function defaultStageKey(db, ws) {
  const LeadStage = getLeadStageModel(db);
  const s =
    (await LeadStage.findOne({ workspace_id: ws, role: "new" })
      .select("key")
      .lean()) ||
    (await LeadStage.findOne({ workspace_id: ws })
      .sort({ position: 1 })
      .select("key")
      .lean());
  return s ? s.key : "new_lead";
}
async function wonStageKey(db, ws) {
  const LeadStage = getLeadStageModel(db);
  const s = await LeadStage.findOne({ workspace_id: ws, role: "won" })
    .select("key")
    .lean();
  return s ? s.key : "sale_done";
}

export function searchFilter(search, fields) {
  const s = String(search || "").trim();
  if (!s) return {};
  const re = new RegExp(escapeRegex(s), "i");
  return { $or: fields.map((f) => ({ [f]: re })) };
}

// ── Centralized filter builder (for consistency across list/bulk ops) ────────
const NO_PHONE = {
  $or: [
    { phone_digits: { $in: [null, ""] } },
    { phone_digits: { $exists: false } },
  ],
};
const NO_EMAIL = {
  $or: [{ email: { $in: [null, ""] } }, { email: { $exists: false } }],
};
const truthy = (v) => v === true || v === "1" || v === "true";

export function buildLeadAnd(user, p = {}) {
  const and = [
    scopeFilter(user),
    searchFilter(p.search, ["name", "email", "phone", "company"]),
  ];
  if (p.status) and.push({ status: p.status });
  if (p.source) and.push({ source: p.source });
  if (p.source_dataset) and.push({ source_dataset: p.source_dataset });
  if (truthy(p.no_phone)) and.push(NO_PHONE);
  if (truthy(p.no_email)) and.push(NO_EMAIL);
  if (truthy(p.has_phone))
    and.push({ phone_digits: { $nin: [null, ""], $exists: true } });
  if (truthy(p.has_email))
    and.push({ email: { $nin: [null, ""], $exists: true } });
  if (truthy(p.never_contacted)) and.push({ last_contacted_at: null });
  if (truthy(p.contacted)) and.push({ last_contacted_at: { $ne: null } });
  if (truthy(p.converted)) and.push({ converted_client_id: { $ne: null } });
  if (p.created_by) {
    const cid = oid(p.created_by);
    if (cid) and.push({ created_by: cid });
  }
  // Date range
  const df = p.date_from ? new Date(p.date_from) : null;
  if (df && !Number.isNaN(+df)) and.push({ created_at: { $gte: df } });
  const dt = p.date_to ? new Date(p.date_to) : null;
  if (dt && !Number.isNaN(+dt)) {
    dt.setHours(23, 59, 59, 999);
    and.push({ created_at: { $lte: dt } });
  }
  // Updated range
  const uf = p.updated_from ? new Date(p.updated_from) : null;
  if (uf && !Number.isNaN(+uf)) and.push({ updated_at: { $gte: uf } });
  const ut = p.updated_to ? new Date(p.updated_to) : null;
  if (ut && !Number.isNaN(+ut)) {
    ut.setHours(23, 59, 59, 999);
    and.push({ updated_at: { $lte: ut } });
  }
  // Value range
  if (
    p.min_value !== undefined &&
    p.min_value !== "" &&
    !Number.isNaN(Number(p.min_value))
  )
    and.push({ estimated_value: { $gte: Number(p.min_value) } });
  if (
    p.max_value !== undefined &&
    p.max_value !== "" &&
    !Number.isNaN(Number(p.max_value))
  )
    and.push({ estimated_value: { $lte: Number(p.max_value) } });
  // Assignment
  if (p.assigned_to === "unassigned") {
    and.push({ assigned_to: null });
  } else if (p.assigned_to) {
    const aid = oid(p.assigned_to);
    and.push({
      $or: [{ assigned_to: aid }, { shared_with: aid }, { created_by: aid }],
    });
  }
  return and;
}

function clean(body, u) {
  const d = blankToNull(pick(body, [...FIELDS, "department_id"]), TEXT);
  if (!isSuper(u)) delete d.department_id;
  else if ("department_id" in d) d.department_id = oid(d.department_id);
  if ("assigned_to" in d) d.assigned_to = oid(d.assigned_to);
  if ("estimated_value" in d)
    d.estimated_value = Number(d.estimated_value) || 0;
  if ("name" in d) d.name = String(d.name || "").trim();
  return d;
}

async function resolveShared(db, u, body, primaryId) {
  if (!("shared_with" in body)) return undefined;
  const raw = Array.isArray(body.shared_with) ? body.shared_with : [];
  const ids = [...new Set(raw.map((x) => (x && x.id) || x).map(String))]
    .map(oid)
    .filter(Boolean)
    .filter((id) => !primaryId || String(id) !== String(primaryId));
  const ok = [];
  for (const id of ids) {
    if (!(await canAssignTo(db, u, id)))
      throw forbidden("You cannot share this lead with that person.");
    ok.push(id);
  }
  return ok;
}

// ── Call log helpers ─────────────────────────────────────────────────────────
const CALL_OUTCOMES = new Set(["answered", "not_answered"]);
const fmtDur = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  return m ? `${m}m ${s % 60}s` : `${s}s`;
};

export function callFields(body) {
  const outcome = CALL_OUTCOMES.has(body.outcome) ? body.outcome : null;
  let dur = Number(body.duration_seconds);
  if (!Number.isFinite(dur) || dur < 0) dur = 0;
  if (outcome !== "answered") dur = outcome === "not_answered" ? 0 : dur;
  let title = "Outbound call";
  if (outcome === "answered")
    title = dur
      ? `Outbound call — Answered (${fmtDur(dur)})`
      : "Outbound call — Answered";
  else if (outcome === "not_answered") title = "Outbound call — Not answered";
  return {
    title,
    metadata: { outcome, duration_seconds: outcome === "answered" ? dur : 0 },
  };
}

// ── Controllers ──────────────────────────────────────────────────────────────
export const getLeads = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const q = req.query;
  const page = Math.max(0, Number(q.page) || 0);
  const size = Math.min(500, Math.max(1, Number(q.pageSize) || 25));
  const and = buildLeadAnd(req.user, q);
  const filter = { $and: and };
  const sortField = SORTABLE.includes(q.sort) ? q.sort : "created_at";
  const [rows, count] = await Promise.all([
    Lead.find(filter)
      .sort({ [sortField]: q.dir === "asc" ? 1 : -1, _id: -1 })
      .skip(page * size)
      .limit(size)
      .select("-notes -address")
      .populate(ASSIGNEE)
      .populate(SHARED),
    page === 0 ? Lead.countDocuments(filter) : Promise.resolve(undefined),
  ]);
  res.json(new apiResponse(200, { rows: rows.map(json), count }));
});

export const exportLeads = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const rows = await Lead.find(scopeFilter(req.user))
    .sort({ created_at: -1 })
    .limit(5000)
    .populate(ASSIGNEE);
  res.json(new apiResponse(200, rows.map(json)));
});

export const bulkAssign = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const { ids, all, filter: f = {}, assigned_to, mode } = req.body || {};
  const target = oid(assigned_to);
  if (!target)
    return res
      .status(400)
      .json(new apiResponse(400, null, "Pick an agent to assign to."));
  if (mode !== "transfer" && mode !== "share")
    return res
      .status(400)
      .json(new apiResponse(400, null, "Invalid assign mode."));
  if (!(await canAssignTo(req.db, req.user, target)))
    return res
      .status(403)
      .json(
        new apiResponse(403, null, "You cannot assign leads to that person."),
      );

  let and;
  if (all) {
    and = buildLeadAnd(req.user, f);
  } else {
    const list = (Array.isArray(ids) ? ids : []).map(oid).filter(Boolean);
    if (!list.length)
      return res
        .status(400)
        .json(new apiResponse(400, null, "No leads selected."));
    and = [scopeFilter(req.user), { _id: { $in: list } }];
  }

  let result;
  if (mode === "transfer") {
    result = await Lead.updateMany(
      { $and: and },
      { $set: { assigned_to: target }, $pull: { shared_with: target } },
    );
  } else {
    const fa = await Lead.updateMany(
      { $and: [...and, { assigned_to: null }] },
      { $set: { assigned_to: target }, $pull: { shared_with: target } },
    );
    const ca = await Lead.updateMany(
      {
        $and: [
          ...and,
          { assigned_to: { $ne: null } },
          { assigned_to: { $ne: target } },
        ],
      },
      { $addToSet: { shared_with: target } },
    );
    result = {
      modifiedCount: (fa.modifiedCount ?? 0) + (ca.modifiedCount ?? 0),
    };
  }
  emitChange("leads");
  res.json(new apiResponse(200, { modified: result.modifiedCount ?? 0 }));
});

export const bulkDeleteLeads = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const { ids, all, filter: f = {} } = req.body || {};

  let and;
  if (all) {
    and = buildLeadAnd(req.user, f);
  } else {
    const list = (Array.isArray(ids) ? ids : []).map(oid).filter(Boolean);
    if (!list.length)
      return res
        .status(400)
        .json(new apiResponse(400, null, "No leads selected."));
    and = [scopeFilter(req.user), { _id: { $in: list } }];
  }

  const result = await Lead.deleteMany({ $and: and });
  emitChange("leads");
  res.json(
    new apiResponse(200, { ok: true, deleted: result.deletedCount ?? 0 }),
  );
});

export const importLeads = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const Activity = getActivityModel(req.db);
  const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
  if (rows.length > 5000)
    return res
      .status(400)
      .json(new apiResponse(400, null, "Import at most 5000 rows at a time"));
  const me = req.user,
    ws = me.workspace_id;
  const stageKeys = await stageKeySet(req.db, ws);
  const defKey = await defaultStageKey(req.db, ws);
  const sourceKeys = await masterKeySet(req.db, ws, "lead_source");
  const dataset =
    String(req.body.dataset_name || "")
      .trim()
      .slice(0, 160) || null;
  const wantedIds = [
    ...new Set(
      rows
        .map((r) => oid(r.assigned_to))
        .filter(Boolean)
        .map(String),
    ),
  ];
  const User = getUserModel(req.db);
  const users = wantedIds.length
    ? await User.find({ _id: { $in: wantedIds }, workspace_id: ws })
        .select("department_id role")
        .lean()
    : [];
  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const canAssign = (target) => {
    const u = target && userMap.get(String(target));
    if (!u) return false;
    if (me.role === "super_admin") return true;
    if (sameId(target, me._id)) return true;
    if (me.role === "admin")
      return (
        u.department_id != null && sameId(u.department_id, me.department_id)
      );
    return false;
  };
  const docs = [];
  for (const r of rows) {
    const name = String(r.name || "")
      .trim()
      .slice(0, 200);
    if (!name) continue;
    let assigned = oid(r.assigned_to);
    if (assigned && !canAssign(assigned)) assigned = null;
    if (me.role === "employee") assigned = me._id;
    const au = assigned ? userMap.get(String(assigned)) : null;
    let email = r.email ? String(r.email).trim() : null;
    if (email && !EMAIL_RE.test(email)) email = null;
    const phone = r.phone || null;
    docs.push({
      workspace_id: ws,
      name,
      phone,
      phone_digits: digits(phone),
      email,
      company: r.company || null,
      address: r.address || null,
      source: sourceKeys.has(r.source) ? r.source : "other",
      source_dataset:
        dataset ||
        String(r.source_dataset || "")
          .trim()
          .slice(0, 160) ||
        null,
      status: stageKeys.has(r.status) ? r.status : defKey,
      estimated_value:
        Number(r.estimated_value) > 0 ? Number(r.estimated_value) : 0,
      notes: r.notes || null,
      assigned_to: assigned,
      department_id: (au && au.department_id) || me.department_id || null,
      created_by: me._id,
    });
  }
  let inserted = [];
  if (docs.length) {
    try {
      inserted = await Lead.insertMany(docs, { ordered: false });
    } catch (e) {
      inserted = e.insertedDocs || [];
      if (!inserted.length && !e.insertedDocs) throw e;
    }
  }
  if (inserted.length)
    await Activity.insertMany(
      inserted.map((lead) => ({
        workspace_id: lead.workspace_id,
        lead_id: lead._id,
        type: "created",
        title: "Lead created",
        user_id: me._id,
        department_id: lead.department_id,
      })),
      { ordered: false },
    );
  emitChange("leads");
  emitChange("activities");
  res.status(201).json(new apiResponse(201, { count: inserted.length }));
});

export const getLeadById = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const lead = await loadAccessible(Lead, req.user, idParam(req.params.id));
  await lead.populate(ASSIGNEE);
  await lead.populate(SHARED);
  res.json(new apiResponse(200, json(lead)));
});

export const createLead = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const data = clean(req.body, req.user);
  if (!data.name)
    return res.status(400).json(new apiResponse(400, null, "Name is required"));
  if (data.status) {
    const keys = await stageKeySet(req.db, req.user.workspace_id);
    if (!keys.has(data.status))
      return res
        .status(400)
        .json(new apiResponse(400, null, "Unknown lead stage."));
  } else data.status = await defaultStageKey(req.db, req.user.workspace_id);
  if (
    data.assigned_to &&
    !(await canAssignTo(req.db, req.user, data.assigned_to))
  )
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "You cannot assign this lead to that person.",
        ),
      );
  await stampOwnership(req.db, req.user, data);
  const shared = await resolveShared(
    req.db,
    req.user,
    req.body,
    data.assigned_to,
  );
  if (shared !== undefined) data.shared_with = shared;
  const lead = await Lead.create(data);
  await logActivity(req.db, {
    lead_id: lead._id,
    type: "created",
    title: "Lead created",
    user_id: lead.created_by,
    department_id: lead.department_id,
  });
  emitChange("leads");
  await lead.populate(ASSIGNEE);
  await lead.populate(SHARED);
  res.status(201).json(new apiResponse(201, json(lead)));
});

export const updateLead = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const lead = await loadAccessible(Lead, req.user, idParam(req.params.id));
  const data = clean(req.body, req.user);
  if ("name" in data && !data.name)
    return res.status(400).json(new apiResponse(400, null, "Name is required"));
  if ("status" in data && data.status) {
    const keys = await stageKeySet(req.db, req.user.workspace_id);
    if (!keys.has(data.status))
      return res
        .status(400)
        .json(new apiResponse(400, null, "Unknown lead stage."));
  }
  const old = { status: lead.status, assigned_to: lead.assigned_to };
  if (
    "assigned_to" in data &&
    !sameId(data.assigned_to, lead.assigned_to) &&
    !(await canAssignTo(req.db, req.user, data.assigned_to))
  )
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "You cannot assign this lead to that person.",
        ),
      );
  lead.set(data);
  const shared = await resolveShared(
    req.db,
    req.user,
    req.body,
    lead.assigned_to,
  );
  if (shared !== undefined) lead.shared_with = shared;
  await lead.save();
  if ("status" in data && data.status !== old.status)
    await logActivity(req.db, {
      lead_id: lead._id,
      type: "status_change",
      title: `Status changed from ${old.status} to ${lead.status}`,
      metadata: { from: old.status, to: lead.status },
      user_id: req.user._id,
      department_id: lead.department_id,
    });
  if ("assigned_to" in data && !sameId(old.assigned_to, lead.assigned_to))
    await logActivity(req.db, {
      lead_id: lead._id,
      type: "assignment",
      title: "Lead reassigned",
      metadata: {
        from: old.assigned_to ? String(old.assigned_to) : null,
        to: lead.assigned_to ? String(lead.assigned_to) : null,
      },
      user_id: req.user._id,
      department_id: lead.department_id,
    });

  // ✅ CoreCase Book Integration: Sync when stage = "Contract and Invoice Sent" (stanstead only)
  const workspaceSubdomain = (
    req.workspace?.subdomain ||
    req.headers["x-workspace-id"] ||
    ""
  )
    .toLowerCase()
    .trim();
  let aucbillResult = null;

  try {
    if (
      "status" in data &&
      data.status !== old.status &&
      workspaceSubdomain === "stanstead"
    ) {
      const triggerStages = [
        "contract_and_invoice_sent",
        "contract_sent",
        "invoice_sent",
      ];

      if (triggerStages.includes(data.status.toLowerCase())) {
        // Check if already synced — but allow re-sync if a NEW signed contract exists
        const Contract = getContractModel(req.db);
        const latestSignedContract = await Contract.findOne({
          lead_id: lead._id,
          workspace_id: lead.workspace_id,
          status: "signed",
        })
          .sort({ created_at: -1 })
          .select("_id")
          .lean();

        const alreadySynced = lead.aucbill_synced && lead.aucbill_contract_id;
        const hasNewContract =
          latestSignedContract &&
          (!lead.aucbill_contract_id ||
            String(latestSignedContract._id) !==
              String(lead.aucbill_contract_id));

        if (alreadySynced && !hasNewContract) {
          // Already synced with same contract — skip and inform user
          aucbillResult = { already_sent: true };
          console.log(
            `[CoreCase Book] ⏭️ Lead ${lead._id} already invoiced for contract ${lead.aucbill_contract_id}. Skipping.`,
          );
        } else {
          // Fire-and-forget: respond fast, sync in background
          syncLeadToCoreCaseBook(req.db, lead).catch((err) => {
            console.error(
              `[CoreCase Book] ❌ Background sync failed for lead ${lead._id}:`,
              err.message,
            );
          });
          aucbillResult = {
            invoice_sent: true,
            is_new_contract: hasNewContract,
          };
        }
      }
    }
  } catch (aucbillErr) {
    // Never let CoreCase Book errors break the stage change
    console.error(
      `[CoreCase Book] ❌ Error in sync check:`,
      aucbillErr.message,
    );
  }

  emitChange("leads");
  await lead.populate(ASSIGNEE);
  await lead.populate(SHARED);
  const responseData = json(lead);
  // Include CoreCase Book invoice status in response
  if (aucbillResult?.already_sent) {
    responseData.aucbill_already_sent = true;
  }
  if (aucbillResult?.invoice_sent) {
    responseData.aucbill_invoice_sent = true;
  }
  res.json(new apiResponse(200, responseData));
});

export const deleteLead = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  if (!isAdmin(req.user))
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "You do not have permission to delete this lead.",
        ),
      );
  const lead = await loadAccessible(Lead, req.user, idParam(req.params.id));
  await deleteLeadCascade(req.db, lead._id);
  emitChange("leads");
  emitChange("follow_ups");
  emitChange("documents");
  res.json(new apiResponse(200, { count: 1 }));
});

export const convertLead = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const Client = getClientModel(req.db);
  const lead = await loadAccessible(Lead, req.user, idParam(req.params.id));
  if (lead.converted_client_id)
    return res
      .status(400)
      .json(new apiResponse(400, null, "Lead has already been converted"));
  const cv = req.body.contract_value;
  const client = await Client.create({
    workspace_id: lead.workspace_id,
    lead_id: lead._id,
    name: lead.name,
    phone: lead.phone,
    email: lead.email,
    company: lead.company,
    address: lead.address,
    service_name: req.body.service_name || null,
    contract_value:
      cv !== undefined && cv !== null && cv !== "" && !Number.isNaN(Number(cv))
        ? Number(cv)
        : lead.estimated_value,
    notes: lead.notes,
    assigned_to: lead.assigned_to,
    department_id: lead.department_id,
    created_by: req.user._id,
  });
  const won = await wonStageKey(req.db, req.user.workspace_id);
  const updated = await Lead.findOneAndUpdate(
    { _id: lead._id, converted_client_id: null },
    { $set: { status: won, converted_client_id: client._id } },
    { new: true },
  );
  if (!updated) {
    await Client.deleteOne({ _id: client._id });
    return res
      .status(400)
      .json(new apiResponse(400, null, "Lead has already been converted"));
  }
  if (lead.status !== won)
    await logActivity(req.db, {
      lead_id: lead._id,
      type: "status_change",
      title: `Status changed from ${lead.status} to ${won}`,
      metadata: { from: lead.status, to: won },
      user_id: req.user._id,
      department_id: lead.department_id,
    });
  await logActivity(req.db, {
    lead_id: lead._id,
    client_id: client._id,
    type: "converted",
    title: "Lead converted to client",
    user_id: req.user._id,
    department_id: lead.department_id,
  });
  emitChange("leads");
  emitChange("clients");
  res.json(new apiResponse(200, json(client)));
});

export const logCall = asyncHandler(async (req, res) => {
  const Lead = getLeadModel(req.db);
  const lead = await loadAccessible(Lead, req.user, idParam(req.params.id));
  const { title, metadata } = callFields(req.body);
  await logActivity(req.db, {
    lead_id: lead._id,
    type: "call",
    title,
    metadata,
    user_id: req.user._id,
    department_id: lead.department_id,
    workspace_id: lead.workspace_id,
  });
  lead.last_contacted_at = new Date();
  await lead.save();
  emitChange("leads");
  res.json(new apiResponse(200, { ok: true }));
});

// ── CoreCase Book Sync Helper ────────────────────────────────────────────────
/**
 * Sync lead data to CoreCase Book for automatic invoice generation
 * @param {Object} db - Database connection
 * @param {Object} lead - Lead document
 */
async function syncLeadToCoreCaseBook(db, lead) {
  try {
    // Check if CoreCase Book integration is enabled
    if (!config.corecaseBook.enabled) {
      console.log(
        `[CoreCase Book] Integration is not enabled. Skipping sync for lead ${lead._id}`,
      );
      return;
    }

    console.log(
      `[CoreCase Book] 🔄 Syncing lead ${lead._id} (${lead.name}) to CoreCase Book...`,
    );

    // Get CoreCase Book configuration
    const corecaseApiUrl = config.corecaseBook.apiUrl;
    const corecaseApiKey = config.corecaseBook.apiKey;

    if (!corecaseApiUrl || !corecaseApiKey) {
      throw new Error(
        "CoreCase Book API configuration missing. Please set CORECASEBOOK_API_URL and CORECASEBOOK_API_KEY",
      );
    }

    // Look up the latest contract for this lead to get the cost
    const Contract = getContractModel(db);
    const contract = await Contract.findOne({
      lead_id: lead._id,
      workspace_id: lead.workspace_id,
    })
      .sort({ created_at: -1 })
      .lean();

    // Extract cost from contract fields
    // Priority: professional_fees + government_fees (total of both) → fee_amount → estimated_value
    // Helper: strip currency symbols/text (e.g. "CAD $34" → "34") before parsing
    const toNum = (v) =>
      parseFloat(String(v || "").replace(/[^0-9.\-]/g, "")) || 0;

    let contractCost = 0;
    if (contract?.fields) {
      const f = contract.fields;
      const profFees = toNum(f.professional_fees);
      const govFees = toNum(f.government_fees);
      // If both fee types exist, add them together for total cost
      if (profFees || govFees) {
        contractCost = profFees + govFees;
      }
      // Fall back to fee_amount if no professional/government fees
      if (!contractCost && f.fee_amount) {
        contractCost = toNum(f.fee_amount);
      }
    }
    // Fall back to lead's estimated_value if no contract fees found
    if (!contractCost) {
      contractCost = toNum(lead.estimated_value);
    }

    // Build separate line items for the invoice
    const lineItems = [];
    if (contract?.fields) {
      const f = contract.fields;
      const profFees = toNum(f.professional_fees);
      const govFees = toNum(f.government_fees);
      const feeAmt = toNum(f.fee_amount);

      if (profFees) {
        lineItems.push({
          name: "Professional Fees + Total including tax",
          amount: profFees,
        });
      }
      if (govFees) {
        lineItems.push({
          name: "Government Application fees paid by the client",
          amount: govFees,
        });
      }
      // For Initial Consultation contract (single fee_amount, no prof/gov fees)
      if (!profFees && !govFees && feeAmt) {
        lineItems.push({ name: "Consultation Fee", amount: feeAmt });
      }
    }
    // Fallback to estimated_value if no contract fees
    if (lineItems.length === 0 && contractCost > 0) {
      lineItems.push({
        name: "Immigration Consulting Services",
        amount: contractCost,
      });
    }

    // Prepare lead data with contract cost (use _doc to get raw Mongoose data with _id)
    const leadData = {
      ...(lead._doc || lead),
      contract_value: contractCost,
      contract_id: contract?._id,
      line_items: lineItems,
    };

    // Send lead data to CoreCase Book
    const result = await sendToCorecaseBook(
      leadData,
      corecaseApiUrl,
      corecaseApiKey,
    );

    if (result.success) {
      // Update lead with CoreCase Book sync status (NOT corecase_synced — that's for the Move to CoreCase button)
      const Lead = getLeadModel(db);
      await Lead.findByIdAndUpdate(lead._id, {
        aucbill_synced: true,
        aucbill_synced_at: new Date(),
        aucbill_invoice_id: result.data?.invoice_id || result.data?.id || null,
        aucbill_contract_id: contract?._id || null,
      });

      console.log(
        `[CoreCase Book] ✅ Successfully synced lead ${lead._id}. Invoice ID: ${result.data?.invoice_id || "N/A"}`,
      );

      // Log activity
      await logActivity(db, {
        lead_id: lead._id,
        type: "aucbill_synced",
        title: "Invoice generated and sent to client via CoreCase Book",
        metadata: {
          invoice_id: result.data?.invoice_id || null,
          invoice_number: result.data?.invoice_number || null,
        },
        user_id: lead.assigned_to || lead.created_by,
        department_id: lead.department_id,
      });
    } else {
      // Log failure
      console.error(
        `[CoreCase Book] ❌ Failed to sync lead ${lead._id}:`,
        result.error,
      );

      // Update lead with failure status
      const Lead = getLeadModel(db);
      await Lead.findByIdAndUpdate(lead._id, {
        aucbill_synced: false,
        aucbill_sync_error: result.error,
        aucbill_sync_attempted_at: new Date(),
      });

      throw new Error(result.error);
    }
  } catch (error) {
    console.error(
      `[CoreCase Book] ❌ Exception while syncing lead ${lead._id}:`,
      error.message,
    );

    // Update lead with error (NOT corecase_synced — that's for Move to CoreCase button)
    const Lead = getLeadModel(db);
    await Lead.findByIdAndUpdate(lead._id, {
      aucbill_synced: false,
      aucbill_sync_error: error.message,
      aucbill_sync_attempted_at: new Date(),
    });

    throw error;
  }
}
