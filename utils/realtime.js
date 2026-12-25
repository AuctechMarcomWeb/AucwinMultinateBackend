import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { getUserModel } from '../models/tenant/User.model.js';

let io = null;

export function initRealtime(server, corsOptions) {
  import('socket.io').then(({ Server }) => {
    io = new Server(server, { cors: corsOptions || { origin: true, credentials: true }, path: '/socket.io' });

    io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth?.token || String(socket.handshake.query?.token || '');
        const payload = jwt.verify(token, config.jwtSecret);
        // For realtime we need a db — workspace context comes from the token sub (userId)
        // We store userId in token; workspace/db resolved per workspace middleware
        socket.data.userId = payload.sub;
        next();
      } catch {
        next(new Error('unauthorized'));
      }
    });

    io.on('connection', (socket) => {
      socket.join('authenticated');
      socket.join(`user:${socket.data.userId}`);
    });
  });
  return io;
}

export function emitChange(table, extra = {}, userIds = null) {
  if (!io) return;
  const payload = { table, ...extra };
  if (userIds && userIds.length) {
    let target = io;
    for (const id of new Set(userIds.map(String))) target = target.to(`user:${id}`);
    target.emit('change', payload);
  } else {
    io.to('authenticated').emit('change', payload);
  }
}
