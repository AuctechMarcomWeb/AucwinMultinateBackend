import { getChatChannelModel, getChatMemberModel } from '../models/tenant/Chat.model.js';
import { getDepartmentModel } from '../models/tenant/Department.model.js';
import { getUserModel }       from '../models/tenant/User.model.js';

export async function addMembers(db, channelId, workspaceId, userIds) {
  if (!userIds.length) return;
  const ChatMember = getChatMemberModel(db);
  await ChatMember.bulkWrite(
    userIds.map((uid) => ({
      updateOne: {
        filter: { channel_id: channelId, user_id: uid },
        update: { $setOnInsert: { workspace_id: workspaceId, channel_id: channelId, user_id: uid, last_read_at: new Date() } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}

export async function ensureDefaultChannels(db, workspaceId) {
  if (!workspaceId) return;
  const ChatChannel = getChatChannelModel(db);
  const ChatMember  = getChatMemberModel(db);
  const Department  = getDepartmentModel(db);
  const User        = getUserModel(db);

  let general = await ChatChannel.findOne({ type: 'general', workspace_id: workspaceId });
  if (!general) general = await ChatChannel.create({ workspace_id: workspaceId, type: 'general', name: 'General' });

  const [departments, users] = await Promise.all([
    Department.find({ workspace_id: workspaceId }).lean(),
    User.find({ workspace_id: workspaceId, is_active: true }).select('role department_id').lean(),
  ]);

  await addMembers(db, general._id, workspaceId, users.map((u) => u._id));

  const supers = users.filter((u) => u.role === 'super_admin').map((u) => u._id);
  for (const d of departments) {
    let ch = await ChatChannel.findOne({ type: 'department', department_id: d._id, workspace_id: workspaceId });
    if (!ch) ch = await ChatChannel.create({ workspace_id: workspaceId, type: 'department', name: d.name, department_id: d._id });
    else if (ch.name !== d.name) { ch.name = d.name; await ch.save(); }
    const members = users.filter((u) => u.department_id && String(u.department_id) === String(d._id)).map((u) => u._id);
    await addMembers(db, ch._id, workspaceId, [...members, ...supers]);
    const keep    = new Set([...members, ...supers].map(String));
    const current = await ChatMember.find({ channel_id: ch._id }).select('user_id').lean();
    const remove  = current.filter((m) => !keep.has(String(m.user_id))).map((m) => m.user_id);
    if (remove.length) await ChatMember.deleteMany({ channel_id: ch._id, user_id: { $in: remove } });
  }

  const inactive = await User.find({ workspace_id: workspaceId, is_active: false }).distinct('_id');
  if (inactive.length) {
    const defaults = await ChatChannel.find({ workspace_id: workspaceId, type: { $in: ['general', 'department'] } }).distinct('_id');
    await ChatMember.deleteMany({ channel_id: { $in: defaults }, user_id: { $in: inactive } });
  }
}
