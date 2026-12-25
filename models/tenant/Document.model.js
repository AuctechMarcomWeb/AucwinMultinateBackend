import { Schema, wsRef, nullableRef, str, baseOptions, relation } from '../schemas/base.js';

const DocumentSchema = new Schema(
  {
    workspace_id:  wsRef(),
    lead_id:       nullableRef('Lead'),
    client_id:     nullableRef('Client'),
    name:          { type: String, required: true },
    storage_path:  { type: String, required: true, unique: true },
    mime_type:     str,
    size_bytes:    { type: Number, default: null },
    department_id: nullableRef('Department'),
    uploaded_by:   nullableRef('User'),
  },
  baseOptions({ timestamps: { createdAt: 'created_at', updatedAt: false } }),
);

DocumentSchema.index({ client_id: 1 });
DocumentSchema.index({ lead_id: 1 });
relation(DocumentSchema, 'uploader', 'User', 'uploaded_by');

export const getDocumentModel = (connection) => {
  return connection.models.Document ||
    connection.model('Document', DocumentSchema);
};
