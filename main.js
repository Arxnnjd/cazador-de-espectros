import * as THREE from "three";
import { MansionWorld } from "./world.js";
import { LevelMenu } from "./Levelmenu.js";
import { SpectralRadar } from "./radar.js";
import { MansionIntroCutscene } from "./introScene.js";
import { SoundManager } from "./soundManager.js";

const canvas = document.getElementById("game-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0b0f17");
scene.fog = new THREE.FogExp2("#0b0f17", 0.014);

const camera = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.1,
  140
);
scene.add(camera);

const world = new MansionWorld(scene, camera);
const sound = new SoundManager();

// --- Elementos del DOM ---
const elCrosshair = document.getElementById("crosshair");
const elCrosshairHint = document.getElementById("crosshair-hint");
const elHud = document.getElementById("hud");
const elHotbarWrap = document.getElementById("hotbar-wrap");

const elHudLevel = document.getElementById("hud-level");
const elHudZone = document.getElementById("hud-zone");
const elHudCordura = document.getElementById("hud-cordura");
const elHudAmmo = document.getElementById("hud-ammo");
const elHudGhosts = document.getElementById("hud-ghosts");
const elHudObj = document.getElementById("hud-obj");

const radarCanvas = document.getElementById("radar-canvas");
const spectralRadar = radarCanvas ? new SpectralRadar(radarCanvas, 29) : null;

const elSlot1 = document.getElementById("slot-1");
const elSlot2 = document.getElementById("slot-2");
const elSlotShield = document.getElementById("slot-shield");
const elSlotSpeed = document.getElementById("slot-speed");
const elValPortalKey = document.getElementById("val-portal-key");
const elValShield = document.getElementById("val-shield");
const elValSpeed = document.getElementById("val-speed");

if (elSlotShield) elSlotShield.style.display = "none";
if (elSlotSpeed) elSlotSpeed.style.display = "none";

const overlayIntro = document.getElementById("overlay-intro");
const overlayLevel = document.getElementById("overlay-level");
const overlayPause = document.getElementById("overlay-pause");
const overlayEnd = document.getElementById("overlay-end");

const elLevelClearTitle = document.getElementById("level-clear-title");
const elLevelClearSub = document.getElementById("level-clear-sub");
const elLevelClearDesc = document.getElementById("level-clear-desc");
const elEndTitle = document.getElementById("end-title");
const elEndDesc = document.getElementById("end-desc");

const btnStart = document.getElementById("btn-start");
const btnNextLevel = document.getElementById("btn-next-level");
const btnResume = document.getElementById("btn-resume");
const btnRestartPause = document.getElementById("btn-restart-pause");
const btnRestartEnd = document.getElementById("btn-restart-end");

// --- Estado del juego ---
const state = {
  screen: "intro", // "intro" | "level_select" | "playing" | "paused" | "level_clear" | "end"
  level: 1,
  hp: 100,
  sanity: 100,
  ectoplasm: 0,
  ghostsKilled: 0,
  ammo: 36,
  weaponMode: 1,
  isFirstPerson: true,
  hasShield: false,
  shieldTimer: 0,
  speedTimer: 0,
  hasPortalKey: false,
  objectiveText: "",
  lastHitTime: 0,
};

const playerPos = new THREE.Vector3(0, 0, 22);
let yaw = 0;
let pitch = 0;

const keysPressed = Object.create(null);
const moveDir = new THREE.Vector3();
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const shotOrigin = new THREE.Vector3();
const shotDir = new THREE.Vector3();
const playerEuler = new THREE.Euler(0, 0, 0, "YXZ");

function clearPressedKeys() {
  for (const k of Object.keys(keysPressed)) {
    delete keysPressed[k];
  }
}

function getSpawnPosForLevel(level) {
  if (level === 3) return [0, 0, 29];
  return [0, 0, 22];
}

function getMissionLabel(level) {
  if (level === 2) return "2 / 3 — Ala Este";
  if (level === 3) return "3 / 3 — Santuario";
  return "1 / 3 — Ala Sur";
}

function getSwitchRoomName(level) {
  if (level === 2) return "Sala de Guardias";
  if (level === 3) return "Galería de Retratos";
  return "Estudio Sureste";
}

function getKeyRoomName(level) {
  if (level === 2) return "Sala de Archivos";
  if (level === 3) return "Sala del Guardián";
  return "Biblioteca Suroeste";
}

function syncObjectiveText() {
  const sw = Array.isArray(world.switches) ? world.switches[0] : null;
  if (sw && !sw.activated) {
    state.objectiveText = `Activa el interruptor [E] en ${getSwitchRoomName(state.level)}`;
    return;
  }
  if (!state.hasPortalKey) {
    state.objectiveText = `Entra a ${getKeyRoomName(state.level)} y toma la Llave del Portal`;
    return;
  }
  state.objectiveText = "Cruza la Cámara del Portal al norte";
}

function setOverlay(activeOverlay) {
  [overlayIntro, overlayLevel, overlayPause, overlayEnd].forEach((ov) => {
    if (!ov) return;
    if (ov === activeOverlay) {
      ov.classList.remove("hidden");
      ov.classList.add("flex");
    } else {
      ov.classList.add("hidden");
      ov.classList.remove("flex");
    }
  });
}

function setGameplayHudVisible(visible) {
  [elCrosshair, elHud, elHotbarWrap].forEach((el) => {
    if (!el) return;
    el.classList.toggle("hidden", !visible);
  });
}

function showLevelSelectScreen() {
  clearPressedKeys();
  state.screen = "level_select";
  world.setAmbientPlaying(false);
  if (document.pointerLockElement) {
    try {
      document.exitPointerLock();
    } catch (_) {}
  }
  setGameplayHudVisible(false);
  setOverlay(null);
  levelMenu.show();
}

function beginMission(levelNumber) {
  const targetLevel = Math.max(1, Math.min(3, levelNumber));
  if (targetLevel > levelMenu.unlockedLevel) {
    return;
  }

  sound.ensureContext();
  clearPressedKeys();
  state.level = targetLevel;
  state.hp = 100;
  state.sanity = 100;
  state.ammo = 36;
  state.hasShield = false;
  state.shieldTimer = 0;
  state.speedTimer = 0;
  state.hasPortalKey = false;
  state.screen = "playing";

  const [sx, sy, sz] = getSpawnPosForLevel(state.level);
  playerPos.set(sx, sy, sz);
  yaw = 0;
  pitch = 0;

  world.setupMission(state.level);
  world.resolveCollision(playerPos, 0.75);
  syncObjectiveText();

  levelMenu.hide();
  setOverlay(null);
  setGameplayHudVisible(true);
  world.setAmbientPlaying(true);

  if (canvas && canvas.requestPointerLock) {
    try {
      canvas.requestPointerLock();
    } catch (_) {}
  }

  const totalGhosts = Array.isArray(world.ghosts) ? world.ghosts.length : 0;
  updateHud(world.getZoneAt(playerPos.x, playerPos.z), totalGhosts);
}

const levelMenu = new LevelMenu({
  onSelectLevel: (chosenLevel) => {
    beginMission(chosenLevel);
  },
  onResetProgress: () => {
    state.level = 1;
    state.ghostsKilled = 0;
    state.ectoplasm = 0;
    world.setupMission(1);
    const [sx, sy, sz] = getSpawnPosForLevel(1);
    playerPos.set(sx, sy, sz);
    world.resolveCollision(playerPos, 0.75);
    levelMenu.show();
  },
});

const introCutscene = new MansionIntroCutscene({
  sound,
  onFinish: () => {
    showLevelSelectScreen();
  },
});

function ensurePauseLevelSelector() {
  if (!overlayPause) return;
  const card = overlayPause.querySelector(".card");
  if (!card || card.querySelector("#pause-level-switcher")) return;

  const box = document.createElement("div");
  box.id = "pause-level-switcher";
  box.style.margin = "0 0 18px 0";
  box.style.display = "flex";
  box.style.gap = "8px";
  box.style.justifyContent = "center";
  box.style.flexWrap = "wrap";

  [1, 2, 3].forEach((lvl) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `Ir a Nivel ${lvl}`;
    b.className = "secondary";
    b.style.padding = "7px 12px";
    b.style.fontSize = "12.5px";
    b.addEventListener("click", () => {
      levelMenu.saveUnlockedLevel(lvl);
      beginMission(lvl);
    });
    box.appendChild(b);
  });

  const actionsEl = card.querySelector(".actions");
  if (actionsEl) {
    card.insertBefore(box, actionsEl);
  } else {
    card.appendChild(box);
  }
}

ensurePauseLevelSelector();

function pauseGame() {
  if (state.screen !== "playing") return;
  clearPressedKeys();
  state.screen = "paused";
  world.setAmbientPlaying(false);
  if (document.pointerLockElement) {
    try {
      document.exitPointerLock();
    } catch (_) {}
  }
  setOverlay(overlayPause);
}

function resumeGame() {
  if (state.screen !== "paused") return;
  clearPressedKeys();
  state.screen = "playing";
  setOverlay(null);
  setGameplayHudVisible(true);
  world.setAmbientPlaying(true);
  if (canvas && canvas.requestPointerLock) {
    try {
      canvas.requestPointerLock();
    } catch (_) {}
  }
}

function openLevelClearOverlay() {
  clearPressedKeys();
  state.screen = "level_clear";
  levelMenu.unlockNextLevel(state.level);
  world.setAmbientPlaying(false);
  if (document.pointerLockElement) {
    try {
      document.exitPointerLock();
    } catch (_) {}
  }
  setGameplayHudVisible(false);

  if (elLevelClearTitle) {
    elLevelClearTitle.textContent = `MISIÓN ${state.level} COMPLETADA`;
  }
  if (elLevelClearSub) {
    elLevelClearSub.textContent =
      state.level < 3
        ? `Siguiente sector desbloqueado: Misión ${state.level + 1} de 3`
        : "Santuario completado";
  }
  if (elLevelClearDesc) {
    elLevelClearDesc.textContent = `Espectros derrotados hasta ahora: ${state.ghostsKilled} · Ectoplasma: ${state.ectoplasm}`;
  }
  setOverlay(overlayLevel);
}

function openEndOverlay(victory) {
  clearPressedKeys();
  state.screen = "end";
  if (victory) {
    levelMenu.unlockNextLevel(state.level);
  }
  world.setAmbientPlaying(false);
  if (document.pointerLockElement) {
    try {
      document.exitPointerLock();
    } catch (_) {}
  }
  setGameplayHudVisible(false);

  if (elEndTitle) {
    elEndTitle.textContent = victory ? "¡MISIÓN CUMPLIDA!" : "FIN DE PARTIDA";
  }
  if (elEndDesc) {
    elEndDesc.textContent = victory
      ? `Completaste las 3 misiones con ${state.ectoplasm} de ectoplasma y ${state.ghostsKilled} espectros derrotados.`
      : `Tu cordura o energía se agotó en la Misión ${state.level}. Espectros derrotados: ${state.ghostsKilled}.`;
  }
  setOverlay(overlayEnd);
}

// --- Botones del HTML ---
if (btnStart) {
  btnStart.addEventListener("click", () => beginMission(levelMenu.unlockedLevel || 1));
}
if (btnNextLevel) {
  btnNextLevel.addEventListener("click", () => {
    if (state.level < 3) {
      levelMenu.unlockNextLevel(state.level);
      beginMission(state.level + 1);
    } else {
      openEndOverlay(true);
    }
  });
}
if (btnResume) {
  btnResume.addEventListener("click", resumeGame);
}
if (btnRestartPause) {
  btnRestartPause.addEventListener("click", () => beginMission(state.level));
}
if (btnRestartEnd) {
  btnRestartEnd.addEventListener("click", () => showLevelSelectScreen());
}

// --- Activación de interruptores con la tecla E ---
function tryActivateNearbySwitch() {
  if (state.screen !== "playing" || !Array.isArray(world.switches)) return false;
  for (const sw of world.switches) {
    if (!sw || sw.activated) continue;
    const dist = Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z);
    if (dist <= 3.6) {
      const opened = world.activateSwitch(sw.id);
      if (opened) {
        sound.playSwitch();
        syncObjectiveText();
        return true;
      }
    }
  }
  return false;
}

// --- Disparo ---
function fireWeapon() {
  if (state.screen !== "playing") return;
  if (state.ammo <= 0) {
    sound.playTone(110, 0.08);
    return;
  }
  const cost = state.weaponMode === 2 ? 2 : 1;
  state.ammo = Math.max(0, state.ammo - cost);
  sound.playShot(state.weaponMode);

  shotOrigin.set(playerPos.x, 1.55, playerPos.z);
  camera.getWorldDirection(shotDir);
  world.spawnShot(shotOrigin, shotDir, state.weaponMode);
}

// --- Controles de teclado y ratón ---
window.addEventListener("keydown", (e) => {
  const code = e.code;
  keysPressed[code] = true;

  if (state.screen === "intro") return;

  if (code === "KeyM") {
    if (state.screen === "level_select") {
      beginMission(levelMenu.selectedLevel || levelMenu.unlockedLevel || 1);
    } else if (
      state.screen === "playing" ||
      state.screen === "paused" ||
      state.screen === "level_clear"
    ) {
      showLevelSelectScreen();
    }
    return;
  }

  if (code === "KeyP") {
    if (state.screen === "playing") pauseGame();
    else if (state.screen === "paused") resumeGame();
    return;
  }

  if (state.screen !== "playing") return;

  if (code === "KeyE") {
    tryActivateNearbySwitch();
  } else if (code === "KeyF") {
    fireWeapon();
  } else if (code === "Digit1") {
    state.weaponMode = 1;
  } else if (code === "Digit2") {
    state.weaponMode = 2;
  } else if (code === "KeyV") {
    state.isFirstPerson = !state.isFirstPerson;
  } else if (code === "KeyR") {
    beginMission(state.level);
  }
});

window.addEventListener("keyup", (e) => {
  keysPressed[e.code] = false;
});

window.addEventListener("blur", clearPressedKeys);

if (canvas) {
  canvas.addEventListener("click", () => {
    sound.ensureContext();
    if (state.screen !== "playing") return;
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try {
        canvas.requestPointerLock();
      } catch (_) {}
    }
    fireWeapon();
  });
}

window.addEventListener("mousemove", (e) => {
  if (state.screen !== "playing" || document.pointerLockElement !== canvas) return;
  const sens = 0.0022;
  yaw -= e.movementX * sens;
  pitch -= e.movementY * sens;
  const maxPitch = Math.PI / 2 - 0.08;
  pitch = Math.max(-maxPitch, Math.min(maxPitch, pitch));
});

// --- Movimiento y cámara ---
function updatePlayer(dt) {
  if (state.screen !== "playing") return false;

  if (keysPressed["ArrowLeft"]) yaw += 2.1 * dt;
  if (keysPressed["ArrowRight"]) yaw -= 2.1 * dt;

  forwardVec.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  rightVec.set(Math.cos(yaw), 0, -Math.sin(yaw));

  let moveForward = 0;
  let moveRight = 0;
  if (keysPressed["KeyW"] || keysPressed["ArrowUp"]) moveForward += 1;
  if (keysPressed["KeyS"] || keysPressed["ArrowDown"]) moveForward -= 1;
  if (keysPressed["KeyD"]) moveRight += 1;
  if (keysPressed["KeyA"]) moveRight -= 1;

  moveDir.set(0, 0, 0);
  moveDir.addScaledVector(forwardVec, moveForward);
  moveDir.addScaledVector(rightVec, moveRight);

  const isMoving = moveDir.lengthSq() > 1e-6;
  if (isMoving) {
    moveDir.normalize();
    const speed = 7.2;
    moveDir.multiplyScalar(speed * dt);
    world.moveWithCollision(playerPos, moveDir, 0.75);
    sound.playFootstep(dt, true);
  }

  playerEuler.set(pitch, yaw, 0, "YXZ");
  camera.quaternion.setFromEuler(playerEuler);

  if (state.isFirstPerson) {
    camera.position.set(playerPos.x, 1.65, playerPos.z);
  } else {
    camera.position.set(
      playerPos.x + Math.sin(yaw) * 4.2,
      3.1,
      playerPos.z + Math.cos(yaw) * 4.2
    );
    camera.lookAt(playerPos.x, 1.5, playerPos.z);
  }

  return isMoving;
}

// --- Interacciones en el mundo ---
function updateWorldInteractions(dt) {
  if (state.screen !== "playing") return;

  try {
    if (Array.isArray(world.keys)) {
      for (const k of world.keys) {
        if (!k || k.collected || !Array.isArray(k.pos)) continue;
        const dist = Math.hypot(playerPos.x - k.pos[0], playerPos.z - k.pos[1]);
        if (dist < 1.9) {
          k.collected = true;
          state.hasPortalKey = true;
          if (k.mesh) k.mesh.visible = false;
          sound.playPickup();
          syncObjectiveText();
        }
      }
    }

    // Solo provisiones de cargador ("ammo") y cordura ("calma")
    if (Array.isArray(world.pickups)) {
      for (const item of world.pickups) {
        if (!item || !item.active || !item.mesh || !item.mesh.position) continue;
        const dist = Math.hypot(
          playerPos.x - item.mesh.position.x,
          playerPos.z - item.mesh.position.z
        );
        if (dist < 1.5) {
          if (item.kind === "ammo") {
            item.active = false;
            item.mesh.visible = false;
            state.ammo = Math.min(120, state.ammo + 20);
            sound.playPickup();
          } else if (item.kind === "calma") {
            item.active = false;
            item.mesh.visible = false;
            state.sanity = Math.min(100, state.sanity + 25);
            state.hp = Math.min(100, state.hp + 20);
            sound.playPickup();
          }
        }
      }
    }

    let hint = "";
    if (Array.isArray(world.switches)) {
      for (const sw of world.switches) {
        if (!sw || sw.activated) continue;
        if (Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z) <= 3.6) {
          hint = "[E] Activar interruptor";
          break;
        }
      }
    }
    if (elCrosshairHint) {
      elCrosshairHint.textContent = hint;
    }

    const portalDoor = Array.isArray(world.doors)
      ? world.doors.find((d) => d && d.id === "door_portal")
      : null;
    if (
      portalDoor &&
      !portalDoor.open &&
      state.hasPortalKey &&
      Array.isArray(portalDoor.pos)
    ) {
      const distDoor = Math.hypot(
        playerPos.x - portalDoor.pos[0],
        playerPos.z - portalDoor.pos[1]
      );
      if (distDoor < 4.5) {
        portalDoor.open = true;
        if (portalDoor.mesh) portalDoor.mesh.visible = false;
        if (portalDoor.colliderRef) {
          world.removeCollider(portalDoor.colliderRef);
          portalDoor.colliderRef = null;
        }
        sound.playDoorOpen();
      }
    }

    if (state.hasPortalKey && playerPos.z <= -33.5 && Math.abs(playerPos.x) < 4.5) {
      sound.playTone(880, 0.3);
      if (state.level < 3) {
        openLevelClearOverlay();
      } else {
        openEndOverlay(true);
      }
      return;
    }

    state.sanity = Math.max(0, state.sanity - 0.35 * dt);
    if (state.sanity <= 0 || state.hp <= 0) {
      openEndOverlay(false);
    }
  } catch (err) {
    console.error("Error en updateWorldInteractions:", err);
  }
}

function handlePlayerHit(damage) {
  if (state.screen !== "playing") return;
  const now = performance.now();
  if (now - state.lastHitTime < 650) return;
  state.lastHitTime = now;

  state.hp = Math.max(0, state.hp - damage);
  state.sanity = Math.max(0, state.sanity - damage * 0.65);
  sound.playTone(125, 0.16);

  if (state.hp <= 0 || state.sanity <= 0) {
    openEndOverlay(false);
  }
}

function handleGhostKilled() {
  state.ghostsKilled += 1;
  state.ectoplasm += 15;
  state.ammo = Math.min(120, state.ammo + 6);
  sound.playGhostHit();
}

function drawRadar() {
  if (!spectralRadar) return;
  spectralRadar.render(
    playerPos,
    world.worldBounds,
    world.ghosts,
    world.pickups,
    world.keys,
    world.switches
  );
}

function updateHud(currentZone, aliveGhosts) {
  const totalGhosts = Array.isArray(world.ghosts) ? world.ghosts.length : 0;
  if (elHudLevel) elHudLevel.textContent = getMissionLabel(state.level);
  if (elHudZone) elHudZone.textContent = currentZone;
  if (elHudCordura) elHudCordura.textContent = String(Math.round(state.sanity));
  if (elHudAmmo) elHudAmmo.textContent = String(state.ammo);
  if (elHudGhosts) {
    elHudGhosts.textContent = `${aliveGhosts} / ${totalGhosts}`;
  }
  if (elHudObj) elHudObj.textContent = state.objectiveText;

  if (elSlot1) elSlot1.classList.toggle("active", state.weaponMode === 1);
  if (elSlot2) elSlot2.classList.toggle("active", state.weaponMode === 2);
  if (elValPortalKey) {
    elValPortalKey.textContent = state.hasPortalKey ? "Lista" : "Falta";
  }
  if (elValShield) elValShield.textContent = "—";
  if (elValSpeed) elValSpeed.textContent = "—";

  drawRadar();
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  introCutscene.resize(window.innerWidth, window.innerHeight);
});

setGameplayHudVisible(false);
setOverlay(null);
levelMenu.hide();
world.setupMission(1);
syncObjectiveText();
const [initX, initY, initZ] = getSpawnPosForLevel(1);
playerPos.set(initX, initY, initZ);
world.resolveCollision(playerPos, 0.75);
introCutscene.start();

let lastTime = performance.now();
const startTime = lastTime;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, (now - lastTime) / 1000);
  const elapsed = (now - startTime) / 1000;
  lastTime = now;

  if (state.screen === "intro") {
    introCutscene.updateAndRender(dt, renderer);
    return;
  }

  if (state.screen === "paused" || state.screen === "level_select") {
    renderer.render(scene, camera);
    return;
  }

  const isMoving = updatePlayer(dt);
  updateWorldInteractions(dt);

  const aliveGhosts = world.update(
    dt,
    elapsed,
    playerPos,
    isMoving,
    state.weaponMode,
    state.isFirstPerson,
    false,
    handlePlayerHit,
    handleGhostKilled
  );

  if (state.screen === "playing") {
    updateHud(world.getZoneAt(playerPos.x, playerPos.z), aliveGhosts);
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);