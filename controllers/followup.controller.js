import { getFollowUpModel } from "../models/tenant/FollowUp.model.js";
import { getLeadModel } from "../models/tenant/Lead.model.js";
import { getUserModel } from "../models/tenant/User.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";
import {
  bad,
  forbidden,
  idParam,
  oid,
  pick,
  blankToNull,
  sameId,
  startOfDay,
  endOfDay,
  json,
} from "../utils/http.js";
import {
  scopeFilter,
  canAssignTo,
  stampOwnership,
  loadAccessible,
  assertParent,
} from "../services/access.service.js";
import { logActivity, cap } from "../services/activity.service.js";
import { emitChange } from "../utils/realtime.js";
import { sendWorkspaceMail } from "../utils/mail.js";
import config from "../config/index.js";

const FIELDS = [
  "lead_id",
  "client_id",
  "type",
  "title",
  "due_at",
  "ends_at",
  "status",
  "notes",
  "outcome",
  "location",
  "meeting_link",
  "attendees",
  "assigned_to",
];
const TEXT = ["notes", "outcome", "location", "meeting_link"];
const POP = [
  {
    path: "lead",
    select:
      "name email phone company source status estimated_value assigned_to",
  },
  { path: "client", select: "name email phone" },
  { path: "assignee", select: "full_name" },
];

function clean(body) {
  const d = blankToNull(pick(body, FIELDS), TEXT);
  for (const k of ["lead_id", "client_id", "assigned_to"])
    if (k in d) d[k] = oid(d[k]);
  if ("attendees" in d)
    d.attendees = (Array.isArray(d.attendees) ? d.attendees : [])
      .map(oid)
      .filter(Boolean);
  if ("ends_at" in d && !d.ends_at) d.ends_at = null;
  if ("title" in d) d.title = String(d.title || "").trim();
  return d;
}

const isStanstead = (req) => {
  const sub = (req.workspace?.subdomain || req.headers["x-workspace-id"] || "")
    .toLowerCase()
    .trim();
  return sub === "stanstead";
};

export const getFollowUps = asyncHandler(async (req, res) => {
  const FollowUp = getFollowUpModel(req.db);
  const q = req.query,
    and = [],
    now = new Date();

  // Build base filter: for meetings, include where user is attendee OR creator/assignee
  // For reminders/calls, only show user's own items
  const type = q.type;
  if (type === "meeting") {
    // For meetings: user is creator, assignee, OR in attendees array
    and.push({
      $or: [
        { created_by: req.user._id },
        { assigned_to: req.user._id },
        { attendees: { $in: [req.user._id] } },
      ],
    });
  } else {
    // For reminders/calls/emails: use standard scope filter
    and.push(scopeFilter(req.user));
  }

  switch (q.scope) {
    case "upcoming":
      and.push({ status: "pending", due_at: { $gte: now } });
      break;
    case "overdue":
      and.push({ status: "pending", due_at: { $lt: now } });
      break;
    case "today":
      and.push({
        status: "pending",
        due_at: { $gte: startOfDay(), $lte: endOfDay() },
      });
      break;
    case "done":
      and.push({ status: "done" });
      break;
    default:
      break;
  }
  if (q.lead_id) and.push({ lead_id: oid(q.lead_id) });
  if (q.client_id) and.push({ client_id: oid(q.client_id) });
  if (q.type) and.push({ type: q.type });
  const rows = await FollowUp.find({ $and: and })
    .sort(q.scope === "done" ? { completed_at: -1, due_at: 1 } : { due_at: 1 })
    .limit(500)
    .populate(POP);
  res.json(new apiResponse(200, rows.map(json)));
});

export const getFollowUpById = asyncHandler(async (req, res) => {
  const FollowUp = getFollowUpModel(req.db);
  const id = idParam(req.params.id);
  let f;
  try {
    f = await loadAccessible(FollowUp, req.user, id);
  } catch {
    // For meetings, also allow access if user is in attendees array
    const rec = await FollowUp.findById(id);
    if (
      rec &&
      rec.type === "meeting" &&
      Array.isArray(rec.attendees) &&
      rec.attendees.some((a) => String(a) === String(req.user._id))
    ) {
      f = rec;
    } else {
      return res.status(404).json(new apiResponse(404, null, "Not found"));
    }
  }
  await f.populate(POP);
  res.json(new apiResponse(200, json(f)));
});

export const createFollowUp = asyncHandler(async (req, res) => {
  const FollowUp = getFollowUpModel(req.db);
  const data = clean(req.body);
  if (!data.title)
    return res
      .status(400)
      .json(new apiResponse(400, null, "Title is required"));
  if (!data.due_at)
    return res.status(400).json(new apiResponse(400, null, "Date is required"));
  if (data.lead_id || data.client_id)
    await assertParent(req.db, req.user, data.lead_id, data.client_id);
  if (
    data.assigned_to &&
    !(await canAssignTo(req.db, req.user, data.assigned_to))
  )
    return res
      .status(403)
      .json(
        new apiResponse(403, null, "You cannot assign this to that person."),
      );
  delete data.outcome;
  if (data.status === "done") data.completed_at = new Date();
  await stampOwnership(req.db, req.user, data);
  const f = await FollowUp.create(data);
  emitChange("follow_ups");
  await f.populate(POP);

  // ── Send meeting invitation emails (Stanstead only) ──────────────────
  console.log(
    "[meeting-email] DEBUG: type=",
    data.type,
    "isStanstead=",
    isStanstead(req),
    "attendees=",
    data.attendees,
    "workspace subdomain=",
    req.workspace?.subdomain,
    "x-workspace-id=",
    req.headers["x-workspace-id"],
  );
  if (
    data.type === "meeting" &&
    isStanstead(req) &&
    Array.isArray(data.attendees) &&
    data.attendees.length > 0
  ) {
    console.log(
      "[meeting-email] Condition met! Sending invitations to",
      data.attendees.length,
      "attendees",
    );
    sendMeetingInvitations(req, f, data.attendees).catch((err) =>
      console.error("[meeting-email] Failed to send invitations:", err.message),
    );
  } else {
    console.log(
      "[meeting-email] Condition NOT met. type:",
      data.type,
      "| stanstead:",
      isStanstead(req),
      "| attendees:",
      Array.isArray(data.attendees) ? data.attendees.length : "not array",
    );
  }

  res.status(201).json(new apiResponse(201, json(f)));
});

export const updateFollowUp = asyncHandler(async (req, res) => {
  const FollowUp = getFollowUpModel(req.db);
  const Lead = getLeadModel(req.db);
  const f = await loadAccessible(FollowUp, req.user, idParam(req.params.id));
  const data = clean(req.body);
  delete data.lead_id;
  delete data.client_id;
  if ("title" in data && !data.title)
    return res
      .status(400)
      .json(new apiResponse(400, null, "Title is required"));
  if (
    "assigned_to" in data &&
    !sameId(data.assigned_to, f.assigned_to) &&
    !(await canAssignTo(req.db, req.user, data.assigned_to))
  )
    return res
      .status(403)
      .json(
        new apiResponse(403, null, "You cannot assign this to that person."),
      );
  const wasDone = f.status === "done",
    oldDue = f.due_at ? f.due_at.getTime() : null;
  f.set(data);
  if (data.due_at && new Date(data.due_at).getTime() !== oldDue)
    f.notified_at = null;
  const nowDone = f.status === "done" && !wasDone;
  if (nowDone) f.completed_at = new Date();
  if (f.status !== "done") f.completed_at = null;
  await f.save();
  if (nowDone && (f.lead_id || f.client_id)) {
    const actType = ["call", "meeting", "email"].includes(f.type)
      ? f.type
      : "note";
    await logActivity(req.db, {
      lead_id: f.lead_id,
      client_id: f.client_id,
      type: actType,
      title: `${cap(f.type)} completed: ${f.title}`,
      body: f.outcome || f.notes || null,
      user_id: req.user._id,
      department_id: f.department_id,
    });
    if (f.lead_id) {
      await Lead.updateOne(
        { _id: f.lead_id },
        { $set: { last_contacted_at: new Date() } },
      );
      emitChange("leads");
    }
  }
  emitChange("follow_ups");
  await f.populate(POP);
  res.json(new apiResponse(200, json(f)));
});

export const deleteFollowUp = asyncHandler(async (req, res) => {
  const f = await loadAccessible(
    getFollowUpModel(req.db),
    req.user,
    idParam(req.params.id),
  );
  await f.deleteOne();
  emitChange("follow_ups");
  res.json(new apiResponse(200, null, "Deleted"));
});

/* ══════════════════════════════════════════════════════════════════════
   Meeting Invitation Emails (Stanstead only)
   ══════════════════════════════════════════════════════════════════════ */

async function sendMeetingInvitations(req, meeting, attendeeIds) {
  const User = getUserModel(req.db);
  const attendees = await User.find({ _id: { $in: attendeeIds } })
    .select("email full_name")
    .lean();
  if (!attendees.length) return;

  const organizer = req.user.full_name || "Team";
  const dueDate = new Date(meeting.due_at);
  const endsAt = meeting.ends_at ? new Date(meeting.ends_at) : null;
  const meetingUrl = `${config.webAppUrl}/meetings/${meeting._id}`;
  const lead = meeting.lead;
  const client = meeting.client;

  for (const att of attendees) {
    if (!att.email) continue;
    try {
      const html = buildMeetingEmailHtml({
        recipientName: att.full_name || "Team Member",
        organizer,
        title: meeting.title,
        dueDate,
        endsAt,
        location: meeting.location,
        meetingLink: meeting.meeting_link,
        meetingUrl,
        notes: meeting.notes,
        lead,
        client,
      });

      await sendWorkspaceMail({
        to: att.email,
        subject: `Meeting Invitation: ${meeting.title} — ${formatDateShort(dueDate)}`,
        text: `You have been invited to a meeting: ${meeting.title}\nDate: ${formatDateLong(dueDate)}\nOrganizer: ${organizer}\nView details: ${meetingUrl}`,
        html,
        workspaceSmtp: req.workspace?.smtp,
      });
      console.log(`[meeting-email] Invitation sent to ${att.email}`);
    } catch (err) {
      console.error(
        `[meeting-email] Failed to send to ${att.email}:`,
        err.message,
      );
    }
  }
}

/* ── Date formatting helpers ──────────────────────────────────────── */

function formatDateLong(d) {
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
  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function formatDateShort(d) {
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function formatTime(d) {
  let h = d.getHours(),
    m = d.getMinutes();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${ampm}`;
}

/* ── Professional HTML Email Template ─────────────────────────────── */

function buildMeetingEmailHtml({
  recipientName,
  organizer,
  title,
  dueDate,
  endsAt,
  location,
  meetingLink,
  meetingUrl,
  notes,
  lead,
  client,
}) {
  const timeStr =
    formatTime(dueDate) + (endsAt ? ` – ${formatTime(endsAt)}` : "");
  const dateStr = formatDateLong(dueDate);
  const contactPerson = lead || client;

  // Lead / client details section
  let leadSection = "";
  if (contactPerson) {
    const name = contactPerson.name || "—";
    const email = contactPerson.email || "";
    const phone = contactPerson.phone || "";
    const company = contactPerson.company || "";
    const leadUrl = lead
      ? `${config.webAppUrl}/leads/${lead._id || lead.id}`
      : `${config.webAppUrl}/clients/${client._id || client.id}`;
    leadSection = `
    <!-- Lead / Client Details -->
    <tr><td style="padding:0 32px 24px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#FFF7ED;border:1px solid #FDBA74;border-radius:12px;overflow:hidden;">
        <tr><td style="background:linear-gradient(135deg,#EA580C 0%,#C2410C 100%);padding:12px 20px;">
          <p style="margin:0;color:#fff;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">${lead ? "Related Lead" : "Related Client"}</p>
        </td></tr>
        <tr><td style="padding:16px 20px;">
          <p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#1E293B;">${name}</p>
          <table cellpadding="0" cellspacing="0" style="font-size:13px;color:#64748B;">
            ${email ? `<tr><td style="padding:3px 12px 3px 0;vertical-align:middle;"><span style="color:#EA580C;">&#9993;</span></td><td style="padding:3px 0;"><a href="mailto:${email}" style="color:#EA580C;text-decoration:none;">${email}</a></td></tr>` : ""}
            ${phone ? `<tr><td style="padding:3px 12px 3px 0;vertical-align:middle;"><span style="color:#EA580C;">&#9742;</span></td><td style="padding:3px 0;"><a href="tel:${phone}" style="color:#64748B;text-decoration:none;">${phone}</a></td></tr>` : ""}
            ${company ? `<tr><td style="padding:3px 12px 3px 0;vertical-align:middle;"><span style="color:#EA580C;">&#9962;</span></td><td style="padding:3px 0;">${company}</td></tr>` : ""}
          </table>
          <div style="margin-top:12px;">
            <a href="${leadUrl}" style="display:inline-block;padding:6px 16px;background:#EA580C;color:#fff;text-decoration:none;border-radius:6px;font-size:12px;font-weight:600;">View ${lead ? "Lead" : "Client"} Details &rarr;</a>
          </div>
        </td></tr>
      </table>
    </td></tr>`;
  }

  // Notes section
  let notesSection = "";
  if (notes) {
    notesSection = `
    <tr><td style="padding:0 32px 24px;">
      <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:16px 20px;">
        <p style="margin:0 0 6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#94A3B8;">Notes</p>
        <p style="margin:0;font-size:13px;color:#475569;line-height:1.6;white-space:pre-wrap;">${notes}</p>
      </div>
    </td></tr>`;
  }

  // Meeting link button
  let meetingLinkBtn = "";
  if (meetingLink) {
    const href = meetingLink.startsWith("http")
      ? meetingLink
      : `https://${meetingLink}`;
    meetingLinkBtn = `
      <a href="${href}" target="_blank" style="display:inline-block;padding:10px 24px;background:linear-gradient(135deg,#0284C7 0%,#0369A1 100%);color:#fff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:700;margin-right:8px;">&#127909; Join Video Call</a>`;
  }

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F1F5F9;padding:32px 0;">
<tr><td align="center">
<table width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">

  <!-- Header -->
  <tr><td style="background:linear-gradient(135deg,#0F766E 0%,#115E59 100%);padding:28px 32px;text-align:center;">
    <h1 style="color:#fff;margin:0;font-size:20px;font-weight:700;">Stanstead Immigration Services</h1>
    <p style="color:rgba(255,255,255,0.75);margin:6px 0 0;font-size:13px;">+1 (514)-574-8595, Ext. 101 &middot; humera@stansteadimmigration.com &middot; www.stansteadimmigration.com</p>
  </td></tr>

  <!-- Meeting Invitation Badge -->
  <tr><td style="padding:28px 32px 0;text-align:center;">
    <div style="display:inline-block;background:#DBEAFE;border:1px solid #93C5FD;border-radius:20px;padding:6px 20px;">
      <span style="font-size:12px;font-weight:700;color:#1D4ED8;text-transform:uppercase;letter-spacing:1px;">&#128197; Meeting Invitation</span>
    </div>
  </td></tr>

  <!-- Greeting -->
  <tr><td style="padding:20px 32px 8px;">
    <p style="margin:0;font-size:15px;color:#475569;">Hello <strong style="color:#1E293B;">${recipientName}</strong>,</p>
    <p style="margin:8px 0 0;font-size:14px;color:#64748B;line-height:1.5;">
      <strong style="color:#1E293B;">${organizer}</strong> has scheduled a meeting and invited you. Please find the details below.
    </p>
  </td></tr>

  <!-- Meeting Details Card -->
  <tr><td style="padding:20px 32px 24px;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background:linear-gradient(135deg,#F0FDF4 0%,#ECFDF5 100%);border:1px solid #BBF7D0;border-radius:12px;overflow:hidden;">
      <tr><td style="background:linear-gradient(135deg,#059669 0%,#047857 100%);padding:14px 20px;">
        <h2 style="margin:0;color:#fff;font-size:18px;font-weight:800;">${title}</h2>
      </td></tr>
      <tr><td style="padding:20px;">
        <table cellpadding="0" cellspacing="0" width="100%" style="font-size:14px;">
          <tr>
            <td style="padding:8px 0;vertical-align:top;width:36px;">
              <div style="width:32px;height:32px;background:#D1FAE5;border-radius:8px;text-align:center;line-height:32px;font-size:16px;">&#128197;</div>
            </td>
            <td style="padding:8px 0 8px 12px;">
              <p style="margin:0;font-size:11px;color:#94A3B8;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Date</p>
              <p style="margin:2px 0 0;font-size:14px;font-weight:700;color:#1E293B;">${dateStr}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;vertical-align:top;">
              <div style="width:32px;height:32px;background:#D1FAE5;border-radius:8px;text-align:center;line-height:32px;font-size:16px;">&#9201;</div>
            </td>
            <td style="padding:8px 0 8px 12px;">
              <p style="margin:0;font-size:11px;color:#94A3B8;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Time</p>
              <p style="margin:2px 0 0;font-size:14px;font-weight:700;color:#1E293B;">${timeStr}</p>
            </td>
          </tr>
          ${
            location
              ? `
          <tr>
            <td style="padding:8px 0;vertical-align:top;">
              <div style="width:32px;height:32px;background:#D1FAE5;border-radius:8px;text-align:center;line-height:32px;font-size:16px;">&#128205;</div>
            </td>
            <td style="padding:8px 0 8px 12px;">
              <p style="margin:0;font-size:11px;color:#94A3B8;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Location</p>
              <p style="margin:2px 0 0;font-size:14px;font-weight:700;color:#1E293B;">${location}</p>
            </td>
          </tr>`
              : ""
          }
          <tr>
            <td style="padding:8px 0;vertical-align:top;">
              <div style="width:32px;height:32px;background:#D1FAE5;border-radius:8px;text-align:center;line-height:32px;font-size:16px;">&#128100;</div>
            </td>
            <td style="padding:8px 0 8px 12px;">
              <p style="margin:0;font-size:11px;color:#94A3B8;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Organized By</p>
              <p style="margin:2px 0 0;font-size:14px;font-weight:700;color:#1E293B;">${organizer}</p>
            </td>
          </tr>
        </table>
      </td></tr>
    </table>
  </td></tr>

  ${leadSection}
  ${notesSection}

  <!-- Action Buttons -->
  <tr><td style="padding:0 32px 28px;text-align:center;">
    ${meetingLinkBtn}
    <a href="${meetingUrl}" style="display:inline-block;padding:10px 24px;background:linear-gradient(135deg,#EA580C 0%,#C2410C 100%);color:#fff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:700;">View Meeting Details &rarr;</a>
  </td></tr>

  <!-- Footer -->
  <tr><td style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:20px 32px;text-align:center;">
    <p style="margin:0;font-size:12px;font-weight:600;color:#64748B;">Stanstead Immigration Services Inc.</p>
    <p style="margin:4px 0 0;font-size:11px;color:#94A3B8;">Email: stansteadimmigrationservices@gmail.com &middot; Phone: +1 (514) 574-8595 ext. 101</p>
    <p style="margin:8px 0 0;font-size:11px;color:#94A3B8;">This is an automated meeting invitation from your CRM.</p>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}
