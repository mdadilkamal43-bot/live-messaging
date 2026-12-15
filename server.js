require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const { RtcTokenBuilder, RtcRole } = require('agora-token');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Simple in-memory data (restart par mit jayega)
const users = {};   // socketId -> { name, room }
const rooms = {};   // roomName -> { seats: [null x 8] }

function getRoom(name) {
  if (!rooms[name]) rooms[name] = { seats: Array(8).fill(null) };
  return rooms[name];
}

// 1) Voice token: app yahan se token lekar Agora se judta hai
app.get('/token', (req, res) => {
  const channel = req.query.channel;
  const uid = Number(req.query.uid || 0);
  if (!channel) return res.status(400).json({ error: 'channel chahiye' });

  const expireTime = Math.floor(Date.now() / 1000) + 3600;
  const token = RtcTokenBuilder.buildTokenWithUid(
    process.env.AGORA_APP_ID,
    process.env.AGORA_APP_CERTIFICATE,
    channel,
    uid,
    RtcRole.PUBLISHER,
    expireTime,
    expireTime
  );
  res.json({ token, appId: process.env.AGORA_APP_ID });
});

app.get('/', (req, res) => res.send('Server chal raha hai'));

// 2) Login, rooms, seats aur chat
io.on('connection', (socket) => {
  socket.on('login', (name) => {
    users[socket.id] = { name: String(name).slice(0, 20), room: null };
    socket.emit('logged_in', users[socket.id].name);
  });

  socket.on('join_room', (roomName) => {
    const user = users[socket.id];
    if (!user) return;
    if (user.room) socket.leave(user.room);
    user.room = roomName;
    socket.join(roomName);
    const room = getRoom(roomName);
    socket.emit('room_state', room.seats);
    io.to(roomName).emit('system', user.name + ' aaya');
  });

  socket.on('take_seat', (index) => {
    const user = users[socket.id];
    if (!user || !user.room) return;
    const room = getRoom(user.room);
    if (room.seats[index] === null) {
      room.seats = room.seats.map((s) => (s === user.name ? null : s));
      room.seats[index] = user.name;
      io.to(user.room).emit('room_state', room.seats);
    }
  });

  socket.on('chat', (text) => {
    const user = users[socket.id];
    if (!user || !user.room) return;
    io.to(user.room).emit('chat', { name: user.name, text: String(text).slice(0, 300) });
  });

  socket.on('disconnect', () => {
    const user = users[socket.id];
    if (user && user.room) {
      const room = getRoom(user.room);
      room.seats = room.seats.map((s) => (s === user.name ? null : s));
      io.to(user.room).emit('room_state', room.seats);
      io.to(user.room).emit('system', user.name + ' chala gaya');
    }
    delete users[socket.id];
  });
});

server.listen(process.env.PORT || 3000, () => console.log('Server chal gaya'));
