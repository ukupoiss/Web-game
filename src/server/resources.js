const state = require("./state");

// Enhanced resource types with combos and chains
const RESOURCE_TYPES = [
  { type: "bronze", points: 1, rarity: 0.30, color: "#B8621E", symbol: "🪙", tier: 1 },
  { type: "silver", points: 2, rarity: 0.23, color: "#C0C0C0", symbol: "💵", tier: 2 },
  { type: "gold", points: 3, rarity: 0.13, color: "#FFD700", symbol: "💰", tier: 3 },
  { type: "diamond", points: 10, rarity: 0.005, color: "#68dbfaff", symbol: "💎", tier: 4 },
  
  // Power-ups
  { type: "doublePoints", points: 0, rarity: 0.09, color: "#FFE55C", symbol: "✨", effect: "doublePoints" },
  { type: "magnet", points: 0, rarity: 0.055, color: "#FF4444", symbol: "🧲", effect: "magnet" },
  { type: "shield", points: 0, rarity: 0.045, color: "#4169E1", symbol: "🛡️", effect: "shield" },
  { type: "speedBoost", points: 0, rarity: 0.04, color: "#FF8C00", symbol: "⚡", effect: "speedBoost" },
  { type: "ghostMode", points: 2, rarity: 0.045, color: "#9966CC", symbol: "👻", effect: "ghostMode" },
  { type: "teleport", points: 0, rarity: 0.035, color: "#9966FF", symbol: "🌀", effect: "teleport" },
  
  // Hazards
  { type: "timeBomb", points: 4, rarity: 0.025, color: "#FF0000", symbol: "💣", effect: "timeBomb" },
  { type: "confusionTrap", points: 0, rarity: 0.01, color: "#FF69B4", symbol: "😵", effect: "confusion" },
  { type: "freezeTrap", points: 0, rarity: 0.008, color: "#00BFFF", symbol: "🧊", effect: "freeze" },
  { type: "poisonTrap", points: -2, rarity: 0.007, color: "#32CD32", symbol: "☣️", effect: "poison" },
  
  // Special zones
  { type: "multiplierZone", points: 0, rarity: 0.02, color: "#FFD700", symbol: "⭐", effect: "multiplierZone", duration: 8000 },
];

// Combo system
const COMBO_MULTIPLIERS = {
  2: 1.2,  // 2 in a row: +20%
  3: 1.5,  // 3 in a row: +50%
  4: 2.0,  // 4 in a row: +100%
  5: 3.0   // 5+ in a row: +200%
};

let spawnIntervalId = null;
let cleanupIntervalId = null;
let magnetIntervalId = null;
let bombIntervalId = null;
let poisonIntervalId = null;
let speedBoostIntervalId = null;
let comboCheckIntervalId = null;

function pickResourceTypeWeighted() {
  const r = Math.random();
  let acc = 0;
  let selected = RESOURCE_TYPES[RESOURCE_TYPES.length - 1];

  for (const t of RESOURCE_TYPES) {
    acc += t.rarity;
    if (r <= acc) {
      selected = t;
      break;
    }
  }

  return selected;
}

function spawnResource(io) {
  if (state.getGameStatus() !== "started" || state.isGamePaused()) return;

  const selected = pickResourceTypeWeighted();
  const players = state.getPlayers();
  const resources = state.getResources();

  for (let tries = 0; tries < 20; tries++) {
    const x = Math.floor(Math.random() * 20);
    const y = Math.floor(Math.random() * 20);

    const occupiedByPlayer = Object.values(players).some(
      (p) => p.x === x && p.y === y
    );
    const occupiedByResource = resources.some(
      (res) => res.x === x && res.y === y
    );

    if (occupiedByPlayer || occupiedByResource) continue;

    const resource = {
      x,
      y,
      type: selected.type,
      points: selected.points,
      color: selected.color,
      symbol: selected.symbol,
      effect: selected.effect,
      tier: selected.tier,
      spawnTime: Date.now(),
    };

    if (selected.type === "timeBomb") {
      const randomTime = Math.floor(Math.random() * 6000) + 1000;
      resource.explodeTime = Date.now() + randomTime;
      resource.isBlinking = true;
      resource.canDeactivate = true;
    }

    if (selected.effect === "multiplierZone") {
      resource.expireTime = Date.now() + selected.duration;
    }

    state.addResource(resource);
    io.emit("updateResources", state.getResources());
    return;
  }
}

function startSpawning(io) {
  stopSpawning();
  
  // Spawn resources faster for more dynamic gameplay
  spawnIntervalId = setInterval(() => spawnResource(io), 1500);
  cleanupIntervalId = setInterval(() => cleanupExpiredResources(io), 10000);
  magnetIntervalId = setInterval(() => processMagnetEffects(io), 500);
  bombIntervalId = setInterval(() => processBombEffects(io), 100);
  poisonIntervalId = setInterval(() => processPoisonEffects(io), 2000);
  speedBoostIntervalId = setInterval(() => processSpeedBoostEffects(io), 100);
  comboCheckIntervalId = setInterval(() => processComboDecay(io), 3000);
}

function stopSpawning() {
  if (spawnIntervalId) clearInterval(spawnIntervalId);
  if (cleanupIntervalId) clearInterval(cleanupIntervalId);
  if (magnetIntervalId) clearInterval(magnetIntervalId);
  if (bombIntervalId) clearInterval(bombIntervalId);
  if (poisonIntervalId) clearInterval(poisonIntervalId);
  if (speedBoostIntervalId) clearInterval(speedBoostIntervalId);
  if (comboCheckIntervalId) clearInterval(comboCheckIntervalId);
  
  spawnIntervalId = null;
  cleanupIntervalId = null;
  magnetIntervalId = null;
  bombIntervalId = null;
  poisonIntervalId = null;
  speedBoostIntervalId = null;
  comboCheckIntervalId = null;
}

function cleanupExpiredResources(io) {
  if (state.getGameStatus() !== "started" || state.isGamePaused()) return;

  const resources = state.getResources();
  const currentTime = Date.now();
  const RESOURCE_LIFETIME = 7000;

  const validResources = resources.filter((res) => {
    // Check normal expiry
    if (currentTime - res.spawnTime >= RESOURCE_LIFETIME) return false;
    
    // Check multiplier zone expiry
    if (res.effect === "multiplierZone" && res.expireTime && currentTime >= res.expireTime) {
      return false;
    }
    
    return true;
  });

  if (validResources.length < resources.length) {
    state.setResources(validResources);
    io.emit("updateResources", validResources);
  }
}

function collectResource(playerX, playerY, player) {
  const resources = state.getResources();
  let collected = false;
  let collectedPoints = 0;
  let hasEffect = false;
  let effectType = null;
  let bombDeactivated = false;
  let resourceType = null;
  let resourceTier = null;

  const newResources = resources.filter((res) => {
    if (res.x === playerX && res.y === playerY) {
      if (res.type === "timeBomb" && res.canDeactivate) {
        bombDeactivated = true;
        collectedPoints += res.points || 0;
        collected = true;
        return false;
      } else if (res.type === "timeBomb") {
        return true;
      } else {
        collectedPoints += res.points || 0;
        collected = true;
        resourceType = res.type;
        resourceTier = res.tier;

        if (res.effect) {
          hasEffect = true;
          effectType = res.effect;
        }

        return false;
      }
    }
    return true;
  });

  if (collected) {
    // Initialize combo tracking
    if (!player.comboChain) player.comboChain = [];
    if (!player.lastCollectTime) player.lastCollectTime = 0;
    
    const now = Date.now();
    const timeSinceLastCollect = now - player.lastCollectTime;
    
    // Reset combo if too much time passed (3 seconds)
    if (timeSinceLastCollect > 3000) {
      player.comboChain = [];
    }
    
    // Add to combo chain if same tier
    if (resourceTier && player.comboChain.length > 0) {
      const lastTier = player.comboChain[player.comboChain.length - 1];
      if (lastTier === resourceTier) {
        player.comboChain.push(resourceTier);
      } else {
        player.comboChain = [resourceTier];
      }
    } else if (resourceTier) {
      player.comboChain = [resourceTier];
    }
    
    player.lastCollectTime = now;
    
    // Calculate combo multiplier
    let comboMultiplier = 1.0;
    const comboLength = player.comboChain.length;
    if (comboLength >= 2) {
      comboMultiplier = COMBO_MULTIPLIERS[Math.min(comboLength, 5)] || 3.0;
      player.currentCombo = comboLength;
    } else {
      player.currentCombo = 0;
    }

    // Check for shield protection from traps
    const isTrap = effectType && (effectType === "freeze" || effectType === "confusion" || effectType === "poison");
    if (isTrap && player.shieldUntil && Date.now() < player.shieldUntil) {
      // Shield blocks the trap
      player.shieldUntil = null; // Shield is consumed
      hasEffect = false;
      effectType = null;
      collectedPoints = Math.abs(collectedPoints); // Convert negative to positive
    }

    // Apply multipliers
    let finalPoints = collectedPoints;
    
    // Check if standing in multiplier zone
    const standingInMultiplierZone = resources.some(
      res => res.effect === "multiplierZone" && 
             res.x === playerX && 
             res.y === playerY
    );
    
    if (standingInMultiplierZone) {
      finalPoints *= 1.5;
    }
    
    // Apply double points effect
    const hasDoublePoints = player.doublePointsUntil && Date.now() < player.doublePointsUntil;
    if (hasDoublePoints) {
      finalPoints *= 2;
    }
    
    // Apply combo multiplier
    finalPoints *= comboMultiplier;
    
    // Round the points
    finalPoints = Math.round(finalPoints);

    player.score += finalPoints;
    player.score = Math.max(0, player.score); // Never go below 0
    
    state.setResources(newResources);

    if (hasEffect && !bombDeactivated) {
      applyResourceEffect(player, effectType);
    }
  }

  return collected;
}

function applyResourceEffect(player, effectType) {
  switch (effectType) {
    case "teleport":
      const players = state.getPlayers();
      const resources = state.getResources();
      for (let tries = 0; tries < 50; tries++) {
        const newX = Math.floor(Math.random() * 20);
        const newY = Math.floor(Math.random() * 20);
        const occupiedByPlayer = Object.values(players).some(
          (p) => p.id !== player.id && p.x === newX && p.y === newY
        );
        const occupiedByResource = resources.some(
          (res) => res.x === newX && res.y === newY
        );
        if (!occupiedByPlayer && !occupiedByResource) {
          player.x = newX;
          player.y = newY;
          break;
        }
      }
      break;

    case "doublePoints":
      player.doublePointsUntil = Date.now() + 7000;
      break;

    case "magnet":
      player.magnetUntil = Date.now() + 6000;
      break;

    case "shield":
      player.shieldUntil = Date.now() + 8000;
      break;

    case "speedBoost":
      player.speedBoostUntil = Date.now() + 5000;
      player.moveDelay = 50; // Faster movement
      break;

    case "freeze":
      player.frozenUntil = Date.now() + 4000;
      break;

    case "confusion":
      player.confusedUntil = Date.now() + 6000;
      break;

    case "poison":
      player.poisonedUntil = Date.now() + 6000;
      player.lastPoisonDamage = Date.now();
      break;

    case "ghostMode":
      player.ghostModeUntil = Date.now() + 10000;
      break;

    default:
      console.log(`Unknown effect: ${effectType}`);
  }
}

function processMagnetEffects(io) {
  if (state.getGameStatus() !== "started" || state.isGamePaused()) return;

  const players = state.getPlayers();
  let resources = state.getResources();
  let resourcesChanged = false;
  let playersChanged = false;

  Object.values(players).forEach((player) => {
    if (player.magnetUntil && Date.now() < player.magnetUntil) {
      const resourcesToCollect = [];

      resources.forEach((resource, index) => {
        const distance = Math.abs(resource.x - player.x) + Math.abs(resource.y - player.y);
        if (distance <= 3 && distance > 0) {
          if (resource.type !== "timeBomb") {
            resourcesToCollect.push(index);
          }
        }
      });

      for (let i = resourcesToCollect.length - 1; i >= 0; i--) {
        const resourceIndex = resourcesToCollect[i];
        const resource = resources[resourceIndex];

        let points = resource.points || 0;
        const hasDoublePoints = player.doublePointsUntil && Date.now() < player.doublePointsUntil;
        const finalPoints = hasDoublePoints ? points * 2 : points;
        player.score += finalPoints;

        if (resource.effect) {
          applyResourceEffect(player, resource.effect);
        }

        resources.splice(resourceIndex, 1);
        resourcesChanged = true;
        playersChanged = true;
      }
    }
  });

  if (resourcesChanged) {
    state.setResources(resources);
    io.emit("updateResources", resources);
  }

  if (playersChanged) {
    io.emit("updatePlayers", state.getPlayers());
  }
}

function processBombEffects(io) {
  if (state.getGameStatus() !== "started" || state.isGamePaused()) return;

  let resources = state.getResources();
  const players = state.getPlayers();
  let resourcesChanged = false;
  let playersChanged = false;
  const currentTime = Date.now();

  const bombsToExplode = [];
  resources.forEach((resource, index) => {
    if (resource.type === "timeBomb" && resource.explodeTime <= currentTime) {
      bombsToExplode.push({ index, resource });
    }
  });

  for (let i = bombsToExplode.length - 1; i >= 0; i--) {
    const { index, resource: bomb } = bombsToExplode[i];

    Object.values(players).forEach((player) => {
      const distance = Math.abs(bomb.x - player.x) + Math.abs(bomb.y - player.y);
      if (distance <= 3) {
        // Check for shield
        if (player.shieldUntil && Date.now() < player.shieldUntil) {
          player.shieldUntil = null; // Shield consumed
        } else {
          player.score = Math.max(0, player.score - 3);
          playersChanged = true;
        }
      }
    });

    const resourcesToRemove = [];
    resources.forEach((resource, resIndex) => {
      if (resIndex !== index) {
        const distance = Math.abs(bomb.x - resource.x) + Math.abs(bomb.y - resource.y);
        if (distance <= 3) {
          resourcesToRemove.push(resIndex);
        }
      }
    });

    resourcesToRemove.sort((a, b) => b - a).forEach((resIndex) => {
      resources.splice(resIndex, 1);
      resourcesChanged = true;
    });

    let correctedBombIndex = index;
    resourcesToRemove.forEach((removedIndex) => {
      if (removedIndex < index) {
        correctedBombIndex--;
      }
    });

    resources.splice(correctedBombIndex, 1);
    resourcesChanged = true;

    io.emit("bombExplosion", { x: bomb.x, y: bomb.y });
  }

  if (resourcesChanged) {
    state.setResources(resources);
    io.emit("updateResources", resources);
  }

  if (playersChanged) {
    io.emit("updatePlayers", state.getPlayers());
  }
}

function processPoisonEffects(io) {
  if (state.getGameStatus() !== "started" || state.isGamePaused()) return;

  const players = state.getPlayers();
  let playersChanged = false;
  const currentTime = Date.now();

  Object.values(players).forEach((player) => {
    if (player.poisonedUntil && currentTime < player.poisonedUntil) {
      if (currentTime - (player.lastPoisonDamage || 0) >= 2000) {
        player.score = Math.max(0, player.score - 1);
        player.lastPoisonDamage = currentTime;
        playersChanged = true;
      }
    }
  });

  if (playersChanged) {
    io.emit("updatePlayers", state.getPlayers());
  }
}

function processSpeedBoostEffects(io) {
  if (state.getGameStatus() !== "started" || state.isGamePaused()) return;

  const players = state.getPlayers();
  let playersChanged = false;
  const currentTime = Date.now();

  Object.values(players).forEach((player) => {
    // Reset speed when boost expires
    if (player.speedBoostUntil && currentTime >= player.speedBoostUntil) {
      player.moveDelay = 150; // Normal speed
      player.speedBoostUntil = null;
      playersChanged = true;
    }
  });

  if (playersChanged) {
    io.emit("updatePlayers", state.getPlayers());
  }
}

function processComboDecay(io) {
  if (state.getGameStatus() !== "started" || state.isGamePaused()) return;

  const players = state.getPlayers();
  let playersChanged = false;
  const currentTime = Date.now();

  Object.values(players).forEach((player) => {
    if (player.lastCollectTime && currentTime - player.lastCollectTime > 3000) {
      if (player.comboChain && player.comboChain.length > 0) {
        player.comboChain = [];
        player.currentCombo = 0;
        playersChanged = true;
      }
    }
  });

  if (playersChanged) {
    io.emit("updatePlayers", state.getPlayers());
  }
}

module.exports = {
  RESOURCE_TYPES,
  COMBO_MULTIPLIERS,
  spawnResource,
  startSpawning,
  stopSpawning,
  collectResource,
  pickResourceTypeWeighted,
  processMagnetEffects,
  processBombEffects,
  processPoisonEffects,
  processSpeedBoostEffects,
  processComboDecay,
};