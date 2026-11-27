import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { SneakyRound, type SneakySnapshot } from "./sneakyRound";
import { createSneakyRoom, poseSneakyCharacter } from "../three/sneakyRoom";
import { createSneakySound } from "../three/sneakySound";
import { SNEAKY_LEVELS } from "./sneakyLevels";
import { createSneakySettings } from "../three/sneakySettings";
import { placeSneakyCharacter, frameSneakyCamera } from "../three/sneakyPlacement";
import { createSneakyCaughtAnimation } from "../three/sneakyCaught";
import { sneakySway } from "./sneakySway";
import { createSneakyTV } from "../three/sneakyTV";
import { frameSneakyTV, sneakyTurnProgress, SNEAKY_TURN_SECONDS } from "../three/sneakyIntro";

export type SneakyViewState = SneakySnapshot & { reactionPlaying: boolean; entering: boolean };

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

export async function createSneakyScene(mount: HTMLElement, onChange: (state: SneakyViewState) => void, signal: AbortSignal) {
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
    const caughtAnimation = createSneakyCaughtAnimation(actors);
    const settings = createSneakySettings(scene);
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
    let headYaw = -1.1, settingLevel = -1, terminalSeen = false, lastReacting = false, lastShotAt = -Infinity;
    let entering = false, entryElapsed = 0, lastEntering = false;
    const entryRotation = new THREE.Quaternion(), gameRotation = new THREE.Quaternion();
    const television = createSneakyTV(actors.tvScreen, () => { dirty = true; });
    television.sync(!document.hidden);
    const retryTelevision = () => television.retry();
    window.addEventListener("pointerdown", retryTelevision); window.addEventListener("keydown", retryTelevision);
    const emit = (force = false) => {
        const state = round.snapshot, now = performance.now();
        mount.dataset.phase = state.phase; mount.dataset.gaze = state.gaze; mount.dataset.score = String(state.score);
        mount.dataset.reacting = String(caughtAnimation.active); mount.dataset.hits = String(caughtAnimation.hits);
        mount.dataset.entering = String(entering);
        if (force || state.phase !== lastPhase || state.gaze !== lastGaze || lastReacting !== caughtAnimation.active || lastEntering !== entering || now - lastEmit >= 80) {
            lastPhase = state.phase; lastGaze = state.gaze; lastReacting = caughtAnimation.active; lastEntering = entering; lastEmit = now; onChange({ ...state, reactionPlaying: caughtAnimation.active, entering });
        }
    };
    const resize = () => {
        const nextWidth = Math.max(1, mount.clientWidth), nextHeight = Math.max(1, mount.clientHeight);
        const changed = width > 0 && (nextWidth !== width || nextHeight !== heightPx);
        width = nextWidth; heightPx = nextHeight;
        renderer.setSize(width, heightPx); camera.aspect = width / heightPx;
        const portrait = camera.aspect < 0.85;
        actors.tv.position.set(portrait ? -0.45 : -3.2, portrait ? 3.05 : 1.55, portrait ? -3.35 : -2.8);
        actors.tv.rotation.y = portrait ? 0 : 0.2; actors.wallArt.visible = !portrait;
        cameraDistance = heightPx < 300 ? 4.8 : camera.aspect < 0.8 ? 7.2 : 6.4;
        camera.fov = heightPx < 300 ? 46 : 41; camera.updateProjectionMatrix();
        if (changed) { round.pause(); emit(true); }
        dirty = true;
    };
    const observer = new ResizeObserver(resize); observer.observe(mount); resize();
    const visibility = () => { if (document.hidden) { television.sync(false); round.pause(); emit(true); } dirty = true; last = performance.now(); };
    document.addEventListener("visibilitychange", visibility);
    renderer.setAnimationLoop(() => {
        if (disposed) return;
        const now = performance.now(), dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
        if (document.hidden) return;
        if (round.snapshot.phase === "running") {
            if (entering) {
                entryElapsed = Math.min(SNEAKY_TURN_SECONDS, entryElapsed + dt);
                if (entryElapsed >= SNEAKY_TURN_SECONDS || reduced.matches) { entering = false; round.hold(false); }
            } else round.update(dt);
            dirty = true;
        }
        const state = round.snapshot;
        const tvVisible = SNEAKY_LEVELS[state.level].id === "living";
        television.sync(tvVisible && state.phase !== "paused");
        if (tvVisible && television.playing) dirty = true;
        const losing = state.phase === "caught" || state.phase === "over" && state.completed < SNEAKY_LEVELS.length;
        if (losing && !terminalSeen) {
            terminalSeen = true; sound.caught(); dirty = true;
            if (!reduced.matches) caughtAnimation.start(SNEAKY_LEVELS[state.level].id, camera);
        } else if (caughtAnimation.active) {
            caughtAnimation.advance(dt).forEach(index => sound.impact(index)); dirty = true;
        }
        if (reduced.matches && caughtAnimation.active) { caughtAnimation.reset(); dirty = true; }
        if (dirty || state.phase === "running") emit();
        if (!dirty && state.phase !== "running") return;
        dirty = false;
        const level = SNEAKY_LEVELS[state.level], car = level.id === "car";
        const gameFov = car ? 56 : heightPx < 300 ? 46 : 41;
        const fov = state.phase === "ready" ? 33 : entering ? THREE.MathUtils.lerp(33, gameFov, sneakyTurnProgress(entryElapsed)) : gameFov;
        if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
        if (settingLevel !== state.level) {
            settingLevel = state.level; settings.set(level.id);
            actors.interior.visible = level.id === "living";
            scene.background = new THREE.Color(level.color); (scene.fog as THREE.Fog).color.set(level.color);
            headYaw = car ? 0 : -1.1;
        }
        mount.dataset.level = String(state.level + 1);
        if (state.gaze === "warning" && lastSoundGaze !== "warning") sound.cue(state.cue);
        lastSoundGaze = state.gaze;
        if (state.score > lastScore) { sound.sip(); lastShotAt = round.elapsed; } lastScore = state.score;
        const caught = state.phase === "caught", narrow = camera.aspect < 0.85;
        frameSneakyCamera(camera, level.id, cameraDistance, heightPx < 300);
        if (state.phase === "ready") frameSneakyTV(camera, actors.tv.position);
        else if (entering) {
            gameRotation.copy(camera.quaternion);
            camera.quaternion.copy(entryRotation).slerp(gameRotation, sneakyTurnProgress(entryElapsed));
        }
        const progress = state.gaze === "warning" ? state.tension * 0.65 : state.gaze === "watching" ? 1 : 0;
        const targetYaw = THREE.MathUtils.lerp(car ? 0 : -1.1, car ? -1.9 : 0.25, progress);
        headYaw = state.phase === "running" && !reduced.matches ? THREE.MathUtils.damp(headYaw, targetYaw, caught ? 30 : 11, dt) : targetYaw;
        poseSneakyCharacter(actors, state, headYaw, round.elapsed, !reduced.matches);
        const working = state.phase === "running" && state.gaze === "away";
        const taskTime = reduced.matches ? 0 : round.elapsed + (car ? caughtAnimation.elapsed : 0);
        settings.animate(taskTime, working);
        placeSneakyCharacter(actors, level.id, progress, taskTime, working);
        const raise = state.tilt;
        bottle.position.set((narrow ? 0.28 : 0.82) - raise * 0.1, (car ? -0.75 : -1.02) + raise * 0.49, (car ? -1.45 : -2.35) + raise * (car ? 0.2 : 0.38));
        bottle.rotation.set(-raise * 0.27, -0.1 + raise * 0.12, raise * 1.12 - 0.12);
        bottle.scale.setScalar(car ? narrow ? 0.58 : 0.65 : narrow ? 0.78 : 1);
        if (!reduced.matches && state.holding && raise > 0.8 && !caught) { bottle.rotation.z += Math.sin(round.elapsed * 19) * 0.012; bottle.position.y += Math.sin(round.elapsed * 13) * 0.006; }
        if (losing && !reduced.matches) caughtAnimation.pose(camera);
        if (!losing) {
            const sway = sneakySway(state.score, round.elapsed, lastShotAt, reduced.matches);
            camera.position.add(new THREE.Vector3(sway.x, sway.y, 0).applyQuaternion(camera.quaternion));
            camera.rotateY(sway.yaw); camera.rotateZ(sway.roll);
        }
        bottle.visible = state.phase !== "ready" && !entering && (!losing || reduced.matches);
        renderer.render(scene, camera);
    });
    emit(true);
    return {
        get durationMs() { return Math.round(round.elapsed * 1000); },
        start() {
            entering = round.snapshot.phase === "ready" && !reduced.matches; entryElapsed = 0; entryRotation.copy(camera.quaternion);
            caughtAnimation.reset(); terminalSeen = false; lastShotAt = -Infinity; round.start(); television.sync(true); television.retry(); headYaw = -1.1; lastSoundGaze = "away"; lastScore = 0; last = performance.now(); sound.arm(); dirty = true; emit(true);
        },
        nextLevel() { round.nextLevel(); lastSoundGaze = "away"; last = performance.now(); sound.arm(); dirty = true; emit(true); },
        hold(value: boolean) { round.hold(value && !entering); dirty = true; emit(true); },
        pause() { round.pause(); television.sync(false); dirty = true; emit(true); },
        resume() { round.resume(); television.sync(SNEAKY_LEVELS[round.snapshot.level].id === "living"); television.retry(); last = performance.now(); sound.arm(); dirty = true; emit(true); },
        mute(value: boolean) { sound.mute(value); },
        dispose() {
            disposed = true; renderer.setAnimationLoop(null); observer.disconnect(); document.removeEventListener("visibilitychange", visibility);
            window.removeEventListener("pointerdown", retryTelevision); window.removeEventListener("keydown", retryTelevision);
            television.dispose(); sound.dispose(); release(scene); environment.dispose(); key.shadow.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
        },
    };
}
export type SneakyScene = Awaited<ReturnType<typeof createSneakyScene>>;
