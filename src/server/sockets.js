const lobby = require("./lobby");
const game = require("./game");
const movement = require("./movement");

function registerSocketHandlers(io) {
  io.on("connection", (socket) => {
    console.log(`Player connected: ${socket.id}`);

    //player joins lobby
    lobby.joinPlayer(socket, io);

    //=== lobby events ===

    socket.on("setPlayerInfo", ({ name, color }, callback) => {
      lobby.setPlayerInfo(socket, { name, color }, callback, io);
    });

    socket.on("setReady", () => {
      lobby.setPlayerReady(socket, io);
    });

    socket.on("setGameTime", (seconds) => {
      lobby.setGameTime(socket, seconds, io);
    });

    socket.on("startGame", () => {
      if (lobby.canStartGame(socket)) {
        game.startGame(io);
      } else {
        io.emit("alert", { type: "error", message: "there must be at least 2-4 players" });
      }
    });

    //=== game events ===

    socket.on("move", (direction) => {
      if (movement.isValidDirection(direction)) {
        movement.handleMove(socket, direction, io);
      }
    });

     socket.on("dash", (direction) => {
      if (movement.isValidDirection(direction)) {
        movement.handleDash(socket, direction, io);
      }
    });


    socket.on("togglePause", (data) => {
      game.togglePause(io, data);
    });

    socket.on("quitGame", (data) => {
      game.quitGame(socket, io, data);
    });

    socket.on("restartGame", (data) => {
      game.restartGame(io, data.by);
    });

    //=== disconnect ===

    socket.on("disconnect", () => {
      console.log(`Player disconnected: ${socket.id}`);
      lobby.leavePlayer(socket, io);
    });
  });
}

module.exports = {
  registerSocketHandlers,
};
