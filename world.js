import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const GLB_PATHS = {
  ghostAcechador: "./assets/models/fantasma_acechador.glb",
  ghostColoso: "./assets/models/fantasma_coloso.glb",
  ghostErrante: "./assets/models/fantasma_errante.glb",
  weaponPulse: "./assets/models/arma_pulso.glb",
  weaponScatter: "./assets/models/arma_dispersor.glb",
  pickupCalma: "./assets/models/provision_calma.glb",
  pickupSpeed: "./assets/models/provision_speed.glb",
  pickupShield: "./assets/models/provision_shield.glb",
  pickupAmmo: "./assets/models/provision_ammo.glb",
};

const GHOST_TYPE_TO_GLB_KEY = {
  acechador: "ghostAcechador",
  coloso: "ghostColoso",
  errante: "ghostErrante",
};

const PICKUP_GLB_KEY = {
  calma: "pickupCalma",
  speed: "pickupSpeed",
  shield: "pickupShield",
  ammo: "pickupAmmo",
};

export class MansionWorld {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.worldBounds = 42;
    this.wallHeight = 4.8;
    this.colliders = [];
    this.levelProps = [];
    this.zoneDefs = [];
    this.ghosts = [];
    this.pickups = [];
    this.keys = [];
    this.doors = [];
    this.switches = [];
    this.projectiles = [];
    this.flickerLights = [];
    this.audioCtx = null;
    this.ambientGain = null;
    this.ambientAudio = null;

    this._tmpToPlayer = new THREE.Vector3();
    this._tmpStep = new THREE.Vector3();
    this._tmpKnock = new THREE.Vector3();
    this._tmpShotDir = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);

    this._boltGeoPulse = new THREE.SphereGeometry(0.14, 5, 5);
    this._boltGeoScatter = new THREE.SphereGeometry(0.19, 5, 5);
    this._boltMatPulse = new THREE.MeshBasicMaterial({ color: "#67e8f9" });
    this._boltMatScatter = new THREE.MeshBasicMaterial({ color: "#f472b6" });

    this.loader = new GLTFLoader();
    this.glbModels = {
      ghostAcechador: null,
      ghostColoso: null,
      ghostErrante: null,
      weaponPulse: null,
      weaponScatter: null,
      pickupCalma: null,
      pickupSpeed: null,
      pickupShield: null,
      pickupAmmo: null,
    };

    this.viewModelGroup = new THREE.Group();
    this.weaponGroup = new THREE.Group();
    this.fallbackWeaponGroup = new THREE.Group();
    this.glbWeaponPulseGroup = null;
    this.glbWeaponScatterGroup = null;
    this.pulseBarrelMat = null;
    this.scatterCoilMat = null;
    this.recoilOffset = 0;
    this.walkBobTimer = 0;

    this.shaderUniforms = {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color("#22d3ee") },
      uColorB: { value: new THREE.Color("#a855f7") },
    };

    this.mats = this.createSharedMaterials();

    this.buildLighting();
    this.buildOuterShell();
    this.buildPortalShader();
    this.buildShieldMesh();
    this.buildHandsAndWeapon();
    this.setupMission(1);
    this.tryLoadOptionalAudio();
    this.loadAllGlbModels();
  }

  sanitizeGlbScene(sceneRoot) {
    const clone = sceneRoot.clone(true);
    clone.traverse((child) => {
      if (!child.isMesh) return;
      if (child.material && child.material.map && !child.geometry?.attributes?.uv) {
        child.material = child.material.clone();
        child.material.map = null;
        child.material.needsUpdate = true;
      }
    });
    return clone;
  }

  loadAllGlbModels() {
    const ghostEntries = [
      ["acechador", GLB_PATHS.ghostAcechador, "ghostAcechador"],
      ["coloso", GLB_PATHS.ghostColoso, "ghostColoso"],
      ["errante", GLB_PATHS.ghostErrante, "ghostErrante"],
    ];

    for (const [ghostType, path, modelKey] of ghostEntries) {
      this.loader.load(
        path,
        (gltf) => {
          this.glbModels[modelKey] = gltf.scene;
          this.applyGlbToGhosts(ghostType);
        },
        undefined,
        () => {}
      );
    }

    this.loader.load(
      GLB_PATHS.weaponPulse,
      (gltf) => {
        this.glbModels.weaponPulse = gltf.scene;
        this.applyGlbToWeapons();
      },
      undefined,
      () => {}
    );

    this.loader.load(
      GLB_PATHS.weaponScatter,
      (gltf) => {
        this.glbModels.weaponScatter = gltf.scene;
        this.applyGlbToWeapons();
      },
      undefined,
      () => {}
    );

    const pickupEntries = [
      ["calma", GLB_PATHS.pickupCalma, "pickupCalma"],
      ["ammo", GLB_PATHS.pickupAmmo, "pickupAmmo"],
    ];

    for (const [kind, path, modelKey] of pickupEntries) {
      this.loader.load(
        path,
        (gltf) => {
          this.glbModels[modelKey] = gltf.scene;
          this.applyGlbToPickups(kind);
        },
        undefined,
        () => {}
      );
    }
  }

  applyGlbToWeapons() {
    if (this.glbModels.weaponPulse && !this.glbWeaponPulseGroup) {
      const model = this.sanitizeGlbScene(this.glbModels.weaponPulse);
      model.scale.setScalar(0.55);
      model.position.set(0, 0.02, -0.18);
      this.glbWeaponPulseGroup = model;
      this.weaponGroup.add(model);
    }

    if (this.glbModels.weaponScatter && !this.glbWeaponScatterGroup) {
      const model = this.sanitizeGlbScene(this.glbModels.weaponScatter);
      model.scale.setScalar(0.55);
      model.position.set(0, 0.02, -0.18);
      this.glbWeaponScatterGroup = model;
      this.weaponGroup.add(model);
    }

    const hasAnyGlbWeapon = Boolean(
      this.glbWeaponPulseGroup || this.glbWeaponScatterGroup
    );
    this.fallbackWeaponGroup.visible = !hasAnyGlbWeapon;
  }

  getPickupGlbScale(kind) {
    if (kind === "speed") return 1.15;
    if (kind === "shield") return 0.95;
    return 0.85;
  }

  applyGlbToPickups(targetKind = null) {
    for (const item of this.pickups) {
      if (!item || !item.mesh || !item.active) continue;
      if (targetKind && item.kind !== targetKind) continue;

      const modelKey = PICKUP_GLB_KEY[item.kind];
      const sourceScene = modelKey ? this.glbModels[modelKey] : null;
      if (!sourceScene) continue;

      const glbMesh = this.sanitizeGlbScene(sourceScene);
      glbMesh.scale.setScalar(this.getPickupGlbScale(item.kind));

      while (item.mesh.children.length > 0) {
        item.mesh.remove(item.mesh.children[0]);
      }
      if (item.mesh.geometry) {
        item.mesh.geometry.dispose();
        item.mesh.geometry = new THREE.BufferGeometry();
      }
      if (item.mesh.material && !Array.isArray(item.mesh.material)) {
        item.mesh.material.dispose();
        item.mesh.material = new THREE.MeshBasicMaterial({ visible: false });
      }
      item.mesh.add(glbMesh);
      item.hasGlb = true;
    }
  }

  createSharedMaterials() {
    const bookColors = ["#5c1d1d", "#1e2e4a", "#1e3a29", "#4a2e16", "#35214d"];
    return {
      floorMat: new THREE.MeshStandardMaterial({
        map: this.createStoneFloorTexture(),
        roughness: 0.85,
        metalness: 0.08,
      }),
      wallMat: new THREE.MeshStandardMaterial({
        map: this.createAbandonedWallTexture(),
        roughness: 0.88,
        metalness: 0.05,
      }),
      trimMat: new THREE.MeshStandardMaterial({
        color: "#1b1512",
        roughness: 0.85,
      }),
      stoneMat: new THREE.MeshStandardMaterial({
        color: "#6b665d",
        roughness: 0.82,
        metalness: 0.08,
      }),
      woodBeamMat: new THREE.MeshStandardMaterial({
        color: "#241913",
        roughness: 0.9,
      }),
      shelfWoodMat: new THREE.MeshStandardMaterial({
        color: "#2b1b13",
        roughness: 0.88,
      }),
      tableMat: new THREE.MeshStandardMaterial({
        color: "#362217",
        roughness: 0.8,
      }),
      metalMat: new THREE.MeshStandardMaterial({
        color: "#7c6838",
        roughness: 0.55,
        metalness: 0.6,
      }),
      flameMat: new THREE.MeshBasicMaterial({ color: "#fde68a" }),
      ceilingMat: new THREE.MeshStandardMaterial({
        color: "#1a1512",
        roughness: 0.92,
      }),
      signFrameMat: new THREE.MeshStandardMaterial({
        color: "#27201a",
        roughness: 0.75,
        metalness: 0.25,
      }),
      bookMats: bookColors.map(
        (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 })
      ),
    };
  }

  createAbandonedWallTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#4b453e";
    ctx.fillRect(0, 0, 128, 128);

    ctx.fillStyle = "#2b1d15";
    ctx.fillRect(10, 26, 108, 74);
    ctx.strokeStyle = "#5c3d28";
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 28, 104, 70);

    ctx.fillStyle = "#191513";
    ctx.fillRect(0, 108, 128, 20);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 1);
    return tex;
  }

  createStoneFloorTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#171b22";
    ctx.fillRect(0, 0, 128, 128);

    const tile = 32;
    for (let gx = 0; gx < 128; gx += tile) {
      for (let gy = 0; gy < 128; gy += tile) {
        ctx.fillStyle =
          (gx / tile + gy / tile) % 2 === 0 ? "#212731" : "#1a1f28";
        ctx.fillRect(gx + 1, gy + 1, tile - 2, tile - 2);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 22);
    return tex;
  }

  createCarpetTexture() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#3b1017";
    ctx.fillRect(0, 0, 64, 64);

    ctx.strokeStyle = "#7c6332";
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 1, 56, 62);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 18);
    return tex;
  }

  createRoomSignTexture(title) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, 512, 128);

    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 38px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title.toUpperCase(), 256, 64);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  addWallSign(x, y, z, rotY, title, spanWidth = 5.6) {
    const tex = this.createRoomSignTexture(title);
    const signGroup = new THREE.Group();
    const frameMat = this.mats.signFrameMat;

    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(spanWidth, 0.36, 0.72),
      frameMat
    );
    lintel.position.y = 0.68;
    signGroup.add(lintel);

    const postGeo = new THREE.BoxGeometry(0.18, 1.25, 0.24);
    const leftPost = new THREE.Mesh(postGeo, frameMat);
    leftPost.position.set(-1.95, 0.05, 0);
    signGroup.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, frameMat);
    rightPost.position.set(1.95, 0.05, 0);
    signGroup.add(rightPost);

    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(4.3, 1.08, 0.16),
      frameMat
    );
    signGroup.add(backing);

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(4.14, 0.96),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    face.position.z = 0.09;
    signGroup.add(face);

    const backFace = new THREE.Mesh(
      new THREE.PlaneGeometry(4.14, 0.96),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    backFace.rotation.y = Math.PI;
    backFace.position.z = -0.09;
    signGroup.add(backFace);

    signGroup.position.set(x, y, z);
    signGroup.rotation.y = rotY;
    this.scene.add(signGroup);
    this.trackObject(signGroup);
    return signGroup;
  }

  registerZone(name, minX, maxX, minZ, maxZ) {
    this.zoneDefs.push({ name, minX, maxX, minZ, maxZ });
  }

  getZoneAt(x, z) {
    for (let i = 0; i < this.zoneDefs.length; i++) {
      const zn = this.zoneDefs[i];
      if (x >= zn.minX && x <= zn.maxX && z >= zn.minZ && z <= zn.maxZ) {
        return zn.name;
      }
    }
    return "Salón Principal";
  }

  buildLighting() {
    const hemi = new THREE.HemisphereLight("#c4d3e3", "#2b241f", 1.3);
    this.scene.add(hemi);

    const dirLight = new THREE.DirectionalLight("#f1ede4", 1.25);
    dirLight.position.set(20, 36, 18);
    dirLight.castShadow = false;
    this.scene.add(dirLight);

    const portalLight = new THREE.PointLight("#38bdf8", 2.4, 28, 1.4);
    portalLight.position.set(0, 3.6, -31);
    this.scene.add(portalLight);

    const hallLight = new THREE.PointLight("#eab308", 2.0, 26, 1.4);
    hallLight.position.set(0, 3.8, 4);
    this.scene.add(hallLight);
  }

  addColliderBox(x, z, w, d, trackAsLevelProp = false) {
    const box = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
    };
    this.colliders.push(box);
    if (trackAsLevelProp) {
      this.levelProps.push({ type: "collider", collider: box });
    }
    return box;
  }

  removeCollider(box) {
    const idx = this.colliders.indexOf(box);
    if (idx !== -1) this.colliders.splice(idx, 1);
  }

  trackObject(obj) {
    this.levelProps.push({ type: "mesh", mesh: obj });
    return obj;
  }

  clearLevelStructures() {
    for (const entry of this.levelProps) {
      if (entry.type === "mesh" && entry.mesh) {
        this.scene.remove(entry.mesh);
      } else if (entry.type === "collider" && entry.collider) {
        this.removeCollider(entry.collider);
      }
    }
    this.levelProps.length = 0;
    this.zoneDefs.length = 0;

    for (const sw of this.switches) {
      if (sw.colliderRef) this.removeCollider(sw.colliderRef);
      if (sw.mesh) this.scene.remove(sw.mesh);
    }
    this.switches.length = 0;
  }

  addWallSegment(x, z, w, h, d, mat, trimMat, baseY = 0, trackAsLevelProp = false) {
    const group = new THREE.Group();
    const mainMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mainMesh.position.y = h / 2;
    group.add(mainMesh);

    const capMesh = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.16, 0.16, d + 0.16),
      trimMat
    );
    capMesh.position.y = h - 0.08;
    group.add(capMesh);

    group.position.set(x, baseY, z);
    this.scene.add(group);
    if (trackAsLevelProp) this.trackObject(group);
    this.addColliderBox(x, z, w, d, trackAsLevelProp);
    return group;
  }

  addWallLine(axis, fixed, from, to, gaps = [], trackAsLevelProp = true) {
    const { wallMat, trimMat } = this.mats;
    const h = this.wallHeight;
    const t = 1.2;
    const lo = Math.min(from, to) - t / 2;
    const hi = Math.max(from, to) + t / 2;

    const cuts = gaps
      .map(([c, w]) => [c - w / 2, c + w / 2])
      .sort((a, b) => a[0] - b[0]);

    const spans = [];
    let cursor = lo;
    for (const [a, b] of cuts) {
      if (a - cursor > 0.05) spans.push([cursor, a]);
      cursor = Math.max(cursor, b);
    }
    if (hi - cursor > 0.05) spans.push([cursor, hi]);

    for (const [a, b] of spans) {
      const len = b - a;
      const mid = (a + b) / 2;
      if (axis === "x") {
        this.addWallSegment(mid, fixed, len, h, t, wallMat, trimMat, 0, trackAsLevelProp);
      } else {
        this.addWallSegment(fixed, mid, t, h, len, wallMat, trimMat, 0, trackAsLevelProp);
      }
    }
  }

  buildClosedRoom(
    cx,
    cz,
    width,
    depth,
    doorSide,
    doorWidth,
    wallH,
    wallThick,
    wallMat,
    trimMat,
    baseY = 0,
    trackAsLevelProp = false
  ) {
    const halfW = width / 2;
    const halfD = depth / 2;

    const makeSideWithDoor = (isHorizontal, fixedCoord, spanLen) => {
      const usableDoor = Math.min(doorWidth, spanLen - 3.0);
      const halfDoor = usableDoor / 2;
      const minEdge = -spanLen / 2;
      const maxEdge = spanLen / 2;

      const seg1Len = -halfDoor - minEdge;
      const seg2Len = maxEdge - halfDoor;

      if (seg1Len > 0.6) {
        const mid1 = minEdge + seg1Len / 2;
        if (isHorizontal) {
          this.addWallSegment(cx + mid1, fixedCoord, seg1Len, wallH, wallThick, wallMat, trimMat, baseY, trackAsLevelProp);
        } else {
          this.addWallSegment(fixedCoord, cz + mid1, wallThick, wallH, seg1Len, wallMat, trimMat, baseY, trackAsLevelProp);
        }
      }

      if (seg2Len > 0.6) {
        const mid2 = halfDoor + seg2Len / 2;
        if (isHorizontal) {
          this.addWallSegment(cx + mid2, fixedCoord, seg2Len, wallH, wallThick, wallMat, trimMat, baseY, trackAsLevelProp);
        } else {
          this.addWallSegment(fixedCoord, cz + mid2, wallThick, wallH, seg2Len, wallMat, trimMat, baseY, trackAsLevelProp);
        }
      }
    };

    if (doorSide === "north") makeSideWithDoor(true, cz - halfD, width);
    else this.addWallSegment(cx, cz - halfD, width, wallH, wallThick, wallMat, trimMat, baseY, trackAsLevelProp);

    if (doorSide === "south") makeSideWithDoor(true, cz + halfD, width);
    else this.addWallSegment(cx, cz + halfD, width, wallH, wallThick, wallMat, trimMat, baseY, trackAsLevelProp);

    if (doorSide === "west") makeSideWithDoor(false, cx - halfW, depth);
    else this.addWallSegment(cx - halfW, cz, wallThick, wallH, depth, wallMat, trimMat, baseY, trackAsLevelProp);

    if (doorSide === "east") makeSideWithDoor(false, cx + halfW, depth);
    else this.addWallSegment(cx + halfW, cz, wallThick, wallH, depth, wallMat, trimMat, baseY, trackAsLevelProp);
  }

  addSwitchDoorBarrier(id, x, z, w, d, color = "#f97316") {
    const doorH = Math.min(4.2, this.wallHeight - 0.4);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.78,
      roughness: 0.3,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, doorH, d), mat);
    mesh.position.set(x, doorH / 2, z);
    this.scene.add(mesh);

    const colliderRef = this.addColliderBox(x, z, w, d);
    this.doors.push({
      id,
      requiresSwitch: true,
      label: "Puerta bloqueada (Activa el interruptor de otra sala)",
      pos: [x, z],
      size: [w, doorH, d],
      color,
      mesh,
      colliderRef,
      open: false,
    });
  }

  addRoomSwitch(id, label, x, z, targetDoorId, offColor = "#ef4444", onColor = "#22c55e") {
    const group = new THREE.Group();

    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.15, 0.95),
      new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.6 })
    );
    pedestal.position.y = 0.575;
    group.add(pedestal);

    const lampMat = new THREE.MeshStandardMaterial({
      color: offColor,
      emissive: offColor,
      emissiveIntensity: 0.9,
    });
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.5), lampMat);
    lamp.position.y = 1.29;
    group.add(lamp);

    const lever = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.62, 6),
      new THREE.MeshStandardMaterial({ color: "#e2e8f0", metalness: 0.7, roughness: 0.3 })
    );
    lever.position.set(0, 1.58, 0);
    lever.rotation.z = 0.35;
    group.add(lever);

    group.position.set(x, 0, z);
    this.scene.add(group);

    const colliderRef = this.addColliderBox(x, z, 0.95, 0.95);
    const sw = {
      id,
      label,
      x,
      z,
      targetDoorId,
      offColor,
      onColor,
      activated: false,
      mesh: group,
      lampMat,
      lever,
      colliderRef,
    };
    this.switches.push(sw);
    return sw;
  }

  activateSwitch(switchId) {
    const sw = this.switches.find((s) => s.id === switchId);
    if (!sw || sw.activated) return false;

    sw.activated = true;
    sw.lampMat.color.set(sw.onColor);
    sw.lampMat.emissive.set(sw.onColor);
    sw.lever.rotation.z = -0.35;
    this.playTone(620, 0.16);

    const door = this.doors.find((d) => d.id === sw.targetDoorId);
    if (door && !door.open) {
      door.open = true;
      if (door.mesh) door.mesh.visible = false;
      if (door.colliderRef) {
        this.removeCollider(door.colliderRef);
        door.colliderRef = null;
      }
    }
    return true;
  }

  addColumn(x, z, stoneMat, height = 4.8, radius = 0.5, trackAsLevelProp = false) {
    const group = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.9, radius, height - 0.6, 8),
      stoneMat
    );
    shaft.position.y = height / 2;
    group.add(shaft);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 2.5, 0.35, radius * 2.5),
      stoneMat
    );
    base.position.y = 0.175;
    group.add(base);

    const top = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 2.6, 0.35, radius * 2.6),
      stoneMat
    );
    top.position.y = height - 0.175;
    group.add(top);

    group.position.set(x, 0, z);
    this.scene.add(group);
    if (trackAsLevelProp) this.trackObject(group);
    this.addColliderBox(x, z, radius * 2.3, radius * 2.3, trackAsLevelProp);
  }

  addBookshelf(x, z, rotY, woodMat, bookMats, baseY = 0, trackAsLevelProp = false) {
    const shelfGroup = new THREE.Group();
    const w = 4.2;
    const h = 3.1;
    const d = 1.0;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
    body.position.y = h / 2;
    shelfGroup.add(body);

    const bookGeo = new THREE.BoxGeometry(0.26, 0.52, 0.22);
    for (let row = 0; row < 2; row++) {
      const by = 0.75 + row * 1.15;
      for (let b = 0; b < 9; b++) {
        const bx = -1.5 + b * 0.38;
        const book = new THREE.Mesh(
          bookGeo,
          bookMats[(row + b) % bookMats.length]
        );
        book.position.set(bx, by, d / 2 - 0.08);
        shelfGroup.add(book);
      }
    }

    shelfGroup.position.set(x, baseY, z);
    shelfGroup.rotation.y = rotY;
    this.scene.add(shelfGroup);
    if (trackAsLevelProp) this.trackObject(shelfGroup);

    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    this.addColliderBox(x, z, w * cos + d * sin, w * sin + d * cos, trackAsLevelProp);
  }

  addTableWithCandle(x, z, tableMat, metalMat, flameMat, w = 3.6, d = 1.6, baseY = 0, trackAsLevelProp = false) {
    const group = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), tableMat);
    top.position.y = 1.1;
    group.add(top);

    const legGeo = new THREE.BoxGeometry(0.22, 1.0, 0.22);
    const legOffsets = [
      [-w / 2 + 0.25, -d / 2 + 0.25],
      [w / 2 - 0.25, -d / 2 + 0.25],
      [-w / 2 + 0.25, d / 2 - 0.25],
      [w / 2 - 0.25, d / 2 - 0.25],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, tableMat);
      leg.position.set(lx, 0.5, lz);
      group.add(leg);
    }

    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.11, 5, 5), flameMat);
    flame.position.set(0, 1.45, 0);
    group.add(flame);

    group.position.set(x, baseY, z);
    this.scene.add(group);
    if (trackAsLevelProp) this.trackObject(group);
    this.addColliderBox(x, z, w, d, trackAsLevelProp);
  }

  addAbandonedCrate(x, z, w, h, d, crateMat, baseY = 0, trackAsLevelProp = false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
    mesh.position.set(x, baseY + h / 2, z);
    mesh.rotation.y = 0.14;
    this.scene.add(mesh);
    if (trackAsLevelProp) this.trackObject(mesh);
    this.addColliderBox(x, z, w, d, trackAsLevelProp);
  }

  getFloorHeightAt() {
    return 0;
  }

  buildOuterShell() {
    const { floorMat, wallMat, trimMat, woodBeamMat, ceilingMat } = this.mats;
    const size = this.worldBounds * 2;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 70),
      new THREE.MeshStandardMaterial({
        map: this.createCarpetTexture(),
        roughness: 0.92,
      })
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.015, 0);
    this.scene.add(carpet);

    const b = this.worldBounds;
    const wallH = this.wallHeight;
    const wallThick = 1.2;
    this.addWallSegment(0, -b, size, wallH, wallThick, wallMat, trimMat);
    this.addWallSegment(0, b, size, wallH, wallThick, wallMat, trimMat);
    this.addWallSegment(-b, 0, wallThick, wallH, size, wallMat, trimMat);
    this.addWallSegment(b, 0, wallThick, wallH, size, wallMat, trimMat);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      ceilingMat
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, wallH, 0);
    this.scene.add(ceiling);

    const beamGeo = new THREE.BoxGeometry(size, 0.28, 0.8);
    for (let z = -28; z <= 28; z += 14) {
      const beam = new THREE.Mesh(beamGeo, woodBeamMat);
      beam.position.set(0, wallH - 0.14, z);
      this.scene.add(beam);
    }
  }

  buildPortalChamber(wallH, wallThick, wallMat, trimMat) {
    this.buildClosedRoom(
      0,
      -30,
      20,
      14,
      "south",
      5.2,
      wallH,
      wallThick,
      wallMat,
      trimMat,
      0,
      true
    );
    this.addWallSegment(-26, -30, 32, wallH, wallThick, wallMat, trimMat, 0, true);
    this.addWallSegment(26, -30, 32, wallH, wallThick, wallMat, trimMat, 0, true);

    this.registerZone("Cámara del Portal", -10, 10, -37, -23);
    this.addWallSign(0, 3.55, -22.35, 0, "Cámara del Portal", 5.4);
  }

  buildLevelLayout(level) {
    this.clearLevelStructures();
    const {
      wallMat,
      trimMat,
      stoneMat,
      shelfWoodMat,
      tableMat,
      metalMat,
      flameMat,
      bookMats,
    } = this.mats;
    const wallH = this.wallHeight;
    const wallThick = 1.2;

    this.buildPortalChamber(wallH, wallThick, wallMat, trimMat);

    if (level === 2) {
      this.addWallSegment(-6, 35.3, wallThick, wallH, 12.2, wallMat, trimMat, 0, true);
      this.addWallSegment(-6, -5.9, wallThick, wallH, 34.2, wallMat, trimMat, 0, true);
      this.addWallSegment(6, 35.3, wallThick, wallH, 12.2, wallMat, trimMat, 0, true);
      this.addWallSegment(6, -5.9, wallThick, wallH, 34.2, wallMat, trimMat, 0, true);

      this.addWallSegment(-20, 4, 28, wallH, wallThick, wallMat, trimMat, 0, true);
      this.addWallSegment(-20, 24, 28, wallH, wallThick, wallMat, trimMat, 0, true);
      this.addWallSegment(-34, 14, wallThick, wallH, 21.2, wallMat, trimMat, 0, true);
      this.addWallSegment(-6, 7.6, wallThick, wallH, 7.2, wallMat, trimMat, 0, true);
      this.addWallSegment(-6, 20.4, wallThick, wallH, 7.2, wallMat, trimMat, 0, true);

      this.addWallSegment(20, 4, 28, wallH, wallThick, wallMat, trimMat, 0, true);
      this.addWallSegment(20, 24, 28, wallH, wallThick, wallMat, trimMat, 0, true);
      this.addWallSegment(34, 14, wallThick, wallH, 21.2, wallMat, trimMat, 0, true);
      this.addWallSegment(6, 7.6, wallThick, wallH, 7.2, wallMat, trimMat, 0, true);
      this.addWallSegment(6, 20.4, wallThick, wallH, 7.2, wallMat, trimMat, 0, true);

      this.addWallSegment(-24, -23, 36, wallH, wallThick, wallMat, trimMat, 0, true);
      this.addWallSegment(24, -23, 36, wallH, wallThick, wallMat, trimMat, 0, true);
      this.addWallSegment(-24, 41.4, 36, wallH, wallThick, wallMat, trimMat, 0, true);
      this.addWallSegment(24, 41.4, 36, wallH, wallThick, wallMat, trimMat, 0, true);
      this.addWallSegment(-24, 0, 36, wallH, wallThick, wallMat, trimMat, 0, true);
      this.addWallSegment(24, 0, 36, wallH, wallThick, wallMat, trimMat, 0, true);

      this.registerZone("Sala de Guardias", -34, -6, 4, 24);
      this.registerZone("Sala de Archivos", 6, 34, 4, 24);
      this.registerZone("Pasillo Central", -6, 6, -23, 41.4);
      this.registerZone("Ala Oeste", -42, -6, -23, 41.4);
      this.registerZone("Ala Este", 6, 42, -23, 41.4);

      this.addWallSign(-6.7, 3.55, 14, -Math.PI / 2, "Sala de Guardias", 5.0);
      this.addWallSign(6.7, 3.55, 14, Math.PI / 2, "Sala de Archivos", 5.0);
      this.addWallSign(-5.3, 3.55, 6, Math.PI / 2, "Pasillo Central", 5.0);

      const colCoords = [
        [-4.6, 22],
        [4.6, 22],
        [-4.6, 6],
        [4.6, 6],
        [-4.6, -12],
        [4.6, -12],
        [-8.2, 11.2],
        [-8.2, 16.8],
        [8.2, 11.2],
        [8.2, 16.8],
      ];
      for (const [cx, cz] of colCoords) {
        this.addColumn(cx, cz, stoneMat, wallH, 0.45, true);
      }

      this.addTableWithCandle(-26, 8, tableMat, metalMat, flameMat, 3.6, 1.5, 0, true);
      this.addAbandonedCrate(-29, 19.5, 1.8, 1.4, 1.8, shelfWoodMat, 0, true);
      this.addAbandonedCrate(-26.8, 20.5, 1.4, 1.1, 1.4, shelfWoodMat, 0, true);

      this.addBookshelf(31.5, 14, -Math.PI / 2, shelfWoodMat, bookMats, 0, true);
      this.addBookshelf(22, 22.2, 0, shelfWoodMat, bookMats, 0, true);
      this.addBookshelf(22, 5.8, Math.PI, shelfWoodMat, bookMats, 0, true);
      this.addTableWithCandle(19, 8.5, tableMat, metalMat, flameMat, 3.2, 1.4, 0, true);

      this.addAbandonedCrate(-18, -5, 1.8, 1.3, 1.8, shelfWoodMat, 0, true);
      this.addBookshelf(20, -5, Math.PI, shelfWoodMat, bookMats, 0, true);
      return;
    }

    if (level === 3) {
      const D = 4.0;
      const P = 5.2;
      const hD = D / 2 + wallThick / 2;
      const hP = P / 2 + wallThick / 2;

      this.addWallLine("z", -6, 22, 42, [[32, D]]);
      this.addWallLine("z", 6, 22, 42, [[32, D]]);
      this.addWallLine("x", 22, -6, 6, [[0, D]]);

      this.addWallLine("z", -hD, 16, 22);
      this.addWallLine("z", hD, 16, 22);

      this.addWallLine("x", 16, -10, 10, [[0, D]]);
      this.addWallLine("x", 4, -10, 10, [[0, D]]);
      this.addWallLine("z", -10, 4, 16, [[10, D]]);
      this.addWallLine("z", 10, 4, 16, [[9, D]]);

      this.addWallLine("x", 9 - hD, 10, 20);
      this.addWallLine("x", 9 + hD, 10, 20);

      this.addWallLine("z", 20, 2, 16, [[9, D]]);
      this.addWallLine("z", 34, 2, 16);
      this.addWallLine("x", 2, 20, 34);
      this.addWallLine("x", 16, 20, 34);

      this.addWallLine("z", 8, -12, 4);
      this.addWallLine("z", -8, -12, 4, [[-8, D]]);
      this.addWallLine("x", -12, -8, 8, [[0, P]]);

      this.addWallLine("z", -hP, -23, -12);
      this.addWallLine("z", hP, -23, -12);

      this.addWallLine("x", -8 - hD, -20, -8);
      this.addWallLine("x", -8 + hD, -20, -8);

      this.addWallLine("z", -20, -15, -1, [[-8, D]]);
      this.addWallLine("z", -34, -15, -1);
      this.addWallLine("x", -15, -34, -20);
      this.addWallLine("x", -1, -34, -20);

      this.addWallLine("x", 10 - hD, -16, -10);
      this.addWallLine("x", 10 + hD, -16, -10);
      this.addWallLine("z", -16, 4, 16, [[10, D]]);
      this.addWallLine("z", -34, 4, 16);
      this.addWallLine("x", 4, -34, -16);
      this.addWallLine("x", 16, -34, -16);

      this.addWallLine("x", 32 - hD, 6, 14);
      this.addWallLine("x", 32 + hD, 6, 14);
      this.addWallLine("z", 14, 24, 40, [[32, D]]);
      this.addWallLine("z", 32, 24, 40);
      this.addWallLine("x", 24, 14, 32);
      this.addWallLine("x", 40, 14, 32);

      this.addWallLine("x", 32 - hD, -14, -6);
      this.addWallLine("x", 32 + hD, -14, -6);
      this.addWallLine("z", -14, 24, 40, [[32, D]]);
      this.addWallLine("z", -32, 24, 40);
      this.addWallLine("x", 24, -32, -14);
      this.addWallLine("x", 40, -32, -14);

      this.registerZone("Sala del Guardián", -34, -20, -15, -1);
      this.registerZone("Galería de Retratos", 20, 34, 2, 16);
      this.registerZone("Biblioteca Olvidada", -34, -16, 4, 16);
      this.registerZone("Capilla Sombría", 14, 32, 24, 40);
      this.registerZone("Cripta Antigua", -32, -14, 24, 40);
      this.registerZone("Pasillo de la Biblioteca", -16, -10, 7.4, 12.6);
      this.registerZone("Pasillo de la Capilla", 6, 14, 29.4, 34.6);
      this.registerZone("Pasillo de la Cripta", -14, -6, 29.4, 34.6);
      this.registerZone("Pasillo Oeste", -20, -8, -10.6, -5.4);
      this.registerZone("Pasillo Este", 10, 20, 6.4, 11.6);
      this.registerZone("Corredor del Portal", -hP, hP, -23, -12);
      this.registerZone("Claustro Norte", -8, 8, -12, 4);
      this.registerZone("Salón Central", -10, 10, 4, 16);
      this.registerZone("Pasillo de Enlace", -hP, hP, 16, 22);
      this.registerZone("Atrio de Entrada", -6, 6, 22, 42);

      this.addWallSign(0, 3.55, 16, 0, "Salón Central", 5.0);
      this.addWallSign(0, 3.55, 4, 0, "Claustro Norte", 5.0);
      this.addWallSign(20, 3.55, 9, Math.PI / 2, "Galería de Retratos", 5.0);
      this.addWallSign(-27, 3.55, -1.0, Math.PI, "Sala del Guardián", 5.0);
      this.addWallSign(-16, 3.55, 10, Math.PI / 2, "Biblioteca Olvidada", 5.0);
      this.addWallSign(14, 3.55, 32, Math.PI / 2, "Capilla Sombría", 5.0);
      this.addWallSign(-14, 3.55, 32, Math.PI / 2, "Cripta Antigua", 5.0);

      const cols = [
        [-3.6, 27], [3.6, 27],
        [-6.5, 6.5], [6.5, 6.5],
        [-6.5, 13.5], [6.5, 13.5],
        [-4.5, -2], [4.5, -2],
        [-4.5, -9], [4.5, -9],
        [25.5, 5], [25.5, 13],
        [-25.5, -4.5], [-25.5, -11.5],
        [-24, 7], [-24, 13],
        [20, 28], [26, 28], [20, 36], [26, 36],
        [-20, 28], [-26, 28], [-20, 36], [-26, 36],
      ];
      for (const [cx, cz] of cols) {
        this.addColumn(cx, cz, stoneMat, wallH, 0.45, true);
      }

      this.addBookshelf(-4.9, 38.5, Math.PI / 2, shelfWoodMat, bookMats, 0, true);
      this.addBookshelf(4.9, 38.5, -Math.PI / 2, shelfWoodMat, bookMats, 0, true);
      this.addAbandonedCrate(-8.6, 14.6, 1.5, 1.2, 1.5, shelfWoodMat, 0, true);
      this.addAbandonedCrate(8.6, 14.6, 1.5, 1.2, 1.5, shelfWoodMat, 0, true);
      this.addAbandonedCrate(6.6, -10.4, 1.5, 1.2, 1.5, shelfWoodMat, 0, true);
      this.addBookshelf(32.9, 5.5, -Math.PI / 2, shelfWoodMat, bookMats, 0, true);
      this.addTableWithCandle(27, 14.5, tableMat, metalMat, flameMat, 2.6, 1.2, 0, true);
      this.addTableWithCandle(-27, -13.5, tableMat, metalMat, flameMat, 2.6, 1.2, 0, true);
      this.addBookshelf(-32.9, 10, Math.PI / 2, shelfWoodMat, bookMats, 0, true);
      this.addTableWithCandle(23, 24.8, tableMat, metalMat, flameMat, 2.8, 1.2, 0, true);
      this.addAbandonedCrate(-15.5, 25.5, 1.6, 1.3, 1.6, shelfWoodMat, 0, true);
      this.addAbandonedCrate(-29, 38.5, 1.6, 1.3, 1.6, shelfWoodMat, 0, true);
      return;
    }

    this.buildClosedRoom(-25, 25, 18, 15, "north", 4.8, wallH, wallThick, wallMat, trimMat, 0, true);
    this.buildClosedRoom(25, 25, 18, 15, "north", 4.8, wallH, wallThick, wallMat, trimMat, 0, true);
    this.buildClosedRoom(-25, -10, 18, 16, "east", 4.8, wallH, wallThick, wallMat, trimMat, 0, true);
    this.buildClosedRoom(25, -10, 18, 16, "west", 4.8, wallH, wallThick, wallMat, trimMat, 0, true);

    this.addWallSegment(-38, 25, 8, wallH, wallThick, wallMat, trimMat, 0, true);
    this.addWallSegment(38, 25, 8, wallH, wallThick, wallMat, trimMat, 0, true);
    this.addWallSegment(-38, -10, 8, wallH, wallThick, wallMat, trimMat, 0, true);
    this.addWallSegment(38, -10, 8, wallH, wallThick, wallMat, trimMat, 0, true);

    this.registerZone("Biblioteca Suroeste", -34, -16, 17.5, 32.5);
    this.registerZone("Estudio Sureste", 16, 34, 17.5, 32.5);
    this.registerZone("Bodega Noroeste", -34, -16, -18, -2);
    this.registerZone("Archivo Noreste", 16, 34, -18, -2);
    this.registerZone("Salón Principal", -16, 16, -23, 42);

    this.addWallSign(-25, 3.55, 16.9, 0, "Biblioteca Suroeste", 5.0);
    this.addWallSign(25, 3.55, 16.9, 0, "Estudio Sureste", 5.0);
    this.addWallSign(-15.4, 3.55, -10, Math.PI / 2, "Bodega Noroeste", 5.0);
    this.addWallSign(15.4, 3.55, -10, -Math.PI / 2, "Archivo Noreste", 5.0);

    const colCoords = [
      [-7.5, -14],
      [7.5, -14],
      [-7.5, 0],
      [7.5, 0],
      [-7.5, 14],
      [7.5, 14],
    ];
    for (const [cx, cz] of colCoords) {
      this.addColumn(cx, cz, stoneMat, wallH, 0.5, true);
    }

    this.addBookshelf(-27, 23, 0, shelfWoodMat, bookMats, 0, true);
    this.addBookshelf(-27, 28, 0, shelfWoodMat, bookMats, 0, true);
    this.addBookshelf(-27, -12, 0, shelfWoodMat, bookMats, 0, true);
    this.addBookshelf(27, -12, 0, shelfWoodMat, bookMats, 0, true);

    this.addTableWithCandle(25, 22, tableMat, metalMat, flameMat, 4.2, 1.8, 0, true);
    this.addTableWithCandle(25, -10, tableMat, metalMat, flameMat, 4.6, 2.0, 0, true);
    this.addTableWithCandle(0, 6, tableMat, metalMat, flameMat, 3.6, 1.6, 0, true);

    this.addAbandonedCrate(-21, -7, 1.8, 1.4, 1.8, shelfWoodMat, 0, true);
    this.addAbandonedCrate(21, -7, 1.6, 1.2, 1.6, shelfWoodMat, 0, true);
  }

  buildPortalShader() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.shaderUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          float dist = length(vUv - 0.5);
          float angle = atan(vUv.y - 0.5, vUv.x - 0.5);
          float swirl = sin(dist * 24.0 - uTime * 4.0 + angle * 3.0) * 0.5 + 0.5;
          float alpha = smoothstep(0.5, 0.04, dist) * (0.4 + 0.5 * swirl);
          vec3 col = mix(uColorA, uColorB, swirl);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const portal = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), mat);
    portal.position.set(0, 2.35, -35.5);
    this.scene.add(portal);
    this.portalMesh = portal;

    const frameMat = new THREE.MeshStandardMaterial({
      color: "#1e293b",
      roughness: 0.45,
      metalness: 0.65,
    });
    const pillarGeo = new THREE.BoxGeometry(0.6, this.wallHeight, 0.8);
    const leftPillar = new THREE.Mesh(pillarGeo, frameMat);
    leftPillar.position.set(-2.9, this.wallHeight / 2, -35.5);
    this.scene.add(leftPillar);

    const rightPillar = new THREE.Mesh(pillarGeo, frameMat);
    rightPillar.position.set(2.9, this.wallHeight / 2, -35.5);
    this.scene.add(rightPillar);
  }

  buildShieldMesh() {
    const shieldMat = new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.25,
    });

    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 10, 10),
      shieldMat
    );
    this.shieldMesh.visible = false;
    this.scene.add(this.shieldMesh);
  }

  buildHandsAndWeapon() {
    this.camera.add(this.viewModelGroup);
    this.viewModelGroup.position.set(0.32, -0.28, -0.58);

    const skinMat = new THREE.MeshStandardMaterial({
      color: "#d6a384",
      roughness: 0.65,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: "#1e293b",
      roughness: 0.75,
    });
    const bodyMetalMat = new THREE.MeshStandardMaterial({
      color: "#334155",
      roughness: 0.4,
      metalness: 0.75,
    });

    this.pulseBarrelMat = new THREE.MeshStandardMaterial({
      color: "#38bdf8",
      emissive: "#0284c7",
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });
    this.scatterCoilMat = new THREE.MeshStandardMaterial({
      color: "#f472b6",
      emissive: "#db2777",
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });

    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.14, 0.42),
      bodyMetalMat
    );
    receiver.position.set(0, 0.02, -0.05);
    this.fallbackWeaponGroup.add(receiver);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.032, 0.34, 8),
      this.pulseBarrelMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, -0.32);
    this.fallbackWeaponGroup.add(barrel);

    const coilGeo = new THREE.BoxGeometry(0.025, 0.045, 0.22);
    const leftCoil = new THREE.Mesh(coilGeo, this.scatterCoilMat);
    leftCoil.position.set(-0.068, 0.03, -0.24);
    this.fallbackWeaponGroup.add(leftCoil);

    const rightCoil = new THREE.Mesh(coilGeo, this.scatterCoilMat);
    rightCoil.position.set(0.068, 0.03, -0.24);
    this.fallbackWeaponGroup.add(rightCoil);

    this.weaponGroup.add(this.fallbackWeaponGroup);

    const rightForearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.068, 0.34, 8),
      gloveMat
    );
    rightForearm.rotation.x = Math.PI / 2.4;
    rightForearm.position.set(0.04, -0.1, 0.14);
    this.weaponGroup.add(rightForearm);

    const rightHand = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.08, 0.1),
      skinMat
    );
    rightHand.position.set(0.02, -0.05, 0.01);
    this.weaponGroup.add(rightHand);

    const leftForearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.065, 0.36, 8),
      gloveMat
    );
    leftForearm.rotation.x = Math.PI / 2.2;
    leftForearm.rotation.z = -0.25;
    leftForearm.position.set(-0.14, -0.11, 0.04);
    this.weaponGroup.add(leftForearm);

    const leftHand = new THREE.Mesh(
      new THREE.BoxGeometry(0.082, 0.075, 0.095),
      skinMat
    );
    leftHand.position.set(-0.04, -0.02, -0.15);
    this.weaponGroup.add(leftHand);

    this.viewModelGroup.add(this.weaponGroup);
    this.applyGlbToWeapons();
  }

  createKeyMesh(color) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.7,
      metalness: 0.6,
      roughness: 0.25,
    });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 6, 12), mat);
    bow.position.y = 0.25;
    group.add(bow);

    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.06), mat);
    stem.position.y = -0.12;
    group.add(stem);

    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), mat);
    bit.position.set(0.08, -0.26, 0);
    group.add(bit);

    return group;
  }

  clearProjectiles() {
    for (const p of this.projectiles) {
      if (p && p.mesh) this.scene.remove(p.mesh);
    }
    this.projectiles.length = 0;
  }

  setupMission(level) {
    const safeLevel = level === 2 || level === 3 ? level : 1;
    this.clearProjectiles();
    this.buildLevelLayout(safeLevel);

    const missionConfigs = {
      1: {
        keyName: "Llave del Portal (Misión 1)",
        keyRoom: "Biblioteca Suroeste",
        switchRoom: "Estudio Sureste",
        keyPos: [-25, 25],
        keyDoor: { id: "door_key_1", x: -25, z: 17.5, w: 4.8, d: 1.2 },
        switchPos: [25, 27.5],
        portalDoorZ: -23,
        color: "#facc15",
      },
      2: {
        keyName: "Llave del Portal (Misión 2)",
        keyRoom: "Sala de Archivos",
        switchRoom: "Sala de Guardias",
        keyPos: [27.5, 14],
        keyDoor: { id: "door_key_2", x: 6, z: 14, w: 1.2, d: 5.6 },
        switchPos: [-21, 14],
        portalDoorZ: -23,
        color: "#38bdf8",
      },
      3: {
        keyName: "Llave Maestra del Portal (Misión 3)",
        keyRoom: "Sala del Guardián",
        switchRoom: "Galería de Retratos",
        keyPos: [-30, -8],
        keyDoor: { id: "door_key_3", x: -20, z: -8, w: 1.2, d: 4.0 },
        switchPos: [30, 9],
        portalDoorZ: -23,
        color: "#fb923c",
      },
    };

    // Distribución equilibrada y desafiante por sectores de cada misión
    const missionGhostConfigs = {
      1: [
        [-24, 23, "errante"],
        [-28, 28, "acechador"],
        [22, 22, "errante"],
        [27, 25, "acechador"],
        [-14, 0, "acechador"],
        [14, -8, "errante"],
        [-22, -8, "coloso"],
        [22, -8, "acechador"],
        [0, -18, "acechador"],
      ],
      2: [
        [24, 14, "acechador"],
        [30, 10, "coloso"],
        [-20, 14, "errante"],
        [-26, 11, "acechador"],
        [0, 14, "errante"],
        [0, 2, "acechador"],
        [0, -10, "acechador"],
        [-12, -10, "errante"],
        [12, -10, "errante"],
        [-20, -11, "coloso"],
        [-27, -14, "acechador"],
        [20, -11, "errante"],
        [27, -14, "acechador"],
      ],
      3: [
        [23, 6, "acechador"],
        [23, 12, "acechador"],
        [28, 6, "errante"],
        [28, 12, "acechador"],
        [30, 9, "coloso"],
        [-23, -5, "coloso"],
        [-23, -11, "acechador"],
        [-28, -5, "errante"],
        [-28, -11, "coloso"],
        [-31, -8, "acechador"],
        [-20, 7, "acechador"],
        [-20, 13, "errante"],
        [-29, 10, "coloso"],
        [23, 27, "acechador"],
        [23, 35, "errante"],
        [-23, 27, "coloso"],
        [-23, 35, "acechador"],
        [0, 10, "errante"],
        [0, -5, "acechador"],
        [0, -17, "acechador"],
      ],
    };

    const cfg = missionConfigs[safeLevel];
    this.spawnSinglePortalKeyAndDoor(cfg);

    this.addSwitchDoorBarrier(
      cfg.keyDoor.id,
      cfg.keyDoor.x,
      cfg.keyDoor.z,
      cfg.keyDoor.w,
      cfg.keyDoor.d,
      cfg.color
    );

    this.addRoomSwitch(
      `switch_key_${safeLevel}`,
      `Interruptor en ${cfg.switchRoom}`,
      cfg.switchPos[0],
      cfg.switchPos[1],
      cfg.keyDoor.id
    );

    this.spawnGhostsForLevel(missionGhostConfigs[safeLevel]);
    this.spawnPickups(safeLevel);
  }

  spawnSinglePortalKeyAndDoor(cfg) {
    this.clearArrayMeshes(this.keys);
    for (let i = 0; i < this.doors.length; i++) {
      if (this.doors[i].colliderRef) {
        this.removeCollider(this.doors[i].colliderRef);
      }
      if (this.doors[i].mesh) {
        this.scene.remove(this.doors[i].mesh);
      }
    }
    this.doors.length = 0;

    const mesh = this.createKeyMesh(cfg.color);
    mesh.position.set(cfg.keyPos[0], 1.15, cfg.keyPos[1]);
    this.scene.add(mesh);

    this.keys.push({
      id: "portal_key",
      name: cfg.keyName,
      hintZone: cfg.keyRoom,
      pos: cfg.keyPos,
      color: cfg.color,
      mesh,
      collected: false,
    });

    const doorH = Math.min(4.2, this.wallHeight - 0.4);
    const doorZ = cfg.portalDoorZ ?? -23;
    const mat = new THREE.MeshStandardMaterial({
      color: cfg.color,
      emissive: cfg.color,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.78,
      roughness: 0.3,
    });
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(5.2, doorH, 0.9), mat);
    doorMesh.position.set(0, doorH / 2, doorZ);
    this.scene.add(doorMesh);

    const colliderRef = this.addColliderBox(0, doorZ, 5.2, 0.9);

    this.doors.push({
      id: "door_portal",
      keyId: "portal_key",
      label: `Cámara del Portal (Requiere ${cfg.keyName})`,
      pos: [0, doorZ],
      size: [5.2, doorH, 0.9],
      color: cfg.color,
      mesh: doorMesh,
      colliderRef,
      open: false,
    });
  }

  createMorphGhostGeometry() {
    const base = new THREE.ConeGeometry(1.05, 2.3, 8, 3, true);
    base.translate(0, 0.2, 0);

    const pos = base.attributes.position;
    const targetPositions = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);

      const bottomFactor = Math.max(0, (0.9 - vy) / 2.2);
      const ripple = 1.0 + 0.32 * Math.sin(vy * 4.5 + vx * 2.5);
      targetPositions[i * 3] = vx * ripple * (1.0 + bottomFactor * 0.45);
      targetPositions[i * 3 + 1] = vy * 1.18 + Math.sin(vz * 3.0) * 0.15;
      targetPositions[i * 3 + 2] = vz * ripple * (1.0 + bottomFactor * 0.45);
    }

    base.morphAttributes.position = [
      new THREE.BufferAttribute(targetPositions, 3),
    ];
    return base;
  }

  getGhostConfig(type) {
    if (type === "coloso") {
      return {
        hp: 135,
        speed: 1.55,
        damage: 28,
        scale: 1.55,
        radius: 1.25,
        hitCooldownDuration: 0.95,
        knockFactor: -0.35,
        cloakColor: "#312e81",
        emissiveColor: "#1e1b4b",
        headColor: "#fbbf24",
        headEmissive: "#d97706",
      };
    }
    if (type === "acechador") {
      return {
        hp: 35,
        speed: 5.2,
        damage: 15,
        scale: 0.95,
        radius: 0.78,
        hitCooldownDuration: 0.52,
        knockFactor: -1.85,
        cloakColor: "#e11d48",
        emissiveColor: "#4c0519",
        headColor: "#fda4af",
        headEmissive: "#fb7185",
      };
    }
    return {
      hp: 30,
      speed: 2.2,
      damage: 10,
      scale: 1.0,
      radius: 0.8,
      hitCooldownDuration: 0.72,
      knockFactor: -1.25,
      cloakColor: "#7c3aed",
      emissiveColor: "#2e1065",
      headColor: "#ddd6fe",
      headEmissive: "#a78bfa",
    };
  }

  createFallbackGhostVisual(type, sharedGeo, headGeo) {
    const cfg = this.getGhostConfig(type);
    const group = new THREE.Group();

    const cloakMat = new THREE.MeshStandardMaterial({
      color: cfg.cloakColor,
      emissive: cfg.emissiveColor,
      roughness: 0.4,
      metalness: 0.15,
      side: THREE.DoubleSide,
    });

    const cloak = new THREE.Mesh(sharedGeo, cloakMat);
    group.add(cloak);

    const head = new THREE.Mesh(
      headGeo,
      new THREE.MeshStandardMaterial({
        color: cfg.headColor,
        emissive: cfg.headEmissive,
        emissiveIntensity: 0.55,
      })
    );
    head.position.set(0, 0.72, 0.22);
    group.add(head);

    group.scale.setScalar(cfg.scale);
    return { group, morphMesh: cloak };
  }

  spawnGhostsForLevel(coords) {
    this.clearArrayMeshes(this.ghosts);

    const sharedGeo = this.createMorphGhostGeometry();
    const headGeo = new THREE.SphereGeometry(0.45, 7, 7);

    for (const [x, z, type] of coords) {
      const cfg = this.getGhostConfig(type);
      const { group, morphMesh } = this.createFallbackGhostVisual(
        type,
        sharedGeo,
        headGeo
      );
      group.position.set(x, 1.4, z);
      this.scene.add(group);

      this.ghosts.push({
        mesh: group,
        morphMesh,
        type,
        hp: cfg.hp,
        speed: cfg.speed,
        damage: cfg.damage,
        radius: cfg.radius,
        hitCooldownDuration: cfg.hitCooldownDuration,
        knockFactor: cfg.knockFactor,
        alive: true,
        hitCooldown: 0,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.applyGlbToGhosts();
  }

  applyGlbToGhosts(targetType = null) {
    for (const g of this.ghosts) {
      if (!g.alive) continue;
      if (targetType && g.type !== targetType) continue;

      const modelKey = GHOST_TYPE_TO_GLB_KEY[g.type];
      const sourceScene = modelKey ? this.glbModels[modelKey] : null;
      if (!sourceScene) continue;

      const cfg = this.getGhostConfig(g.type);
      const clone = this.sanitizeGlbScene(sourceScene);
      clone.scale.setScalar(1.3 * cfg.scale);

      g.morphMesh = null;
      clone.traverse((child) => {
        if (
          child.isMesh &&
          !g.morphMesh &&
          Array.isArray(child.morphTargetInfluences) &&
          child.morphTargetInfluences.length > 0
        ) {
          g.morphMesh = child;
        }
      });

      while (g.mesh.children.length > 0) {
        g.mesh.remove(g.mesh.children[0]);
      }
      g.mesh.add(clone);
    }
  }

  // Solo provisiones de cargador ("ammo") y cordura ("calma")
  spawnPickups(level = 1) {
    this.clearArrayMeshes(this.pickups);

    const pickupsByLevel = {
      1: [
        [-18, 22, "ammo", "#38bdf8"],
        [0, 16, "ammo", "#38bdf8"],
        [20, -10, "ammo", "#38bdf8"],
        [20, 20, "calma", "#facc15"],
        [0, 2, "calma", "#facc15"],
        [0, -27, "calma", "#facc15"],
      ],
      2: [
        [0, 20, "ammo", "#38bdf8"],
        [-16, 14, "ammo", "#38bdf8"],
        [16, 14, "calma", "#facc15"],
        [-20, -11, "ammo", "#38bdf8"],
        [20, -11, "calma", "#facc15"],
      ],
      3: [
        [0, 25, "ammo", "#38bdf8"],
        [27, 4, "ammo", "#38bdf8"],
        [27, 14, "calma", "#facc15"],
        [0, 8, "calma", "#facc15"],
        [-27, -3, "ammo", "#38bdf8"],
        [-27, -13, "ammo", "#38bdf8"],
        [0, -17, "calma", "#facc15"],
      ],
    };

    const items = pickupsByLevel[level] || pickupsByLevel[1];
    const itemGeo = new THREE.OctahedronGeometry(0.55, 0);
    for (const [x, z, kind, color] of items) {
      const mesh = new THREE.Mesh(
        itemGeo,
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.4,
        })
      );
      mesh.position.set(x, 0.95, z);
      this.scene.add(mesh);
      this.pickups.push({ mesh, kind, baseY: 0, active: true, hasGlb: false });
    }

    this.applyGlbToPickups();
  }

  clearArrayMeshes(arr) {
    for (const entry of arr) {
      if (entry.mesh) this.scene.remove(entry.mesh);
    }
    arr.length = 0;
  }

  resolveCollision(pos, radius = 0.75) {
    const limit = this.worldBounds - 0.6 - radius;
    pos.x = Math.max(-limit, Math.min(limit, pos.x));
    pos.z = Math.max(-limit, Math.min(limit, pos.z));
    pos.y = 0;

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(pos.x - c.minX);
          const penRight = Math.abs(c.maxX - pos.x);
          const penTop = Math.abs(pos.z - c.minZ);
          const penBottom = Math.abs(c.maxZ - pos.z);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);

          if (minPen === penLeft) pos.x = c.minX - radius;
          else if (minPen === penRight) pos.x = c.maxX + radius;
          else if (minPen === penTop) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }
  }

  moveWithCollision(pos, deltaVec, radius = 0.75) {
    pos.x += deltaVec.x;
    pos.z += deltaVec.z;
    this.resolveCollision(pos, radius);
  }

  hitsObstacle(x, z, radius = 0.18) {
    const limit = this.worldBounds - 0.6 - radius;
    if (Math.abs(x) > limit || Math.abs(z) > limit) return true;

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  spawnShot(origin, dir, weaponMode) {
    const isDispersor = weaponMode === 2;
    const count = isDispersor ? 5 : 1;
    const spread = isDispersor ? 0.22 : 0.0;
    this.recoilOffset = isDispersor ? 0.14 : 0.08;

    const geo = isDispersor ? this._boltGeoScatter : this._boltGeoPulse;
    const mat = isDispersor ? this._boltMatScatter : this._boltMatPulse;

    for (let i = 0; i < count; i++) {
      const angleOffset =
        count === 1 ? 0 : (i / (count - 1) - 0.5) * spread * 2;
      this._tmpShotDir.copy(dir).applyAxisAngle(this._upAxis, angleOffset).normalize();

      const bolt = new THREE.Mesh(geo, mat);
      bolt.position.copy(origin).addScaledVector(this._tmpShotDir, 0.85);
      this.scene.add(bolt);

      this.projectiles.push({
        mesh: bolt,
        dir: this._tmpShotDir.clone(),
        speed: isDispersor ? 24 : 30,
        damage: isDispersor ? 18 : 30,
        life: isDispersor ? 0.65 : 1.25,
      });
    }
    this.playTone(isDispersor ? 170 : 420, isDispersor ? 0.18 : 0.09);
  }

  ensureAudioContext() {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    if (!this.ambientGain && this.audioCtx) {
      const osc = this.audioCtx.createOscillator();
      const filter = this.audioCtx.createBiquadFilter();
      const gain = this.audioCtx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = 52;
      filter.type = "lowpass";
      filter.frequency.value = 140;
      gain.gain.value = 0.0;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      this.ambientGain = gain;
    }
  }

  playTone(freq, duration) {
    try {
      this.ensureAudioContext();
      if (!this.audioCtx) return;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        this.audioCtx.currentTime + duration
      );
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch (_) {}
  }

  tryLoadOptionalAudio() {
    this.ambientAudio = new Audio("./assets/audio/sonidoambiental.mp3");
    this.ambientAudio.loop = true;
    this.ambientAudio.volume = 0.25;
    this.ambientAudio.addEventListener("error", () => {
      this.ambientAudio = null;
    });
  }

  setAmbientPlaying(active) {
    if (this.ambientAudio) {
      if (active) {
        this.ambientAudio.play().catch(() => {});
      } else {
        this.ambientAudio.pause();
      }
      return;
    }
    try {
      this.ensureAudioContext();
      if (this.ambientGain && this.audioCtx) {
        this.ambientGain.gain.setTargetAtTime(
          active ? 0.025 : 0.0,
          this.audioCtx.currentTime,
          0.2
        );
      }
    } catch (_) {}
  }

  updateViewModel(dt, isMoving, weaponMode, isFirstPerson) {
    this.viewModelGroup.visible = isFirstPerson;
    if (!isFirstPerson) return;

    this.recoilOffset = Math.max(0, this.recoilOffset - dt * 0.65);
    this.walkBobTimer += dt * (isMoving ? 9 : 1.5);

    const bobX = Math.cos(this.walkBobTimer * 0.5) * (isMoving ? 0.016 : 0.004);
    const bobY = Math.abs(Math.sin(this.walkBobTimer)) * (isMoving ? 0.018 : 0.005);

    this.weaponGroup.position.set(bobX, -bobY, this.recoilOffset);

    const isScatter = weaponMode === 2;
    if (this.glbWeaponPulseGroup) {
      this.glbWeaponPulseGroup.visible = !isScatter;
    }
    if (this.glbWeaponScatterGroup) {
      this.glbWeaponScatterGroup.visible = isScatter;
    }

    if (this.pulseBarrelMat && this.scatterCoilMat) {
      this.pulseBarrelMat.emissiveIntensity = isScatter ? 0.2 : 0.9;
      this.scatterCoilMat.emissiveIntensity = isScatter ? 0.95 : 0.2;
    }
  }

  update(
    dt,
    elapsed,
    playerPos,
    isMoving,
    weaponMode,
    isFirstPerson,
    hasShield,
    onPlayerHit,
    onGhostKilled
  ) {
    const safeDt = Math.min(dt, 0.05);
    this.shaderUniforms.uTime.value = elapsed;
    this.updateViewModel(safeDt, isMoving, weaponMode, isFirstPerson);

    if (this.shieldMesh) {
      this.shieldMesh.visible = hasShield;
      if (hasShield) {
        this.shieldMesh.position.set(playerPos.x, 1.45, playerPos.z);
      }
    }

    for (let i = 0; i < this.pickups.length; i++) {
      const item = this.pickups[i];
      if (!item.active) continue;
      item.mesh.rotation.y += safeDt * 2.0;
      item.mesh.position.y = 0.95 + Math.sin(elapsed * 3.0 + i) * 0.12;
    }

    for (let i = 0; i < this.keys.length; i++) {
      const k = this.keys[i];
      if (k.collected) continue;
      k.mesh.rotation.y += safeDt * 2.4;
      k.mesh.position.y = 1.15 + Math.sin(elapsed * 3.2 + i) * 0.14;
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= safeDt;
      p.mesh.position.addScaledVector(p.dir, p.speed * safeDt);

      const hitWall =
        p.mesh.position.y <= 0.1 ||
        p.mesh.position.y >= this.wallHeight - 0.05 ||
        this.hitsObstacle(p.mesh.position.x, p.mesh.position.z, 0.16);

      let hitGhost = false;
      if (!hitWall) {
        for (let j = 0; j < this.ghosts.length; j++) {
          const g = this.ghosts[j];
          if (!g.alive) continue;
          const hitRadius = g.radius + 0.55;
          if (p.mesh.position.distanceToSquared(g.mesh.position) < hitRadius * hitRadius) {
            g.hp -= p.damage;
            hitGhost = true;
            if (g.hp <= 0) {
              g.alive = false;
              g.mesh.visible = false;
              this.playTone(130, 0.22);
              if (typeof onGhostKilled === "function") {
                onGhostKilled(g);
              }
            }
            break;
          }
        }
      }

      if (hitWall || hitGhost || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    let aliveCount = 0;
    for (let i = 0; i < this.ghosts.length; i++) {
      const g = this.ghosts[i];
      if (!g.alive) continue;
      aliveCount++;

      if (g.hitCooldown > 0) {
        g.hitCooldown = Math.max(0, g.hitCooldown - safeDt);
      }

      this._tmpToPlayer.set(
        playerPos.x - g.mesh.position.x,
        0,
        playerPos.z - g.mesh.position.z
      );
      const dist = this._tmpToPlayer.length();

      if (g.morphMesh && g.morphMesh.morphTargetInfluences) {
        const isColoso = g.type === "coloso";
        const freq = isColoso ? 3.2 : 4.2;
        const morphVal =
          dist < 13
            ? 0.55 + 0.45 * Math.sin(elapsed * freq + g.phase)
            : 0.25;
        g.morphMesh.morphTargetInfluences[0] = Math.max(0, Math.min(1, morphVal));
      }

      if (dist < 16 && dist > 0.1) {
        this._tmpToPlayer.divideScalar(dist);
        this._tmpStep.copy(this._tmpToPlayer).multiplyScalar(g.speed * safeDt);
      } else {
        this._tmpStep.set(
          -Math.sin(elapsed * 0.8 + g.phase) * 0.9 * safeDt,
          0,
          Math.cos(elapsed * 0.8 + g.phase) * 0.9 * safeDt
        );
      }

      if (this._tmpStep.lengthSq() > 1e-8) {
        g.mesh.rotation.y = Math.atan2(this._tmpStep.x, this._tmpStep.z);
      }

      this.moveWithCollision(g.mesh.position, this._tmpStep, g.radius);

      g.mesh.position.y =
        1.4 * g.radius * 1.15 + Math.sin(elapsed * 3.5 + g.phase) * 0.14;

      if (dist < g.radius + 0.65 && g.hitCooldown <= 0) {
        g.hitCooldown = g.hitCooldownDuration ?? 0.7;
        onPlayerHit(g.damage);
        if (dist > 0.01) {
          const knockFactor = g.knockFactor ?? -1.2;
          this._tmpKnock.copy(this._tmpToPlayer).multiplyScalar(knockFactor);
          this.moveWithCollision(g.mesh.position, this._tmpKnock, g.radius);
        }
      }
    }

    return aliveCount;
  }
}