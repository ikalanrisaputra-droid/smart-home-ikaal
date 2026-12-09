import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Minus,
  Plus,
  RotateCcw,
  Snowflake,
  Wind,
} from 'lucide-react';
import { createRoomMaterialLibrary } from '../three/materials';
import {
  buildRoomDigitalTwin,
  type InteractiveDeviceId,
} from '../three/buildRoomScene';
import type { LampState } from '../types/mqtt';

type CameraPresetId = 'isometric' | 'desk' | 'ac';

interface DigitalTwinViewportProps {
  lamp1Status: LampState;
  lamp2Status: LampState;
  roomTemperature: number | null;
  targetTemperature: number | null;
  isConnected: boolean;
  onToggleLamp: (lampId: 'lampu1' | 'lampu2', nextState: 'ON' | 'OFF') => void;
  onChangeTargetTemperature: (nextTemp: number) => void;
}

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  isometric: {
    label: 'Isometrik',
    pos: [6.8, 5.4, 6.8],
    target: [-0.1, 1.05, -0.1],
  },
  desk: {
    label: 'Meja & Lampu',
    pos: [3.2, 2.75, 3.65],
    target: [-0.35, 1.1, 0.28],
  },
  ac: {
    label: 'Unit AC',
    pos: [2.5, 2.7, 1.9],
    target: [0.65, 2.05, -1.75],
  },
};

// Reusable math helpers at module scope (zero GC inside animation loop)
const _dummyMatrixObj = new THREE.Object3D();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _coolColor = new THREE.Color(0x38bdf8);
const _mildColor = new THREE.Color(0x7dd3fc);
const _idleColor = new THREE.Color(0xf59e0b);
const _tempColor = new THREE.Color();
const _bgDark = new THREE.Color(0x0b0c0f);
const _bgLit = new THREE.Color(0x1f1b18);
const _keyDarkColor = new THREE.Color(0x64748b);
const _keyLitColor = new THREE.Color(0xfff1e0);
const _globeDarkColor = new THREE.Color(0x9a948c);
const _globeLitColor = new THREE.Color(0xfff7e6);
const _rayMouse = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function DigitalTwinViewport({
  lamp1Status,
  lamp2Status,
  roomTemperature,
  targetTemperature,
  isConnected,
  onToggleLamp,
  onChangeTargetTemperature,
}: DigitalTwinViewportProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  // Local visual states stay responsive immediately and sync seamlessly with MQTT broker
  const [localLamp1, setLocalLamp1] = useState<'ON' | 'OFF'>(
    lamp1Status ?? 'ON'
  );
  const [localLamp2, setLocalLamp2] = useState<'ON' | 'OFF'>(
    lamp2Status ?? 'ON'
  );
  const [localTargetTemp, setLocalTargetTemp] = useState<number>(
    targetTemperature ?? 24.0
  );
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('isometric');
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [hoveredDevice, setHoveredDevice] =
    useState<InteractiveDeviceId | null>(null);

  // Sync incoming MQTT state into local digital twin targets
  useEffect(() => {
    if (lamp1Status !== null) {
      setLocalLamp1(lamp1Status);
    }
  }, [lamp1Status]);

  useEffect(() => {
    if (lamp2Status !== null) {
      setLocalLamp2(lamp2Status);
    }
  }, [lamp2Status]);

  useEffect(() => {
    if (!isDraggingSlider && targetTemperature !== null) {
      setLocalTargetTemp(targetTemperature);
    }
  }, [isDraggingSlider, targetTemperature]);

  // Mutable state bridge read by Three.js loop without re-creating WebGL context
  const simStateRef = useRef({
    lamp1On: localLamp1 === 'ON',
    lamp2On: localLamp2 === 'ON',
    targetTemp: localTargetTemp,
    acPulseBoost: 0,
    pendantVelocity: 0,
    deskLampVelocity: 0,
    cameraPresetTransition: false,
    presetId: 'isometric' as CameraPresetId,
  });

  const prevLamp1Ref = useRef(localLamp1 === 'ON');
  const prevLamp2Ref = useRef(localLamp2 === 'ON');
  const prevTempRef = useRef(localTargetTemp);

  useEffect(() => {
    const next1 = localLamp1 === 'ON';
    if (prevLamp1Ref.current !== next1) {
      simStateRef.current.pendantVelocity += next1 ? 0.34 : -0.26;
      prevLamp1Ref.current = next1;
    }
    simStateRef.current.lamp1On = next1;
  }, [localLamp1]);

  useEffect(() => {
    const next2 = localLamp2 === 'ON';
    if (prevLamp2Ref.current !== next2) {
      simStateRef.current.deskLampVelocity += next2 ? 0.38 : -0.28;
      prevLamp2Ref.current = next2;
    }
    simStateRef.current.lamp2On = next2;
  }, [localLamp2]);

  useEffect(() => {
    if (Math.abs(prevTempRef.current - localTargetTemp) > 0.01) {
      simStateRef.current.acPulseBoost = 1.0;
      prevTempRef.current = localTargetTemp;
    }
    simStateRef.current.targetTemp = localTargetTemp;
  }, [localTargetTemp]);

  // Latest callbacks stored in ref for Three.js raycaster click handlers
  const callbacksRef = useRef({
    toggleFrom3D: (device: InteractiveDeviceId) => {
      if (device === 'lampu1') {
        const next = simStateRef.current.lamp1On ? 'OFF' : 'ON';
        setLocalLamp1(next);
        onToggleLamp('lampu1', next);
      } else if (device === 'lampu2') {
        const next = simStateRef.current.lamp2On ? 'OFF' : 'ON';
        setLocalLamp2(next);
        onToggleLamp('lampu2', next);
      } else if (device === 'ac') {
        // Nudge AC & trigger servo pulse + focus preset
        simStateRef.current.acPulseBoost = 1.0;
        const current = simStateRef.current.targetTemp;
        const next = current > 22 ? 20.0 : 24.0;
        setLocalTargetTemp(next);
        onChangeTargetTemperature(next);
      }
    },
  });

  useEffect(() => {
    callbacksRef.current.toggleFrom3D = (device: InteractiveDeviceId) => {
      if (device === 'lampu1') {
        const next = simStateRef.current.lamp1On ? 'OFF' : 'ON';
        setLocalLamp1(next);
        onToggleLamp('lampu1', next);
      } else if (device === 'lampu2') {
        const next = simStateRef.current.lamp2On ? 'OFF' : 'ON';
        setLocalLamp2(next);
        onToggleLamp('lampu2', next);
      } else if (device === 'ac') {
        simStateRef.current.acPulseBoost = 1.0;
        const current = simStateRef.current.targetTemp;
        const next = current > 22 ? 20.0 : 24.0;
        setLocalTargetTemp(next);
        onChangeTargetTemperature(next);
      }
    };
  }, [onToggleLamp, onChangeTargetTemperature]);

  const handleSelectPreset = (preset: CameraPresetId) => {
    setActivePreset(preset);
    simStateRef.current.presetId = preset;
    simStateRef.current.cameraPresetTransition = true;
  };

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener(
      'webglcontextlost',
      handleContextLost
    );
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored
    );

    // Scene & Studio Environment
    const scene = new THREE.Scene();
    const bgHex = 0x1c1e22;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environmentIntensity = 0.65;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Camera
    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    const initPreset = CAMERA_PRESETS.isometric;
    camera.position.set(...initPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 3.2;
    controls.maxDistance = 14.5;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.update();

    const handleControlsStart = () => {
      simStateRef.current.cameraPresetTransition = false;
    };
    controls.addEventListener('start', handleControlsStart);

    // Three-point ambient + directional studio rig (matched across GPU & software GL)
    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x3b2c22, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 1.35);
    keyLight.position.set(5.5, 8.2, 4.8);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 24;
      keyLight.shadow.camera.left = -4.2;
      keyLight.shadow.camera.right = 4.2;
      keyLight.shadow.camera.top = 4.2;
      keyLight.shadow.camera.bottom = -4.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9fb8d1, 0.45);
    rimLight.position.set(-5.0, 4.5, -5.0);
    scene.add(rimLight);

    // Build Room Materials & Composite Procedural Scene
    const materials = createRoomMaterialLibrary(renderer);
    const roomRig = buildRoomDigitalTwin(materials, isSoftwareGl);
    scene.add(roomRig.root);

    // Soft grounded shadow disc below diorama base
    const groundShadowGeo = new THREE.PlaneGeometry(7.2, 7.2);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d')!;
    const grad = sCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.48)');
    grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.18)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const groundShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const groundShadowPlane = new THREE.Mesh(groundShadowGeo, groundShadowMat);
    groundShadowPlane.rotation.x = -Math.PI / 2;
    groundShadowPlane.position.set(-0.08, -0.225, -0.08);
    scene.add(groundShadowPlane);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster on Layer 1 for direct 3D interaction
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastMoveCheck = 0;

    const getInteractiveHit = (
      clientX: number,
      clientY: number
    ): InteractiveDeviceId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(roomRig.clickables, true);
      if (hits.length > 0) {
        return (
          (hits[0].object.userData.interactiveDevice as InteractiveDeviceId) ??
          null
        );
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(
        e.clientX - pointerDownX,
        e.clientY - pointerDownY
      );
      if (dist > 6) return; // Ignore orbit drag
      const hit = getInteractiveHit(e.clientX, e.clientY);
      if (hit) {
        callbacksRef.current.toggleFrom3D(hit);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 50) return;
      lastMoveCheck = now;
      const hit = getInteractiveHit(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      setHoveredDevice(hit);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // Resize observer
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Animation loop state
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    let lamp1Level = simStateRef.current.lamp1On ? 1 : 0;
    let lamp2Level = simStateRef.current.lamp2On ? 1 : 0;
    let pendantAngle = 0;
    let deskHeadOffset = 0;
    let louverAngle = 0.42;
    let acPowerLevel = 0.6;
    let elapsedTotal = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      elapsedTotal += delta;

      const sim = simStateRef.current;

      // 1. Camera Preset Smooth Interpolation
      if (sim.cameraPresetTransition) {
        const preset = CAMERA_PRESETS[sim.presetId];
        _camGoalPos.set(...preset.pos);
        _camGoalTarget.set(...preset.target);

        const alpha = 1 - Math.exp(-5.5 * delta);
        camera.position.lerp(_camGoalPos, alpha);
        controls.target.lerp(_camGoalTarget, alpha);

        if (
          camera.position.distanceTo(_camGoalPos) < 0.03 &&
          controls.target.distanceTo(_camGoalTarget) < 0.03
        ) {
          sim.cameraPresetTransition = false;
        }
      }
      controls.update();

      // 2. Lampu 1 (Pendant Globe) Animation
      lamp1Level = THREE.MathUtils.damp(
        lamp1Level,
        sim.lamp1On ? 1 : 0,
        8.0,
        delta
      );
      // Spring pendulum sway
      const pForce = -28 * pendantAngle - 4.5 * sim.pendantVelocity;
      sim.pendantVelocity += pForce * delta;
      pendantAngle += sim.pendantVelocity * delta;
      roomRig.pendantPivot.rotation.z = pendantAngle;
      roomRig.pendantPivot.rotation.x = pendantAngle * 0.45;

      roomRig.pendantLight.intensity = 9.5 * lamp1Level;
      materials.pendantGlobeMat.color
        .copy(_globeDarkColor)
        .lerp(_globeLitColor, lamp1Level);
      materials.pendantGlobeMat.emissiveIntensity = 2.2 * lamp1Level;
      const haloMat = roomRig.pendantHalo.material as THREE.MeshBasicMaterial;
      haloMat.opacity = 0.24 * lamp1Level;
      roomRig.pendantHalo.scale.setScalar(0.85 + 0.22 * lamp1Level);
      roomRig.pendantHalo.visible = lamp1Level > 0.02;

      // 3. Lampu 2 (Articulated Desk Lamp) Animation
      lamp2Level = THREE.MathUtils.damp(
        lamp2Level,
        sim.lamp2On ? 1 : 0,
        8.5,
        delta
      );
      const dForce = -34 * deskHeadOffset - 5.2 * sim.deskLampVelocity;
      sim.deskLampVelocity += dForce * delta;
      deskHeadOffset += sim.deskLampVelocity * delta;
      roomRig.deskLampHeadPivot.rotation.z = -0.78 + deskHeadOffset;

      roomRig.deskSpotLight.intensity = 11.0 * lamp2Level;
      roomRig.deskFillLight.intensity = 2.4 * lamp2Level;
      materials.deskBulbMat.emissiveIntensity = 2.8 * lamp2Level;

      // 3b. Dynamic Room Illumination (dark when both lamps are OFF, warm lit when ON)
      const roomGlow = Math.min(1, lamp1Level * 0.85 + lamp2Level * 0.30);
      scene.environmentIntensity = THREE.MathUtils.lerp(0.05, 0.70, roomGlow);
      hemiLight.intensity = THREE.MathUtils.lerp(0.06, 0.42, roomGlow);
      keyLight.intensity = THREE.MathUtils.lerp(0.08, 0.58, roomGlow);
      keyLight.color.copy(_keyDarkColor).lerp(_keyLitColor, roomGlow);
      rimLight.intensity = THREE.MathUtils.lerp(0.08, 0.32, roomGlow);
      (scene.background as THREE.Color).copy(_bgDark).lerp(_bgLit, roomGlow);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }
      materials.laptopScreenMat.emissiveIntensity = THREE.MathUtils.lerp(
        0.65,
        0.28,
        roomGlow
      );
      groundShadowMat.opacity = THREE.MathUtils.lerp(0.22, 0.52, roomGlow);

      // 4. Split AC Animation (responds to target temperature slider & pulse)
      const targetTemp = sim.targetTemp;
      const coolingActive = targetTemp <= 27.0;
      const rawCoolingDemand = coolingActive
        ? THREE.MathUtils.clamp((27.5 - targetTemp) / (27.5 - 16.0), 0.18, 1.0)
        : 0.0;

      sim.acPulseBoost = Math.max(0, sim.acPulseBoost - delta * 0.9);
      const effectivePower = Math.min(
        1.0,
        rawCoolingDemand + sim.acPulseBoost * 0.35
      );
      acPowerLevel = THREE.MathUtils.damp(
        acPowerLevel,
        effectivePower,
        5.0,
        delta
      );

      // Update AC digital display canvas
      materials.updateAcDisplay(targetTemp, coolingActive);

      // Motorized Louver Oscillation
      const targetLouver = coolingActive
        ? 0.45 +
          Math.sin(elapsedTotal * (1.2 + acPowerLevel * 1.4)) *
            (0.18 + sim.acPulseBoost * 0.16)
        : 0.04 + sim.acPulseBoost * 0.25;
      louverAngle = THREE.MathUtils.damp(louverAngle, targetLouver, 6.0, delta);
      roomRig.acLouverPivot.rotation.x = louverAngle;

      // AC LED & Wash Light Color based on temperature setpoint
      if (targetTemp <= 22.0) {
        _tempColor.copy(_coolColor);
      } else if (coolingActive) {
        const t = (targetTemp - 22.0) / 5.0;
        _tempColor.copy(_coolColor).lerp(_mildColor, t);
      } else {
        _tempColor.copy(_idleColor);
      }
      materials.acLedMat.color.copy(_tempColor);
      materials.acLedMat.emissive.copy(_tempColor);
      materials.acLedMat.emissiveIntensity =
        (coolingActive ? 1.5 : 0.9) + sim.acPulseBoost * 1.8;

      roomRig.acWashLight.color.copy(_tempColor);
      roomRig.acWashLight.intensity =
        (coolingActive ? 0.85 * acPowerLevel : 0.12) + sim.acPulseBoost * 0.7;

      // Airflow Particles Stream
      const showAirflow = acPowerLevel > 0.04;
      materials.airflowParticleMat.color.copy(_tempColor);
      materials.airflowParticleMat.opacity = showAirflow
        ? Math.min(0.55, acPowerLevel * 0.48)
        : 0;

      const airflowData = roomRig.acAirflowData;
      for (let i = 0; i < airflowData.length; i++) {
        const p = airflowData[i];
        if (!showAirflow) {
          _dummyMatrixObj.position.set(0, -100, 0);
          _dummyMatrixObj.scale.setScalar(0);
          _dummyMatrixObj.updateMatrix();
          roomRig.acAirflowMesh.setMatrixAt(i, _dummyMatrixObj.matrix);
          continue;
        }

        const flowSpeed = p.speed * (0.55 + acPowerLevel * 1.15);
        p.phase = (p.phase + delta * flowSpeed) % 1.0;

        const t = p.phase;
        const angleFactor = Math.sin(louverAngle + 0.35);
        const px = p.laneX + p.spread * t;
        const py = -0.17 - t * (0.85 + angleFactor * 0.65);
        const pz = 0.22 + t * (1.25 + (1 - angleFactor) * 0.45);

        const envelope = Math.sin(t * Math.PI);
        const s = p.scale * envelope * (0.65 + acPowerLevel * 0.55);

        _dummyMatrixObj.position.set(px, py, pz);
        _dummyMatrixObj.rotation.set(0.58 + louverAngle * 0.35, 0, 0);
        _dummyMatrixObj.scale.set(s * 0.8, s * 0.8, s * (1.1 + acPowerLevel * 0.8));
        _dummyMatrixObj.updateMatrix();
        roomRig.acAirflowMesh.setMatrixAt(i, _dummyMatrixObj.matrix);
      }
      roomRig.acAirflowMesh.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 16);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        handleContextLost
      );
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored
      );
      groundShadowGeo.dispose();
      groundShadowMat.dispose();
      shadowTex.dispose();
      roomRig.dispose();
      materials.dispose();
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleDockLampClick = (lampId: 'lampu1' | 'lampu2') => {
    if (lampId === 'lampu1') {
      const next = localLamp1 === 'ON' ? 'OFF' : 'ON';
      setLocalLamp1(next);
      onToggleLamp('lampu1', next);
    } else {
      const next = localLamp2 === 'ON' ? 'OFF' : 'ON';
      setLocalLamp2(next);
      onToggleLamp('lampu2', next);
    }
  };

  const handleDockTempCommit = (nextVal: number) => {
    const clamped = Math.min(30, Math.max(16, Math.round(nextVal * 2) / 2));
    setLocalTargetTemp(clamped);
    onChangeTargetTemperature(clamped);
  };

  const isCooling = localTargetTemp <= 27.0;
  const acStatusText =
    localTargetTemp <= 21.0
      ? 'Dingin Maksimal'
      : isCooling
      ? 'Sejuk Aktif'
      : 'Hemat / Standby';

  const hoverLabel =
    hoveredDevice === 'lampu1'
      ? 'Klik untuk kontrol Lampu 1 (Gantung)'
      : hoveredDevice === 'lampu2'
      ? 'Klik untuk kontrol Lampu 2 (Meja)'
      : hoveredDevice === 'ac'
      ? 'Klik untuk ubah cepat mode AC'
      : 'Seret untuk putar · Gulir untuk zoom · Klik lampu/AC di 3D';

  return (
    <section
      aria-label="Digital Twin 3D Ruangan Minimalis"
      className="relative h-[calc(100vh-148px)] min-h-[540px] w-full overflow-hidden rounded-xl border border-[#2E231C] bg-[#1C1E22]"
    >
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        className="h-full w-full"
        aria-label="Viewport 3D Three.js"
      />

      {/* WebGL Unavailable Fallback */}
      {webglUnavailable && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#17120F] p-6 text-center">
          <img
            src="/assets/aistudio/image_6059f101.png"
            alt="Pratinjau ruangan minimalis Digital Twin"
            className="max-h-72 rounded-lg border border-[#3B2C22] object-contain"
          />
          <p className="mt-4 text-sm font-medium text-[#F5EFEA]">
            WebGL tidak tersedia pada peramban ini. Menampilkan pratinjau statis.
          </p>
        </div>
      )}

      {/* Top-Left Minimal Spec & Camera Strip (zero center occlusion) */}
      <div className="pointer-events-none absolute left-4 right-4 top-4 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#34281F] bg-[#17120F]/95 px-3.5 py-2 text-xs text-[#D6C7B8]">
          <span className="font-semibold text-[#F5EFEA]">
            Digital Twin Ruangan
          </span>
          <span aria-hidden="true" className="text-[#57493F]">
            ·
          </span>
          <span className="font-mono tabular-nums text-[#D4945A]">
            Suhu Sensor:{' '}
            {roomTemperature !== null ? `${roomTemperature.toFixed(1)} °C` : '-- °C'}
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-[#57493F]">
            ·
          </span>
          <span className="hidden sm:inline text-[#A69586]">
            {isConnected ? 'Sinkron MQTT Live' : 'Preview Lokal'}
          </span>
        </div>

        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-lg border border-[#34281F] bg-[#17120F]/95 p-1">
          {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((presetKey) => (
            <button
              key={presetKey}
              type="button"
              onClick={() => handleSelectPreset(presetKey)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePreset === presetKey
                  ? 'bg-[#9A5826] text-white'
                  : 'text-[#C4B6A8] hover:bg-[#241C16] hover:text-white'
              }`}
            >
              {CAMERA_PRESETS[presetKey].label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleSelectPreset('isometric')}
            title="Reset posisi kamera"
            aria-label="Reset posisi kamera"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#A69586] transition-colors hover:bg-[#241C16] hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div
        className="pointer-events-none absolute bottom-4 left-1/2 z-10 flex w-[min(920px,calc(100%-24px))] -translate-x-1/2 flex-col items-center"
      >
        {/* Collapse / Expand Handle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-[#3B2C22] bg-[#17120F]/95 px-3.5 py-1.5 text-xs font-medium text-[#D6C7B8] transition-colors hover:bg-[#221A15] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-[#D4945A]" aria-hidden="true" />
              <span>Tampilkan Kontrol 3D</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-[#D4945A]" aria-hidden="true" />
              <span>Sembunyikan Kontrol</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-xl border border-[#3B2C22] bg-[#17120F]/95 p-3.5 sm:p-4">
            <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
              {/* Lamp 1 & Lamp 2 Controls */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDockLampClick('lampu1')}
                  aria-pressed={localLamp1 === 'ON'}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    localLamp1 === 'ON'
                      ? 'border-emerald-600 bg-emerald-700 text-white hover:bg-emerald-600'
                      : 'border-[#3B2C22] bg-[#100C0A] text-[#D6C7B8] hover:border-[#6E4526] hover:text-white'
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lampu 1 (Gantung): {localLamp1}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDockLampClick('lampu2')}
                  aria-pressed={localLamp2 === 'ON'}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    localLamp2 === 'ON'
                      ? 'border-emerald-600 bg-emerald-700 text-white hover:bg-emerald-600'
                      : 'border-[#3B2C22] bg-[#100C0A] text-[#D6C7B8] hover:border-[#6E4526] hover:text-white'
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lampu 2 (Meja): {localLamp2}</span>
                </button>
              </div>

              {/* AC Temperature Slider Control */}
              <div className="flex flex-1 flex-wrap items-center gap-3 lg:max-w-md lg:justify-end">
                <div className="flex items-center gap-2 shrink-0">
                  {isCooling ? (
                    <Snowflake
                      className="h-4 w-4 text-sky-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Wind
                      className="h-4 w-4 text-amber-400"
                      aria-hidden="true"
                    />
                  )}
                  <div className="text-xs">
                    <span className="font-semibold text-[#F5EFEA]">AC</span>
                    <span className="mx-1.5 text-[#57493F]">·</span>
                    <span className="text-[#A69586]">{acStatusText}</span>
                  </div>
                </div>

                <div className="flex min-w-[200px] flex-1 items-center gap-2">
                  <button
                    type="button"
                    disabled={localTargetTemp <= 16}
                    onClick={() => handleDockTempCommit(localTargetTemp - 0.5)}
                    aria-label="Turunkan suhu AC 0.5 derajat"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#3B2C22] bg-[#100C0A] text-[#E5D9CE] transition-colors hover:border-[#6E4526] hover:bg-[#221A15] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <input
                    type="range"
                    min={16}
                    max={30}
                    step={0.5}
                    value={localTargetTemp}
                    aria-label="Kontrol suhu AC Digital Twin"
                    onPointerDown={() => setIsDraggingSlider(true)}
                    onPointerUp={(e) => {
                      setIsDraggingSlider(false);
                      handleDockTempCommit(Number(e.currentTarget.value));
                    }}
                    onPointerCancel={() => setIsDraggingSlider(false)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setLocalTargetTemp(val);
                    }}
                    onKeyUp={(e) => {
                      if (
                        e.key === 'ArrowLeft' ||
                        e.key === 'ArrowRight' ||
                        e.key === 'ArrowUp' ||
                        e.key === 'ArrowDown'
                      ) {
                        handleDockTempCommit(Number(e.currentTarget.value));
                      }
                    }}
                    style={{
                      background: `linear-gradient(to right, #9A5826 0%, #D4945A ${
                        ((localTargetTemp - 16) / 14) * 100
                      }%, #2E231C ${
                        ((localTargetTemp - 16) / 14) * 100
                      }%, #2E231C 100%)`,
                    }}
                    className="h-2 w-full cursor-pointer appearance-none rounded-lg"
                  />

                  <button
                    type="button"
                    disabled={localTargetTemp >= 30}
                    onClick={() => handleDockTempCommit(localTargetTemp + 0.5)}
                    aria-label="Naikkan suhu AC 0.5 derajat"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#3B2C22] bg-[#100C0A] text-[#E5D9CE] transition-colors hover:border-[#6E4526] hover:bg-[#221A15] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <span className="inline-flex min-w-[72px] items-center justify-center rounded-md border border-[#B0672E] bg-[#9A5826] px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums text-white whitespace-nowrap shrink-0">
                  {localTargetTemp.toFixed(1)} °C
                </span>
              </div>
            </div>

            <div className="mt-2.5 border-t border-[#261D17] pt-2 text-[11px] text-[#A69586]">
              {hoverLabel}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
