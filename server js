const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static(path.join(__dirname, 'public')));

const TOTAL_ROOMS = 10;
const SEATS_PER_ROOM = 20;
const INITIAL_COINS = 100000000;

const GIFTS = {
  rose: { name: 'Rose', cost: 100, cp: 10, type: 'normal' },
  car: { name: 'Sports Car', cost: 50000, cp: 5000, type: 'normal' },
  guard_card: { name: 'Guard Card', cost: 100000, cp: 10000, type: 'guard' }
};

const rooms = {};
for (let i = 1; i <= TOTAL_ROOMS; i++) {
  rooms[`room-${i}`] = { id: `room-${i}`, name: `Voice Room ${i}`, seats: Array(SEATS_PER_ROOM).fill(null) };
}

const users = {};

function broadcastRoomState(roomId) {
  const room = rooms[roomId];
  if (!room) return;
  const roomUsers = Object.values(users).filter(u => u.roomId === roomId);
  io.to(roomId).emit('room-state', { roomId: room.id, roomName: room.name, seats: room.seats, users: roomUsers });
}

io.on('connection', (socket) => {
  socket.on('join-room', ({ roomId = 'room-1', username }) => {
    const targetRoomId = rooms[roomId] ? roomId : 'room-1';
    const cleanName = (username || 'Guest').trim().slice(0, 20);

    if (users[socket.id] && users[socket.id].roomId) {
      const prevRoomId = users[socket.id].roomId;
      const prevSeat = users[socket.id].seat;
      if (prevSeat !== null && rooms[prevRoomId]) rooms[prevRoomId].seats[prevSeat] = null;
      socket.leave(prevRoomId);
      broadcastRoomState(prevRoomId);
    }

    socket.join(targetRoomId);

    if (!users[socket.id]) {
      users[socket.id] = {
        id: socket.id, name: cleanName, roomId: targetRoomId, seat: null, muted: false,
        coins: INITIAL_COINS, tags: [], cpPoints: 0, cpPartnerId: null, guards: []
      };
    } else {
      users[socket.id].roomId = targetRoomId; users[socket.id].seat = null; users[socket.id].name = cleanName;
    }

    socket.emit('user-profile', users[socket.id]);
    broadcastRoomState(targetRoomId);
    io.to(targetRoomId).emit('system-msg', `${cleanName} joined ${rooms[targetRoomId].name}`);
  });

  socket.on('take-seat', (seatIndex) => {
    const user = users[socket.id];
    if (!user || !user.roomId) return;
    const room = rooms[user.roomId];
    if (!room || seatIndex < 0 || seatIndex >= SEATS_PER_ROOM || room.seats[seatIndex] !== null) return;
    if (user.seat !== null) room.seats[user.seat] = null;
    room.seats[seatIndex] = socket.id;
    user.seat = seatIndex;
    user.muted = false;
    broadcastRoomState(user.roomId);
    io.to(user.roomId).emit('system-msg', `${user.name} took seat #${seatIndex + 1}`);
  });

  socket.on('leave-seat', () => {
    const user = users[socket.id];
    if (!user || user.seat === null || !user.roomId) return;
    const room = rooms[user.roomId];
    if (room) room.seats[user.seat] = null;
    user.seat = null; user.muted = false;
    broadcastRoomState(user.roomId);
  });

  socket.on('toggle-mute', () => {
    const user = users[socket.id];
    if (!user || user.seat === null || !user.roomId) return;
    user.muted = !user.muted;
    broadcastRoomState(user.roomId);
  });

  socket.on('assign-tag', ({ targetId, tag }) => {
    const allowedTags = ['Broad', 'Bestie', 'Confident'];
    const targetUser = users[targetId];
    if (!targetUser || !allowedTags.includes(tag)) return;
    if (!targetUser.tags.includes(tag)) {
      targetUser.tags.push(tag);
      io.to(targetUser.roomId).emit('system-msg', `${targetUser.name} earned the [${tag}] tag!`);
      broadcastRoomState(targetUser.roomId);
    }
  });

  socket.on('send-gift', ({ recipientId, giftId }) => {
    const sender = users[socket.id];
    const recipient = users[recipientId];
    const gift = GIFTS[giftId];
    if (!sender || !recipient || !gift || sender.coins < gift.cost) return;
    sender.coins -= gift.cost;
    sender.cpPoints += gift.cp;
    recipient.cpPoints += gift.cp;
    sender.cpPartnerId = recipient.id;
    recipient.cpPartnerId = sender.id;

    if (gift.type === 'guard') {
      if (!recipient.guards.some(g => g.senderId === sender.id)) {
        recipient.guards.push({ senderId: sender.id, senderName: sender.name, assignedAt: Date.now() });
      }
      io.to(recipient.roomId).emit('system-msg', `🛡️ ${sender.name} became ${recipient.name}'s Guard!`);
    } else {
      io.to(recipient.roomId).emit('system-msg', `🎁 ${sender.name} sent ${gift.name} (+${gift.cp} CP)`);
    }

    socket.emit('user-profile', sender);
    io.to(recipientId).emit('user-profile', recipient);
    broadcastRoomState(recipient.roomId);
  });

  socket.on('disconnect', () => {
    const user = users[socket.id];
    if (user) {
      const room = rooms[user.roomId];
      if (room && user.seat !== null) room.seats[user.seat] = null;
      delete users[socket.id];
      if (user.roomId) broadcastRoomState(user.roomId);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
