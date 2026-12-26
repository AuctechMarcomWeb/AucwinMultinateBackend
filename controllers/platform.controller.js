/**
 * Platform controller — owner-only company management.
 * Creates new workspaces with their own dedicated MongoDB database.
 */
import bcrypt from "bcryptjs";
import Workspace from "../models/schemas/Workspace.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";
import { bad, forbidden, notFound, idParam } from "../utils/http.js";
import { getTenantDB } from "../utils/dbManager.js";
import { registerWorkspaceModels } from "../utils/registerWorkspaceModels.js";
import { seedStagesForWorkspace } from "../utils/stages.js";
import { seedMastersForWorkspace } from "../utils/masters.js";
import { getUserModel } from "../models/tenant/User.model.js";
import { signToken } from "../middleware/auth.js";
import {
  checkEmailAvailability,
  registerEmail,
} from "../utils/emailRegistry.js";

/** Guard — platform owner OR super_admin can manage companies. */
export const requireOwner = (req, _res, next) => {
  if (!req.user) return next(forbidden("Authentication required."));
  if (req.user.is_owner === true || req.user.role === "super_admin")
    return next();
  return next(forbidden("Only the owner or super admin can manage companies."));
};

// GET /api/platform/companies   OR   GET /api/platform
export const getCompanies = asyncHandler(async (req, res) => {
  const {
    search,
    isActive,
    software,
    page = 1,
    limit = 10,
    isPagination,
  } = req.query;

  const filter = {};
  if (search) filter.name = { $regex: search, $options: "i" };
  if (software) filter.software = software;
  if (isActive !== undefined && isActive !== null && isActive !== "")
    filter.is_active = isActive === "true" || isActive === true;

  const usePagination = isPagination === "true" || isPagination === true;
  const pageNum = Math.max(1, parseInt(page) || 1);
  const limitNum = Math.max(1, parseInt(limit) || 10);

  const [workspaces, total] = usePagination
    ? await Promise.all([
        Workspace.find(filter)
          .sort({ created_at: -1 })
          .skip((pageNum - 1) * limitNum)
          .limit(limitNum)
          .lean(),
        Workspace.countDocuments(filter),
      ])
    : [await Workspace.find(filter).sort({ created_at: -1 }).lean(), null];

  // 🔥 Get users count for each workspace from EmailRegistry
  const EmailRegistry = (await import("../models/schemas/EmailRegistry.js"))
    .default;
  const workspaceIds = workspaces.map((w) => w._id);

  const usersCounts = await EmailRegistry.aggregate([
    { $match: { workspace_id: { $in: workspaceIds }, is_active: true } },
    { $group: { _id: "$workspace_id", count: { $sum: 1 } } },
  ]);

  const countsMap = {};
  usersCounts.forEach((item) => {
    countsMap[String(item._id)] = item.count;
  });

  const list = workspaces.map((w) => ({
    id: String(w._id),
    _id: String(w._id),
    name: w.name,
    subdomain: w.subdomain,
    software: w.software || "crm",
    is_active: w.is_active !== false,
    isActive: w.is_active !== false,
    created_at: w.created_at,
    createdAt: w.created_at,
    email: w.email || w.admin_email || null,
    admin_email: w.admin_email || w.email || null,
    full_name: w.full_name || null,
    phone: w.phone || null,
    address: w.address || null,
    website: w.website || null,
    logo: w.logo || null,
    dbUri: w.dbUri || null,
    smtp: {
      host: w.smtp?.host || "",
      port: w.smtp?.port || 587,
      secure: w.smtp?.secure || false,
      user: w.smtp?.user || "",
      from: w.smtp?.from || "",
      has_pass: !!w.smtp?.pass,
    },
    google_calendar: {
      client_id: w.google_calendar?.client_id || "",
      enabled: w.google_calendar?.enabled || false,
      has_client_secret: !!w.google_calendar?.client_secret,
      has_refresh_token: !!w.google_calendar?.refresh_token,
    },
    users_count: countsMap[String(w._id)] || 0, // 🔥 Add users count
    usersCount: countsMap[String(w._id)] || 0, // 🔥 Add users count (camelCase)
  }));

  res.json(
    new apiResponse(
      200,
      usePagination ? { list, total, page: pageNum, limit: limitNum } : list,
    ),
  );
});

// POST /api/platform/companies
// body: { company_name, subdomain, email, password, full_name, software?, db_uri? }
export const createCompany = asyncHandler(async (req, res) => {
  const {
    company_name,
    subdomain,
    email,
    password,
    full_name,
    db_uri,
    software,
  } = req.body || {};

  if (!company_name || !subdomain)
    return res
      .status(400)
      .json(
        new apiResponse(400, null, "company_name and subdomain are required"),
      );

  const cleanSub = String(subdomain)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, "");

  // Which software — crm | hr | school (default crm)
  const cleanSoftware = ["crm", "hr", "school"].includes(software)
    ? software
    : "crm";

  // ── subdomain + software unique ─────────────────────────────
  // Same company CRM ke liye "acme" use kar sakti hai, HR ke liye bhi —
  // alag-alag software workspaces, alag-alag DBs.
  if (await Workspace.exists({ subdomain: cleanSub, software: cleanSoftware }))
    return res
      .status(400)
      .json(
        new apiResponse(
          400,
          null,
          `Subdomain '${cleanSub}' already in use for ${cleanSoftware.toUpperCase()}`,
        ),
      );

  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email).trim()))
    return res
      .status(400)
      .json(new apiResponse(400, null, "A valid admin email is required"));

  if (!password || String(password).length < 8)
    return res
      .status(400)
      .json(
        new apiResponse(
          400,
          null,
          "Admin password must be at least 8 characters",
        ),
      );

  // 🔥 CHECK GLOBAL EMAIL AVAILABILITY
  const emailCheck = await checkEmailAvailability(
    String(email).trim().toLowerCase(),
  );
  if (!emailCheck.available) {
    return res
      .status(400)
      .json(
        new apiResponse(
          400,
          null,
          `Email ${email} is already registered to ${emailCheck.workspace.name}. Please use a different email for the admin account.`,
        ),
      );
  }

  // ── Build DB URI — subdomain = database name (no suffix) ─────────
  // e.g. aucwincrm, testapp, mycompany
  let finalDbUri = db_uri;
  if (!finalDbUri) {
    // Use BASE_DB_URI if set, otherwise extract base from MONGODB_URI
    let baseUri = process.env.BASE_DB_URI;
    if (!baseUri) {
      const mainUri = process.env.MONGODB_URI;
      baseUri = mainUri.substring(0, mainUri.lastIndexOf("/"));
    }
    // Database name = subdomain only (no software suffix)
    finalDbUri = `${baseUri}/${cleanSub}`;
    
    // 🔥 Add authentication parameters from main URI
    const mainUri = process.env.MONGODB_URI;
    if (mainUri && mainUri.includes('?')) {
      // Extract query parameters from main URI
      const params = mainUri.substring(mainUri.indexOf('?'));
      finalDbUri += params;
    } else if (mainUri && (mainUri.includes('authSource') || process.env.NODE_ENV === 'production')) {
      // If main URI has authSource or in production, add default auth params
      finalDbUri += '?authSource=admin&directConnection=true';
    }
  }

  // ── Create workspace in main DB ──────────────────────────────
  const workspace = await Workspace.create({
    name: String(company_name).trim(),
    subdomain: cleanSub,
    dbUri: finalDbUri,
    software: cleanSoftware,
    is_active: true,
    admin_email: String(email).trim().toLowerCase(),
    admin_password: String(password), // Store plain password for display
    email: String(email).trim().toLowerCase(),
    full_name: req.body.full_name ? String(req.body.full_name).trim() : "",
    phone: req.body.phone ? String(req.body.phone).trim() : "",
    address: req.body.address ? String(req.body.address).trim() : "",
    website: req.body.website ? String(req.body.website).trim() : "",
    ...(req.body.logo ? { logo: req.body.logo } : {}),
  });

  // ── Connect workspace DB & register software-specific models ──
  const db = await getTenantDB(finalDbUri);
  registerWorkspaceModels(db, cleanSoftware);

  // ── Create super admin in workspace DB ───────────────────────
  const User = getUserModel(db);
  const superAdmin = await User.create({
    workspace_id: workspace._id,
    email: String(email).trim().toLowerCase(),
    password_hash: await bcrypt.hash(String(password), 10),
    full_name: String(full_name || "").trim() || String(email).split("@")[0],
    role: "super_admin",
    is_active: true,
  });

  // 🔥 REGISTER ADMIN EMAIL IN CENTRAL REGISTRY
  try {
    await registerEmail({
      email: String(email).trim().toLowerCase(),
      workspace_id: workspace._id,
      subdomain: cleanSub,
      software: cleanSoftware,
      user_id: String(superAdmin._id),
      full_name: superAdmin.full_name,
      role: "super_admin",
    });
  } catch (err) {
    console.error("Failed to register admin email in registry:", err);
    // Don't fail company creation, but log the error
  }

  // ── Seed default stages & masters (CRM only) ──────────────────
  if (cleanSoftware === "crm") {
    await seedStagesForWorkspace(db, workspace._id);
    await seedMastersForWorkspace(db, workspace._id);
  }

  res.status(201).json(
    new apiResponse(
      201,
      {
        id: String(workspace._id),
        name: workspace.name,
        subdomain: workspace.subdomain,
        software: workspace.software,
        db_uri: finalDbUri,
        admin_email: superAdmin.email,
      },
      `${cleanSoftware.toUpperCase()} workspace created 🚀 — dedicated DB: ${cleanSub}_${cleanSoftware}`,
    ),
  );
});

// POST /api/platform/check-email
// Check if email is available globally
export const checkEmailGlobal = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
    return res
      .status(400)
      .json(new apiResponse(400, null, "Valid email is required"));
  }

  const check = await checkEmailAvailability(
    String(email).trim().toLowerCase(),
  );

  if (check.available) {
    return res.json(
      new apiResponse(200, {
        available: true,
        message: "Email is available",
      }),
    );
  }

  return res.json(
    new apiResponse(200, {
      available: false,
      registered_to: {
        company: check.workspace.name,
        subdomain: check.workspace.subdomain,
        software: check.workspace.software,
      },
      message: `This email is already registered to ${check.workspace.name}`,
    }),
  );
});

// PATCH /api/platform/companies/:id
export const updateCompany = asyncHandler(async (req, res) => {
  const w = await Workspace.findById(idParam(req.params.id));
  if (!w)
    return res
      .status(404)
      .json(new apiResponse(404, null, "Company not found"));
  const mine = String(w._id) === String(req.user.workspace_id);
  if (mine && req.body.is_active === false)
    return res
      .status(400)
      .json(new apiResponse(400, null, "You cannot suspend your own company."));

  // Update fields
  if (typeof req.body.name === "string" && req.body.name.trim())
    w.name = req.body.name.trim();
  if (typeof req.body.is_active === "boolean") w.is_active = req.body.is_active;
  if (typeof req.body.logo === "string") w.logo = req.body.logo;
  if (typeof req.body.email === "string") w.email = req.body.email.trim();
  if (typeof req.body.full_name === "string")
    w.full_name = req.body.full_name.trim();
  if (typeof req.body.phone === "string") w.phone = req.body.phone.trim();
  if (typeof req.body.address === "string") w.address = req.body.address.trim();
  if (typeof req.body.website === "string") w.website = req.body.website.trim();

  // Per-workspace SMTP settings
  if (req.body.smtp && typeof req.body.smtp === "object") {
    const s = req.body.smtp;
    if (typeof s.host === "string") w.smtp.host = s.host.trim();
    if (typeof s.port === "number") w.smtp.port = s.port;
    if (typeof s.secure === "boolean") w.smtp.secure = s.secure;
    if (typeof s.user === "string") w.smtp.user = s.user.trim();
    if (typeof s.pass === "string") w.smtp.pass = s.pass.trim();
    if (typeof s.from === "string") w.smtp.from = s.from.trim();
  }

  // Per-workspace Google Calendar settings
  if (req.body.google_calendar && typeof req.body.google_calendar === "object") {
    const g = req.body.google_calendar;
    
    // Initialize google_calendar if it doesn't exist
    if (!w.google_calendar) {
      w.google_calendar = {
        client_id: "",
        client_secret: "",
        refresh_token: "",
        enabled: false,
      };
    }
    
    if (typeof g.client_id === "string") w.google_calendar.client_id = g.client_id.trim();
    if (typeof g.client_secret === "string" && g.client_secret.trim() !== "") {
      w.google_calendar.client_secret = g.client_secret.trim();
    }
    if (typeof g.refresh_token === "string" && g.refresh_token.trim() !== "") {
      w.google_calendar.refresh_token = g.refresh_token.trim();
    }
    if (typeof g.enabled === "boolean") w.google_calendar.enabled = g.enabled;
    
    // Mark the nested object as modified for Mongoose
    w.markModified('google_calendar');
  }

  // db_uri is intentionally not updated here for security
  // if (typeof req.body.db_uri === 'string' && req.body.db_uri.trim()) w.dbUri = req.body.db_uri.trim();

  await w.save();
  res.json(
    new apiResponse(200, {
      id: String(w._id),
      name: w.name,
      is_active: w.is_active !== false,
      email: w.email,
      full_name: w.full_name,
      phone: w.phone,
      address: w.address,
      website: w.website,
      logo: w.logo,
      smtp: {
        host: w.smtp?.host || "",
        port: w.smtp?.port || 587,
        secure: w.smtp?.secure || false,
        user: w.smtp?.user || "",
        from: w.smtp?.from || "",
        has_pass: !!w.smtp?.pass, // Don't expose password, just indicate if set
      },
      google_calendar: {
        client_id: w.google_calendar?.client_id || "",
        enabled: w.google_calendar?.enabled || false,
        has_client_secret: !!w.google_calendar?.client_secret,
        has_refresh_token: !!w.google_calendar?.refresh_token,
      },
    }),
  );
});

// GET /api/platform/companies/:id  — single company detail
export const getCompanyById = asyncHandler(async (req, res) => {
  const w = await Workspace.findById(idParam(req.params.id)).lean();
  if (!w)
    return res
      .status(404)
      .json(new apiResponse(404, null, "Company not found"));

  // Build credentials object if admin credentials exist
  let credentials = null;
  if (w.admin_email && w.admin_password) {
    credentials = {
      userId: w.admin_email,
      username: w.admin_email,
      password: w.admin_password,
    };
  }

  res.json(
    new apiResponse(200, {
      id: String(w._id),
      _id: String(w._id),
      name: w.name,
      subdomain: w.subdomain,
      software: w.software || "crm",
      is_active: w.is_active !== false,
      isActive: w.is_active !== false,
      logo: w.logo || null,
      email: w.email || w.admin_email || null,
      admin_email: w.admin_email || w.email || null,
      full_name: w.full_name || null,
      phone: w.phone || null,
      address: w.address || null,
      website: w.website || null,
      dbUri: w.dbUri || null,
      created_at: w.created_at,
      createdAt: w.created_at,
      credentials: credentials,
      smtp: {
        host: w.smtp?.host || "",
        port: w.smtp?.port || 587,
        secure: w.smtp?.secure || false,
        user: w.smtp?.user || "",
        from: w.smtp?.from || "",
        has_pass: !!w.smtp?.pass,
      },
      google_calendar: {
        client_id: w.google_calendar?.client_id || "",
        enabled: w.google_calendar?.enabled || false,
        has_client_secret: !!w.google_calendar?.client_secret,
        has_refresh_token: !!w.google_calendar?.refresh_token,
      },
    }),
  );
});

// POST /api/platform/check-subdomain  — availability check
export const checkSubdomain = asyncHandler(async (req, res) => {
  const { subdomain, software = "crm" } = req.body || {};
  if (!subdomain || !subdomain.trim())
    return res
      .status(400)
      .json(new apiResponse(400, null, "subdomain is required"));

  const clean = String(subdomain)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, "-");
  const exists = await Workspace.exists({ subdomain: clean, software });
  res.json(
    new apiResponse(
      200,
      { available: !exists },
      exists ? "Subdomain already taken" : "Subdomain available",
    ),
  );
});

// DELETE /api/platform/companies/:id
export const deleteCompany = asyncHandler(async (req, res) => {
  const w = await Workspace.findById(idParam(req.params.id));
  if (!w)
    return res
      .status(404)
      .json(new apiResponse(404, null, "Company not found"));
  if (String(w._id) === String(req.user.workspace_id))
    return res
      .status(400)
      .json(new apiResponse(400, null, "You cannot delete your own company."));
  await w.deleteOne();
  res.json(new apiResponse(200, null, "Company deleted"));
});

// PATCH /api/platform/companies/toggle-status/:id
export const toggleCompanyStatus = asyncHandler(async (req, res) => {
  const w = await Workspace.findById(idParam(req.params.id));
  if (!w)
    return res
      .status(404)
      .json(new apiResponse(404, null, "Company not found"));
  if (String(w._id) === String(req.user.workspace_id))
    return res
      .status(400)
      .json(new apiResponse(400, null, "You cannot suspend your own company."));
  w.is_active = !w.is_active;
  await w.save();
  res.json(
    new apiResponse(
      200,
      { id: String(w._id), is_active: w.is_active },
      `Company ${w.is_active ? "activated" : "deactivated"} successfully`,
    ),
  );
});

// POST /api/platform/companies/:id/quick-login
// Body: { role? } — 'super_admin' | 'admin' | 'employee' (default: super_admin)
export const quickLogin = asyncHandler(async (req, res) => {
  const w = await Workspace.findById(idParam(req.params.id));
  if (!w)
    return res
      .status(404)
      .json(new apiResponse(404, null, "Company not found"));
  if (!w.is_active)
    return res
      .status(400)
      .json(new apiResponse(400, null, "Company is suspended"));
  if (!w.dbUri)
    return res
      .status(500)
      .json(new apiResponse(500, null, "Workspace has no database configured"));

  const db = await getTenantDB(w.dbUri);
  registerWorkspaceModels(db, w.software || "crm");
  const User = getUserModel(db);

  const targetRole = req.body?.role || "super_admin";
  const allowedRoles = ["super_admin", "admin", "employee"];
  const role = allowedRoles.includes(targetRole) ? targetRole : "super_admin";

  // Find user with exactly the requested role — no silent fallback
  const targetUser = await User.findOne({ role, is_active: true }).sort({
    created_at: 1,
  });

  if (!targetUser)
    return res
      .status(404)
      .json(
        new apiResponse(
          404,
          null,
          `No active ${role.replace("_", " ")} found in this workspace.`,
        ),
      );

  const token = signToken(targetUser);

  res.json(
    new apiResponse(
      200,
      {
        token,
        workspace: w.subdomain,
        user: {
          id: String(targetUser._id),
          email: targetUser.email,
          full_name: targetUser.full_name,
          role: targetUser.role,
        },
      },
      "Quick-login token generated",
    ),
  );
});

// GET /api/platform/companies/:id/users  — list workspace users for role selection
export const getWorkspaceUsers = asyncHandler(async (req, res) => {
  const w = await Workspace.findById(idParam(req.params.id));
  if (!w)
    return res
      .status(404)
      .json(new apiResponse(404, null, "Company not found"));
  if (!w.dbUri)
    return res
      .status(500)
      .json(new apiResponse(500, null, "Workspace has no database configured"));

  const db = await getTenantDB(w.dbUri);
  registerWorkspaceModels(db, w.software || "crm");
  const User = getUserModel(db);

  const users = await User.find({}) // 🔥 Get ALL users, not just active
    .select("full_name email role is_active phone department created_at") // 🔥 Added fields
    .populate("department", "name") // 🔥 Populate department name
    .sort({ role: 1, full_name: 1 })
    .lean();

  res.json(new apiResponse(200, { users }, "Users fetched")); // 🔥 Wrapped in object
});
