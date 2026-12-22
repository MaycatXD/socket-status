const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" } // Agar bisa diakses dari web maupun aplikasi native
});

// Menyimpan daftar user yang aktif: { userId: { status, lastSeen, sockets: Set } }
const users = new Map();

app.get('/', (req, res) => {
  const activeList = {};
  users.forEach((val, key) => {
    activeList[key] = { status: val.status, lastSeen: val.lastSeen };
  });
  res.json({ total_users: users.size, users: activeList });
});

io.on('connection', (socket) => {
  const userId = socket.handshake.query.userId;
  if (!userId) return socket.disconnect();

  // Daftarkan koneksi user
  if (!users.has(userId)) {
    users.set(userId, { status: 'online', lastSeen: new Date(), sockets: new Set() });
  }
  const userData = users.get(userId);
  userData.sockets.add(socket.id);
  userData.status = 'online';

  // Kirim info ke semua klien bahwa user ini ONLINE
  io.emit('presence_update', { userId, status: 'online' });

  // Terima perubahan status (misal: pindah tab / minimize aplikasi native -> 'away')
  socket.on('change_status', (newStatus) => {
    if (['online', 'away', 'busy'].includes(newStatus)) {
      userData.status = newStatus;
      io.emit('presence_update', { userId, status: newStatus });
    }
  });

  // Otomatis terpanggil saat browser ditutup, app di-close, atau sinyal putus
  socket.on('disconnect', () => {
    userData.sockets.delete(socket.id);
    if (userData.sockets.size === 0) {
      userData.status = 'offline';
      userData.lastSeen = new Date();
      io.emit('presence_update', {
        userId,
        status: 'offline',
        lastSeen: userData.lastSeen
      });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Presence server jalan di port ${PORT}`));
