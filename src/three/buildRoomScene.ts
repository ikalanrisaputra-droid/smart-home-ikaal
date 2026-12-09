import * as THREE from 'three';
import type { RoomMaterialLibrary } from './materials';

export type InteractiveDeviceId = 'lampu1' | 'lampu2' | 'ac';

export interface RoomDigitalTwinRig {
  root: THREE.Group;
  clickables: THREE.Object3D[];
  pendantPivot: THREE.Group;
  pendantLight: THREE.PointLight;
  pendantHalo: THREE.Mesh;
  deskLampHeadPivot: THREE.Group;
  deskSpotLight: THREE.SpotLight;
  deskSpotTarget: THREE.Object3D;
  deskFillLight: THREE.PointLight;
  acUnitGroup: THREE.Group;
  acLouverPivot: THREE.Group;
  acAirflowMesh: THREE.InstancedMesh;
  acAirflowData: Array<{
    phase: number;
    laneX: number;
    speed: number;
    spread: number;
    scale: number;
  }>;
  acWashLight: THREE.PointLight;
  dispose: () => void;
}

const _dummyObj = new THREE.Object3D();

export function buildRoomDigitalTwin(
  materials: RoomMaterialLibrary,
  isSoftwareGl: boolean
): RoomDigitalTwinRig {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const clickables: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };

  const trackMat = <T extends THREE.Material>(mat: T): T => {
    localMaterials.push(mat);
    return mat;
  };

  const tagClickable = (obj: THREE.Object3D, deviceId: InteractiveDeviceId) => {
    obj.traverse((child) => {
      child.userData.interactiveDevice = deviceId;
      child.layers.enable(1);
    });
    clickables.push(obj);
  };

  // =========================================================
  // 1. ROOM SHELL: PLANKED FLOOR, CUTAWAY WALLS & BASEBOARDS
  // =========================================================
  const floorWidth = 4.4;
  const floorDepth = 4.4;
  const floorThickness = 0.16;
  const wallHeight = 2.85;
  const wallThickness = 0.14;

  const floorGeo = trackGeo(
    new THREE.BoxGeometry(floorWidth, floorThickness, floorDepth)
  );
  const floorMesh = new THREE.Mesh(floorGeo, materials.floorWood);
  floorMesh.position.set(0, -floorThickness / 2, 0);
  floorMesh.receiveShadow = !isSoftwareGl;
  root.add(floorMesh);

  // Floor edge trim slab underneath for architectural diorama finish
  const floorSubGeo = trackGeo(
    new THREE.BoxGeometry(floorWidth + 0.04, 0.06, floorDepth + 0.04)
  );
  const floorSubMesh = new THREE.Mesh(floorSubGeo, materials.wallCutEdge);
  floorSubMesh.position.set(-0.02, -floorThickness - 0.03, -0.02);
  root.add(floorSubMesh);

  // Left Wall (along X = -2.2)
  const leftWallGeo = trackGeo(
    new THREE.BoxGeometry(
      wallThickness,
      wallHeight + floorThickness,
      floorDepth + wallThickness
    )
  );
  const leftWall = new THREE.Mesh(leftWallGeo, [
    materials.wallPlaster, // +X inner face
    materials.wallCutEdge, // -X outer face
    materials.wallCutEdge, // +Y top cut
    materials.wallCutEdge, // -Y bottom
    materials.wallCutEdge, // +Z front cut
    materials.wallCutEdge, // -Z back
  ]);
  leftWall.position.set(
    -floorWidth / 2 - wallThickness / 2,
    (wallHeight - floorThickness) / 2,
    -wallThickness / 2
  );
  leftWall.receiveShadow = !isSoftwareGl;
  leftWall.castShadow = !isSoftwareGl;
  root.add(leftWall);

  // Right Back Wall (along Z = -2.2)
  const rightWallGeo = trackGeo(
    new THREE.BoxGeometry(
      floorWidth,
      wallHeight + floorThickness,
      wallThickness
    )
  );
  const rightWall = new THREE.Mesh(rightWallGeo, [
    materials.wallCutEdge, // +X right cut
    materials.wallCutEdge, // -X corner
    materials.wallCutEdge, // +Y top cut
    materials.wallCutEdge, // -Y bottom
    materials.wallPlaster, // +Z inner face
    materials.wallCutEdge, // -Z outer face
  ]);
  rightWall.position.set(
    0,
    (wallHeight - floorThickness) / 2,
    -floorDepth / 2 - wallThickness / 2
  );
  rightWall.receiveShadow = !isSoftwareGl;
  rightWall.castShadow = !isSoftwareGl;
  root.add(rightWall);

  // White Baseboards
  const baseboardLeftGeo = trackGeo(
    new THREE.BoxGeometry(0.03, 0.12, floorDepth)
  );
  const baseboardLeft = new THREE.Mesh(
    baseboardLeftGeo,
    materials.wallTrimWhite
  );
  baseboardLeft.position.set(-floorWidth / 2 + 0.015, 0.06, 0);
  baseboardLeft.receiveShadow = !isSoftwareGl;
  root.add(baseboardLeft);

  const baseboardRightGeo = trackGeo(
    new THREE.BoxGeometry(floorWidth - 0.03, 0.12, 0.03)
  );
  const baseboardRight = new THREE.Mesh(
    baseboardRightGeo,
    materials.wallTrimWhite
  );
  baseboardRight.position.set(0.015, 0.06, -floorDepth / 2 + 0.015);
  baseboardRight.receiveShadow = !isSoftwareGl;
  root.add(baseboardRight);

  // =========================================================
  // 2. CASEMENT WINDOW & CURTAIN ROD (LEFT WALL)
  // =========================================================
  const windowGroup = new THREE.Group();
  windowGroup.position.set(-floorWidth / 2 + 0.02, 1.56, 0.15);

  const winW = 1.48;
  const winH = 1.24;
  const frameThick = 0.07;
  const frameDepth = 0.08;

  // Outer frame pieces (top, bottom, left, right)
  const hFrameGeo = trackGeo(
    new THREE.BoxGeometry(frameDepth, frameThick, winW)
  );
  const topFrame = new THREE.Mesh(hFrameGeo, materials.wallTrimWhite);
  topFrame.position.set(0, winH / 2 - frameThick / 2, 0);
  const botFrame = new THREE.Mesh(hFrameGeo, materials.wallTrimWhite);
  botFrame.position.set(0, -winH / 2 + frameThick / 2, 0);

  const vFrameGeo = trackGeo(
    new THREE.BoxGeometry(frameDepth, winH - frameThick * 2, frameThick)
  );
  const leftFrame = new THREE.Mesh(vFrameGeo, materials.wallTrimWhite);
  leftFrame.position.set(0, 0, -winW / 2 + frameThick / 2);
  const rightFrame = new THREE.Mesh(vFrameGeo, materials.wallTrimWhite);
  rightFrame.position.set(0, 0, winW / 2 - frameThick / 2);

  // Center mullion
  const mullionGeo = trackGeo(
    new THREE.BoxGeometry(frameDepth * 0.9, winH - frameThick * 2, 0.06)
  );
  const mullion = new THREE.Mesh(mullionGeo, materials.wallTrimWhite);

  // Protruding windowsill
  const sillGeo = trackGeo(
    new THREE.BoxGeometry(0.16, 0.055, winW + 0.16)
  );
  const sill = new THREE.Mesh(sillGeo, materials.wallTrimWhite);
  sill.position.set(0.04, -winH / 2 - 0.01, 0);
  sill.castShadow = !isSoftwareGl;
  sill.receiveShadow = !isSoftwareGl;

  // Window Glass Pane
  const glassGeo = trackGeo(
    new THREE.BoxGeometry(0.015, winH - frameThick * 2, winW - frameThick * 2)
  );
  const glass = new THREE.Mesh(glassGeo, materials.windowGlass);
  glass.position.set(-0.015, 0, 0);

  // Window Handles
  const handleGeo = trackGeo(new THREE.BoxGeometry(0.025, 0.08, 0.018));
  const handle1 = new THREE.Mesh(handleGeo, materials.metalBrushed);
  handle1.position.set(0.045, -0.05, -0.07);
  const handle2 = new THREE.Mesh(handleGeo, materials.metalBrushed);
  handle2.position.set(0.045, -0.05, 0.07);

  // Curtain Rod above window
  const rodGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, winW + 0.44, 16));
  const rod = new THREE.Mesh(rodGeo, materials.metalDark);
  rod.rotation.x = Math.PI / 2;
  rod.position.set(0.09, winH / 2 + 0.18, 0);
  rod.castShadow = !isSoftwareGl;

  const bracketGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.03, 0.03));
  const bracket1 = new THREE.Mesh(bracketGeo, materials.metalDark);
  bracket1.position.set(0.045, winH / 2 + 0.18, -(winW / 2 + 0.08));
  const bracket2 = new THREE.Mesh(bracketGeo, materials.metalDark);
  bracket2.position.set(0.045, winH / 2 + 0.18, winW / 2 + 0.08);

  const finialGeo = trackGeo(new THREE.SphereGeometry(0.035, 14, 14));
  const finial1 = new THREE.Mesh(finialGeo, materials.metalDark);
  finial1.position.set(0.09, winH / 2 + 0.18, -(winW / 2 + 0.22));
  const finial2 = new THREE.Mesh(finialGeo, materials.metalDark);
  finial2.position.set(0.09, winH / 2 + 0.18, winW / 2 + 0.22);

  windowGroup.add(
    topFrame,
    botFrame,
    leftFrame,
    rightFrame,
    mullion,
    sill,
    glass,
    handle1,
    handle2,
    rod,
    bracket1,
    bracket2,
    finial1,
    finial2
  );
  root.add(windowGroup);

  // =========================================================
  // 3. WOODEN BOOKSHELF WITH BOOKS & BOXES (BACK CORNER)
  // =========================================================
  const bookshelfGroup = new THREE.Group();
  bookshelfGroup.position.set(-1.38, 0, -1.86);

  const bsW = 0.96;
  const bsH = 2.18;
  const bsD = 0.42;
  const boardT = 0.04;

  // Back panel
  const bsBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bsW, bsH, 0.03)),
    materials.darkWoodAccent
  );
  bsBack.position.set(0, bsH / 2, -bsD / 2 + 0.015);
  bsBack.castShadow = !isSoftwareGl;
  bsBack.receiveShadow = !isSoftwareGl;

  // Left & Right side boards
  const bsSideGeo = trackGeo(new THREE.BoxGeometry(boardT, bsH, bsD));
  const bsLeft = new THREE.Mesh(bsSideGeo, materials.furnitureWood);
  bsLeft.position.set(-bsW / 2 + boardT / 2, bsH / 2, 0);
  bsLeft.castShadow = !isSoftwareGl;
  bsLeft.receiveShadow = !isSoftwareGl;

  const bsRight = new THREE.Mesh(bsSideGeo, materials.furnitureWood);
  bsRight.position.set(bsW / 2 - boardT / 2, bsH / 2, 0);
  bsRight.castShadow = !isSoftwareGl;
  bsRight.receiveShadow = !isSoftwareGl;

  // Shelves (base, cupboard top, 2 mid shelves, top)
  const shelfGeo = trackGeo(
    new THREE.BoxGeometry(bsW - boardT * 2, boardT, bsD - 0.02)
  );
  const shelfYs = [0.05, 0.62, 1.12, 1.62, bsH - boardT / 2];
  shelfYs.forEach((sy) => {
    const shelf = new THREE.Mesh(shelfGeo, materials.furnitureWood);
    shelf.position.set(0, sy, 0.01);
    shelf.castShadow = !isSoftwareGl;
    shelf.receiveShadow = !isSoftwareGl;
    bookshelfGroup.add(shelf);
  });

  // Bottom 2 cabinet doors + knobs
  const doorGeo = trackGeo(new THREE.BoxGeometry(0.41, 0.52, 0.025));
  const doorL = new THREE.Mesh(doorGeo, materials.darkWoodAccent);
  doorL.position.set(-0.22, 0.33, bsD / 2 - 0.01);
  const doorR = new THREE.Mesh(doorGeo, materials.darkWoodAccent);
  doorR.position.set(0.22, 0.33, bsD / 2 - 0.01);

  const knobGeo = trackGeo(new THREE.SphereGeometry(0.022, 12, 12));
  const knobL = new THREE.Mesh(knobGeo, materials.furnitureWood);
  knobL.position.set(-0.06, 0.36, bsD / 2 + 0.012);
  const knobR = new THREE.Mesh(knobGeo, materials.furnitureWood);
  knobR.position.set(0.06, 0.36, bsD / 2 + 0.012);

  // Decorative books on shelves
  const bookSpecs = [
    // Shelf 1 (y = 0.64)
    { x: -0.34, y: 0.64, w: 0.07, h: 0.32, d: 0.24, c: 0x6f8fa3, rz: 0 },
    { x: -0.26, y: 0.64, w: 0.06, h: 0.29, d: 0.23, c: 0x7c9a78, rz: 0 },
    { x: -0.19, y: 0.64, w: 0.07, h: 0.31, d: 0.24, c: 0xa27e6c, rz: 0 },
    { x: -0.11, y: 0.64, w: 0.06, h: 0.27, d: 0.22, c: 0xd4b483, rz: 0 },
    // Horizontal book stack on right of Shelf 1
    { x: 0.22, y: 0.64, w: 0.28, h: 0.05, d: 0.22, c: 0xd4a34a, rz: 0 },
    { x: 0.22, y: 0.69, w: 0.26, h: 0.05, d: 0.21, c: 0x7a9677, rz: 0 },
    // Shelf 2 (y = 1.14)
    { x: -0.33, y: 1.14, w: 0.07, h: 0.30, d: 0.23, c: 0x7b9878, rz: 0 },
    { x: -0.25, y: 1.14, w: 0.07, h: 0.28, d: 0.22, c: 0xc27c71, rz: 0 },
    { x: -0.17, y: 1.14, w: 0.06, h: 0.31, d: 0.23, c: 0x6c7c8e, rz: 0 },
    // Shelf 3 (y = 1.64)
    { x: -0.29, y: 1.64, w: 0.08, h: 0.33, d: 0.24, c: 0xc77e73, rz: -0.16 },
    { x: -0.20, y: 1.64, w: 0.07, h: 0.30, d: 0.23, c: 0xd9c2b0, rz: -0.14 },
  ];

  bookSpecs.forEach((b) => {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: b.c,
        roughness: 0.78,
        metalness: 0.02,
      })
    );
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(b.w, b.h, b.d)), mat);
    mesh.position.set(b.x, b.y + b.h / 2, 0.03);
    mesh.rotation.z = b.rz;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    bookshelfGroup.add(mesh);
  });

  // Storage boxes on middle shelf & top of bookshelf
  const boxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x87898c,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const shelfBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.26)),
    boxMat
  );
  shelfBox.position.set(0.2, 1.22, 0.02);
  shelfBox.castShadow = !isSoftwareGl;
  bookshelfGroup.add(shelfBox);

  const topBoxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb7aca2,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const topBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.34, 0.15, 0.28)),
    topBoxMat
  );
  topBox.position.set(0.18, bsH + 0.075, 0);
  topBox.castShadow = !isSoftwareGl;
  bookshelfGroup.add(topBox);

  bookshelfGroup.add(bsBack, bsLeft, bsRight, doorL, doorR, knobL, knobR);
  root.add(bookshelfGroup);

  // =========================================================
  // 4. WOODEN DESK, CHAIR, LAPTOP & OPEN BOOK
  // =========================================================
  const deskGroup = new THREE.Group();
  deskGroup.position.set(-0.42, 0, 0.32);

  const deskW = 0.96;
  const deskL = 1.72;
  const deskH = 0.76;
  const topThick = 0.055;

  // Tabletop
  const deskTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(deskW, topThick, deskL)),
    materials.furnitureWood
  );
  deskTop.position.set(0, deskH - topThick / 2, 0);
  deskTop.castShadow = !isSoftwareGl;
  deskTop.receiveShadow = !isSoftwareGl;
  deskGroup.add(deskTop);

  // Desk Apron / Drawer Box
  const apronH = 0.16;
  const apron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(deskW - 0.1, apronH, deskL - 0.14)),
    materials.darkWoodAccent
  );
  apron.position.set(0, deskH - topThick - apronH / 2, 0);
  apron.castShadow = !isSoftwareGl;
  apron.receiveShadow = !isSoftwareGl;
  deskGroup.add(apron);

  // Two solid side legs
  const legGeo = trackGeo(
    new THREE.BoxGeometry(deskW - 0.08, deskH - topThick, 0.065)
  );
  const legFront = new THREE.Mesh(legGeo, materials.darkWoodAccent);
  legFront.position.set(0, (deskH - topThick) / 2, deskL / 2 - 0.07);
  legFront.castShadow = !isSoftwareGl;
  legFront.receiveShadow = !isSoftwareGl;

  const legBack = new THREE.Mesh(legGeo, materials.darkWoodAccent);
  legBack.position.set(0, (deskH - topThick) / 2, -deskL / 2 + 0.07);
  legBack.castShadow = !isSoftwareGl;
  legBack.receiveShadow = !isSoftwareGl;

  deskGroup.add(legFront, legBack);
  root.add(deskGroup);

  // Minimalist Wooden Chair
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0.46, 0, 0.25);

  const seatY = 0.44;
  const seatSize = 0.46;
  const seatMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(seatSize, 0.045, seatSize)),
    materials.furnitureWood
  );
  seatMesh.position.set(0, seatY, 0);
  seatMesh.castShadow = !isSoftwareGl;
  seatMesh.receiveShadow = !isSoftwareGl;
  chairGroup.add(seatMesh);

  const cLegGeo = trackGeo(new THREE.BoxGeometry(0.05, seatY - 0.02, 0.05));
  const offsets = [
    [-0.18, -0.18],
    [0.18, -0.18],
    [-0.18, 0.18],
    [0.18, 0.18],
  ];
  offsets.forEach(([ox, oz]) => {
    const cLeg = new THREE.Mesh(cLegGeo, materials.darkWoodAccent);
    cLeg.position.set(ox, (seatY - 0.02) / 2, oz);
    cLeg.castShadow = !isSoftwareGl;
    chairGroup.add(cLeg);
  });

  const backrest = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.05, 0.48, seatSize)),
    materials.furnitureWood
  );
  backrest.position.set(0.205, seatY + 0.24, 0);
  backrest.rotation.z = -0.06;
  backrest.castShadow = !isSoftwareGl;
  chairGroup.add(backrest);
  root.add(chairGroup);

  // Laptop on Desk
  const laptopGroup = new THREE.Group();
  laptopGroup.position.set(-0.34, deskH, 0.14);
  laptopGroup.rotation.y = Math.PI / 2;

  const laptopBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.40, 0.016, 0.28)),
    materials.metalBrushed
  );
  laptopBase.position.set(0, 0.008, 0);
  laptopBase.castShadow = !isSoftwareGl;
  laptopGroup.add(laptopBase);

  const keyboardPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.34, 0.004, 0.14)),
    materials.metalDark
  );
  keyboardPad.position.set(0, 0.017, -0.03);
  laptopGroup.add(keyboardPad);

  const screenGroup = new THREE.Group();
  screenGroup.position.set(0, 0.016, -0.135);
  screenGroup.rotation.x = -0.32;

  const screenLid = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.40, 0.26, 0.014)),
    materials.metalBrushed
  );
  screenLid.position.set(0, 0.13, 0);
  screenLid.castShadow = !isSoftwareGl;

  const screenFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.36, 0.22)),
    materials.laptopScreenMat
  );
  screenFace.position.set(0, 0.13, 0.008);
  screenGroup.add(screenLid, screenFace);
  laptopGroup.add(screenGroup);
  root.add(laptopGroup);

  // Open Book on Desk
  const bookGroup = new THREE.Group();
  bookGroup.position.set(-0.28, deskH, 0.68);
  bookGroup.rotation.y = 0.25;

  const bookCover = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 0.012, 0.22)),
    materials.darkWoodAccent
  );
  bookCover.position.set(0, 0.006, 0);
  bookGroup.add(bookCover);

  const pageGeo = trackGeo(new THREE.BoxGeometry(0.13, 0.018, 0.20));
  const pageL = new THREE.Mesh(pageGeo, materials.bookPageMat);
  pageL.position.set(-0.068, 0.018, 0);
  pageL.rotation.z = 0.08;
  const pageR = new THREE.Mesh(pageGeo, materials.bookPageMat);
  pageR.position.set(0.068, 0.018, 0);
  pageR.rotation.z = -0.08;
  bookGroup.add(pageL, pageR);
  root.add(bookGroup);

  // =========================================================
  // 5. LAMPU 1: CEILING PENDANT GLOBE LAMP (INTERACTIVE)
  // =========================================================
  const pendantPivot = new THREE.Group();
  pendantPivot.position.set(-0.18, 2.86, -0.35);

  const ceilingMount = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 24)),
    materials.wallTrimWhite
  );
  pendantPivot.add(ceilingMount);

  const cordLen = 0.56;
  const cord = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.01, 0.01, cordLen, 10)),
    materials.metalDark
  );
  cord.position.set(0, -cordLen / 2, 0);
  pendantPivot.add(cord);

  const pendantCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.045, 0.065, 0.045, 18)),
    materials.metalBrushed
  );
  pendantCap.position.set(0, -cordLen, 0);
  pendantPivot.add(pendantCap);

  const globeRadius = 0.21;
  const pendantGlobe = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(globeRadius, 28, 24)),
    materials.pendantGlobeMat
  );
  pendantGlobe.position.set(0, -cordLen - globeRadius + 0.02, 0);
  pendantPivot.add(pendantGlobe);

  // Subtle volumetric halo sphere around pendant bulb
  const haloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const pendantHalo = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(globeRadius * 1.65, 20, 16)),
    haloMat
  );
  pendantHalo.position.copy(pendantGlobe.position);
  pendantPivot.add(pendantHalo);

  const pendantLight = new THREE.PointLight(0xffd48a, 9.5, 11.5, 1.65);
  pendantLight.position.copy(pendantGlobe.position);
  pendantLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    pendantLight.shadow.mapSize.width = 512;
    pendantLight.shadow.mapSize.height = 512;
    pendantLight.shadow.bias = -0.002;
  }
  pendantPivot.add(pendantLight);

  tagClickable(pendantPivot, 'lampu1');
  root.add(pendantPivot);

  // =========================================================
  // 6. LAMPU 2: ARTICULATED DESK LAMP (INTERACTIVE)
  // =========================================================
  const deskLampGroup = new THREE.Group();
  deskLampGroup.position.set(-0.62, deskH, 0.94);
  deskLampGroup.rotation.y = -0.58;

  const dlBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.10, 0.115, 0.03, 24)),
    materials.metalDark
  );
  dlBase.position.set(0, 0.015, 0);
  dlBase.castShadow = !isSoftwareGl;
  deskLampGroup.add(dlBase);

  const lowerArm = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.26, 12)),
    materials.metalBrushed
  );
  lowerArm.position.set(-0.04, 0.14, 0);
  lowerArm.rotation.z = 0.26;
  lowerArm.castShadow = !isSoftwareGl;
  deskLampGroup.add(lowerArm);

  const elbowJoint = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.035, 14)),
    materials.metalDark
  );
  elbowJoint.rotation.x = Math.PI / 2;
  elbowJoint.position.set(-0.075, 0.26, 0);
  deskLampGroup.add(elbowJoint);

  const upperArm = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 12)),
    materials.metalBrushed
  );
  upperArm.position.set(0.01, 0.35, 0);
  upperArm.rotation.z = -0.68;
  upperArm.castShadow = !isSoftwareGl;
  deskLampGroup.add(upperArm);

  // Articulated Lamp Head Pivot
  const deskLampHeadPivot = new THREE.Group();
  deskLampHeadPivot.position.set(0.095, 0.435, 0);
  deskLampHeadPivot.rotation.z = -0.78;

  const shadeCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.028, 0.035, 0.055, 18)),
    materials.metalBrushed
  );
  shadeCap.position.set(0, 0.02, 0);

  const shadeCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.09, 0.14, 24, 1, true)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa4abb4,
        roughness: 0.35,
        metalness: 0.72,
        side: THREE.DoubleSide,
      })
    )
  );
  shadeCone.position.set(0, -0.055, 0);
  shadeCone.castShadow = !isSoftwareGl;

  const deskBulb = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.036, 16, 14)),
    materials.deskBulbMat
  );
  deskBulb.position.set(0, -0.075, 0);

  deskLampHeadPivot.add(shadeCap, shadeCone, deskBulb);
  deskLampGroup.add(deskLampHeadPivot);

  // Focused Desk SpotLight + soft local fill
  const deskSpotTarget = new THREE.Object3D();
  deskSpotTarget.position.set(-0.28, deskH, 0.46);
  root.add(deskSpotTarget);

  const deskSpotLight = new THREE.SpotLight(
    0xffd97d,
    11.0,
    5.2,
    Math.PI / 3.4,
    0.72,
    1.5
  );
  deskSpotLight.position.set(-0.54, deskH + 0.42, 0.86);
  deskSpotLight.target = deskSpotTarget;
  deskSpotLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    deskSpotLight.shadow.mapSize.width = 512;
    deskSpotLight.shadow.mapSize.height = 512;
    deskSpotLight.shadow.bias = -0.0015;
  }
  root.add(deskSpotLight);

  const deskFillLight = new THREE.PointLight(0xffd275, 2.4, 2.8, 1.8);
  deskFillLight.position.set(-0.46, deskH + 0.25, 0.78);
  root.add(deskFillLight);

  tagClickable(deskLampGroup, 'lampu2');
  root.add(deskLampGroup);

  // =========================================================
  // 7. WALL-MOUNTED SPLIT AC UNIT + LOUVER + AIRFLOW (INTERACTIVE)
  // =========================================================
  const acUnitGroup = new THREE.Group();
  acUnitGroup.position.set(0.86, 2.18, -floorDepth / 2 + 0.01);

  const acW = 1.18;
  const acH = 0.34;
  const acD = 0.24;

  // Extruded curved-chamfer AC chassis profile along X
  const acShape = new THREE.Shape();
  acShape.moveTo(0, 0.04);
  acShape.lineTo(0, acH);
  acShape.lineTo(acD - 0.03, acH);
  acShape.quadraticCurveTo(acD, acH, acD, acH - 0.06);
  acShape.lineTo(acD - 0.025, 0.05);
  acShape.quadraticCurveTo(acD - 0.035, 0, acD - 0.09, 0);
  acShape.lineTo(0.03, 0);
  acShape.quadraticCurveTo(0, 0, 0, 0.04);

  const acGeo = trackGeo(
    new THREE.ExtrudeGeometry(acShape, {
      depth: acW,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 3,
    })
  );
  // Rotate extruded geometry so width spans X and depth protrudes along +Z
  acGeo.rotateY(Math.PI / 2);
  acGeo.translate(-acW / 2, -acH / 2, 0);

  const acChassis = new THREE.Mesh(acGeo, materials.acBody);
  acChassis.castShadow = !isSoftwareGl;
  acChassis.receiveShadow = !isSoftwareGl;
  acUnitGroup.add(acChassis);

  // Top intake grille lines
  const intakeVent = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(acW - 0.14, 0.01, 0.08)),
    materials.acVentDark
  );
  intakeVent.position.set(0, acH / 2 + 0.01, 0.09);
  acUnitGroup.add(intakeVent);

  // Bottom dark air outlet recess
  const outletSlot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(acW - 0.16, 0.045, 0.07)),
    materials.acVentDark
  );
  outletSlot.position.set(0, -acH / 2 + 0.025, acD - 0.065);
  acUnitGroup.add(outletSlot);

  // Motorized Tilting Louver / Flap
  const acLouverPivot = new THREE.Group();
  acLouverPivot.position.set(0, -acH / 2 + 0.012, acD - 0.04);

  const louverBlade = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(acW - 0.18, 0.012, 0.065)),
    materials.acBody
  );
  louverBlade.position.set(0, 0, 0.022);
  acLouverPivot.add(louverBlade);
  acUnitGroup.add(acLouverPivot);

  // Front Digital Temperature Display & Status LED
  const acDisplayPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.18, 0.068)),
    materials.acDisplayMat
  );
  acDisplayPlane.position.set(acW / 2 - 0.22, -0.01, acD + 0.008);
  acDisplayPlane.rotation.x = -0.06;
  acUnitGroup.add(acDisplayPlane);

  const acLedMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.055, 0.014, 0.01)),
    materials.acLedMat
  );
  acLedMesh.position.set(acW / 2 - 0.1, -0.075, acD + 0.004);
  acUnitGroup.add(acLedMesh);

  // Cool AC Wash Light near vent
  const acWashLight = new THREE.PointLight(0x7dd3fc, 0.7, 3.2, 2.0);
  acWashLight.position.set(0, -0.25, 0.45);
  acUnitGroup.add(acWashLight);

  // Animated Airflow Stream Particles (InstancedMesh)
  const airflowCount = 30;
  const airflowGeo = trackGeo(new THREE.CapsuleGeometry(0.012, 0.14, 4, 8));
  airflowGeo.rotateX(Math.PI / 2);

  const acAirflowMesh = new THREE.InstancedMesh(
    airflowGeo,
    materials.airflowParticleMat,
    airflowCount
  );
  acAirflowMesh.frustumCulled = false;

  const acAirflowData = Array.from({ length: airflowCount }, (_, i) => ({
    phase: i / airflowCount,
    laneX: ((i % 6) - 2.5) * 0.17 + ((i % 2 === 0 ? 1 : -1) * 0.03),
    speed: 0.48 + (i % 5) * 0.07,
    spread: ((i % 3) - 1) * 0.08,
    scale: 0.75 + (i % 4) * 0.18,
  }));

  for (let i = 0; i < airflowCount; i++) {
    _dummyObj.position.set(0, -100, 0);
    _dummyObj.scale.setScalar(0);
    _dummyObj.updateMatrix();
    acAirflowMesh.setMatrixAt(i, _dummyObj.matrix);
  }
  acAirflowMesh.instanceMatrix.needsUpdate = true;
  acUnitGroup.add(acAirflowMesh);

  tagClickable(acUnitGroup, 'ac');
  root.add(acUnitGroup);

  return {
    root,
    clickables,
    pendantPivot,
    pendantLight,
    pendantHalo,
    deskLampHeadPivot,
    deskSpotLight,
    deskSpotTarget,
    deskFillLight,
    acUnitGroup,
    acLouverPivot,
    acAirflowMesh,
    acAirflowData,
    acWashLight,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
    },
  };
}
