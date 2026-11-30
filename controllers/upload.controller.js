/**
 * upload.controller.js
 * Image upload → Cloudinary (if configured) or base64 data-URL fallback.
 *
 * POST /api/upload/uploadImage   multipart/form-data  field: "file"
 * Returns: { imageUrl: "https://..." }
 */
import { Readable }     from 'stream';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';
import config           from '../config/index.js';

const cld = config.cloudinary;

/* ── Cloudinary stream upload ── */
async function uploadToCloudinary(buffer, mimetype, folder) {
  // Dynamic import so the app still starts if the SDK is not installed
  const cloudinary = await import('cloudinary').then((m) => m.v2 || m.default?.v2 || m.default);

  cloudinary.config({
    cloud_name: cld.cloud,
    api_key:    cld.key,
    api_secret: cld.secret,
  });

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: 'auto', folder: folder || cld.folder || 'aucwin-crm' },
      (err, result) => {
        if (err) return reject(err);
        resolve(result.secure_url);
      },
    );
    Readable.from(buffer).pipe(stream);
  });
}

/* ── POST /api/upload/uploadImage ── */
export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json(new apiResponse(400, null, 'No file uploaded'));
  }

  const { buffer, mimetype, originalname } = req.file;

  // ── Cloudinary path ──────────────────────────────────────────
  if (cld.enabled) {
    try {
      const url = await uploadToCloudinary(buffer, mimetype, cld.folder);
      return res.json(new apiResponse(200, { imageUrl: url }, 'File uploaded successfully'));
    } catch (err) {
      console.error('[upload] Cloudinary error:', err.message);
      return res.status(500).json(new apiResponse(500, null, `Upload failed: ${err.message}`));
    }
  }

  // ── Fallback: return base64 data-URL (dev only, no Cloudinary) ──
  const b64 = `data:${mimetype};base64,${buffer.toString('base64')}`;
  return res.json(new apiResponse(200, { imageUrl: b64 }, 'File uploaded (base64 fallback)'));
});
