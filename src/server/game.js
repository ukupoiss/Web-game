const state = require("./state");
const resources = require("./resources");

function startGame(io) {
  state.setGameStatus("started");
  state.setGamePaused(false);
  state.clearResources();
  state.setRemainingTime(state.getGameTime());

  // random pos , score 0
  const players = state.getPlayers();
  Object.values(players).forEach((p) => {
    p.x = Math.floor(Math.random() * 20);
    p.y = Math.floor(Math.random() * 20);
    p.score = 0;
  });

  resources.startSpawning(io);

  io.emit("gameStarted", {
    players: state.getPlayers(),
    resources: state.getResources(),
  });
  io.emit("updateTimer", state.getRemainingTime());

  startGameTimer(io);
}

function startGameTimer(io) {
  const existingInterval = state.getGameInterval();
  if (existingInterval) {
    clearInterval(existingInterval);
  }

  const gameInterval = setInterval(() => {
    if (state.isGamePaused()) return;

    const remainingTime = state.getRemainingTime() - 1;
    state.setRemainingTime(remainingTime);

    io.emit("updateTimer", remainingTime);

    if (remainingTime <= 0) {
      clearInterval(gameInterval);
      state.setGameInterval(null);
      endGameByTimeout(io);
    }
  }, 1000);

  state.setGameInterval(gameInterval);
}

function endGameByTimeout(io) {
  state.setGameStatus("waiting");
  state.setGamePaused(false);
  resources.stopSpawning();

  const players = state.getAllPlayersArray();
  const winner = players.reduce((a, b) => (a.score > b.score ? a : b), {
    name: "Nobody",
    score: 0,
  });

  io.emit("gameEnded", {
    winner: winner.name,
    score: winner.score,
  });

  // Сбрасываем состояние
  state.clearResources();
  state.resetPlayersReady();
}

function endGameByQuit(io, byName) {
  // Останавливаем игру немедленно
  const gameInterval = state.getGameInterval();
  if (gameInterval) {
    clearInterval(gameInterval);
    state.setGameInterval(null);
  }

  state.setGameStatus("waiting");
  state.setGamePaused(false);
  resources.stopSpawning();

  io.emit("gameQuit", { by: byName });

  // Сбрасываем состояние
  state.clearResources();
  state.resetPlayersReady();
}

function togglePause(io, data) {
  state.setGamePaused(data.paused);
  io.emit("togglePause", {
    paused: state.isGamePaused(),
    by: data.by,
  });
}
function restartGame(io, by) {
  console.log(`Game restarting by ${by}...`);

  // Stop existing timers & resources
  const gameInterval = state.getGameInterval();
  if (gameInterval) {
    clearInterval(gameInterval);
    state.setGameInterval(null);
  }

  resources.stopSpawning();

  // Reset core game state
  state.setGameStatus("started");
  state.setGamePaused(false);
  state.clearResources();
  state.setRemainingTime(state.getGameTime());

  // Reset players — scores, ready status, and random positions
  const players = state.getPlayers();
  Object.values(players).forEach((p) => {
    p.x = Math.floor(Math.random() * 20);
    p.y = Math.floor(Math.random() * 20);
    p.score = 0;
    p.ready = false;
  });

  // Restart resource spawning
  resources.startSpawning(io);

  // Emit new game start data to all players
  io.emit("game-restarted", {
    by,
    players: state.getPlayers(),
    resources: state.getResources(),
  });

  // Restart timer
  startGameTimer(io);
}

function quitGame(socket, io, data) {
  if (state.getGameStatus() !== "started") return;

  const byName = data.by || "Unknown";
  endGameByQuit(io, byName);
}

module.exports = {
  startGame,
  endGameByTimeout,
  endGameByQuit,
  togglePause,
  restartGame,
  quitGame,
};
