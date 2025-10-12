const state = require('./state');
const resources = require('./resources');

// Movement cooldown to prevent spam
const MOVE_COOLDOWN = 150; // milliseconds
const DASH_COOLDOWN = 3000; // 3 seconds cooldown for dash
const DASH_DISTANCE = 3; // tiles

function handleMove(socket, direction, io) {
  if (state.getGameStatus() !== 'started' || state.isGamePaused()) return;
  
  const playerId = socket.id;
  const player = state.getPlayer(playerId);
  
  if (!player) return;
  
  // Check if player is frozen
  if (player.frozenUntil && Date.now() < player.frozenUntil) {
    return;
  }

  // Check move cooldown (faster with speed boost)
  const now = Date.now();
  const moveDelay = player.speedBoostUntil && now < player.speedBoostUntil ? 50 : MOVE_COOLDOWN;
  
  if (player.lastMoveTime && now - player.lastMoveTime < moveDelay) {
    return; // Too soon to move again
  }

  player.lastMoveTime = now;

  // Save old coordinates
  const oldX = player.x;
  const oldY = player.y;

  // Update position with torus logic
  switch (direction) {
    case 'left':
      player.x = (player.x - 1 + 20) % 20;
      break;
    case 'right':
      player.x = (player.x + 1) % 20;
      break;
    case 'up':
      player.y = (player.y - 1 + 20) % 20;
      break;
    case 'down':
      player.y = (player.y + 1) % 20;
      break;
    default:
      return;
  }

  // Check for collision with other players (bump/steal mechanic)
  const players = state.getPlayers();
  const collidedPlayer = Object.values(players).find(
    p => p.id !== player.id && p.x === player.x && p.y === player.y
  );

  if (collidedPlayer && collidedPlayer.score > 0) {
    // Steal points on collision
    const stolenPoints = Math.min(2, collidedPlayer.score);
    collidedPlayer.score -= stolenPoints;
    player.score += stolenPoints;
    
    // Emit steal event for visual feedback
    io.emit('playerSteal', {
      thiefId: player.id,
      victimId: collidedPlayer.id,
      points: stolenPoints
    });
  }

  // Check resource collection
  const resourceCollected = resources.collectResource(player.x, player.y, player);

  // Send updates
  io.emit('updatePlayers', state.getPlayers());
  
  if (resourceCollected) {
    io.emit('updateResources', state.getResources());
    socket.emit('resourceCollected');
  }
}

function handleDash(socket, direction, io) {
  if (state.getGameStatus() !== 'started' || state.isGamePaused()) return;
  
  const playerId = socket.id;
  const player = state.getPlayer(playerId);
  
  if (!player) return;
  
  // Check if player is frozen
  if (player.frozenUntil && Date.now() < player.frozenUntil) {
    return;
  }

  // Check dash cooldown
  const now = Date.now();
  if (player.lastDashTime && now - player.lastDashTime < DASH_COOLDOWN) {
    return; // Dash on cooldown
  }

  player.lastDashTime = now;

  // Calculate dash path
  const dashPath = [];
  let newX = player.x;
  let newY = player.y;

  for (let i = 0; i < DASH_DISTANCE; i++) {
    switch (direction) {
      case 'left':
        newX = (newX - 1 + 20) % 20;
        break;
      case 'right':
        newX = (newX + 1) % 20;
        break;
      case 'up':
        newY = (newY - 1 + 20) % 20;
        break;
      case 'down':
        newY = (newY + 1) % 20;
        break;
    }
    dashPath.push({ x: newX, y: newY });
  }

  // Collect resources along the path
  dashPath.forEach(pos => {
    resources.collectResource(pos.x, pos.y, player);
  });

  // Move to final position
  player.x = newX;
  player.y = newY;

  // Emit dash event for visual effects
  io.emit('playerDash', {
    playerId: player.id,
    path: dashPath,
    direction
  });

  // Send updates
  io.emit('updatePlayers', state.getPlayers());
  io.emit('updateResources', state.getResources());
  socket.emit('resourceCollected');
}

function isValidDirection(direction) {
  return ['left', 'right', 'up', 'down'].includes(direction);
}

function getNewPosition(x, y, direction) {
  switch (direction) {
    case 'left':
      return { x: (x - 1 + 20) % 20, y };
    case 'right':
      return { x: (x + 1) % 20, y };
    case 'up':
      return { x, y: (y - 1 + 20) % 20 };
    case 'down':
      return { x, y: (y + 1) % 20 };
    default:
      return { x, y };
  }
}

function checkCollision(x, y, excludePlayerId = null) {
  const players = state.getPlayers();
  
  return Object.values(players).some(p => 
    p.x === x && p.y === y && p.id !== excludePlayerId
  );
}

module.exports = {
  handleMove,
  handleDash,
  isValidDirection,
  getNewPosition,
  checkCollision,
  DASH_COOLDOWN
};