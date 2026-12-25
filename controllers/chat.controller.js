import { getChatChannelModel, getChatMemberModel, getChatMessageModel } from '../models/tenant/Chat.model.js';
import { getUserModel } from '../models/tenant/User.model.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';
import { bad, forbidden, notFound, idParam, oid, sameId, json } from '../utils/http.js';
import { isAdmin, canAccessParent } from '../services/access.service.js';
import { myChannels, isMember } from '../utils/chat.js';
import { addMembers }  from '../utils/channels.js';
import { emitChange }  from '../utils/realtime.js';

async function memberIds(db, channelId) {
  const ChatMember = getChatMemberModel(db);
  return (await ChatMember.find({ channel_id: channelId }).select('user_id').lean()).map((m) => String(m.user_id));
}

export const getChannels = asyncHandler(async (req, res) => {
  res.json(new apiResponse(200, await myChannels(req.db, req.user._id)));
});

export const getPeople = asyncHandler(async (req, res) => {
  const User = getUserModel(req.db);
  const rows = await User.find({ workspace_id: req.user.workspace_id, is_active: true, _id: { $ne: req.user._id } })
    .select('full_name role department_id phone email')
    .populate({ path: 'department', select: 'name' })
    .sort({ full_name: 1 });
  res.json(new apiResponse(200, rows.map(json)));
});

export const getMessages = asyncHandler(async (req, res) => {
  const ChatMessage = getChatMessageModel(req.db);
  const cid = idParam(req.params.id);
  if (!(await isMember(req.db, cid, req.user._id))) return res.status(404).json(new apiResponse(404, null, 'Channel not found'));
  const filter = { channel_id: cid };
  if (req.query.before) filter.created_at = { $lt: new Date(String(req.query.before)) };
  const rows = await ChatMessage.find(filter).sort({ created_at: -1 }).limit(60)
    .populate([{ path:'user', select:'full_name' }, { path:'lead', select:'name' }, { path:'client', select:'name' }]);
  res.json(new apiResponse(200, rows.reverse().map(json)));
});

export const sendMessage = asyncHandler(async (req, res) => {
  const ChatMessage = getChatMessageModel(req.db);
  const ChatMember  = getChatMemberModel(req.db);
  const cid = idParam(req.params.id);
  if (!(await isMember(req.db, cid, req.user._id))) return res.status(403).json(new apiResponse(403, null, 'You are not a member of this channel.'));
  const body = String(req.body.body || '').trim();
  if (!body) return res.status(400).json(new apiResponse(400, null, 'Message is empty'));
  if (body.length > 4000) return res.status(400).json(new apiResponse(400, null, 'Message too long (max 4000)'));
  const lead_id = oid(req.body.lead_id), client_id = oid(req.body.client_id);
  if ((lead_id || client_id) && !(await canAccessParent(req.db, req.user, lead_id, client_id))) return res.status(403).json(new apiResponse(403, null, 'You cannot share that record.'));
  const m = await ChatMessage.create({ workspace_id: req.user.workspace_id, channel_id: cid, user_id: req.user._id, body, lead_id, client_id });
  await ChatMember.updateOne({ channel_id: cid, user_id: req.user._id }, { $set: { last_read_at: new Date() } });
  emitChange('chat_messages', { channel_id: String(cid) }, await memberIds(req.db, cid));
  res.status(201).json(new apiResponse(201, json(m)));
});

export const deleteMessage = asyncHandler(async (req, res) => {
  const ChatMessage = getChatMessageModel(req.db);
  const m = await ChatMessage.findById(idParam(req.params.id));
  if (!m || !sameId(m.workspace_id, req.user.workspace_id)) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  if (!sameId(m.user_id, req.user._id) && !isAdmin(req.user)) return res.status(403).json(new apiResponse(403, null, 'Forbidden'));
  await m.deleteOne();
  emitChange('chat_messages', { channel_id: String(m.channel_id) }, await memberIds(req.db, m.channel_id));
  res.json(new apiResponse(200, null, 'Deleted'));
});

export const markRead = asyncHandler(async (req, res) => {
  const ChatMember = getChatMemberModel(req.db);
  const cid = idParam(req.params.id);
  await ChatMember.updateOne({ channel_id: cid, user_id: req.user._id }, { $set: { last_read_at: new Date() } });
  res.json(new apiResponse(200, null, 'OK'));
});

export const openDirect = asyncHandler(async (req, res) => {
  const ChatChannel = getChatChannelModel(req.db);
  const User = getUserModel(req.db);
  const me = req.user._id, other = oid(req.body.user_id);
  if (!other || sameId(other, me)) return res.status(400).json(new apiResponse(400, null, 'Invalid user'));
  if (!(await User.exists({ _id: other, is_active: true, workspace_id: req.user.workspace_id }))) return res.status(400).json(new apiResponse(400, null, 'User not found'));
  const key = [String(me), String(other)].sort().join(':');
  let ch = await ChatChannel.findOne({ direct_key: key });
  if (!ch) {
    try { ch = await ChatChannel.create({ workspace_id: req.user.workspace_id, type: 'direct', direct_key: key, created_by: me }); }
    catch (e) { if (e.code === 11000) ch = await ChatChannel.findOne({ direct_key: key }); else throw e; }
    await addMembers(req.db, ch._id, req.user.workspace_id, [me, other]);
    emitChange('chat_channels', {}, [me, other]);
  }
  res.json(new apiResponse(200, { id: String(ch._id) }));
});

export const createGroup = asyncHandler(async (req, res) => {
  const ChatChannel = getChatChannelModel(req.db);
  const User = getUserModel(req.db);
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json(new apiResponse(400, null, 'Group name is required'));
  const ids    = (Array.isArray(req.body.member_ids) ? req.body.member_ids : []).map(oid).filter(Boolean);
  const valid  = await User.find({ _id: { $in: ids }, is_active: true, workspace_id: req.user.workspace_id }).distinct('_id');
  const members = [req.user._id, ...valid];
  const ch = await ChatChannel.create({ workspace_id: req.user.workspace_id, type: 'group', name, created_by: req.user._id });
  await addMembers(req.db, ch._id, req.user.workspace_id, members);
  emitChange('chat_channels', {}, members);
  res.status(201).json(new apiResponse(201, { id: String(ch._id) }));
});
