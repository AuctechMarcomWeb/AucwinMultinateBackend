import {
  Schema,
  ObjectId,
  wsRef,
  nullableRef,
  str,
  baseOptions,
} from "../schemas/base.js";

/**
 * Contract — tracks agreements sent to leads for digital signing.
 *
 * Flow:
 *   1. Owner picks a template (initial_consultation | service_agreement)
 *   2. Dynamic fields auto-filled from lead data
 *   3. Email sent to lead's email with a unique signing link
 *   4. Client opens link, reviews, signs (draws/types signature)
 *   5. Status moves to "signed", owner gets confirmation email
 *   6. "Move to CoreCase" button unlocks on the lead
 */

const ContractSchema = new Schema(
  {
    workspace_id: wsRef(),
    lead_id: { type: ObjectId, ref: "Lead", required: true, index: true },

    /* Which template was used */
    template: {
      type: String,
      enum: ["initial_consultation", "service_agreement"],
      required: true,
    },

    /* Status lifecycle */
    status: {
      type: String,
      enum: ["draft", "sent", "viewed", "signed", "expired", "cancelled"],
      default: "draft",
      index: true,
    },

    /* Dynamic field values filled from lead + owner input */
    fields: { type: Schema.Types.Mixed, default: {} },

    /* Signing token — unique, used in the public signing URL */
    signing_token: { type: String, required: true, unique: true, index: true },

    /* Tracking */
    sent_at: { type: Date, default: null },
    viewed_at: { type: Date, default: null },
    signed_at: { type: Date, default: null },

    /* Signature data (base64 image or typed name) */
    signature_data: str,
    sign_method: { type: String, default: null },
    signer_ip: str,

    /* Who sent it */
    sent_by: nullableRef("User"),

    /* CoreCase integration tracking */
    corecase_synced: { type: Boolean, default: false },
    corecase_synced_at: { type: Date, default: null },
    corecase_project_id: str,
  },
  baseOptions(),
);

ContractSchema.index({ workspace_id: 1, lead_id: 1 });
ContractSchema.index({ signing_token: 1 });

export const getContractModel = (connection) => {
  return (
    connection.models.Contract || connection.model("Contract", ContractSchema)
  );
};
