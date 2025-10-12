import { state } from "./state.js";
import { GRID } from "./constants.js";
import { audioManager } from "./audio.js";

//render pipeline
let pending = { players: null, resources: null };
let scheduled = false;

const prevPlayerIndex = new Map();
const resourceSet = new Set();

let board = null;
let scoreboard = null;
let effectUpdateInterval = null;
let comboDisplay = null;
let dashCooldownDisplay = null;
let comboHudDisplay = null;

export function initBoard() {
  board = document.getElementById("game-board");
  scoreboard = document.getElementById("scoreboard");

  //create 400 cells
  board.innerHTML = "";
  for (let i = 0; i < GRID.TOTAL_CELLS; i++) {
    const cell = document.createElement("div");
    cell.classList.add("cell");
    board.appendChild(cell);
  }

  // Create HUD elements
  createHUDElements();

  //start periodic effect updates
  startEffectUpdates();
}

function createHUDElements() {
  // Create dash cooldown indicator
  dashCooldownDisplay = document.createElement('div');
  dashCooldownDisplay.id = 'dash-cooldown';
  dashCooldownDisplay.className = 'dash-cooldown ready';
  dashCooldownDisplay.innerHTML = '⚡';
  dashCooldownDisplay.title = 'Dash Ready! (Space)';
  document.body.appendChild(dashCooldownDisplay);

  // Create combo HUD display (hidden initially)
  comboHudDisplay = document.createElement('div');
  comboHudDisplay.className = 'hud-combo';
  comboHudDisplay.style.display = 'none';
  document.body.appendChild(comboHudDisplay);
}

function startEffectUpdates() {
  if (effectUpdateInterval) {
    clearInterval(effectUpdateInterval);
  }

  effectUpdateInterval = setInterval(() => {
    const players = state.players || {};
    const hasActiveEffects = Object.values(players).some(
      (player) =>
        (player.doublePointsUntil && Date.now() < player.doublePointsUntil) ||
        (player.magnetUntil && Date.now() < player.magnetUntil) ||
        (player.frozenUntil && Date.now() < player.frozenUntil) ||
        (player.confusedUntil && Date.now() < player.confusedUntil) ||
        (player.poisonedUntil && Date.now() < player.poisonedUntil) ||
        (player.ghostModeUntil && Date.now() < player.ghostModeUntil) ||
        (player.shieldUntil && Date.now() < player.shieldUntil) ||
        (player.speedBoostUntil && Date.now() < player.speedBoostUntil)
    );

    if (hasActiveEffects) {
      pending.players = players;
      scheduleRender();
    }
    
    // Update combo HUD for current player
    updateComboHUD();
  }, 1000);
}

export function scheduleRender() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    renderFrame();
  });
}

function getPlayerEffects(player) {
  const effects = [];
  const now = Date.now();

  if (player.doublePointsUntil && now < player.doublePointsUntil) {
    const remaining = Math.ceil((player.doublePointsUntil - now) / 1000);
    effects.push({
      class: "double-points",
      icon: "✨",
      text: "2x",
      tooltip: `Double points for ${remaining}s`,
    });
  }

  if (player.magnetUntil && now < player.magnetUntil) {
    const remaining = Math.ceil((player.magnetUntil - now) / 1000);
    effects.push({
      class: "magnet-effect",
      icon: "🧲",
      text: "MAG",
      tooltip: `Magnet effect for ${remaining}s`,
    });
  }

  if (player.shieldUntil && now < player.shieldUntil) {
    const remaining = Math.ceil((player.shieldUntil - now) / 1000);
    effects.push({
      class: "shield-effect",
      icon: "🛡️",
      text: "SHIELD",
      tooltip: `Shield active for ${remaining}s`,
    });
  }

  if (player.speedBoostUntil && now < player.speedBoostUntil) {
    const remaining = Math.ceil((player.speedBoostUntil - now) / 1000);
    effects.push({
      class: "speed-boost-effect",
      icon: "⚡",
      text: "SPEED",
      tooltip: `Speed boost for ${remaining}s`,
    });
  }

  if (player.frozenUntil && now < player.frozenUntil) {
    const remaining = Math.ceil((player.frozenUntil - now) / 1000);
    effects.push({
      class: "frozen-effect",
      icon: "🧊",
      text: "FRZ",
      tooltip: `Frozen for ${remaining}s`,
    });
  }

  if (player.confusedUntil && now < player.confusedUntil) {
    const remaining = Math.ceil((player.confusedUntil - now) / 1000);
    effects.push({
      class: "confused-effect",
      icon: "😵",
      text: "CNF",
      tooltip: `Confused controls for ${remaining}s`,
    });
  }

  if (player.poisonedUntil && now < player.poisonedUntil) {
    const remaining = Math.ceil((player.poisonedUntil - now) / 1000);
    effects.push({
      class: "poisoned-effect",
      icon: "☣️",
      text: "PSN",
      tooltip: `Poisoned for ${remaining}s (-1 HP/2s)`,
    });
  }

  if (player.ghostModeUntil && now < player.ghostModeUntil) {
    const remaining = Math.ceil((player.ghostModeUntil - now) / 1000);
    effects.push({
      class: "ghost-mode-effect",
      icon: "👻",
      text: "GHOST",
      tooltip: `Ghost Mode for ${remaining}s`,
    });
  }

  return effects;
}

function renderFrame() {
  if (pending.players) {
    //remove previous positions
    for (const [id, oldIdx] of prevPlayerIndex) {
      const oldCell = board.children[oldIdx];
      if (oldCell) {
        oldCell.classList.remove("player");
        // Remove all effect classes
        oldCell.classList.remove("double-points", "magnet-effect", "frozen-effect", 
          "confused-effect", "poisoned-effect", "ghost-mode-effect", "shield-effect", "speed-boost-effect");
        
        if (!oldCell.classList.contains("resource")) {
          oldCell.style.backgroundColor = "";
        }
        oldCell.title = "";
      }
    }
    prevPlayerIndex.clear();

    //set new positions
    Object.values(pending.players).forEach((p) => {
      const idx = p.y * GRID.COLS + p.x;
      const cell = board.children[idx];
      if (cell) {
        //check Ghost Mode visibility
        const playersWithGhostMode = Object.values(pending.players).filter(
          (player) =>
            player.id !== state.myId &&
            player.ghostModeUntil &&
            Date.now() < player.ghostModeUntil
        );

        const shouldHideMyself =
          playersWithGhostMode.length > 0 && p.id === state.myId;

        if (shouldHideMyself) {
          prevPlayerIndex.set(p.id, idx);
          return;
        }

        cell.classList.add("player");

        //apply all active effects
        const effects = getPlayerEffects(p);
        effects.forEach(effect => {
          cell.classList.add(effect.class);
        });

        cell.style.backgroundColor = p.color;
        
        const effectTexts = effects.map(e => e.text).join(", ");
        const effectText = effectTexts ? ` [${effectTexts}]` : "";
        
        if (cell.classList.contains("resource")) {
          cell.title = `${p.name}${effectText} (on resource)`;
        } else {
          cell.title = p.name + effectText;
        }
        
        prevPlayerIndex.set(p.id, idx);
      }
    });

    //update scoreboard
    scoreboard.innerHTML =
      "<div style='font-size:18px;font-weight:bold;color:white;text-align:center;margin-bottom:12px;text-shadow: 0 2px 4px rgba(0,0,0,0.5);border-bottom:2px solid rgba(255,255,255,0.3);padding-bottom:8px;'>🏆 Scores</div>" +
      Object.values(pending.players)
        .map((p) => {
          const effects = getPlayerEffects(p);
          const effectsText = effects
            .map(
              (effect) =>
                ` <span class="effect-icon" style="padding:4px 8px;border-radius:12px;font-size:14px;font-weight:bold;" title="${effect.tooltip}">${effect.icon} ${effect.text}</span>`
            )
            .join("");

          return `
          <div style="margin-bottom: 10px; padding: 8px 6px; border-bottom: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.1); border-radius: 6px;">
            <span style="display:inline-block;width:19px;height:16px;background:${p.color};border:2px solid rgba(255,255,255,0.8);margin-right:10px;border-radius:3px;box-shadow:0 2px 4px rgba(0,0,0,0.3);"></span>
            <strong style="font-size:16px;color:white;text-shadow: 0 1px 2px rgba(0,0,0,0.5);">${p.name}:</strong> <span style="font-weight:bold;color:#FFE55C;font-size:16px;text-shadow: 0 1px 2px rgba(0,0,0,0.5);">${p.score}</span>${effectsText}
          </div>
        `;
        })
        .join("");

    pending.players = null;
  }

  if (pending.resources) {
    const nextSet = new Set(pending.resources.map((r) => `${r.x},${r.y}`));
    
    //remove missing resources
    if (resourceSet.size) {
      for (const key of resourceSet) {
        if (!nextSet.has(key)) {
          const [x, y] = key.split(",").map(Number);
          const idx = y * GRID.COLS + x;
          const cell = board.children[idx];
          if (cell) {
            cell.classList.remove("resource", "bomb-resource", "spawning");
            cell.textContent = "";
            cell.style.border = "";
            cell.style.boxShadow = "";

            if (cell.classList.contains("player")) {
              const currentPlayers = state.players || {};
              const playerOnCell = Object.values(currentPlayers).find(
                (p) => p.x === x && p.y === y
              );
              if (playerOnCell) {
                cell.style.backgroundColor = playerOnCell.color;
                cell.title = playerOnCell.name;
              }
            } else {
              cell.style.backgroundColor = "";
              cell.title = "";
            }
          }
        }
      }
    }

    //add new resources with spawn animation
    for (const resource of pending.resources) {
      const key = `${resource.x},${resource.y}`;
      if (!resourceSet.has(key)) {
        const idx = resource.y * GRID.COLS + resource.x;
        const cell = board.children[idx];
        if (cell) {
          cell.classList.add("resource", "spawning");
          
          // Remove spawning class after animation
          setTimeout(() => cell.classList.remove("spawning"), 500);

          if (resource.type === "timeBomb") {
            cell.style.backgroundColor = "";
            cell.classList.add("bomb-resource");
            cell.title = `💣 Time Bomb (+${resource.points || 4} points for deactivation!)`;
            cell.textContent = resource.symbol || "💣";
          } else if (["freezeTrap", "poisonTrap", "confusionTrap"].includes(resource.type)) {
            cell.textContent = "";
            cell.title = "";
            cell.style.backgroundColor = "transparent";
            cell.style.border = "none";
            cell.style.boxShadow = "none";
          } else if (resource.effect === "multiplierZone") {
            cell.classList.add("multiplier-zone");
            cell.style.backgroundColor = "transparent";
            cell.textContent = resource.symbol || "⭐";
            cell.title = `⭐ Multiplier Zone (1.5x points!)`;
          } else {
            cell.classList.remove("bomb-resource");
            cell.style.backgroundColor = resource.color || "#FFD700";
            cell.title = `${resource.type || "Resource"} (+${resource.points || 1} points)`;
            cell.textContent = resource.symbol || "●";
          }
        }
      }
    }
    
    resourceSet.clear();
    pending.resources.forEach((r) => resourceSet.add(`${r.x},${r.y}`));
    pending.resources = null;
  }
}

// === VISUAL EFFECTS FUNCTIONS ===

export function showComboDisplay(comboCount) {
  if (comboCount < 2) return;
  
  // Remove existing combo display if present
  const existing = document.querySelector('.combo-display');
  if (existing) existing.remove();
  
  // Create combo display
  comboDisplay = document.createElement('div');
  comboDisplay.className = 'combo-display';
  
  let comboClass = '';
  let comboText = '';
  
  if (comboCount === 2) {
    comboClass = 'combo-x2';
    comboText = 'COMBO x2! 🔥';
  } else if (comboCount === 3) {
    comboClass = 'combo-x3';
    comboText = 'COMBO x3! 🔥🔥';
  } else if (comboCount === 4) {
    comboClass = 'combo-x4';
    comboText = 'COMBO x4! 🔥🔥🔥';
  } else {
    comboClass = 'combo-x5';
    comboText = `MEGA COMBO x${comboCount}! 🔥🔥🔥🔥`;
  }
  
  comboDisplay.classList.add(comboClass);
  comboDisplay.textContent = comboText;
  document.body.appendChild(comboDisplay);
  
  // Remove after 2 seconds
  setTimeout(() => {
    if (comboDisplay && comboDisplay.parentNode) {
      comboDisplay.remove();
    }
  }, 2000);
}

function updateComboHUD() {
  const myPlayer = state.players && state.players[state.myId];
  
  if (!comboHudDisplay) return;
  
  if (myPlayer && myPlayer.currentCombo > 1) {
    comboHudDisplay.style.display = 'block';
    comboHudDisplay.textContent = `${myPlayer.currentCombo}x COMBO! 🔥`;
  } else {
    comboHudDisplay.style.display = 'none';
  }
}

export function showDashEffect(data) {
  const { playerId, path, direction } = data;
  
  // Create trail effects along the dash path
  path.forEach((pos, index) => {
    setTimeout(() => {
      const idx = pos.y * GRID.COLS + pos.x;
      const cell = board.children[idx];
      if (cell) {
        const trail = document.createElement('div');
        trail.className = 'dash-trail';
        
        const player = state.players[playerId];
        if (player) {
          trail.style.backgroundColor = player.color;
          trail.style.opacity = '0.6';
        }
        
        const rect = cell.getBoundingClientRect();
        const boardRect = board.getBoundingClientRect();
        
        trail.style.position = 'absolute';
        trail.style.left = (rect.left - boardRect.left) + 'px';
        trail.style.top = (rect.top - boardRect.top) + 'px';
        trail.style.width = '30px';
        trail.style.height = '30px';
        trail.style.borderRadius = '50%';
        trail.style.pointerEvents = 'none';
        trail.style.zIndex = '1';
        
        board.appendChild(trail);
        
        // Remove trail after animation
        setTimeout(() => {
          if (trail.parentNode) {
            trail.parentNode.removeChild(trail);
          }
        }, 400);
      }
    }, index * 50); // Stagger the trail
  });
}

export function showStealEffect(data) {
  const { thiefId, victimId, points } = data;
  
  const victim = state.players[victimId];
  if (!victim) return;
  
  const idx = victim.y * GRID.COLS + victim.x;
  const cell = board.children[idx];
  if (!cell) return;
  
  const rect = cell.getBoundingClientRect();
  const boardRect = board.getBoundingClientRect();
  
  const stealIndicator = document.createElement('div');
  stealIndicator.className = 'steal-indicator';
  stealIndicator.textContent = `-${points} 💸`;
  stealIndicator.style.left = (rect.left - boardRect.left + 15) + 'px';
  stealIndicator.style.top = (rect.top - boardRect.top) + 'px';
  
  board.appendChild(stealIndicator);
  
  setTimeout(() => {
    if (stealIndicator.parentNode) {
      stealIndicator.parentNode.removeChild(stealIndicator);
    }
  }, 1000);
}

export function showBombExplosion(x, y) {
  const idx = y * GRID.COLS + x;
  const cell = board.children[idx];
  if (!cell) return;
  
  // Screen shake effect
  board.classList.add('screen-shake');
  setTimeout(() => board.classList.remove('screen-shake'), 500);
  
  const rect = cell.getBoundingClientRect();
  const boardRect = board.getBoundingClientRect();
  
  // Create explosion emoji
  const explosion = document.createElement("div");
  explosion.innerHTML = "💥";
  explosion.style.cssText = `
    position: absolute;
    font-size: 40px;
    z-index: 1000;
    pointer-events: none;
    animation: explosionEffect 1s ease-out forwards;
  `;

  explosion.style.left = (rect.left - boardRect.left + rect.width / 2 - 20) + "px";
  explosion.style.top = (rect.top - boardRect.top + rect.height / 2 - 20) + "px";

  board.appendChild(explosion);

  // Create expanding wave
  const wave = document.createElement('div');
  wave.className = 'explosion-wave';
  wave.style.left = (rect.left - boardRect.left + rect.width / 2 - 15) + 'px';
  wave.style.top = (rect.top - boardRect.top + rect.height / 2 - 15) + 'px';
  
  board.appendChild(wave);

  setTimeout(() => {
    if (explosion.parentNode) explosion.parentNode.removeChild(explosion);
    if (wave.parentNode) wave.parentNode.removeChild(wave);
  }, 1000);
}

export function showParticleEffect(x, y, symbol, color) {
  const idx = y * GRID.COLS + x;
  const cell = board.children[idx];
  if (!cell) return;
  
  const rect = cell.getBoundingClientRect();
  const boardRect = board.getBoundingClientRect();
  
  // Create multiple particles
  for (let i = 0; i < 5; i++) {
    setTimeout(() => {
      const particle = document.createElement('div');
      particle.className = 'particle';
      particle.textContent = symbol;
      particle.style.color = color;
      
      const angle = (Math.PI * 2 * i) / 5;
      const distance = 40;
      const tx = Math.cos(angle) * distance;
      const ty = Math.sin(angle) * distance;
      
      particle.style.setProperty('--tx', `${tx}px`);
      particle.style.setProperty('--ty', `${ty}px`);
      
      particle.style.left = (rect.left - boardRect.left + 15) + 'px';
      particle.style.top = (rect.top - boardRect.top + 15) + 'px';
      
      board.appendChild(particle);
      
      setTimeout(() => {
        if (particle.parentNode) {
          particle.parentNode.removeChild(particle);
        }
      }, 1000);
    }, i * 30);
  }
}

export function cleanup() {
  if (effectUpdateInterval) {
    clearInterval(effectUpdateInterval);
    effectUpdateInterval = null;
  }
}

export function updatePlayers(players) {
  pending.players = players;
  scheduleRender();
}

export function updateResources(resources) {
  if (state.paused) return;
  pending.resources = resources;
  scheduleRender();
}