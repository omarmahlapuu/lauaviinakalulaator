import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { SneakyRound, type SneakySnapshot } from "./sneakyRound";
import { createSneakyRoom, poseSneakyCharacter } from "../three/sneakyRoom";
import { createSneakySound } from "../three/sneakySound";

function release(root: THREE.Object3D) {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
    root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => {
            materials.add(material);
            Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value); });
        });
    });
    geometries.forEach(value => value.dispose()); materials.forEach(value => value.dispose()); textures.forEach(value => value.dispose());
}

export async function createSneakyScene(mount: HTMLElement, onChange: (state: SneakySnapshot) => void, signal: AbortSignal) {
    const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/models/laua-viin.glb");
    if (signal.aborted) { release(asset.scene); throw new Error("Cancelled"); }
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true }); }
    catch { release(asset.scene); throw new Error("3D-mängu ei saanud käivitada."); }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute("aria-hidden", "true"); mount.append(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf1f4f2); scene.fog = new THREE.Fog(0xf1f4f2, 17, 32);
    const camera = new THREE.PerspectiveCamera(41, 1, 0.05, 60); scene.add(camera);
    const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(room, 0.04); room.dispose(); pmrem.dispose(); scene.environment = environment.texture;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x81998d, 1.1));
    const key = new THREE.DirectionalLight(0xfff9f4, 2); key.position.set(-3, 7, 5); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
    key.shadow.normalBias = 0.025; key.shadow.bias = -0.0001; scene.add(key);
    const fill = new THREE.DirectionalLight(0xd6eef0, 0.7); fill.position.set(4, 3, 0); scene.add(fill);
    const actors = createSneakyRoom(scene);
    const bottle = new THREE.Group(), normalized = new THREE.Group();
    asset.scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(asset.scene), center = bounds.getCenter(new THREE.Vector3()), height = bounds.getSize(new THREE.Vector3()).y;
    if (!Number.isFinite(height) || height <= 0) { release(scene); release(asset.scene); environment.dispose(); key.shadow.dispose(); renderer.dispose(); renderer.domElement.remove(); throw new Error("Pudelit ei saanud laadida."); }
    const scale = 1.42 / height;
    normalized.add(asset.scene); normalized.scale.setScalar(scale); normalized.position.copy(center.multiplyScalar(-scale));
    bottle.add(normalized, actors.hand); camera.add(bottle);
    const cap = asset.scene.getObjectByName("LauaViinCap"); if (cap) cap.visible = false;
    // This scan has no neck under its separate cap, so the game adds a small open glass mouth.
    const neckMaterial = new THREE.MeshPhysicalMaterial({ color: 0xf3faf7, transmission: 0.75, roughness: 0.08, thickness: 0.03, ior: 1.5, side: THREE.DoubleSide });
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.12, 24, 1, true), neckMaterial); neck.position.y = 0.61; bottle.add(neck);
    const round = new SneakyRound(), sound = createSneakySound(), reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let last = performance.now(), disposed = false, dirty = true, lastEmit = 0, lastPhase = "", lastGaze = "", lastScore = 0, lastSoundGaze = "away";
    let width = 0, heightPx = 0, cameraDistance = 7.6;
    let headYaw = -1.1;
    const emit = (force = false) => {
        const state = round.snapshot, now = performance.now();
        mount.dataset.phase = state.phase; mount.dataset.gaze = state.gaze; mount.dataset.score = String(state.score);
        if (force || state.phase !== lastPhase || state.gaze !== lastGaze || now - lastEmit >= 80) {
            lastPhase = state.phase; lastGaze = state.gaze; lastEmit = now; onChange(state);
        }
    };
    const resize = () => {
        const nextWidth = Math.max(1, mount.clientWidth), nextHeight = Math.max(1, mount.clientHeight);
        const changed = width > 0 && (nextWidth !== width || nextHeight !== heightPx);
        width = nextWidth; heightPx = nextHeight;
        renderer.setSize(width, heightPx); camera.aspect = width / heightPx;
        cameraDistance = heightPx < 300 ? 4.8 : camera.aspect < 0.8 ? 7.2 : 6.4;
        camera.fov = heightPx < 300 ? 46 : 41; camera.updateProjectionMatrix();
        if (changed) { round.pause(); emit(true); }
        dirty = true;
    };
    const observer = new ResizeObserver(resize); observer.observe(mount); resize();
    const visibility = () => { if (document.hidden) { round.pause(); emit(true); dirty = true; } last = performance.now(); };
    document.addEventListener("visibilitychange", visibility);
    renderer.setAnimationLoop(() => {
        if (disposed) return;
        const now = performance.now(), dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
        if (document.hidden) return;
        if (round.snapshot.phase === "running") { round.update(dt); dirty = true; emit(); }
        const state = round.snapshot;
        if (!dirty && state.phase !== "running") return;
        dirty = false;
        if (state.gaze === "warning" && lastSoundGaze !== "warning") sound.cue(state.cue);
        lastSoundGaze = state.gaze;
        if (state.score > lastScore) sound.sip(); lastScore = state.score;
        if (state.phase === "caught" && mount.dataset.caught !== "true") { mount.dataset.caught = "true"; sound.caught(); }
        const caught = state.phase === "caught", narrow = camera.aspect < 0.85;
        camera.position.set(narrow ? 0.65 : -0.1, 2.6, cameraDistance - (caught && !reduced.matches ? 0.45 : 0));
        camera.lookAt(narrow ? 0.65 : -1.4, heightPx < 300 ? 1.55 : 1.3, -1.7);
        const progress = state.gaze === "warning" ? state.tension * 0.65 : state.gaze === "watching" ? 1 : 0;
        const targetYaw = THREE.MathUtils.lerp(-1.1, 0.25, progress);
        headYaw = state.phase === "running" && !reduced.matches ? THREE.MathUtils.damp(headYaw, targetYaw, caught ? 30 : 11, dt) : targetYaw;
        poseSneakyCharacter(actors, state, headYaw, round.elapsed, !reduced.matches);
        const raise = state.tilt;
        bottle.position.set((narrow ? 0.28 : 0.82) - raise * 0.1, -1.02 + raise * 0.49, -2.35 + raise * 0.38);
        bottle.rotation.set(-raise * 0.27, -0.1 + raise * 0.12, raise * 1.12 - 0.12);
        bottle.scale.setScalar(narrow ? 0.78 : 1);
        if (!reduced.matches && state.holding && raise > 0.8 && !caught) { bottle.rotation.z += Math.sin(round.elapsed * 19) * 0.012; bottle.position.y += Math.sin(round.elapsed * 13) * 0.006; }
        renderer.render(scene, camera);
    });
    emit(true);
    return {
        get durationMs() { return Math.round(round.elapsed * 1000); },
        start() { round.start(); headYaw = -1.1; lastSoundGaze = "away"; lastScore = 0; delete mount.dataset.caught; last = performance.now(); sound.arm(); dirty = true; emit(true); },
        hold(value: boolean) { round.hold(value); dirty = true; emit(true); },
        pause() { round.pause(); dirty = true; emit(true); },
        resume() { round.resume(); last = performance.now(); sound.arm(); dirty = true; emit(true); },
        mute(value: boolean) { sound.mute(value); },
        dispose() {
            disposed = true; renderer.setAnimationLoop(null); observer.disconnect(); document.removeEventListener("visibilitychange", visibility);
            sound.dispose(); release(scene); environment.dispose(); key.shadow.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
        },
    };
}
export type SneakyScene = Awaited<ReturnType<typeof createSneakyScene>>;
