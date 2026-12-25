/**
 * Register tenant models on a per-workspace Mongoose connection.
 *
 * Jab naya software create hota hai (CRM / HR / School), us software ka
 * apna alag MongoDB hota hai. Is function mein sirf usi software ke
 * models register hote hain — SAAS-BACKEND ka wahi pattern:
 *
 *   getLeadModel(connection)
 *   connection.models.Lead || connection.model("Lead", schema)
 *
 * @param {import('mongoose').Connection} connection  — per-tenant DB
 * @param {'crm'|'hr'|'school'} software
 */

/* ── CRM models ── */
import { getDepartmentModel }  from '../models/tenant/Department.model.js';
import { getUserModel }        from '../models/tenant/User.model.js';
import { getLeadModel }        from '../models/tenant/Lead.model.js';
import { getLeadStageModel }   from '../models/tenant/LeadStage.model.js';
import { getMasterModel }      from '../models/tenant/Master.model.js';
import { getClientModel }      from '../models/tenant/Client.model.js';
import { getFollowUpModel }    from '../models/tenant/FollowUp.model.js';
import { getTaskModel }        from '../models/tenant/Task.model.js';
import { getDocumentModel }    from '../models/tenant/Document.model.js';
import { getPaymentModel }     from '../models/tenant/Payment.model.js';
import { getActivityModel }    from '../models/tenant/Activity.model.js';
import { getTodoModel }        from '../models/tenant/Todo.model.js';
import { getNoteModel }        from '../models/tenant/Note.model.js';
import { getChatChannelModel, getChatMemberModel, getChatMessageModel } from '../models/tenant/Chat.model.js';
import { getIntegrationModel, getIntegrationEventModel }               from '../models/tenant/Integration.model.js';
import { getContractModel }    from '../models/tenant/Contract.model.js';

export const registerWorkspaceModels = (connection, software = 'crm') => {

  /* User is shared by every software (login/auth) */
  getUserModel(connection);

  switch (software) {

    case 'crm':
      getDepartmentModel(connection);
      getLeadModel(connection);
      getLeadStageModel(connection);
      getMasterModel(connection);
      getClientModel(connection);
      getFollowUpModel(connection);
      getTaskModel(connection);
      getDocumentModel(connection);
      getPaymentModel(connection);
      getActivityModel(connection);
      getTodoModel(connection);
      getNoteModel(connection);
      getChatChannelModel(connection);
      getChatMemberModel(connection);
      getChatMessageModel(connection);
      getIntegrationModel(connection);
      getIntegrationEventModel(connection);
      getContractModel(connection);
      break;

    case 'hr':
      /* HR models will be added here when HR module is built */
      break;

    case 'school':
      /* School models will be added here when School module is built */
      break;

    default:
      /* Fallback — register CRM */
      getDepartmentModel(connection);
      getLeadModel(connection);
      getLeadStageModel(connection);
      getMasterModel(connection);
      getClientModel(connection);
      getFollowUpModel(connection);
      getTaskModel(connection);
      getDocumentModel(connection);
      getPaymentModel(connection);
      getActivityModel(connection);
      getTodoModel(connection);
      getNoteModel(connection);
      getChatChannelModel(connection);
      getChatMemberModel(connection);
      getChatMessageModel(connection);
      getIntegrationModel(connection);
      getIntegrationEventModel(connection);
      getContractModel(connection);
  }
};
