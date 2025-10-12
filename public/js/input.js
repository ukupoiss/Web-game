import { state } from "./state.js";
import { KEYS } from "./constants.js";
import { emitMove, emitPause, emitDash } from "./net.js";
import { openQuitModal } from "./ui.js";

// Track last direction for dash
let lastDirection = null;
let dashCooldownRemaining = 0;
const DASH_COOLDOWN = 3000; // 3 seconds

export function bindInput() {
  document.addEventListener("keydown", handleKeyDown);
  
  // Start dash cooldown updater
  setInterval(updateDashCooldown, 100);
}

function handleKeyDown(e) {
  //ignore input in fields
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") {
    return;
  }

  const key = e.key.toLowerCase();

  //quit via Escape
  if (KEYS.QUIT.includes(key)) {
    openQuitModal();
    e.preventDefault();
    return;
  }

  //pause via P
  if (KEYS.PAUSE.includes(key)) {
    emitPause(!state.paused, state.playerName || "Unknown");
    return;
  }

  //block movement if game is paused or modal is open
  if (state.paused || state.quitModalOpen) {
    return;
  }

  // Handle dash with Space bar
  if (key === " " || key === "space") {
    e.preventDefault();
    
    if (dashCooldownRemaining <= 0 && lastDirection) {
      // Trigger dash in last movement direction
      emitDash(lastDirection);
      dashCooldownRemaining = DASH_COOLDOWN;
      
      // Update UI
      updateDashUI();
      
      // Play dash sound if available
      if (window.audioManager) {
        window.audioManager.play('dash');
      }
    }
    return;
  }

  //movement
  let direction = null;
  if (KEYS.MOVE.LEFT.includes(key)) direction = "left";
  else if (KEYS.MOVE.RIGHT.includes(key)) direction = "right";
  else if (KEYS.MOVE.UP.includes(key)) direction = "up";
  else if (KEYS.MOVE.DOWN.includes(key)) direction = "down";

  if (direction) {
    e.preventDefault(); //do not scroll page
    
    // Store last direction for dash
    lastDirection = direction;

    //check if current player has confusion effect
    const currentPlayer = state.players && state.players[state.myId];

    const isConfused =
      currentPlayer &&
      currentPlayer.confusedUntil &&
      Date.now() < currentPlayer.confusedUntil;

    //if player is confused, reverse controls
    if (isConfused) {
      const originalDirection = direction;
      switch (direction) {
        case "left":
          direction = "right";
          break;
        case "right":
          direction = "left";
          break;
        case "up":
          direction = "down";
          break;
        case "down":
          direction = "up";
          break;
      }
      console.log(`🔄 Direction reversed: ${originalDirection} → ${direction}`);
    }

    emitMove(direction);
  }
}

function updateDashCooldown() {
  if (dashCooldownRemaining > 0) {
    dashCooldownRemaining = Math.max(0, dashCooldownRemaining - 100);
    updateDashUI();
  }
}

function updateDashUI() {
  const dashIndicator = document.getElementById('dash-cooldown');
  if (!dashIndicator) return;
  
  if (dashCooldownRemaining <= 0) {
    dashIndicator.classList.add('ready');
    dashIndicator.innerHTML = '⚡';
    dashIndicator.title = 'Dash Ready! (Space)';
  } else {
    dashIndicator.classList.remove('ready');
    const seconds = Math.ceil(dashCooldownRemaining / 1000);
    dashIndicator.innerHTML = `<div class="cooldown-text">${seconds}s</div>`;
    dashIndicator.title = `Dash cooldown: ${seconds}s`;
  }
}

export function getDashCooldown() {
  return dashCooldownRemaining;
}

export function resetDashCooldown() {
  dashCooldownRemaining = 0;
  updateDashUI();
}