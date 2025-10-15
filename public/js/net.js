import { state, setMyId, setConnected, setPaused, setPlayers, setResources } from './state.js';
import { updatePlayers, updateResources, showBombExplosion, showDashEffect, showStealEffect, showComboDisplay } from './render.js';
import { updateLobby, updateTimer, showGameEnded, showGameQuit, showPauseOverlay, playEndSound, playStartSound } from './ui.js';
import { audioManager } from './audio.js';

let socket = null;

export function connect() {
  socket = io();
  
  socket.on('connect', () => {
    setMyId(socket.id);
    setConnected(true);
    updateStatus('connected');
  });
  
  socket.on('disconnect', () => {
    setConnected(false);
    updateStatus('disconnected');
  });
  
  socket.io.on('reconnect_attempt', () => {
    updateStatus('connecting');
  });

  socket.on('updateLobby', (data) => {
    updateLobby(data);
  });

  socket.on('gameStarted', (data) => {
    playStartSound();
    setPlayers(data.players);
    setResources(data.resources);
    updatePlayers(data.players);
    updateResources(data.resources);
    
    const lobby = document.getElementById('lobby');
    const gameContainer = document.getElementById('game-container');
    const pauseOverlay = document.getElementById('pause-overlay');
    const quitBtn = document.getElementById('quit-btn');
    
    lobby.style.display = 'none';
    gameContainer.style.display = 'block';
    pauseOverlay.style.display = 'none';
    quitBtn.style.display = 'inline-block';
  });

  socket.on('updatePlayers', (players) => {
    setPlayers(players);
    updatePlayers(players);
    
    // Check for combos and update display
    const myPlayer = players[state.myId];
    if (myPlayer && myPlayer.currentCombo > 1) {
      showComboDisplay(myPlayer.currentCombo);
    }
  });

  socket.on('updateResources', (resources) => {
    setResources(resources);
    updateResources(resources);
  });

  socket.on('resourceCollected', () => {
    audioManager.play('coin-pickup');
  });

  socket.on('bombExplosion', (data) => {
    showBombExplosion(data.x, data.y);
    audioManager.play('explosion');
  });

  // NEW: Handle dash visual effect
  socket.on('playerDash', (data) => {
    showDashEffect(data);
    audioManager.play('dash');
  });

  // NEW: Handle steal effect
  socket.on('playerSteal', (data) => {
    showStealEffect(data);
    audioManager.play('steal');
  });

  socket.on('updateTimer', (time) => {
    updateTimer(time);
  });

  socket.on('gameEnded', (data) => {
    playEndSound();
    showGameEnded(data);
  });
  socket.on('game-restarted', (data) => {
    import('./ui.js').then(ui => {
    ui.showGameRestarted(data);
    });
  });

  socket.on('gameQuit', (data) => {
    showGameQuit(data);
  });

  socket.on('togglePause', (data) => {
    setPaused(data.paused);
    showPauseOverlay(data);
  });

  socket.on('alert', (err) => {
    alert(err.message);
  });
}

function updateStatus(status) {
  const statusIndicator = document.getElementById('status-indicator');
  if (!statusIndicator) return;
  
  if (status === 'connected') {
    statusIndicator.style.background = '#43b581';
    statusIndicator.title = 'Connected';
  } else if (status === 'connecting') {
    statusIndicator.style.background = '#faa61a';
    statusIndicator.title = 'Reconnecting...';
  } else {
    statusIndicator.style.background = '#f04747';
    statusIndicator.title = 'Disconnected';
  }
}

export const emitMove = (direction) => socket.emit('move', direction);
export const emitDash = (direction) => socket.emit('dash', direction);
export const emitPause = (paused, by) => socket.emit('togglePause', { paused, by });
export const emitRestart = (by) => socket.emit('restartGame', { by });
export const emitQuit = (by) => socket.emit('quitGame', { by });
export const emitReady = () => socket.emit('setReady');
export const emitStart = () => socket.emit('startGame');
export const emitSetGameTime = (seconds) => socket.emit('setGameTime', seconds);
export const emitSetPlayerInfo = (info, callback) => socket.emit('setPlayerInfo', info, callback);