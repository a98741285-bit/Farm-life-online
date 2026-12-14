const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

app.use(express.static(path.join(__dirname, "public")));

const players = new Map();
const friendRequests = new Map();
const friends = new Map();

function sendOnlineList() {
  const online = [...players.values()].map(player => ({
    id: player.id,
    nickname: player.nickname
  }));

  io.emit("onlinePlayers", online);
}

io.on("connection", socket => {
  socket.on("joinGame", nickname => {
    nickname = String(nickname || "").trim().slice(0, 20);

    if (!nickname) nickname = "Гравець";

    players.set(socket.id, {
      id: socket.id,
      nickname
    });

    friendRequests.set(socket.id, []);
    friends.set(socket.id, new Set());

    socket.emit("joinedGame", {
      id: socket.id,
      nickname
    });

    sendOnlineList();
  });

  socket.on("getOnlinePlayers", () => {
    sendOnlineList();
  });

  socket.on("sendFriendRequest", targetId => {
    const sender = players.get(socket.id);
    const target = players.get(targetId);

    if (!sender || !target || targetId === socket.id) return;

    const requests = friendRequests.get(targetId);
    if (!requests) return;

    if (requests.some(request => request.id === socket.id)) return;

    requests.push({
      id: socket.id,
      nickname: sender.nickname
    });

    io.to(targetId).emit("friendRequest", {
      id: socket.id,
      nickname: sender.nickname
    });
  });

  socket.on("acceptFriendRequest", senderId => {
    const sender = players.get(senderId);
    const receiver = players.get(socket.id);

    if (!sender || !receiver) return;

    const requests = friendRequests.get(socket.id) || [];
    const exists = requests.some(request => request.id === senderId);

    if (!exists) return;

    friendRequests.set(
      socket.id,
      requests.filter(request => request.id !== senderId)
    );

    friends.get(socket.id)?.add(senderId);
    friends.get(senderId)?.add(socket.id);

    io.to(socket.id).emit("friendAdded", {
      id: senderId,
      nickname: sender.nickname
    });

    io.to(senderId).emit("friendAdded", {
      id: socket.id,
      nickname: receiver.nickname
    });
  });

  socket.on("rejectFriendRequest", senderId => {
    const requests = friendRequests.get(socket.id) || [];

    friendRequests.set(
      socket.id,
      requests.filter(request => request.id !== senderId)
    );
  });

  socket.on("disconnect", () => {
    players.delete(socket.id);
    friendRequests.delete(socket.id);
    friends.delete(socket.id);

    for (const friendSet of friends.values()) {
      friendSet.delete(socket.id);
    }

    sendOnlineList();
  });
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log("FARM LIFE server running on port " + PORT);
});
