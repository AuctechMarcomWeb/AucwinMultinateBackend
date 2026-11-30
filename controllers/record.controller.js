import multer from 'multer';
import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { getActivityModel }  from '../models/tenant/Activity.model.js';
import { getDocumentModel }  from '../models/tenant/Document.model.js';
import { getPaymentModel }   from '../models/tenant/Payment.model.js';
import { getClientModel }    from '../models/tenant/Client.model.js';
import { ENUMS }             from '../models/schemas/base.js';
import { asyncHandler }      from '../utils/asyncHandler.js';
import { apiResponse }       from '../utils/apiResponse.js';
import { bad, forbidden, notFound, idParam, oid, pick, json } from '../utils/http.js';
import { isAdmin, assertParent, parentDepartment, parentWorkspace } from '../services/access.service.js';
import { logActivity }       from '../services/activity.service.js';
import { removeFiles }       from '../services/cascade.service.js';
import { saveFile, openFile, deleteFiles } from '../utils/files.js';
import { emitChange }        from '../utils/realtime.js';

// ---- Activities ----
export const getActivities = asyncHandler(async (req, res) => {
  const lead = oid(req.query.lead_id), client = oid(req.query.client_id);
  if (!lead && !client) return res.status(400).json(new apiResponse(400, null, 'lead_id or client_id is required'));
  await assertParent(req.db, req.user, lead, client);
  const Activity = getActivityModel(req.db);
  const or = [];
  if (lead)   or.push({ lead_id: lead });
  if (client) or.push({ client_id: client });
  const rows = await Activity.find({ $or: or }).sort({ created_at: -1 }).limit(200).populate({ path: 'user', select: 'full_name' });
  res.json(new apiResponse(200, rows.map(json)));
});

export const createActivity = asyncHandler(async (req, res) => {
  const lead = oid(req.body.lead_id), client = oid(req.body.client_id);
  if (!lead && !client) return res.status(400).json(new apiResponse(400, null, 'lead_id or client_id is required'));
  await assertParent(req.db, req.user, lead, client);
  const type = ENUMS.activityType.includes(req.body.type) ? req.body.type : 'note';
  const title = String(req.body.title || '').trim();
  if (!title) return res.status(400).json(new apiResponse(400, null, 'Title is required'));
  const a = await logActivity(req.db, { lead_id: lead, client_id: client, type, title, body: req.body.body || null, user_id: req.user._id });
  res.status(201).json(new apiResponse(201, json(a)));
});

export const deleteActivity = asyncHandler(async (req, res) => {
  const Activity = getActivityModel(req.db);
  const a = await Activity.findById(idParam(req.params.id));
  if (!a) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  await assertParent(req.db, req.user, a.lead_id, a.client_id);
  if (!isAdmin(req.user) && String(a.user_id) !== String(req.user._id)) return res.status(403).json(new apiResponse(403, null, 'Forbidden'));
  await a.deleteOne();
  emitChange('activities');
  res.json(new apiResponse(200, null, 'Deleted'));
});

// ---- Documents ----
const safeName = (n) => String(n || 'file').replace(/[^\w.\-() ]+/g, '_').slice(0, 150);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 10 } });

const MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
  webp: 'image/webp', heic: 'image/heic', pdf: 'application/pdf',
  txt: 'text/plain', csv: 'text/csv', mp4: 'video/mp4', mov: 'video/quicktime',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
export const mimeFor = (name, given) =>
  given && given !== 'application/octet-stream' ? given : MIME[String(name).split('.').pop().toLowerCase()] || given || 'application/octet-stream';

export const getDocuments = asyncHandler(async (req, res) => {
  const lead = oid(req.query.lead_id), client = oid(req.query.client_id);
  if (!lead && !client) return res.status(400).json(new apiResponse(400, null, 'lead_id or client_id is required'));
  await assertParent(req.db, req.user, lead, client);
  const Document = getDocumentModel(req.db);
  const filter = {};
  if (lead)   filter.lead_id = lead;
  if (client) filter.client_id = client;
  const rows = await Document.find(filter).sort({ created_at: -1 }).populate({ path: 'uploader', select: 'full_name' });
  res.json(new apiResponse(200, rows.map(json)));
});

export const uploadDocumentMiddleware = [
  asyncHandler(async (req, _res, next) => {
    const kind = req.query.kind, rid = oid(req.query.record_id);
    if (!['lead', 'client'].includes(kind) || !rid) return _res.status(400).json(new apiResponse(400, null, 'kind and record_id are required'));
    await assertParent(req.db, req.user, kind === 'lead' ? rid : null, kind === 'client' ? rid : null);
    req.docKind = kind;
    req.docRecord = rid;
    next();
  }),
  (req, res, next) => upload.single('file')(req, res, next),
  asyncHandler(async (req, res) => {
    const Document = getDocumentModel(req.db);
    const f = req.file;
    if (!f) return res.status(400).json(new apiResponse(400, null, 'No file received'));
    const wanted = typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 120) : '';
    const name = wanted || Buffer.from(f.originalname, 'latin1').toString('utf8');
    const mime = mimeFor(name, f.mimetype);
    const lead_id = req.docKind === 'lead' ? req.docRecord : null;
    const client_id = req.docKind === 'client' ? req.docRecord : null;
    const storage_path = await saveFile(f.buffer, { filename: safeName(name), contentType: mime, metadata: { lead_id, client_id, uploaded_by: req.user._id } });
    let doc;
    try {
      doc = await Document.create({
        workspace_id: await parentWorkspace(req.db, lead_id, client_id),
        lead_id, client_id, name, storage_path, mime_type: mime, size_bytes: f.size,
        department_id: await parentDepartment(req.db, lead_id, client_id),
        uploaded_by: req.user._id,
      });
    } catch (e) { await deleteFiles([{ storage_path }]); throw e; }
    await logActivity(req.db, { lead_id, client_id, type: 'document', title: `Uploaded ${name}`, user_id: req.user._id });
    emitChange('documents');
    res.status(201).json(new apiResponse(201, json(doc)));
  }),
];

export const getDocumentUrl = asyncHandler(async (req, res) => {
  const Document = getDocumentModel(req.db);
  const d = await Document.findById(idParam(req.params.id));
  if (!d) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  await assertParent(req.db, req.user, d.lead_id, d.client_id);
  const token = jwt.sign({ doc: String(d._id), purpose: 'file' }, config.jwtSecret, { expiresIn: '10m' });
  const base = config.publicApiUrl || `${req.protocol}://${req.get('host')}`;
  res.json(new apiResponse(200, { url: `${base}/api/files/${d._id}?token=${token}` }));
});

export const deleteDocument = asyncHandler(async (req, res) => {
  const Document = getDocumentModel(req.db);
  const d = await Document.findById(idParam(req.params.id));
  if (!d) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  await assertParent(req.db, req.user, d.lead_id, d.client_id);
  if (!isAdmin(req.user) && String(d.uploaded_by) !== String(req.user._id)) return res.status(403).json(new apiResponse(403, null, 'Only admins or the uploader can delete this document.'));
  await removeFiles([d]);
  await d.deleteOne();
  await logActivity(req.db, { lead_id: d.lead_id, client_id: d.client_id, type: 'document', title: `Deleted ${d.name}`, user_id: req.user._id });
  emitChange('documents');
  res.json(new apiResponse(200, null, 'Deleted'));
});

// ---- Public file serving (signed URLs) ----
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);
const missingPage = (name) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>File not available</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F1F4F8;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#0F2F58}
.c{background:#fff;border:1px solid #E4E9F0;border-radius:18px;padding:32px;max-width:440px;margin:16px;text-align:center;box-shadow:0 10px 30px -12px rgba(15,47,88,.22)}
h1{font-size:20px;margin:12px 0 6px}p{color:#64748B;font-size:14px;line-height:1.5;margin:0}b{color:#0F2F58;word-break:break-all}</style></head>
<body><div class="c"><div style="font-size:40px">&#128196;</div><h1>This file is no longer available</h1><p><b>${esc(name)}</b> was saved on an older server copy and has been removed. Please upload it again from the CRM.</p></div></body></html>`;

export const serveFile = asyncHandler(async (req, res) => {
  let payload;
  try { payload = jwt.verify(String(req.query.token || ''), config.jwtSecret); }
  catch { return res.status(403).json(new apiResponse(403, null, 'This link has expired. Open the document again from the CRM.')); }
  if (payload.purpose !== 'file' || payload.doc !== req.params.id) return res.status(403).json(new apiResponse(403, null, 'Forbidden'));
  const Document = getDocumentModel(req.db);
  const d = await Document.findById(idParam(req.params.id));
  if (!d) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  const file = await openFile(d.storage_path);
  if (!file) {
    res.status(404);
    if ((req.headers.accept || '').includes('text/html')) return res.type('html').send(missingPage(d.name));
    return res.json({ error: 'This file is no longer available on the server.', code: 'file_missing' });
  }
  const download = req.query.download === '1';
  res.setHeader('Content-Type', mimeFor(d.name, d.mime_type));
  if (file.length) res.setHeader('Content-Length', String(file.length));
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(d.name)}`);
  res.setHeader('Cache-Control', 'private, max-age=600');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.removeHeader('X-Frame-Options');
  res.removeHeader('Content-Security-Policy');
  file.stream.on('error', () => res.destroy());
  file.stream.pipe(res);
});

// ---- Payments ----
const PAY_FIELDS = ['amount', 'currency', 'status', 'description', 'due_at', 'paid_at'];

export const getPayments = asyncHandler(async (req, res) => {
  const client = oid(req.query.client_id);
  if (!client) return res.status(400).json(new apiResponse(400, null, 'client_id is required'));
  await assertParent(req.db, req.user, null, client);
  const Payment = getPaymentModel(req.db);
  res.json(new apiResponse(200, (await Payment.find({ client_id: client }).sort({ created_at: -1 })).map(json)));
});

export const createPayment = asyncHandler(async (req, res) => {
  const client = oid(req.body.client_id);
  if (!client) return res.status(400).json(new apiResponse(400, null, 'client_id is required'));
  await assertParent(req.db, req.user, null, client);
  const Payment = getPaymentModel(req.db);
  const Client  = getClientModel(req.db);
  const data = pick(req.body, PAY_FIELDS);
  data.amount = Number(data.amount);
  if (!(data.amount > 0)) return res.status(400).json(new apiResponse(400, null, 'Amount must be greater than 0'));
  if (!data.due_at) data.due_at = null;
  if (!data.description) data.description = null;
  if (data.status === 'paid' && !data.paid_at) data.paid_at = new Date();
  const c = await Client.findById(client).select('department_id workspace_id').lean();
  const p = await Payment.create({ ...data, workspace_id: c?.workspace_id, client_id: client, department_id: c?.department_id ?? null, created_by: req.user._id });
  await logActivity(req.db, { client_id: client, type: 'payment', title: `Payment recorded: ${p.currency} ${p.amount} (${p.status})`, user_id: req.user._id });
  emitChange('payments');
  res.status(201).json(new apiResponse(201, json(p)));
});

export const updatePayment = asyncHandler(async (req, res) => {
  const Payment = getPaymentModel(req.db);
  const p = await Payment.findById(idParam(req.params.id));
  if (!p) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  await assertParent(req.db, req.user, null, p.client_id);
  const data = pick(req.body, PAY_FIELDS);
  if ('amount' in data) data.amount = Number(data.amount);
  if ('due_at' in data && !data.due_at) data.due_at = null;
  p.set(data);
  if (p.status === 'paid' && !p.paid_at) p.paid_at = new Date();
  await p.save();
  emitChange('payments');
  res.json(new apiResponse(200, json(p)));
});

export const deletePayment = asyncHandler(async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json(new apiResponse(403, null, 'Forbidden'));
  const Payment = getPaymentModel(req.db);
  const p = await Payment.findById(idParam(req.params.id));
  if (!p) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  await assertParent(req.db, req.user, null, p.client_id);
  await p.deleteOne();
  emitChange('payments');
  res.json(new apiResponse(200, null, 'Deleted'));
});
