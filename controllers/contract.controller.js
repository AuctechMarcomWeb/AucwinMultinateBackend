import crypto from "crypto";
import { getContractModel } from "../models/tenant/Contract.model.js";
import { getLeadModel } from "../models/tenant/Lead.model.js";
import { getLeadStageModel } from "../models/tenant/LeadStage.model.js";
import { getUserModel } from "../models/tenant/User.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";
import { idParam, oid, json } from "../utils/http.js";
import { loadAccessible } from "../services/access.service.js";
import { logActivity } from "../services/activity.service.js";
import { emitChange } from "../utils/realtime.js";
import { sendMail, sendWorkspaceMail } from "../utils/mail.js";
// handleContractStatusChange import removed - AucBill sync is now only triggered
// by lead stage change to "contract_and_invoice_sent" in lead.controller.js
import config from "../config/index.js";

const TOKEN_BYTES = 32;
const generateToken = () => crypto.randomBytes(TOKEN_BYTES).toString("hex");

/* ── Helper: check if request is from stanstead domain ───────────── */
const isStanstead = (req) => {
  const sub = (req.workspace?.subdomain || req.headers["x-workspace-id"] || "")
    .toLowerCase()
    .trim();
  return sub === "stanstead";
};

/* ── Helper: format date ─────────────────────────────────────────── */
function formatContractDate(d = new Date()) {
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const day = d.getDate();
  const suffix =
    [, "st", "nd", "rd"][
      day % 10 > 3 ? 0 : (((day % 100) - (day % 10) !== 10) * day) % 10
    ] || "th";
  return `${months[d.getMonth()]} ${day}${suffix}, ${d.getFullYear()}`;
}

function formatContractDateFull(d = new Date()) {
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const day = d.getDate();
  const suffix =
    [, "st", "nd", "rd"][
      day % 10 > 3 ? 0 : (((day % 100) - (day % 10) !== 10) * day) % 10
    ] || "th";
  return `${day}${suffix} of ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function formatShortDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

/* Generate a short file number */
function generateFileNumber(leadId) {
  const ts = Date.now().toString(36).toUpperCase();
  const short = String(leadId).slice(-6).toUpperCase();
  return `SI-${ts}-${short}`;
}

/* ── List contracts for a lead ──────────────────────────────────── */
export const getContracts = asyncHandler(async (req, res) => {
  if (!isStanstead(req))
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "Contract feature is only available for Stanstead workspace.",
        ),
      );
  const Contract = getContractModel(req.db);
  const filter = { workspace_id: req.user.workspace_id };
  if (req.query.lead_id) filter.lead_id = oid(req.query.lead_id);
  const Lead = getLeadModel(req.db);
  const rows = await Contract.find(filter)
    .sort({ created_at: -1 })
    .populate("sent_by", "full_name")
    .lean();

  // Attach lead info to each contract
  const leadIds = [
    ...new Set(rows.map((r) => String(r.lead_id)).filter(Boolean)),
  ];
  const leads = await Lead.find({ _id: { $in: leadIds } })
    .select("name email phone")
    .lean();
  const leadMap = {};
  leads.forEach((l) => {
    leadMap[String(l._id)] = l;
  });
  rows.forEach((r) => {
    r.lead = leadMap[String(r.lead_id)] || null;
  });

  res.json(new apiResponse(200, rows));
});

/* ── Get single contract ────────────────────────────────────────── */
export const getContract = asyncHandler(async (req, res) => {
  if (!isStanstead(req))
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "Contract feature is only available for Stanstead workspace.",
        ),
      );
  const Contract = getContractModel(req.db);
  const contract = await Contract.findOne({
    _id: idParam(req.params.id),
    workspace_id: req.user.workspace_id,
  });
  if (!contract)
    return res
      .status(404)
      .json(new apiResponse(404, null, "Contract not found"));
  res.json(new apiResponse(200, json(contract)));
});

/* ── Create & send contract ─────────────────────────────────────── */
export const sendContract = asyncHandler(async (req, res) => {
  if (!isStanstead(req))
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "Contract feature is only available for Stanstead workspace.",
        ),
      );

  const Contract = getContractModel(req.db);
  const Lead = getLeadModel(req.db);

  const { lead_id, template, fields: extraFields } = req.body || {};
  if (!lead_id || !template)
    return res
      .status(400)
      .json(new apiResponse(400, null, "lead_id and template are required"));
  if (!["initial_consultation", "service_agreement"].includes(template))
    return res
      .status(400)
      .json(new apiResponse(400, null, "Invalid template type"));

  const lead = await loadAccessible(Lead, req.user, oid(lead_id));
  if (!lead.email)
    return res
      .status(400)
      .json(
        new apiResponse(
          400,
          null,
          "Lead has no email address. Add an email before sending a contract.",
        ),
      );

  // Check if there's already an active (sent/viewed) contract of this type
  const existing = await Contract.findOne({
    workspace_id: req.user.workspace_id,
    lead_id: lead._id,
    template,
    status: { $in: ["sent", "viewed"] },
  });
  if (existing)
    return res
      .status(400)
      .json(
        new apiResponse(
          400,
          null,
          `A ${template.replace("_", " ")} has already been sent and is awaiting signature. Cancel it first to send a new one.`,
        ),
      );

  const now = new Date();
  const signingToken = generateToken();

  // Build dynamic fields from lead data + any owner overrides
  const fields = {
    client_name: lead.name,
    client_email: lead.email,
    client_phone: lead.phone || "",
    client_address: lead.address || "",
    date:
      template === "service_agreement"
        ? formatContractDateFull(now)
        : formatContractDate(now),
    date_short: formatShortDate(now),
    fee_amount: extraFields?.fee_amount || "",
    service_scope: extraFields?.service_scope || "",
    file_number:
      template === "service_agreement" ? generateFileNumber(lead._id) : "",
    professional_fees: extraFields?.professional_fees || "",
    government_fees: extraFields?.government_fees || "",
    payment_schedule: extraFields?.payment_schedule || [],
  };

  const contract = new Contract({
    workspace_id: req.user.workspace_id,
    lead_id: lead._id,
    template,
    status: "sent",
    fields,
    signing_token: signingToken,
    sent_at: now,
    sent_by: req.user._id,
  });
  contract.markModified("fields");
  await contract.save({ validateBeforeSave: false });

  // Build signing URL — includes workspace subdomain for public route resolution
  const wsSubdomain = req.workspace?.subdomain || "";
  const signingUrl = `${config.webAppUrl}/contract/sign/${wsSubdomain}/${signingToken}`;

  // Send email to lead
  const templateLabel =
    template === "initial_consultation"
      ? "Initial Consultation Agreement"
      : "Service Agreement";

  const wsName = req.workspace?.name || "Stanstead Immigration Services";

  // Build full contract HTML for email
  const contractHtml =
    template === "initial_consultation"
      ? initialConsultationEmailHtml(fields, signingUrl)
      : serviceAgreementEmailHtml(fields, signingUrl);

  await sendWorkspaceMail({
    to: lead.email,
    subject: `${templateLabel} from ${wsName} — Please Sign`,
    text: [
      `Dear ${lead.name},`,
      "",
      `Please find your ${templateLabel} from ${wsName}.`,
      "",
      "Please review the agreement carefully and sign it by clicking the link below:",
      "",
      signingUrl,
      "",
      `If you have any questions, please contact us.`,
      "",
      "Thank you,",
      `${wsName}`,
    ].join("\n"),
    html: contractHtml,
    workspaceSmtp: req.workspace?.smtp,
  });

  // Log activity
  await logActivity(req.db, {
    lead_id: lead._id,
    type: "contract_sent",
    title: `${templateLabel} sent for signing`,
    metadata: { contract_id: contract._id, template },
    user_id: req.user._id,
    department_id: lead.department_id,
  });

  // AucBill sync removed from here - invoicing should only trigger
  // when lead stage is changed to "contract_and_invoice_sent" (handled in lead.controller.js)
  // Sending a contract should NOT auto-generate an invoice

  emitChange("contracts");
  emitChange("activities");

  res.status(201).json(new apiResponse(201, json(contract)));
});

/* ── Cancel a contract ──────────────────────────────────────────── */
export const cancelContract = asyncHandler(async (req, res) => {
  if (!isStanstead(req))
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "Contract feature is only available for Stanstead workspace.",
        ),
      );
  const Contract = getContractModel(req.db);
  const contract = await Contract.findOne({
    _id: idParam(req.params.id),
    workspace_id: req.user.workspace_id,
  });
  if (!contract)
    return res
      .status(404)
      .json(new apiResponse(404, null, "Contract not found"));
  if (contract.status === "signed")
    return res
      .status(400)
      .json(new apiResponse(400, null, "Cannot cancel a signed contract"));
  contract.status = "cancelled";
  await contract.save({ validateBeforeSave: false });
  emitChange("contracts");
  res.json(new apiResponse(200, json(contract)));
});

/* ── PUBLIC: View contract for signing (no auth) ────────────────── */
export const viewContractForSigning = asyncHandler(async (req, res) => {
  const { token } = req.params;
  if (!token)
    return res.status(400).json({ success: false, message: "Invalid link" });

  const Contract = getContractModel(req.db);
  const contract = await Contract.findOne({ signing_token: token });

  if (!contract)
    return res.status(404).json({
      success: false,
      message: "Contract not found or link has expired",
    });
  if (contract.status === "cancelled")
    return res
      .status(410)
      .json({ success: false, message: "This contract has been cancelled" });
  if (contract.status === "signed")
    return res.json({
      success: true,
      data: {
        status: "signed",
        signed_at: contract.signed_at,
        template: contract.template,
        fields: contract.fields,
      },
    });

  // Mark as viewed
  if (contract.status === "sent") {
    contract.status = "viewed";
    contract.viewed_at = new Date();
    await contract.save({ validateBeforeSave: false });
  }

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

/* ── PUBLIC: Submit signature (no auth) ─────────────────────────── */
export const submitSignature = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { signature_data, sign_method } = req.body || {};

  if (!token)
    return res.status(400).json({ success: false, message: "Invalid link" });
  if (!signature_data)
    return res
      .status(400)
      .json({ success: false, message: "Signature is required" });
  if (!["draw", "typed"].includes(sign_method))
    return res
      .status(400)
      .json({ success: false, message: "Invalid signature type" });

  const Contract = getContractModel(req.db);
  const contract = await Contract.findOne({ signing_token: token });

  if (!contract)
    return res
      .status(404)
      .json({ success: false, message: "Contract not found" });
  if (contract.status === "signed")
    return res.status(400).json({
      success: false,
      message: "This contract has already been signed",
    });
  if (contract.status === "cancelled")
    return res
      .status(410)
      .json({ success: false, message: "This contract has been cancelled" });

  const now = new Date();
  await Contract.updateOne(
    { _id: contract._id },
    {
      $set: {
        status: "signed",
        signed_at: now,
        signature_data: signature_data,
        sign_method: sign_method,
        signer_ip: req.ip || req.headers["x-forwarded-for"] || "",
      },
    },
  );
  // Re-fetch for email sending below
  Object.assign(contract, {
    status: "signed",
    signed_at: now,
    signature_data,
    sign_method,
  });

  // Send confirmation email to the owner/sender
  if (contract.sent_by) {
    const User = getUserModel(req.db);
    const sender = await User.findById(contract.sent_by)
      .select("email full_name")
      .lean();
    if (sender && sender.email) {
      const templateLabel =
        contract.template === "initial_consultation"
          ? "Initial Consultation Agreement"
          : "Service Agreement";

      await sendWorkspaceMail({
        to: sender.email,
        subject: `Contract Signed — ${contract.fields.client_name} signed the ${templateLabel}`,
        text: [
          `Hello ${sender.full_name || "Team"},`,
          "",
          `${contract.fields.client_name} has signed the ${templateLabel}.`,
          "",
          `Signed at: ${now.toISOString()}`,
          `Client email: ${contract.fields.client_email}`,
          "",
          "You can now move this lead to CoreCase from their lead detail page.",
          "",
          "Regards,",
          "AucWin CRM System",
        ].join("\n"),
        html: confirmationEmailHtml(
          sender.full_name,
          contract.fields.client_name,
          templateLabel,
          now,
        ),
        workspaceSmtp: req.workspace?.smtp,
      });
    }
  }

  // Log activity
  await logActivity(req.db, {
    lead_id: contract.lead_id,
    type: "contract_signed",
    title: `${contract.template === "initial_consultation" ? "Initial Consultation Agreement" : "Service Agreement"} signed by client`,
    metadata: { contract_id: contract._id },
    user_id: contract.sent_by,
    department_id: null,
  });

  emitChange("contracts");
  emitChange("activities");

  res.json({ success: true, message: "Contract signed successfully" });
});

/* ── Check if lead has a signed contract (for Move to CoreCase button) ── */
export const checkContractStatus = asyncHandler(async (req, res) => {
  if (!isStanstead(req))
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "Contract feature is only available for Stanstead workspace.",
        ),
      );
  const Contract = getContractModel(req.db);
  const leadId = oid(req.params.lead_id);

  const contracts = await Contract.find({
    workspace_id: req.user.workspace_id,
    lead_id: leadId,
  })
    .sort({ created_at: -1 })
    .lean();

  const hasSigned = contracts.some((c) => c.status === "signed");
  const hasCoreCaseSynced = contracts.some((c) => c.corecase_synced === true);

  res.json(
    new apiResponse(200, {
      contracts: contracts.map((c) => ({
        _id: c._id,
        template: c.template,
        contract_type:
          c.template === "initial_consultation"
            ? "Initial Consultation Agreement"
            : c.template === "service_agreement"
              ? "Service Agreement"
              : c.template,
        status: c.status,
        sent_at: c.sent_at,
        signed_at: c.signed_at,
        corecase_synced: c.corecase_synced,
        fee_amount: c.fields?.fee_amount || null,
        professional_fees: c.fields?.professional_fees || null,
        government_fees: c.fields?.government_fees || null,
        service_scope: c.fields?.service_scope || null,
      })),
      has_signed_contract: hasSigned,
      corecase_synced: hasCoreCaseSynced,
    }),
  );
});

/* ── Move to CoreCase ───────────────────────────────────────────── */
export const moveToCoreCase = asyncHandler(async (req, res) => {
  if (!isStanstead(req))
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "Contract feature is only available for Stanstead workspace.",
        ),
      );
  const Contract = getContractModel(req.db);
  const Lead = getLeadModel(req.db);
  const LeadStage = getLeadStageModel(req.db);
  const User = getUserModel(req.db);

  const leadId = oid(req.params.lead_id);
  const lead = await loadAccessible(Lead, req.user, leadId);

  // Check the lead has a signed contract
  const signedContract = await Contract.findOne({
    workspace_id: req.user.workspace_id,
    lead_id: leadId,
    status: "signed",
  });
  if (!signedContract)
    return res
      .status(400)
      .json(
        new apiResponse(
          400,
          null,
          "No signed contract found. The client must sign a contract before moving to CoreCase.",
        ),
      );

  // Check not already synced
  if (signedContract.corecase_synced)
    return res
      .status(400)
      .json(
        new apiResponse(
          400,
          null,
          "This lead has already been moved to CoreCase.",
        ),
      );

  // Gather all lead details for CoreCase
  const agent = lead.assigned_to
    ? await User.findById(lead.assigned_to).select("full_name").lean()
    : null;
  const creator = lead.created_by
    ? await User.findById(lead.created_by).select("full_name").lean()
    : null;
  const stage = await LeadStage.findOne({
    workspace_id: req.user.workspace_id,
    key: lead.status,
  }).lean();

  const coreCaseUrl = process.env.CORECASE_API_URL;
  const coreCaseSecret = process.env.CORECASE_INTEGRATION_SECRET;

  if (!coreCaseUrl || !coreCaseSecret) {
    return res
      .status(500)
      .json(
        new apiResponse(
          500,
          null,
          "CoreCase integration is not configured. Set CORECASE_API_URL and CORECASE_INTEGRATION_SECRET.",
        ),
      );
  }

  // Call CoreCase /api/aucwin/sale-done endpoint
  const payload = {
    workspaceId: String(lead.workspace_id),
    leadId: String(lead._id),
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    address: lead.address,
    company: lead.company,
    source: lead.source,
    sourceDataset: lead.source_dataset,
    stage: lead.status,
    stageLabel: stage?.label || lead.status,
    estimatedValue: lead.estimated_value,
    agentName: agent?.full_name || "",
    createdBy: creator?.full_name || "",
    notes: lead.notes,
    serviceName: signedContract.fields.service_scope || "",
    leadCreatedAt: lead.created_at,
    leadUpdatedAt: lead.updated_at,
    lastContactedAt: lead.last_contacted_at,
  };

  try {
    const response = await fetch(
      coreCaseUrl + "/api/integrations/aucwin/sale-done",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-integration-secret": coreCaseSecret,
        },
        body: JSON.stringify(payload),
      },
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      return res
        .status(502)
        .json(
          new apiResponse(
            502,
            null,
            `CoreCase rejected the transfer: ${result.message || "Unknown error"}`,
          ),
        );
    }

    // Mark contract as synced
    signedContract.corecase_synced = true;
    signedContract.corecase_synced_at = new Date();
    signedContract.corecase_project_id = result.projectId || "";
    await signedContract.save({ validateBeforeSave: false });

    // Log activity
    await logActivity(req.db, {
      lead_id: lead._id,
      type: "corecase_synced",
      title: "Lead moved to CoreCase",
      metadata: {
        project_id: result.projectId,
        contract_id: signedContract._id,
      },
      user_id: req.user._id,
      department_id: lead.department_id,
    });

    emitChange("contracts");
    emitChange("activities");

    res.json(
      new apiResponse(200, {
        projectId: result.projectId,
        duplicate: result.duplicate || false,
      }),
    );
  } catch (err) {
    console.error("CoreCase integration error:", err);
    res
      .status(502)
      .json(
        new apiResponse(
          502,
          null,
          "Failed to connect to CoreCase. Please check the connection and try again.",
        ),
      );
  }
});

/* ══════════════════════════════════════════════════════════════════
   Email templates — FULL contract content, NO yellow highlighting
   ══════════════════════════════════════════════════════════════════ */

const emailWrap = (body) => `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0;">
<tr><td align="center">
<table width="700" cellpadding="0" cellspacing="0" style="max-width:700px;width:100%;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);">
<!-- Header -->
<tr><td style="background:linear-gradient(135deg,#0f766e 0%,#115e59 100%);padding:28px 32px;text-align:center;">
<h1 style="color:#fff;margin:0;font-size:20px;font-weight:700;">Stanstead Immigration Services</h1>
<p style="color:rgba(255,255,255,0.75);margin:6px 0 0;font-size:13px;">+1 (514)-574-8595, Ext. 101 &middot; humera@stansteadimmigration.com &middot; www.stansteadimmigration.com</p>
</td></tr>
<!-- Body -->
<tr><td style="padding:32px;color:#1e293b;font-size:14px;line-height:1.65;">
${body}
</td></tr>
<!-- Footer -->
<tr><td style="padding:20px 32px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#94a3b8;">
<p style="margin:0;">Stanstead Immigration Services Inc.</p>
<p style="margin:4px 0 0;">Email: stansteadimmigrationservices@gmail.com &middot; Phone: +1 (514) 574-8595 ext. 101</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

const bold = (t) => `<strong>${t}</strong>`;
const dv = (v) => `<strong>${v || "—"}</strong>`; // dynamic value — bold, no yellow

function paymentMethodsHtml() {
  return `
<h3 style="font-size:15px;margin:24px 0 8px;font-weight:700;">Payment Methods</h3>

<p style="margin:8px 0 4px;"><strong style="color:#dc2626;">Bank Transfer:</strong></p>
<p style="margin:0;">TD Canada Trust</p>
<table style="font-size:13px;margin:4px 0 12px;" cellpadding="2">
<tr><td style="color:#64748b;padding-right:16px;">Address:</td><td>4840 Boul. Saint-Jean, Pierrefonds, QC H9H 4B2</td></tr>
<tr><td style="color:#64748b;padding-right:16px;">Name:</td><td>Stanstead Immigration Services Inc.</td></tr>
<tr><td style="color:#64748b;padding-right:16px;">Swift Code:</td><td>TDOMCATTTOR</td></tr>
<tr><td style="color:#64748b;padding-right:16px;">Branch No.</td><td>45941</td></tr>
<tr><td style="color:#64748b;padding-right:16px;">Institution:</td><td>004</td></tr>
<tr><td style="color:#64748b;padding-right:16px;">Account:</td><td>5020950</td></tr>
</table>

<p style="margin:8px 0 4px;"><strong style="color:#dc2626;">Email Transfer:</strong></p>
<p style="margin:0;">stansteadimmigrationservices@gmail.com</p>

<p style="margin:12px 0 4px;"><strong style="color:#dc2626;">Paypal (Credit Cards / Debit Cards):</strong></p>
<p style="margin:0;">PayPal Information: <a href="http://paypal.me/stansteadimmigration" style="color:#0f766e;">http://paypal.me/stansteadimmigration</a></p>
<p style="margin:4px 0;"><strong><u>Note:</u></strong> If you choose to pay through PayPal, you will be subjected to a 6% upcharge on the total amount.</p>

<p style="margin:16px 0 0;font-style:italic;">This agreement shall be rendered null and void unless it is duly executed by the client and the corresponding payment is made within a 14-day period from the date of its creation.</p>`;
}

/* ── Initial Consultation Agreement – full email ─────────────────── */
function initialConsultationEmailHtml(f, signingUrl) {
  return emailWrap(`
<h2 style="text-align:center;font-size:18px;margin:0 0 20px;text-transform:uppercase;letter-spacing:1px;">Initial Consultation Agreement</h2>

<p>This Initial Consultation Agreement is made this ${dv(f.date)} between Regulated Canadian Immigration Consultant (RCIC) Humera Khan (the "RCIC"), Membership Number R711918 and ${dv(f.client_name)} (the "Client"), for the purpose of providing initial consultation for one client.</p>

<p>The Client is obliged to pay a total fee of ${dv(f.fee_amount)}</p>

<p>This Agreement shall be governed by the laws in effect in the Province of Ontario and the federal laws of Canada applicable therein.</p>

<p>Please be advised that Humera Khan, member in good standing of the College of Immigration and Citizenship Consultants (CICC), and as such, is bound by its By-law, Code of Professional Ethics, and Regulations.</p>

<p>Under this agreement, the client is entitled to discuss only the current matters in hand. The Client acknowledges, understands, agrees, and authorizes that:</p>

<p>This office will utilize the professional services of third parties, including lawyers and immigration consultants contracted by Stanstead Immigration, concerning reviewing of the client profile in providing initial consultation regarding matters discussed during this consultation and next level of services or appropriate immigration pathways.</p>

<p>The RCIC is not responsible for any misinterpretation about the discussion held or information provided during the consultation.</p>

<p>By signing this agreement, you are giving permission to the team of Stanstead Immigration Services including associated RCICs, lawyers and any other third party to review your profile, including all the information disclosed and discussions held during the consultation.</p>

<!-- Client Information -->
<h3 style="font-size:15px;margin:24px 0 8px;font-weight:700;text-decoration:underline;">Client Information:</h3>
<table style="font-size:14px;margin:0 0 16px;" cellpadding="3">
<tr><td style="padding-right:20px;"><strong>Name:</strong></td><td>${dv(f.client_name)}</td></tr>
<tr><td style="padding-right:20px;"><strong>Address:</strong></td><td>${dv(f.client_address)}</td></tr>
<tr><td style="padding-right:20px;"><strong>Telephone Number:</strong></td><td>${dv(f.client_phone)}</td></tr>
<tr><td style="padding-right:20px;"><strong>Email Address:</strong></td><td>${dv(f.client_email)}</td></tr>
</table>

<!-- RCIC Information -->
<h3 style="font-size:15px;margin:24px 0 8px;font-weight:700;">RCIC Information:</h3>
<table style="font-size:14px;margin:0 0 16px;" cellpadding="3">
<tr><td style="color:#64748b;padding-right:20px;">Address:</td><td>60 Absolute Dr., Mississauga, Ontario L4Z-0A9</td></tr>
<tr><td style="color:#64748b;padding-right:20px;">Telephone number:</td><td>+1 (514) 574-8595 ext. 101</td></tr>
<tr><td style="color:#64748b;padding-right:20px;">Email:</td><td>stansteadimmigrationservices@gmail.com</td></tr>
</table>

<!-- Signature lines -->
<table width="100%" style="margin:24px 0;font-size:13px;" cellpadding="4">
<tr>
<td width="50%">___________________________________</td>
<td width="50%">___________________________________</td>
</tr>
<tr>
<td>Client Signature</td>
<td>RCIC Signature</td>
</tr>
<tr><td>&nbsp;</td><td>&nbsp;</td></tr>
<tr>
<td>${f.date_short || ""}</td>
<td>${f.date_short || ""}</td>
</tr>
<tr>
<td>___________________________________</td>
<td>___________________________________</td>
</tr>
<tr>
<td>Date</td>
<td>Date</td>
</tr>
</table>

${paymentMethodsHtml()}

<!-- Sign button -->
<div style="text-align:center;margin:32px 0 16px;">
<a href="${signingUrl}" style="display:inline-block;background:#0f766e;color:#fff;padding:14px 36px;border-radius:10px;text-decoration:none;font-weight:700;font-size:16px;">Review &amp; Sign Agreement</a>
</div>
<p style="font-size:12px;color:#94a3b8;text-align:center;">If the button doesn't work, copy and paste this link into your browser:<br>${signingUrl}</p>
`);
}

/* ── Service Agreement – full email ──────────────────────────────── */
function serviceAgreementEmailHtml(f, signingUrl) {
  // Build payment schedule rows
  let paymentScheduleRows = "";
  if (f.payment_schedule?.length > 0) {
    paymentScheduleRows = f.payment_schedule
      .map(
        (ps, i) =>
          `<tr><td style="border:1px solid #cbd5e1;padding:6px 10px;">${i + 1}.</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">${ps.label}</td><td style="border:1px solid #cbd5e1;padding:6px 10px;text-align:right;">${ps.amount}</td></tr>`,
      )
      .join("");
  }

  return emailWrap(`
<h2 style="text-align:center;font-size:18px;margin:0 0 20px;text-transform:uppercase;letter-spacing:1px;">Service Contract</h2>

<p>RCIC Membership Number: R711918 &nbsp;&nbsp;&nbsp; Client File Number: ${dv(f.file_number)}</p>

<p>This Service Agreement is made on this ${dv(f.date)}, between Regulated Canadian Immigration Consultant Humera Khan (the "RCIC") of STANSTEAD IMMIGRATION SERVICES INC. (the "Company"), 60 Absolute Ave., Suite #402, Mississauga, ON L4Z 0A9, and ${dv(f.client_name)} (the "Client"), Located at &ndash; ${dv(f.client_address)}</p>

<p>WHEREAS the RCIC and the Client wish to enter into a written agreement which contains the agreed terms and conditions upon which the RCIC will provide her services to the Client.</p>

<p>AND WHEREAS the RCIC is a member of CICC (College of Immigration and Citizenship Consultants), the regulator in Canada for Immigration Consultants.</p>

<p>IN CONSIDERATION of the mutual covenants contained in this Agreement, the parties agree as follows:</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">1. Scope of Services &ndash; ${dv(f.service_scope || "As specified")}</h3>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">2. DEFINITIONS</h3>
<p>The terms set out in this Service Agreement have the meaning given to such terms in the Service Agreement Regulation and By-law of the College, as amended from time to time.</p>
<p>2.1 <strong>Client</strong> means a person or entity that: (a) has entered into a consultation agreement or service agreement with a licensee; (b) consults with a licensee who provides or agrees to provide immigration or citizenship consulting services to them; or (c) having consulted with a licensee, reasonably concludes that the licensee has agreed to provide immigration or citizenship consulting services to them.</p>
<p>2.2 <strong>RCIC</strong> means a member in good standing of CICC.</p>
<p>2.3 <strong>RCIC-IRB</strong> means a class L3 (unrestricted practice) RCIC who may represent clients before immigration authorities and the Immigration and Refugee Board of Canada (IRB). Humera Khan is an RCIC-IRB.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">RCIC RESPONSIBILITIES AND COMMITMENTS</h3>
<p>In consideration of the fees paid and the matter stated above, the RCIC agrees to do the following:</p>
<p>3.1 Advice regarding Canadian Immigration Law and procedures, as well as the best options for successful immigration.</p>
<p>3.2 Assess eligibility against the specific class/category of Immigration or Citizenship.</p>
<p>3.3 Advise the case-specific requirements.</p>
<p>3.4 Provide a customized document checklist, review supporting documents and advise accordingly.</p>
<p>3.5 Draft reference letter(s) or provide a template and review the letters as the case is and/or if applicable based on the information provided by the client.</p>
<p>3.6 Facilitate the translation of documents, if required.</p>
<p>3.7 Prepare the application(s) with the information provided by the client. Take note that the RCIC is not responsible for any false or fraudulent information provided by the client to any of the immigration bodies. Furthermore, the RCIC is not held accountable if fraudulent data is submitted on behalf of the client which is provided by the client.</p>
<p>3.8 Submission of the application(s).</p>
<p>3.9 Advice regarding language requirements, if applicable.</p>
<p>3.10 Monitor the application to its completion; advise the applicant of changes in immigration legislation, etc.</p>
<p>3.11 Store the file for six years for record purposes.</p>
<p>3.12 Provide information under changing circumstances: we are open to discuss if any.</p>
<p>3.13 Additional service the Client will request, such as quarantine plan, hotel booking, etc.</p>
<p>3.14 Prepare the Client for the Port of Entry (POE) interview, if applicable.</p>
<p>3.15 Note: Only relevant service for which the RCIC is hired will be applicable with respect to the type/class/category of immigration or citizenship, and only where it is required.</p>
<p>3.16 The Client acknowledges, understands, agrees, and authorizes that:</p>
<p>3.17 This office will utilize the professional services of third parties, including lawyers and immigration consultants contracted by Stanstead Immigration, concerning preparing and submitting the case(s) to federal and provincial immigration ministries including MIFI.</p>
<p>3.18 Dealing with VAC is the Client's responsibility. Guidance will be provided.</p>
<p>3.19 This Service Agreement covers only the indicated services.</p>
<p>3.20 No further representation will be provided until the professional fees are paid.</p>
<p>3.21 In the case of additional work (for example, adding or removing a dependent, submission of a temporary resident visa, change of address with IRCC and/or the RPD in the context of a refugee claim, or services before any tribunal), a separate Service Agreement will be signed outlining the applicable professional fees.</p>
<p>3.22 Situations in which the Agreement may be amended: change of material circumstances of the Client; the Client has NOT disclosed all facts; change of government legislation; etc.</p>
<p style="padding-left:20px;">3.22.1 Settlement services.</p>
<p style="padding-left:20px;">3.22.2 Pick up at the airport.</p>
<p style="padding-left:20px;">3.22.3 Services under COVID-19, quarantine plan, hotel booking, etc.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">4. CLIENT RESPONSIBILITIES AND COMMITMENTS</h3>
<p>The Client must provide, upon request from the RCIC:</p>
<p>4.1 All necessary information and documentation which are correct and refrain from providing any fraudulent information or documentation.</p>
<p>4.2 All documentation in English or French, or with an English or French translation.</p>
<p>4.3 The Client understands that he/she must be accurate and honest in the information he/she provides and that any misrepresentations or omissions may void this Agreement or seriously affect the outcome of the application or the retention of any immigration status he/she may obtain. The RCIC's obligations under the Service Agreement are null and void if the Client knowingly provides any inaccurate, misleading, or false material information. The Client's financial obligations remain as agreed.</p>
<p>4.4 In the event Immigration, Refugees and Citizenship Canada (IRCC) or Canada Border Services Agency (CBSA) or Immigration and Refugee Board (IRB) or Employment and Social Development Canada (ESDC) or Provincial/Territorial Government Administrator including MIFI, or processing Visa Office should contact the Client directly, the Client is instructed to notify the RCIC immediately.</p>
<p>4.5 The Client is to immediately advise the RCIC of any change in marital, family, or civil status or change of physical address or contact information for any person included in the application.</p>
<p>4.6 The RCIC shall not be responsible for unforeseen, subsequent, or retroactive changes to immigration legislation which might affect the Client's file.</p>
<p>4.7 In the event of a Joint Service Agreement, the Client(s) agree that the RCIC must share information among all clients, as required. Furthermore, if a conflict develops that cannot be resolved, the RCIC cannot continue to act for both or all of the Client(s) and may have to withdraw completely from representation.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">5. Billing Method</h3>
<p>The Client will be billed by "flat fee" with "payment by milestones" and "frequency of invoices."</p>

<h4 style="font-size:14px;margin:16px 0 6px;font-weight:700;">Terms and Conditions &ndash; Payment Details</h4>
<table width="100%" style="border-collapse:collapse;font-size:13px;margin:8px 0 16px;" cellpadding="0">
<thead><tr style="background:#f1f5f9;">
<th style="border:1px solid #cbd5e1;padding:6px 10px;text-align:left;">No.</th>
<th style="border:1px solid #cbd5e1;padding:6px 10px;text-align:left;">Services</th>
<th style="border:1px solid #cbd5e1;padding:6px 10px;text-align:right;">Cost</th>
</tr></thead>
<tbody>
<tr><td style="border:1px solid #cbd5e1;padding:6px 10px;">1</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">Professional Fees + Total including tax</td><td style="border:1px solid #cbd5e1;padding:6px 10px;text-align:right;">${dv(f.professional_fees)}</td></tr>
<tr><td style="border:1px solid #cbd5e1;padding:6px 10px;">2</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">Government Application fees paid by the client</td><td style="border:1px solid #cbd5e1;padding:6px 10px;text-align:right;">${dv(f.government_fees || "As applicable")}</td></tr>
</tbody>
</table>

${
  f.payment_schedule?.length > 0
    ? `
<h4 style="font-size:14px;margin:16px 0 6px;font-weight:700;">Payment Schedule</h4>
<table width="100%" style="border-collapse:collapse;font-size:13px;margin:8px 0 16px;" cellpadding="0">
<thead><tr style="background:#f1f5f9;">
<th style="border:1px solid #cbd5e1;padding:6px 10px;text-align:left;">No.</th>
<th style="border:1px solid #cbd5e1;padding:6px 10px;text-align:left;">Payment Plan</th>
<th style="border:1px solid #cbd5e1;padding:6px 10px;text-align:right;">Amount</th>
</tr></thead>
<tbody>${paymentScheduleRows}</tbody>
</table>`
    : ""
}

<p>5.3 Administrative updates, including but not limited to change of address with Immigration, Refugees and Citizenship Canada (IRCC), the Immigration and Refugee Board of Canada (IRB), and any of its divisions (including the RPD, RAD, IAD, and ID), or any other applicable authority, will be subject to a fixed fee of $50 per request, payable upon completion of the service.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">6. INVOICING</h3>
<p>The RCIC will provide invoices, upon submission of the application, which shall include:</p>
<p>6.1 The name and address of the Client.</p>
<p>6.2 A list of services rendered.</p>
<p>6.3 The date(s) the services were rendered.</p>
<p>6.4 Any additional fee applicable for online payments.</p>
<p>6.5 The total fees and applicable taxes payable to the Member for the services rendered.</p>
<p>Invoices must be provided to the Client in accordance with the payment terms and conditions outlined in Sections 5 and 6 of this Service Agreement. Additionally, upon the RCIC withdrawing or being discharged from representation, the RCIC must provide the Client with a Statement of Account detailing all services rendered or accounting for the time spent on the Client's file, as well as any final settlement of charges or fees still payable by the Client.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">7. FUNDS AND REFUND POLICY</h3>
<p>The Client can make the payments in a number of ways. The Client may ask for further information.</p>
<p>Fees must be paid in a mutually acceptable manner: e-transfer to.</p>
<p>7.1 All payments must be made in Canadian funds through one of the following accepted methods:</p>
<p style="padding-left:20px;">7.1.1 Direct deposit or wire transfer from a Canadian bank to the RCIC's designated account(s);</p>
<p style="padding-left:20px;">7.1.2 Stripe, PayPal, or Western Union;</p>
<p style="padding-left:20px;">7.1.3 Certified cheque, bank draft, or pay order;</p>
<p style="padding-left:20px;">7.1.4 Personal cheque (subject to a 10-day clearance period before services commence).</p>
<p style="padding-left:20px;">7.1.5 Any transaction fees, exchange rate differences, or service charges incurred during the transfer of funds—including but not limited to bank, Stripe, PayPal, or Western Union processing fees—are the sole responsibility of the Client and must be covered in addition to the invoiced amount.</p>
<p>Refunds, where applicable, will be processed in accordance with the terms outlined in this Agreement and only after deduction of any non-refundable or third-party processing charges.</p>
<p>7.2 Funds shall be held in trust or in the Client's account. Services rendered, disbursements incurred, and invoices will be rendered and provided to the Client.</p>
<p>7.3 In the event the Client withdraws the completed application prior to submission, or in the case of an earlier withdrawal, only unearned funds will be refunded to the Client. The funds will be refunded by the RCIC using the convenient mode of payment within 14 calendar days.</p>
<p>7.4 If, however, the RCIC or professional staff do not complete the tasks identified under Section 2 of this Agreement, the RCIC will refund part or all of the professional fees collected. The Client agrees that the professional fees paid are for the services indicated above, and any refund is strictly limited to the amount of professional fees paid. Unused and/or unearned fees will be refunded in accordance with the Client File Management Regulation, the Client Account Regulation, and the Service Agreement Regulation, as applicable.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">8. GUARANTEES</h3>
<p>8.1 The Client acknowledges that the granting of a visa or status and the time required for processing this application are at the sole discretion of the Government of Canada (or Government Authorities) and not the RCIC. Furthermore, the Client acknowledges that fees are not refundable in the event of an application refusal.</p>
<p>8.2 The fees cannot guarantee the approval of the application.</p>
<p>8.3 The RCIC has the right to receive his/her professional fee for the work performed on the Client's file(s).</p>
<p>8.4 Processing time is at the sole discretion of immigration authorities.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">9. DISPUTE RESOLUTION RELATED TO THE CODE OF PROFESSIONAL ETHICS</h3>
<p>In the event of a dispute related to the professional services provided by the RCIC, the Client and the RCIC shall make every reasonable effort to resolve the matter directly between the two parties. If a resolution cannot be reached, the Client shall present the complaint in writing to the RCIC, allowing the RCIC 30 days to respond.</p>
<p>If the dispute remains unresolved after that period, the Client may follow the complaint and discipline procedure outlined by the College on its official website.</p>
<p><a href="https://college-ic.ca/" style="color:#0f766e;">https://college-ic.ca/</a></p>
<p>CICC Contact Information:<br>College of Immigration and Citizenship Consultants (CICC)<br>5500 North Services Rd., Suite 1002<br>Burlington ON, L7L 6W6<br>Phone: 1-289-348-0422<br>Toll Free: 1-877-836-7543<br>Fax: 1-877-315-9868</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">10. CONFIDENTIALITY</h3>
<p>10.1 All information and documentation reviewed by the RCIC, required by IRCC and all other governing bodies, and used for the preparation of the application will not be divulged to any third party, other than agents and employees of the RCIC, without prior consent, except as demanded by the College or required under law. The RCIC, and all agents and employees of the RCIC, are also bound by the confidentiality requirements of Article 8 of the Code of Professional Ethics.</p>
<p>10.2 The Client agrees to the use of electronic communication and storage of confidential information. The RCIC will use his/her best efforts to maintain a high degree of security for electronic communication and information storage.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">11. FORCE MAJEURE</h3>
<p>The RCIC's failure to perform any term of this Service Agreement, as a result of conditions beyond his/her control—such as, but not limited to, governmental restrictions or subsequent legislation, war, strikes, or acts of God—shall not be deemed a breach of this Agreement.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">12. UNPLANNED RCIC ABSENCE</h3>
<p>In the event the Client is unable to contact the RCIC within 14 days and has reason to believe the RCIC may be deceased, incapacitated, or otherwise unable to fulfill his/her duties, the Client should contact CICC.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">13. CHANGE POLICY</h3>
<p>The Client acknowledges that if the RCIC is asked to act on the Client's behalf on matters other than those outlined above in the scope of this Agreement, or due to a material change in the Client's circumstances, or because of material facts not disclosed at the outset of the application, or as a result of changes in government legislation regarding immigration or citizenship-related processing, this Agreement may be modified accordingly.</p>
<p>This Agreement may only be altered or amended when such changes are made in writing and executed by both parties. All changes and/or edits must be initialled and dated by both the Member and the Client. Any substantial changes to this Agreement may require that the parties enter into a new Service Agreement.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">13. TERMINATION</h3>
<p>13.1 This Agreement is considered terminated upon completion of tasks identified under Section 2 of this Agreement or upon application completion.</p>
<p>13.2 This Agreement is considered terminated if material changes occur to the Client's application or eligibility, which make it impossible to proceed with services detailed in Section 2 of this Agreement.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">14. DISCHARGE OR WITHDRAWAL OF REPRESENTATION</h3>
<p>14.1 The Client may discharge representation and terminate this Agreement upon written notice, at which time any outstanding or unearned fees or disbursements will be refunded by the RCIC to the Client, and/or any outstanding fees or disbursements will be paid by the Client to the RCIC.</p>
<p>14.2 Pursuant to Article 11 of the Code of Professional Ethics, the RCIC may withdraw representation and terminate this Agreement upon written notice, provided withdrawal does not cause prejudice to the Client. At this time, any outstanding or unearned fees or disbursements will be refunded by the RCIC to the Client, and/or any outstanding fees or disbursements will be paid by the Client to the RCIC.</p>
<p>14.3 At the time of withdrawal or discharge, the RCIC must provide the Client with an invoice detailing all services that have been rendered or an accounting of the time spent on the Client's file.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">15. GOVERNING LAW</h3>
<p>This Agreement shall be governed by the laws in effect in the Province of Ontario and the federal laws of Canada applicable therein. Except for disputes pursuant to Section 10 hereof, any dispute with respect to the terms of this Agreement shall be decided by a court of competent jurisdiction within the Province of Ontario.</p>

<h3 style="font-size:15px;margin:20px 0 6px;font-weight:700;">16. MISCELLANEOUS</h3>
<p>16.1 The RCIC may assign any staff member, associate, affiliate, or agent to process any matters, in whole or in part, related to the subject mentioned above as the RCIC deems appropriate.</p>
<p>16.2 The Client expressly authorizes the RCIC to act on his/her behalf to the extent of the specific functions that the RCIC was retained to perform, as per Section 2 hereof.</p>
<p>16.3 This Agreement constitutes the entire Agreement between the parties with respect to the subject matter hereof and supersedes all prior agreements, understandings, warranties, representations, negotiations, and discussions, whether oral or written, of the parties except as specifically set forth herein.</p>
<p>16.4 This Agreement shall be binding upon the parties hereto and their respective heirs, administrators, successors, and permitted assigns.</p>
<p>16.5 An early file termination fee of $250.00 CAD applies if the Client chooses not to proceed after signing the Service Agreement.</p>
<p>16.6 For the time spent on the file on the Client's behalf, including telephone calls and other communications, the RCIC's hourly rate will be $200.00 CAD, plus disbursements.</p>
<p>16.7 The costs enumerated in this Agreement are to be paid by the Client or the Designate.</p>
<p>16.8 This Agreement may only be altered or amended when such changes are made in writing and executed by the parties hereto. All changes and/or edits must be initialled and dated by both the Member and the Client. Any substantial changes to this Agreement may require that the parties enter into a new Service Agreement.</p>
<p>16.9 The Client may, after a Service Agreement is signed, appoint a Designate to act on their behalf when dealing with the RCIC. A Designate must not be compensated by the Client or the RCIC for acting in the capacity of a Designate.</p>
<p>16.10 The provisions of this Agreement shall be deemed severable. If any provision of this Agreement shall be held unenforceable by any court of competent jurisdiction, such provision shall be severed from this Agreement, and the remaining provisions shall remain in full force and effect.</p>
<p>16.11 The headings utilized in this Agreement are for convenience only and are not to be construed in any way as additions to or limitations of the covenants and agreements contained in this Agreement.</p>
<p>16.12 Each of the parties hereto must do and execute or cause to be done or executed all such further and other things, acts, deeds, documents, and assurances as may be necessary or reasonably required to carry out the intent and purpose of this Agreement fully and effectively.</p>
<p>16.13 The Client acknowledges that he/she has had sufficient time to review this Agreement and has been given an opportunity to obtain independent legal advice and translation prior to the execution and delivery of this Agreement.</p>
<p>16.14 In the event the Client did not seek independent legal advice prior to signing this Agreement, he/she did so voluntarily, without any undue pressure, and agrees that the failure to obtain independent legal advice must not be used as a defence to the enforcement of obligations created by this Agreement.</p>
<p>16.15 Furthermore, the Client acknowledges that he/she has received a copy of this Agreement and agrees to be bound by its terms.</p>
<p>16.16 It is agreed that this Agreement may be delivered via email, facsimile, or other means of communication capable of producing a printed copy.</p>
<p>16.17 The Client further authorizes and instructs the RCIC to discuss the file and release information to the Designate.</p>
<p>16.18 The funds will be refunded to the Designate in the event the fees were paid by the Designate on behalf of the Client.</p>
<p>16.19 The RCIC shall provide the Client with a finalized, signed copy of this Service Agreement.</p>
<p>16.20 The Client hereby acknowledges that he/she is financially solvent and able to meet the commitments under this Agreement and shall immediately advise the RCIC if his/her financial situation changes.</p>
<p>16.21 The Client acknowledges that he/she has requested that this Agreement be written in the English language and that English shall be the binding language thereof.<br>Le client reconnaît qu'il a exigé que ce qui précède soit rédigé en anglais et que l'anglais aura dans ce cas force obligatoire.</p>

<p style="margin-top:20px;">No duty of service to the Client by the RCIC shall occur unless this Agreement has been signed and the initial services contract instalment has been provided. The Client hereby acknowledges that he/she has read and fully understands the contents of this Agreement and agrees to the above terms and conditions.</p>

<p style="margin-top:16px;font-weight:700;font-style:italic;">IMPORTANT: Any questions concerning the provisions of this Agreement should be addressed to the RCIC before signing this Agreement.</p>

<!-- Client / Company table -->
<table width="100%" style="margin:24px 0;font-size:13px;" cellpadding="4">
<tr>
<td width="50%" valign="top"><strong>CLIENT CONTACT INFORMATION:</strong><br>${dv(f.client_name)}<br>${dv(f.client_address)}<br>Tel: ${dv(f.client_phone)}<br>Email: ${dv(f.client_email)}</td>
<td width="50%" valign="top"><strong>STANSTEAD IMMIGRATION SERVICES INC.</strong><br>60 Absolute Dr. Mississauga, Ontario, Canada L4Z 0A9<br>Tel: +1 (514) 574-8595<br>Email: stansteadimmigrationservices@gmail.com</td>
</tr>
</table>

<p style="font-weight:700;">IN WITNESS THEREOF, this Agreement has been duly executed by the parties hereto on the date first above written.</p>

<!-- Addendum -->
<h3 style="font-size:15px;margin:24px 0 8px;font-weight:700;">Addendum:</h3>
${paymentMethodsHtml()}

<!-- Sign button -->
<div style="text-align:center;margin:32px 0 16px;">
<a href="${signingUrl}" style="display:inline-block;background:#0f766e;color:#fff;padding:14px 36px;border-radius:10px;text-decoration:none;font-weight:700;font-size:16px;">Review &amp; Sign Agreement</a>
</div>
<p style="font-size:12px;color:#94a3b8;text-align:center;">If the button doesn't work, copy and paste this link into your browser:<br>${signingUrl}</p>
`);
}

/* ── Confirmation email (sent to owner after signing) ────────────── */
function confirmationEmailHtml(ownerName, clientName, templateLabel, signedAt) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #1e293b;">
  <div style="background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); padding: 32px; border-radius: 16px 16px 0 0; text-align: center;">
    <h1 style="color: white; margin: 0; font-size: 22px;">Contract Signed!</h1>
  </div>
  <div style="background: white; padding: 32px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 16px 16px;">
    <p style="font-size: 16px;">Hello <strong>${ownerName || "Team"}</strong>,</p>
    <p><strong>${clientName}</strong> has successfully signed the <strong>${templateLabel}</strong>.</p>
    <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 16px; margin: 20px 0;">
      <p style="margin: 0; font-size: 14px;"><strong>Signed at:</strong> ${signedAt.toLocaleString("en-CA", { dateStyle: "long", timeStyle: "short" })}</p>
    </div>
    <p>You can now go to this lead's detail page and click <strong>"Move to CoreCase"</strong> to transfer the case.</p>
  </div>
</body>
</html>`;
}
