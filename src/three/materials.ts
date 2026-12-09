import * as THREE from 'three';

export interface RoomMaterialLibrary {
  floorWood: THREE.MeshStandardMaterial;
  furnitureWood: THREE.MeshStandardMaterial;
  darkWoodAccent: THREE.MeshStandardMaterial;
  wallPlaster: THREE.MeshStandardMaterial;
  wallTrimWhite: THREE.MeshStandardMaterial;
  wallCutEdge: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  metalBrushed: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  acBody: THREE.MeshStandardMaterial;
  acVentDark: THREE.MeshStandardMaterial;
  acDisplayMat: THREE.MeshBasicMaterial;
  acLedMat: THREE.MeshStandardMaterial;
  pendantGlobeMat: THREE.MeshStandardMaterial;
  deskBulbMat: THREE.MeshStandardMaterial;
  bookPageMat: THREE.MeshStandardMaterial;
  laptopScreenMat: THREE.MeshStandardMaterial;
  airflowParticleMat: THREE.MeshBasicMaterial;
  updateAcDisplay: (targetTemp: number, coolingActive: boolean) => void;
  dispose: () => void;
}

function createWoodPlankTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c48d59';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const plankCount = 10;
  const plankHeight = canvas.height / plankCount;

  for (let i = 0; i < plankCount; i++) {
    const y = i * plankHeight;
    const toneShift = (i % 3) * 6 - 6;
    const r = Math.min(255, Math.max(0, 196 + toneShift));
    const g = Math.min(255, Math.max(0, 141 + Math.round(toneShift * 0.7)));
    const b = Math.min(255, Math.max(0, 89 + Math.round(toneShift * 0.5)));

    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillRect(0, y, canvas.width, plankHeight);

    // Subtle longitudinal wood grain lines
    for (let gLine = 0; gLine < 18; gLine++) {
      const gy = y + 4 + ((gLine * 7.3 + i * 11) % (plankHeight - 8));
      ctx.strokeStyle =
        gLine % 2 === 0 ? 'rgba(130, 82, 42, 0.08)' : 'rgba(235, 190, 140, 0.07)';
      ctx.lineWidth = 1.2 + (gLine % 3) * 0.4;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        canvas.width * 0.33,
        gy + ((i % 2 === 0 ? 1 : -1) * 2.5),
        canvas.width * 0.66,
        gy - ((i % 2 === 0 ? 1 : -1) * 2.0),
        canvas.width,
        gy
      );
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = '#8b5c34';
    ctx.fillRect(0, y, canvas.width, 3);

    // Staggered vertical plank joint
    const jointX = ((i * 347 + 190) % (canvas.width - 120)) + 60;
    ctx.fillRect(jointX, y, 2.5, plankHeight);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.2, 1.2);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createBookPageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f5efe6';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(120, 105, 90, 0.25)';
  for (let y = 26; y < 230; y += 16) {
    const lineW = y % 48 === 26 ? 160 : 196;
    ctx.fillRect(28, y, lineW, 3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createAcDisplayCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, texture };
}

export function createRoomMaterialLibrary(
  renderer: THREE.WebGLRenderer
): RoomMaterialLibrary {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const woodTex = createWoodPlankTexture(maxAnisotropy);
  const pageTex = createBookPageTexture(maxAnisotropy);
  const acDisplay = createAcDisplayCanvas();
  acDisplay.texture.anisotropy = maxAnisotropy;

  const floorWood = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.68,
    metalness: 0.04,
  });

  const furnitureWood = new THREE.MeshStandardMaterial({
    color: 0xc28a56,
    roughness: 0.62,
    metalness: 0.03,
  });

  const darkWoodAccent = new THREE.MeshStandardMaterial({
    color: 0x9b6b42,
    roughness: 0.7,
    metalness: 0.04,
  });

  const wallPlaster = new THREE.MeshStandardMaterial({
    color: 0xd8d0c7,
    roughness: 0.88,
    metalness: 0.0,
  });

  const wallTrimWhite = new THREE.MeshStandardMaterial({
    color: 0xece8e2,
    roughness: 0.55,
    metalness: 0.05,
  });

  const wallCutEdge = new THREE.MeshStandardMaterial({
    color: 0x8e939a,
    roughness: 0.82,
    metalness: 0.04,
  });

  const windowGlass = new THREE.MeshStandardMaterial({
    color: 0xb7c6d4,
    roughness: 0.14,
    metalness: 0.15,
    transparent: true,
    opacity: 0.62,
  });

  const metalBrushed = new THREE.MeshStandardMaterial({
    color: 0x9ea5ae,
    roughness: 0.3,
    metalness: 0.82,
  });

  const metalDark = new THREE.MeshStandardMaterial({
    color: 0x3b3d42,
    roughness: 0.4,
    metalness: 0.72,
  });

  const acBody = new THREE.MeshStandardMaterial({
    color: 0xe9e7e4,
    roughness: 0.34,
    metalness: 0.06,
  });

  const acVentDark = new THREE.MeshStandardMaterial({
    color: 0x26282c,
    roughness: 0.7,
    metalness: 0.2,
  });

  const acDisplayMat = new THREE.MeshBasicMaterial({
    map: acDisplay.texture,
    transparent: true,
  });

  const acLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
  });

  const pendantGlobeMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    emissive: 0xffd78a,
    emissiveIntensity: 1.8,
    roughness: 0.32,
    metalness: 0.02,
  });

  const deskBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xffd166,
    emissiveIntensity: 2.2,
    roughness: 0.22,
    metalness: 0.05,
  });

  const bookPageMat = new THREE.MeshStandardMaterial({
    map: pageTex,
    roughness: 0.86,
    metalness: 0.0,
  });

  const laptopScreenMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    emissive: 0x3b2c20,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.25,
  });

  const airflowParticleMat = new THREE.MeshBasicMaterial({
    color: 0xa5e8ff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  let lastAcKey = '';
  const updateAcDisplay = (targetTemp: number, coolingActive: boolean) => {
    const key = `${targetTemp.toFixed(1)}_${coolingActive ? '1' : '0'}`;
    if (key === lastAcKey) return;
    lastAcKey = key;

    const { ctx, canvas, texture } = acDisplay;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(20, 22, 26, 0.88)';
    ctx.beginPath();
    ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 14);
    ctx.fill();

    ctx.fillStyle = coolingActive ? '#7dd3fc' : '#f59e0b';
    ctx.font = '600 44px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${targetTemp.toFixed(1)}°`, canvas.width / 2, canvas.height / 2 + 2);

    texture.needsUpdate = true;
  };

  updateAcDisplay(24.0, true);

  const materialsToDispose: THREE.Material[] = [
    floorWood,
    furnitureWood,
    darkWoodAccent,
    wallPlaster,
    wallTrimWhite,
    wallCutEdge,
    windowGlass,
    metalBrushed,
    metalDark,
    acBody,
    acVentDark,
    acDisplayMat,
    acLedMat,
    pendantGlobeMat,
    deskBulbMat,
    bookPageMat,
    laptopScreenMat,
    airflowParticleMat,
  ];

  const texturesToDispose: THREE.Texture[] = [
    woodTex,
    pageTex,
    acDisplay.texture,
  ];

  return {
    floorWood,
    furnitureWood,
    darkWoodAccent,
    wallPlaster,
    wallTrimWhite,
    wallCutEdge,
    windowGlass,
    metalBrushed,
    metalDark,
    acBody,
    acVentDark,
    acDisplayMat,
    acLedMat,
    pendantGlobeMat,
    deskBulbMat,
    bookPageMat,
    laptopScreenMat,
    airflowParticleMat,
    updateAcDisplay,
    dispose: () => {
      materialsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
    },
  };
}
