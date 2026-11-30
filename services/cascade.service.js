import { getLeadModel }             from '../models/tenant/Lead.model.js';
import { getClientModel }           from '../models/tenant/Client.model.js';
import { getFollowUpModel }         from '../models/tenant/FollowUp.model.js';
import { getTaskModel }             from '../models/tenant/Task.model.js';
import { getDocumentModel }         from '../models/tenant/Document.model.js';
import { getPaymentModel }          from '../models/tenant/Payment.model.js';
import { getActivityModel }         from '../models/tenant/Activity.model.js';
import { getNoteModel }             from '../models/tenant/Note.model.js';
import { getChatMessageModel }      from '../models/tenant/Chat.model.js';
import { getIntegrationEventModel } from '../models/tenant/Integration.model.js';
import { deleteFiles } from '../utils/files.js';

export async function removeFiles(docs) { await deleteFiles(docs); }

export async function deleteLeadCascade(db, leadId) {
  const docs = await getDocumentModel(db).find({ lead_id: leadId }).lean();
  await removeFiles(docs);
  await Promise.all([
    getFollowUpModel(db).deleteMany({ lead_id: leadId }),
    getDocumentModel(db).deleteMany({ lead_id: leadId }),
    getActivityModel(db).deleteMany({ lead_id: leadId }),
    getTaskModel(db).updateMany({ lead_id: leadId }, { $set: { lead_id: null } }),
    getNoteModel(db).updateMany({ lead_id: leadId }, { $set: { lead_id: null } }),
    getClientModel(db).updateMany({ lead_id: leadId }, { $set: { lead_id: null } }),
    getChatMessageModel(db).updateMany({ lead_id: leadId }, { $set: { lead_id: null } }),
    getIntegrationEventModel(db).updateMany({ lead_id: leadId }, { $set: { lead_id: null } }),
  ]);
  await getLeadModel(db).deleteOne({ _id: leadId });
}

export async function deleteClientCascade(db, clientId) {
  const docs = await getDocumentModel(db).find({ client_id: clientId }).lean();
  await removeFiles(docs);
  await Promise.all([
    getFollowUpModel(db).deleteMany({ client_id: clientId }),
    getDocumentModel(db).deleteMany({ client_id: clientId }),
    getPaymentModel(db).deleteMany({ client_id: clientId }),
    getActivityModel(db).deleteMany({ client_id: clientId }),
    getTaskModel(db).updateMany({ client_id: clientId }, { $set: { client_id: null } }),
    getNoteModel(db).updateMany({ client_id: clientId }, { $set: { client_id: null } }),
    getChatMessageModel(db).updateMany({ client_id: clientId }, { $set: { client_id: null } }),
    getLeadModel(db).updateMany({ converted_client_id: clientId }, { $set: { converted_client_id: null } }),
  ]);
  await getClientModel(db).deleteOne({ _id: clientId });
}
