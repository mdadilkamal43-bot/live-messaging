// server.js  (npm install express socket.io)
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.get('/', (req, res) => res.send('Server chal raha hai'));

const MAX_SEATS = 8;
const GIFTS = { rose: 5, heart: 10, crown: 50 };
const rooms = {}; // roomId -> { seats: Array(8), users: {socketId: {name, coins}} }

function getRoom(id) {
  if (!rooms[id]) rooms[id] = { seats: Array(MAX_SEATS).fill(null), users: {} };
  return rooms[id];
}
function publicState(id) {
  const r = getRoom(id);
  return {
    seats: r.seats.map((sid) => (sid ? { id: sid, name: r.users[sid].name } : null)),
    online: Object.keys(r.users).length,
  };
}

io.on('connection', (socket) => {
  socket.on('join', ({ roomId, name }) => {
    const r = getRoom(roomId);
    socket.join(roomId);
    socket.data.roomId = roomId;
    r.users[socket.id] = { name: name || 'Guest', coins: 100 };
    socket.emit('coins', r.users[socket.id].coins);
    io.to(roomId).emit('state', publicState(roomId));
    io.to(roomId).emit('chat', { system: true, text: r.users[socket.id].name + ' aaya' });
  });

  socket.on('takeSeat', (index) => {
    const r = rooms[socket.data.roomId];
    if (!r || r.seats[index]) return;
    const old = r.seats.indexOf(socket.id);
    if (old !== -1) r.seats[old] = null;
    r.seats[index] = socket.id;
    io.to(socket.data.roomId).emit('state', publicState(socket.data.roomId));
    // naye speaker ko batao ki baaki speakers se connect ho
    socket.to(socket.data.roomId).emit('newSpeaker', socket.id);
  });

  socket.on('leaveSeat', () => {
    const r = rooms[socket.data.roomId];
    if (!r) return;
    const i = r.seats.indexOf(socket.id);
    if (i !== -1) r.seats[i] = null;
    io.to(socket.data.roomId).emit('state', publicState(socket.data.roomId));
  });

  // WebRTC signaling, ek specific user ko
  socket.on('signal', ({ to, data }) => io.to(to).emit('signal', { from: socket.id, data }));

  socket.on('chat', (text) => {
    const r = rooms[socket.data.roomId];
    if (!r || !text) return;
    io.to(socket.data.roomId).emit('chat', { name: r.users[socket.id].name, text });
  });

  socket.on('gift', ({ type, toId }) => {
    const r = rooms[socket.data.roomId];
    const price = GIFTS[type];
    if (!r || !price || !r.users[toId]) return;
    const me = r.users[socket.id];
    if (me.coins < price) return socket.emit('chat', { system: true, text: 'Coins kam hain' });
    me.coins -= price;
    socket.emit('coins', me.coins);
    io.to(socket.data.roomId).emit('chat', {
      system: true,
      text: me.name + ' ne ' + r.users[toId].name + ' ko ' + type + ' bheja',
    });
  });

  socket.on('disconnect', () => {
    const id = socket.data.roomId;
    const r = rooms[id];
    if (!r) return;
    const i = r.seats.indexOf(socket.id);
    if (i !== -1) r.seats[i] = null;
    const name = r.users[socket.id] && r.users[socket.id].name;
    delete r.users[socket.id];
    io.to(id).emit('state', publicState(id));
    io.to(id).emit('left', socket.id);
    if (name) io.to(id).emit('chat', { system: true, text: name + ' chala gaya' });
  });
});

server.listen(process.env.PORT || 3000);
