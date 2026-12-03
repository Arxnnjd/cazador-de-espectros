import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SoundManager } from "./soundManager.js";

const STORY_LINES = [
  {
    at: 0.35,
    title: "02:14 AM · LLAMADO DE EMERGENCIA",
    text: "Nos llamaron porque ocurren sucesos inexplicables en una vieja mansión a las afueras...",
  },
  {
    at: 3.4,
    title: "ACTIVIDAD PARANORMAL DETECTADA",
    text: "Luces que parpadean solas, sombras tras los ventanales y lamentos que hielan la sangre.",
  },
  {
    at: 6.5,
    title: "INCURSIÓN INICIADA",
    text: "El cazador llega al umbral, las hojas ceden y entra al interior embrujado.",
  },
];

export class MansionIntroCutscene {
  constructor({ onFinish, sound } = {}) {
    this.onFinish = onFinish;
    this.sound = sound || new SoundManager();
    this.active = false;
    this.elapsed = 0;
    this.duration = 11.0;
    this.finished = false;
    this.lightningTimer = 2.4;
    this.lightningFlash = 0;
    this.doorSoundPlayed = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#050811");
    this.scene.fog = new THREE.FogExp2("#070c18", 0.018);

    this.camera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / window.innerHeight,
      0.1,
      160
    );

    this.loader = new GLTFLoader();
    this.buildAtmosphere();
    this.buildEnvironment();
    this.buildMansion();
    this.buildHunter();
    this.buildOverlayDom();
    this.bindEvents();
  }

  createCobbleTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#121722";
    ctx.fillRect(0, 0, 256, 256);

    const rows = 10;
    const cols = 5;
    const rh = 256 / rows;
    const cw = 256 / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const shade = 34 + ((r * 11 + col * 17) % 18);
        ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 14})`;
        ctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 14);
    return tex;
  }

  createFacadeTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#201e26";
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y += 16) {
      const shift = (y / 16) % 2 === 0 ? 0 : 16;
      for (let x = -16; x < 256; x += 32) {
        const v = 32 + ((x * 3 + y * 5) % 16);
        ctx.fillStyle = `rgb(${v}, ${v - 2}, ${v + 6})`;
        ctx.fillRect(x + shift + 1, y + 1, 30, 14);
      }
    }

    const grad = ctx.createLinearGradient(0, 150, 0, 256);
    grad.addColorStop(0, "rgba(8, 11, 18, 0)");
    grad.addColorStop(1, "rgba(8, 11, 18, 0.45)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 150, 256, 106);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2);
    return tex;
  }

  createWoodTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#361e12";
    ctx.fillRect(0, 0, 128, 256);

    for (let x = 0; x < 128; x += 32) {
      ctx.fillStyle = "#24130b";
      ctx.fillRect(x, 0, 3, 256);
      ctx.strokeStyle = "#4b2b1a";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 6, 14, 20, 96);
      ctx.strokeRect(x + 6, 128, 20, 110);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  createWindowPaneTexture(hexColor = "#38bdf8") {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 180;
    const ctx = c.getContext("2d");

    const grad = ctx.createRadialGradient(64, 85, 8, 64, 90, 95);
    grad.addColorStop(0, "#e0f2fe");
    grad.addColorStop(0.45, hexColor);
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 180);

    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 174);

    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(64, 180);
    ctx.moveTo(0, 60);
    ctx.lineTo(128, 60);
    ctx.moveTo(0, 120);
    ctx.lineTo(128, 120);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  buildAtmosphere() {
    const hemi = new THREE.HemisphereLight("#7dd3fc", "#0b1120", 0.85);
    this.scene.add(hemi);

    this.moonLight = new THREE.DirectionalLight("#93c5fd", 1.5);
    this.moonLight.position.set(-18, 28, 22);
    this.scene.add(this.moonLight);

    const rimLight = new THREE.DirectionalLight("#38bdf8", 0.9);
    rimLight.position.set(6, 8, -10);
    this.scene.add(rimLight);

    this.lightningLight = new THREE.DirectionalLight("#e0f2fe", 0);
    this.lightningLight.position.set(12, 34, -10);
    this.scene.add(this.lightningLight);

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(2.9, 18, 18),
      new THREE.MeshBasicMaterial({ color: "#e0f2fe" })
    );
    moon.position.set(-22, 24, -50);
    this.scene.add(moon);

    const moonHalo = new THREE.Mesh(
      new THREE.CircleGeometry(6.8, 28),
      new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        transparent: true,
        opacity: 0.16,
      })
    );
    moonHalo.position.set(-22, 24, -50.5);
    this.scene.add(moonHalo);

    const starCount = 300;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 150;
      starPos[i * 3 + 1] = 12 + Math.random() * 48;
      starPos[i * 3 + 2] = -20 - Math.random() * 65;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: "#cbd5e1", size: 0.25 })
      )
    );

    const rainCount = 520;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 46;
      rainPos[i * 3 + 1] = Math.random() * 22;
      rainPos[i * 3 + 2] = -6 + Math.random() * 38;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    this.rainPoints = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({
        color: "#7dd3fc",
        size: 0.11,
        transparent: true,
        opacity: 0.48,
      })
    );
    this.scene.add(this.rainPoints);

    this.mistPlanes = [];
    for (let m = 0; m < 5; m++) {
      const mist = new THREE.Mesh(
        new THREE.PlaneGeometry(26, 7),
        new THREE.MeshBasicMaterial({
          color: "#38bdf8",
          transparent: true,
          opacity: 0.045,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      mist.rotation.x = -Math.PI / 2;
      mist.position.set(
        (m - 2) * 5.5,
        0.16 + m * 0.04,
        12 + (m % 3) * 4
      );
      this.scene.add(mist);
      this.mistPlanes.push(mist);
    }
  }

  buildEnvironment() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(130, 130),
      new THREE.MeshStandardMaterial({
        color: "#0c121c",
        roughness: 0.9,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 24),
      new THREE.MeshStandardMaterial({
        map: this.createCobbleTexture(),
        roughness: 0.65,
        metalness: 0.18,
      })
    );
    path.rotation.x = -Math.PI / 2;
    path.position.set(0, 0.02, 15.8);
    this.scene.add(path);

    const puddleMat = new THREE.MeshStandardMaterial({
      color: "#162438",
      roughness: 0.14,
      metalness: 0.75,
    });
    for (const [px, pz, rx, rz] of [
      [-3.8, 16.5, 2.2, 1.4],
      [4.1, 13.0, 2.5, 1.6],
      [-4.6, 9.2, 1.9, 1.2],
    ]) {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 20), puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.scale.set(rx, rz, 1);
      puddle.position.set(px, 0.025, pz);
      this.scene.add(puddle);
    }

    const curbMat = new THREE.MeshStandardMaterial({
      color: "#334155",
      roughness: 0.85,
    });
    for (const side of [-2.3, 2.3]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 24), curbMat);
      curb.position.set(side, 0.08, 15.8);
      this.scene.add(curb);
    }

    const ironMat = new THREE.MeshStandardMaterial({
      color: "#1e293b",
      metalness: 0.65,
      roughness: 0.4,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      color: "#334155",
      roughness: 0.85,
    });

    for (const side of [-3.2, 3.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.8, 0.85), stoneMat);
      post.position.set(side, 1.4, 22.8);
      this.scene.add(post);

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 8, 8),
        new THREE.MeshBasicMaterial({ color: "#38bdf8" })
      );
      orb.position.set(side, 3.05, 22.8);
      this.scene.add(orb);

      const fence = new THREE.Mesh(new THREE.BoxGeometry(12, 1.9, 0.14), ironMat);
      fence.position.set(side + (side < 0 ? -6.4 : 6.4), 0.95, 22.8);
      this.scene.add(fence);
    }

    const barkMat = new THREE.MeshStandardMaterial({
      color: "#181416",
      roughness: 0.95,
    });
    for (const [tx, tz, sc] of [
      [-9.5, 16, 1.1],
      [10.2, 15, 1.25],
      [-12.5, 8, 0.95],
      [12.0, 9, 1.05],
    ]) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.45, 5.4, 6),
        barkMat
      );
      trunk.position.y = 2.7;
      tree.add(trunk);

      const branch1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.18, 2.6, 5),
        barkMat
      );
      branch1.position.set(0.75, 4.4, 0);
      branch1.rotation.z = -0.65;
      tree.add(branch1);

      const branch2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.16, 2.3, 5),
        barkMat
      );
      branch2.position.set(-0.7, 4.1, 0.2);
      branch2.rotation.z = 0.6;
      tree.add(branch2);

      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(sc);
      this.scene.add(tree);
    }
  }

  buildMansion() {
    const facadeMat = new THREE.MeshStandardMaterial({
      map: this.createFacadeTexture(),
      roughness: 0.85,
      metalness: 0.08,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: "#11151f",
      roughness: 0.82,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: "#1e2430",
      roughness: 0.78,
    });

    const mansion = new THREE.Group();

    const frontWallZ = 3.0;
    const doorHalfW = 1.5;
    const doorBottomY = 0.6;
    const doorTopY = 4.6;

    const frontLeft = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 9.6, 0.6),
      facadeMat
    );
    frontLeft.position.set(-4.25, 4.8, frontWallZ);
    mansion.add(frontLeft);

    const frontRight = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 9.6, 0.6),
      facadeMat
    );
    frontRight.position.set(4.25, 4.8, frontWallZ);
    mansion.add(frontRight);

    const frontTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 5.0, 0.6),
      facadeMat
    );
    frontTop.position.set(0, 7.1, frontWallZ);
    mansion.add(frontTop);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(14, 9.6, 0.6), facadeMat);
    backWall.position.set(0, 4.8, -6.8);
    mansion.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9.6, 10), facadeMat);
    leftWall.position.set(-6.8, 4.8, -1.9);
    mansion.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9.6, 10), facadeMat);
    rightWall.position.set(6.8, 4.8, -1.9);
    mansion.add(rightWall);

    const hallFloor = new THREE.Mesh(
      new THREE.BoxGeometry(13.4, 0.6, 9.6),
      new THREE.MeshStandardMaterial({ color: "#1e1612", roughness: 0.75 })
    );
    hallFloor.position.set(0, 0.3, -1.9);
    mansion.add(hallFloor);

    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 7.5),
      new THREE.MeshBasicMaterial({ color: "#7f1d1d" })
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.62, -0.4);
    mansion.add(carpet);

    this.interiorGlow = new THREE.PointLight("#38bdf8", 3.2, 14, 1.4);
    this.interiorGlow.position.set(0, 3.1, 0.8);
    mansion.add(this.interiorGlow);

    for (const jx of [-doorHalfW, doorHalfW]) {
      const jamb = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, doorTopY - doorBottomY, 0.72),
        trimMat
      );
      jamb.position.set(jx, (doorTopY + doorBottomY) * 0.5, frontWallZ);
      mansion.add(jamb);
    }
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(doorHalfW * 2 + 0.36, 0.22, 0.74),
      trimMat
    );
    header.position.set(0, doorTopY + 0.08, frontWallZ);
    mansion.add(header);

    const leafWidth = 1.4;
    const leafHeight = 3.92;
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.createWoodTexture(),
      roughness: 0.65,
    });

    this.leftDoorPivot = new THREE.Group();
    this.leftDoorPivot.position.set(-doorHalfW + 0.08, doorBottomY, frontWallZ - 0.12);
    const leftLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(leafWidth, leafHeight, 0.16),
      woodMat
    );
    leftLeaf.position.set(leafWidth * 0.5, leafHeight * 0.5, 0);
    this.leftDoorPivot.add(leftLeaf);
    mansion.add(this.leftDoorPivot);

    this.rightDoorPivot = new THREE.Group();
    this.rightDoorPivot.position.set(doorHalfW - 0.08, doorBottomY, frontWallZ - 0.12);
    const rightLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(leafWidth, leafHeight, 0.16),
      woodMat
    );
    rightLeaf.position.set(-leafWidth * 0.5, leafHeight * 0.5, 0);
    this.rightDoorPivot.add(rightLeaf);
    mansion.add(this.rightDoorPivot);

    for (const side of [-11.5, 11.5]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(9, 7.6, 8.5), facadeMat);
      wing.position.set(side, 3.8, -2.5);
      mansion.add(wing);

      const wingRoof = new THREE.Mesh(
        new THREE.ConeGeometry(6.8, 3.4, 4),
        roofMat
      );
      wingRoof.position.set(side, 9.3, -2.5);
      wingRoof.rotation.y = Math.PI / 4;
      mansion.add(wingRoof);
    }

    const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(10.8, 4.8, 4), roofMat);
    mainRoof.position.set(0, 12.0, -2);
    mainRoof.rotation.y = Math.PI / 4;
    mansion.add(mainRoof);

    for (const chX of [-4.2, 4.5]) {
      const chimney = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 3.2, 1.1),
        trimMat
      );
      chimney.position.set(chX, 11.4, -2.5);
      mansion.add(chimney);
    }

    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(6.0 - s * 0.35, 0.2, 1.6),
        trimMat
      );
      step.position.set(0, 0.1 + s * 0.2, 4.45 - s * 0.55);
      mansion.add(step);
    }

    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.45, 2.6), roofMat);
    porchRoof.position.set(0, 5.0, 3.8);
    mansion.add(porchRoof);

    for (const cx of [-2.5, 2.5]) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 4.4, 10),
        trimMat
      );
      col.position.set(cx, 2.75, 4.6);
      mansion.add(col);
    }

    this.porchLight = new THREE.PointLight("#fbbf24", 3.1, 20, 1.4);
    this.porchLight.position.set(0, 4.3, 5.1);
    mansion.add(this.porchLight);

    const winSpecs = [
      [-4.25, 2.8, 3.31, "#38bdf8"],
      [4.25, 2.8, 3.31, "#38bdf8"],
      [-4.25, 6.7, 3.31, "#fbbf24"],
      [0, 6.7, 3.31, "#38bdf8"],
      [4.25, 6.7, 3.31, "#a855f7"],
      [-11.5, 2.6, 1.78, "#38bdf8"],
      [-11.5, 5.5, 1.78, "#38bdf8"],
      [11.5, 2.6, 1.78, "#a855f7"],
      [11.5, 5.5, 1.78, "#38bdf8"],
    ];

    for (const [wx, wy, wz, color] of winSpecs) {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(1.78, 2.28, 0.18),
        trimMat
      );
      frame.position.set(wx, wy, wz);
      mansion.add(frame);

      const pane = new THREE.Mesh(
        new THREE.PlaneGeometry(1.36, 1.86),
        new THREE.MeshBasicMaterial({
          map: this.createWindowPaneTexture(color),
        })
      );
      pane.position.set(wx, wy, wz + 0.11);
      mansion.add(pane);
    }

    this.ghostSilhouette = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 14),
      new THREE.MeshBasicMaterial({
        color: "#e0f2fe",
        transparent: true,
        opacity: 0.0,
      })
    );
    this.ghostSilhouette.position.set(0, 6.65, 3.45);
    mansion.add(this.ghostSilhouette);

    this.scene.add(mansion);
  }

  buildHunter() {
    this.hunterGroup = new THREE.Group();

    const coatMat = new THREE.MeshStandardMaterial({
      color: "#1e293b",
      roughness: 0.62,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: "#0f172a",
      roughness: 0.8,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: "#e2b89b",
      roughness: 0.6,
    });

    this.leftLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.82, 0.24),
      pantsMat
    );
    this.leftLeg.position.set(-0.16, 0.41, 0);
    this.hunterGroup.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.82, 0.24),
      pantsMat
    );
    this.rightLeg.position.set(0.16, 0.41, 0);
    this.hunterGroup.add(this.rightLeg);

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 1.05, 8),
      coatMat
    );
    torso.position.y = 1.28;
    this.hunterGroup.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), skinMat);
    head.position.y = 1.98;
    this.hunterGroup.add(head);

    const hatBrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12),
      coatMat
    );
    hatBrim.position.y = 2.13;
    this.hunterGroup.add(hatBrim);

    const hatTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.25, 0.24, 10),
      coatMat
    );
    hatTop.position.y = 2.25;
    this.hunterGroup.add(hatTop);

    this.leftArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.72, 0.18),
      coatMat
    );
    this.leftArm.position.set(-0.36, 1.36, 0);
    this.hunterGroup.add(this.leftArm);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.36, 1.62, 0);

    const rightArmMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.72, 0.18),
      coatMat
    );
    rightArmMesh.position.set(0, -0.28, -0.14);
    rightArmMesh.rotation.x = 0.55;
    this.rightArm.add(rightArmMesh);

    const weaponGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshBasicMaterial({ color: "#38bdf8" })
    );
    weaponGlow.position.set(0, -0.52, -0.45);
    this.rightArm.add(weaponGlow);

    this.hunterLight = new THREE.PointLight("#38bdf8", 2.2, 10, 1.5);
    this.hunterLight.position.set(0, -0.4, -0.65);
    this.rightArm.add(this.hunterLight);

    this.hunterGroup.add(this.rightArm);

    this.loader.load(
      "./assets/models/arma_pulso.glb",
      (gltf) => {
        const model = gltf.scene.clone(true);
        model.scale.setScalar(0.5);
        model.position.set(0, -0.5, -0.42);
        this.rightArm.add(model);
      },
      undefined,
      () => {}
    );

    this.hunterGroup.position.set(0, 0, 23.5);
    this.scene.add(this.hunterGroup);
  }

  buildOverlayDom() {
    const existing = document.getElementById("intro-cutscene-ui");
    if (existing) existing.remove();

    const wrap = document.createElement("div");
    wrap.id = "intro-cutscene-ui";
    Object.assign(wrap.style, {
      position: "fixed",
      inset: "0",
      zIndex: "10000",
      display: "none",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "26px",
      pointerEvents: "none",
      fontFamily: "system-ui, -apple-system, sans-serif",
      color: "#f8fafc",
      background:
        "radial-gradient(circle at center, transparent 45%, rgba(3, 6, 12, 0.72) 100%)",
    });

    const topBar = document.createElement("div");
    Object.assign(topBar.style, {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      pointerEvents: "auto",
    });

    const badge = document.createElement("div");
    badge.textContent = "CAZADOR DE ESPECTROS · PRÓLOGO";
    Object.assign(badge.style, {
      fontSize: "12px",
      fontWeight: "700",
      letterSpacing: "0.09em",
      color: "#7dd3fc",
      background: "rgba(10, 15, 28, 0.82)",
      border: "1px solid rgba(56, 189, 248, 0.35)",
      padding: "7px 14px",
      borderRadius: "999px",
    });

    const skipBtn = document.createElement("button");
    skipBtn.type = "button";
    skipBtn.textContent = "Saltar intro [Espacio]";
    Object.assign(skipBtn.style, {
      padding: "8px 15px",
      borderRadius: "8px",
      border: "1px solid rgba(148, 163, 184, 0.35)",
      background: "rgba(15, 23, 42, 0.88)",
      color: "#f8fafc",
      fontSize: "12.5px",
      fontWeight: "600",
      cursor: "pointer",
    });
    skipBtn.addEventListener("click", () => this.finish());

    topBar.appendChild(badge);
    topBar.appendChild(skipBtn);

    const bottomBox = document.createElement("div");
    Object.assign(bottomBox.style, {
      maxWidth: "700px",
      margin: "0 auto 12px auto",
      textAlign: "center",
      background: "rgba(8, 12, 22, 0.86)",
      border: "1px solid rgba(56, 189, 248, 0.3)",
      borderRadius: "14px",
      padding: "16px 24px",
      boxShadow: "0 16px 40px rgba(0, 0, 0, 0.65)",
      backdropFilter: "blur(6px)",
    });

    this.storyTitleEl = document.createElement("div");
    this.storyTitleEl.textContent = STORY_LINES[0].title;
    Object.assign(this.storyTitleEl.style, {
      fontSize: "11px",
      fontWeight: "700",
      letterSpacing: "0.1em",
      color: "#38bdf8",
      marginBottom: "6px",
    });

    this.subtitleEl = document.createElement("p");
    this.subtitleEl.textContent = STORY_LINES[0].text;
    Object.assign(this.subtitleEl.style, {
      margin: "0 0 12px 0",
      fontSize: "17px",
      lineHeight: "1.5",
      fontWeight: "500",
      color: "#f1f5f9",
    });

    const progressTrack = document.createElement("div");
    Object.assign(progressTrack.style, {
      width: "100%",
      height: "3px",
      background: "rgba(148, 163, 184, 0.2)",
      borderRadius: "999px",
      overflow: "hidden",
    });

    this.progressFill = document.createElement("div");
    Object.assign(this.progressFill.style, {
      width: "0%",
      height: "100%",
      background: "#38bdf8",
    });
    progressTrack.appendChild(this.progressFill);

    bottomBox.appendChild(this.storyTitleEl);
    bottomBox.appendChild(this.subtitleEl);
    bottomBox.appendChild(progressTrack);

    wrap.appendChild(topBar);
    wrap.appendChild(bottomBox);

    document.body.appendChild(wrap);
    this.uiRoot = wrap;
  }

  bindEvents() {
    this._onKeyDown = (e) => {
      if (!this.active) return;
      if (e.code === "Space" || e.code === "Enter" || e.code === "Escape") {
        e.preventDefault();
        this.finish();
      }
    };
    window.addEventListener("keydown", this._onKeyDown);
  }

  start() {
    this.active = true;
    this.finished = false;
    this.elapsed = 0;
    this.doorSoundPlayed = false;
    this.hunterGroup.position.set(0, 0, 23.5);
    this.leftDoorPivot.rotation.y = 0;
    this.rightDoorPivot.rotation.y = 0;
    this.camera.position.set(2.5, 2.3, 27.8);
    this.camera.lookAt(0, 2.2, 4);
    if (this.uiRoot) {
      this.uiRoot.style.display = "flex";
    }
    this.sound.startRainAmbience();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.active = false;
    this.sound.stopRainAmbience();
    if (this.uiRoot) {
      this.uiRoot.style.display = "none";
    }
    if (typeof this.onFinish === "function") {
      this.onFinish();
    }
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  updateAndRender(dt, renderer) {
    if (!this.active) return;

    this.elapsed += dt;
    const t = Math.min(1, this.elapsed / this.duration);

    if (this.progressFill) {
      this.progressFill.style.width = `${(t * 100).toFixed(1)}%`;
    }

    let current = STORY_LINES[0];
    for (const item of STORY_LINES) {
      if (this.elapsed >= item.at) {
        current = item;
      }
    }
    if (this.storyTitleEl && this.storyTitleEl.textContent !== current.title) {
      this.storyTitleEl.textContent = current.title;
    }
    if (this.subtitleEl && this.subtitleEl.textContent !== current.text) {
      this.subtitleEl.textContent = current.text;
    }

    if (this.rainPoints) {
      const posAttr = this.rainPoints.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        let ry = posAttr.getY(i) - dt * 18;
        if (ry < 0) ry = 22;
        posAttr.setY(i, ry);
      }
      posAttr.needsUpdate = true;
    }

    this.mistPlanes.forEach((mist, idx) => {
      mist.position.x += Math.sin(this.elapsed * 0.5 + idx) * dt * 0.45;
    });

    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningFlash = 1.0;
      this.lightningTimer = 3.6 + Math.random() * 2.5;
      this.sound.playThunder();
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
    this.lightningLight.intensity = this.lightningFlash * 3.8;

    if (this.ghostSilhouette) {
      const ghostWave = Math.sin(this.elapsed * 2.1);
      this.ghostSilhouette.material.opacity =
        this.elapsed > 2.2 && this.elapsed < 6.5 && ghostWave > 0.35
          ? (ghostWave - 0.35) * 0.75
          : 0;
      this.ghostSilhouette.position.x = Math.sin(this.elapsed * 1.4) * 0.25;
    }

    let hunterZ = 23.5;
    let isWalking = false;

    if (this.elapsed < 5.2) {
      const p1 = this.elapsed / 5.2;
      hunterZ = THREE.MathUtils.lerp(23.5, 4.6, p1);
      isWalking = true;
    } else if (this.elapsed < 7.6) {
      hunterZ = 4.6;
      isWalking = false;
    } else {
      const p3 = THREE.MathUtils.clamp((this.elapsed - 7.6) / 3.0, 0, 1);
      hunterZ = THREE.MathUtils.lerp(4.6, 1.2, p3);
      isWalking = p3 < 1;
    }

    if (this.elapsed >= 5.0 && !this.doorSoundPlayed) {
      this.doorSoundPlayed = true;
      this.sound.playDoorOpen();
    }

    const doorOpen = THREE.MathUtils.clamp((this.elapsed - 5.0) / 2.4, 0, 1);
    this.leftDoorPivot.rotation.y = -doorOpen * 1.38;
    this.rightDoorPivot.rotation.y = doorOpen * 1.38;

    const stepElevation =
      hunterZ < 4.5 ? THREE.MathUtils.clamp((4.5 - hunterZ) * 0.16, 0, 0.55) : 0;
    const stride = isWalking ? Math.sin(this.elapsed * 8.2) : 0;
    const bob = isWalking ? Math.abs(stride) * 0.065 : Math.sin(this.elapsed * 2.5) * 0.015;

    if (isWalking) {
      this.sound.playFootstep(dt, hunterZ < 3.0);
    }

    this.hunterGroup.position.set(0, stepElevation + bob, hunterZ);
    this.leftLeg.rotation.x = stride * 0.55;
    this.rightLeg.rotation.x = -stride * 0.55;
    this.leftArm.rotation.x = -stride * 0.35;
    this.rightArm.rotation.x = stride * 0.1;

    const camProgress = THREE.MathUtils.clamp(this.elapsed / 10.4, 0, 1);
    const camX = THREE.MathUtils.lerp(2.6, 0.0, Math.min(1, this.elapsed / 4.5));
    const camZ = THREE.MathUtils.lerp(27.8, 3.8, camProgress);
    const camY = THREE.MathUtils.lerp(2.4, 2.05, doorOpen) + bob * 0.3;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(0, 2.05, -1.5);

    if (this.porchLight) {
      this.porchLight.intensity =
        2.8 + Math.sin(this.elapsed * 14.0) * 0.35 + Math.cos(this.elapsed * 31.0) * 0.15;
    }

    renderer.render(this.scene, this.camera);

    if (t >= 1) {
      this.finish();
    }
  }
}