import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { TaraRound, safeTaraDrop, type TaraSnapshot, type TaraEvent } from "./taraRound";
import { TARA_ORIGIN, TARA_SAFE, type TaraKind } from "./taraCatalog";
import { createTaraArena } from "../three/taraArena";
import { createTaraSound } from "../three/taraSound";
import { boundedTaraAim } from "./taraAim";

const kinds: TaraKind[] = ["limpa", "arctic", "mahl", "vodka"];
type Aim = { angle: number; power: number };
function release(roots: THREE.Object3D[]) {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
    roots.forEach(root => root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => { materials.add(material); Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value); }); });
    }));
    geometries.forEach(value => value.dispose()); materials.forEach(value => value.dispose()); textures.forEach(value => value.dispose());
}

export async function createTaraScene(mount: HTMLElement, onChange: (state: TaraSnapshot) => void, onEvent: (event: TaraEvent) => void, onAim: (aim: Aim) => void, signal: AbortSignal) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const loaded = await Promise.allSettled(kinds.map(kind => loader.loadAsync(`/models/${kind === "vodka" ? "laua-viin" : `crowd-${kind}`}.glb`)));
    const models = loaded.flatMap(result => result.status === "fulfilled" ? [result.value.scene] : []);
    if (signal.aborted || loaded.some(result => result.status === "rejected")) { release(models); throw new Error(signal.aborted ? "Cancelled" : "Pudeleid ei saanud laadida."); }
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true }); }
    catch { release(models); throw new Error("3D-mängu ei saanud käivitada."); }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement; canvas.setAttribute("aria-hidden", "true"); mount.append(canvas);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf6f8f6);
    const camera = new THREE.OrthographicCamera(-8, 8, 5, -5, 0.1, 70);
    const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer), environment = pmrem.fromScene(room, 0.04);
    room.dispose(); pmrem.dispose(); scene.environment = environment.texture;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x839b8c, 1.2));
    const key = new THREE.DirectionalLight(0xfffaf6, 2.5); key.position.set(-4, 12, 5); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -9; key.shadow.camera.right = 9; key.shadow.camera.top = 10; key.shadow.camera.bottom = -10; key.shadow.normalBias = 0.025; scene.add(key);
    const fill = new THREE.DirectionalLight(0xe1f0f1, 0.9); fill.position.set(5, 5, -5); scene.add(fill);
    const arena = createTaraArena(scene), round = new TaraRound(), sound = createTaraSound(), reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const templates = new Map<TaraKind, THREE.Group>();
    let drinkRadius = 0;
    models.forEach((model, index) => {
        model.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model), center = bounds.getCenter(new THREE.Vector3());
        const normalized = new THREE.Group(), scale = (kinds[index] === "mahl" ? 0.69 : 0.82) / bounds.getSize(new THREE.Vector3()).y;
        drinkRadius = Math.max(drinkRadius, bounds.getSize(new THREE.Vector3()).length() * scale / 2);
        normalized.add(model); normalized.scale.setScalar(scale); normalized.position.copy(center.multiplyScalar(-scale));
        model.traverse(object => { if (object instanceof THREE.Mesh) { object.castShadow = true; object.receiveShadow = true; } });
        const template = new THREE.Group(); template.add(normalized); templates.set(kinds[index], template);
    });
    const bottle = new THREE.Group(); scene.add(bottle);
    let shownKind: TaraKind | undefined, savedCount = 0, previewCompleted = -1, previewLevel = 0, lastPreview = 0;
    const previewGeometry = new THREE.BufferGeometry(), previewMaterial = new THREE.LineDashedMaterial({ vertexColors: true, dashSize: 0.13, gapSize: 0.09, transparent: true, opacity: 0.85 });
    const trajectory = new THREE.Line(previewGeometry, previewMaterial); trajectory.frustumCulled = false; scene.add(trajectory);
    const bounceMarker = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: 0x287253 }));
    bounceMarker.visible = false; scene.add(bounceMarker);
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TARA_ORIGIN.y), projected = new THREE.Vector3();
    let aim: Aim = { angle: 0, power: 42 }, dirty = true, disposed = false, last = performance.now(), lastEmit = 0, lastKey = "", width = 0, height = 0, glow = 0;
    let drag: { id: number; start: THREE.Vector3; point: THREE.Vector3; offset: THREE.Vector3; at: number; lastAt: number; speed: number } | null = null;
    const placementFrom = new THREE.Vector3(TARA_ORIGIN.x, TARA_ORIGIN.y, TARA_ORIGIN.z);
    const preview = () => {
        const points = round.preview(aim.angle, aim.power / 100);
        previewGeometry.setFromPoints(points.map(point => new THREE.Vector3(point.x, point.y, point.z)));
        const colors = points.flatMap((point, index) => {
            const color = new THREE.Color(point.bounced ? 0x287253 : 0xd8282b);
            color.lerp(new THREE.Color(0xf6f8f6), Math.pow(index / Math.max(1, points.length - 1), 3) * 0.85);
            return [color.r, color.g, color.b];
        });
        previewGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        const bounce = points.find(point => point.bounced);
        bounceMarker.userData.predicted = Boolean(bounce);
        if (bounce) bounceMarker.position.set(bounce.x, bounce.y, bounce.z);
        trajectory.computeLineDistances(); dirty = true;
        lastPreview = performance.now();
    };
    const emit = (force = false) => {
        const state = round.snapshot, key = `${state.phase}:${state.mode}:${state.completed}:${state.score}:${state.banks}`, now = performance.now();
        mount.dataset.phase = state.phase; mount.dataset.mode = state.mode; mount.dataset.kind = state.current;
        mount.dataset.level = String(state.level); mount.dataset.binX = String(round.bin.position.x);
        if (force || key !== lastKey || now - lastEmit > 100) { lastKey = key; lastEmit = now; onChange(state); }
    };
    const setAim = (angle: number, power: number, notify = false) => {
        aim = boundedTaraAim(angle, power);
        if (notify) onAim(aim); preview();
    };
    const pointAt = (event: PointerEvent) => {
        const box = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((event.clientX - box.left) / box.width * 2 - 1, -(event.clientY - box.top) / box.height * 2 + 1), camera);
        return ray.ray.intersectPlane(plane, projected)?.clone() || null;
    };
    const cancelDrag = () => {
        const id = drag?.id; drag = null;
        if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
        dirty = true;
    };
    const flick = () => { cancelDrag(); if (round.flick(aim.angle, aim.power / 100)) { sound.arm(); dirty = true; emit(true); } };
    const place = () => { placementFrom.copy(bottle.position); cancelDrag(); sound.arm(); round.placeAside(); dirty = true; emit(true); };
    const down = (event: PointerEvent) => {
        const state = round.snapshot; if (event.button !== 0 || drag || state.phase !== "running" || state.mode !== "aim") return;
        const origin = new THREE.Vector3(TARA_ORIGIN.x, TARA_ORIGIN.y, TARA_ORIGIN.z).project(camera), box = canvas.getBoundingClientRect();
        if (Math.hypot(event.clientX - box.left - (origin.x + 1) * width / 2, event.clientY - box.top - (1 - origin.y) * height / 2) > Math.max(54, width * 0.035)) return;
        const point = pointAt(event); if (!point) return;
        event.preventDefault(); canvas.setPointerCapture(event.pointerId); sound.arm();
        const start = new THREE.Vector3(TARA_ORIGIN.x, TARA_ORIGIN.y, TARA_ORIGIN.z);
        drag = { id: event.pointerId, start, point: start.clone(), offset: start.clone().sub(point), at: performance.now(), lastAt: performance.now(), speed: 0 }; dirty = true;
    };
    const move = (event: PointerEvent) => {
        if (!drag || drag.id !== event.pointerId) return;
        const point = pointAt(event)?.add(drag.offset); if (!point) return;
        const now = performance.now(); drag.speed = point.distanceTo(drag.point) / Math.max(0.016, (now - drag.lastAt) / 1000); drag.lastAt = now; drag.point.copy(point);
        const delta = point.clone().sub(drag.start), distance = Math.hypot(delta.x, delta.z);
        if (delta.z < -0.15) {
            const power = (distance / 10 + distance / Math.max(0.12, (now - drag.at) / 1000) * 0.008) * 100;
            setAim(THREE.MathUtils.radToDeg(Math.atan2(delta.x, -delta.z)), power, true);
        }
        dirty = true;
    };
    const up = (event: PointerEvent) => {
        if (!drag || drag.id !== event.pointerId) return;
        const releasePoint = pointAt(event)?.add(drag.offset);
        if (releasePoint && releasePoint.distanceTo(drag.point) > 0.001) move(event);
        const point = pointAt(event)?.add(drag.offset) || drag.point, elapsed = performance.now() - drag.lastAt;
        const delta = point.clone().sub(drag.start), speed = elapsed > 120 ? 0 : drag.speed;
        if (Math.abs(point.x - TARA_SAFE.x) < 0.75 && Math.abs(point.z - TARA_SAFE.z) < 0.75) {
            if (safeTaraDrop(point.x, point.z, speed)) place(); else { cancelDrag(); onEvent({ id: performance.now(), type: "danger", points: -1, banks: 0, kind: round.snapshot.current }); }
        } else if (delta.z < -0.25 && delta.length() > 0.3) flick(); else cancelDrag();
    };
    const cancel = () => cancelDrag();
    canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", cancel); canvas.addEventListener("lostpointercapture", cancel);
    const resize = () => {
        const w = Math.max(1, mount.clientWidth), h = Math.max(1, mount.clientHeight), changed = width > 0 && (w !== width || h !== height);
        width = w; height = h; renderer.setSize(w, h); const aspect = w / h;
        camera.position.set(0, 12, 11); camera.lookAt(0, 0.8, -1.1); camera.updateMatrixWorld(true);
        const bounds = new THREE.Box3();
        for (const x of [-3.45, 3.45]) for (const z of [-7.7, 5.15]) for (const y of [0, 2.2]) bounds.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse));
        const extent = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
        const halfH = Math.max(extent.y / 2, extent.x / 2 / aspect) * 1.06;
        camera.left = center.x - halfH * aspect; camera.right = center.x + halfH * aspect; camera.top = center.y + halfH; camera.bottom = center.y - halfH; camera.updateProjectionMatrix();
        const origin = new THREE.Vector3(TARA_ORIGIN.x, TARA_ORIGIN.y, TARA_ORIGIN.z).project(camera), safe = new THREE.Vector3(TARA_SAFE.x, TARA_SAFE.y, TARA_SAFE.z).project(camera);
        mount.dataset.launchX = String((origin.x + 1) * width / 2); mount.dataset.launchY = String((1 - origin.y) * height / 2);
        // Reserve the projected bounds of every bottle at every aiming rotation.
        let drinkLeft = width;
        for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
            const point = new THREE.Vector3(TARA_ORIGIN.x + x * drinkRadius, TARA_ORIGIN.y + y * drinkRadius, TARA_ORIGIN.z + z * drinkRadius).project(camera);
            drinkLeft = Math.min(drinkLeft, (point.x + 1) * width / 2);
        }
        mount.dataset.drinkLeft = String(drinkLeft);
        mount.parentElement?.style.setProperty("--tara-drink-left", `${drinkLeft}px`);
        mount.parentElement?.style.setProperty("--tara-launch-y", `${(1 - origin.y) * height / 2}px`);
        mount.dataset.safeX = String((safe.x + 1) * width / 2); mount.dataset.safeY = String((1 - safe.y) * height / 2);
        if (changed) { cancelDrag(); round.pause(); emit(true); } dirty = true;
    };
    const observer = new ResizeObserver(resize); observer.observe(mount); resize(); preview();
    const pause = () => { cancelDrag(); round.pause(); dirty = true; emit(true); };
    const visibility = () => { if (document.hidden) pause(); last = performance.now(); };
    document.addEventListener("visibilitychange", visibility); window.addEventListener("blur", pause);
    renderer.setAnimationLoop(() => {
        if (disposed) return;
        const now = performance.now(), dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; if (document.hidden) return;
        if (round.snapshot.phase === "running") { round.update(dt); dirty = true; emit(); }
        if (!dirty) return; dirty = false;
        const state = round.snapshot;
        for (const event of round.drainEvents()) {
            onEvent(event);
            if (event.type === "bank") { glow = 0.45; sound.bank(); }
            else if (event.type === "score" || event.type === "level") { glow = 0.7; sound.score(); }
            else if (event.type === "saved") sound.saved(); else sound.miss();
        }
        glow = Math.max(0, glow - dt); arena.green.emissive.setHex(0x206944); arena.green.emissiveIntensity = reduced.matches ? 0 : glow * 0.6;
        const gentleDrop = drag && state.current === "vodka" && safeTaraDrop(drag.point.x, drag.point.z, now - drag.lastAt > 120 ? 0 : drag.speed);
        arena.safeOutline.color.setHex(gentleDrop || state.mode === "placing" ? 0x287253 : 0xd8282b);
        arena.safeOutline.emissive.setHex(gentleDrop || state.mode === "placing" ? 0x164d32 : 0x000000);
        const kindChanged = shownKind !== state.current;
        if (kindChanged) { bottle.clear(); bottle.add(templates.get(state.current)!.clone(true)); shownKind = state.current; }
        if (kindChanged || previewCompleted !== state.completed || previewLevel !== state.level || state.level >= 3 && state.mode === "aim" && now - lastPreview > 150) {
            previewCompleted = state.completed; previewLevel = state.level; preview();
        }
        while (savedCount < Math.min(3, state.saved)) {
            const saved = templates.get("vodka")!.clone(true); saved.position.set((savedCount - 1) * 0.34, TARA_SAFE.y, 0.16); saved.rotation.y = -0.1 + savedCount * 0.1; arena.safeBottles.add(saved); savedCount++;
        }
        arena.bin.position.copy(round.bin.position);
        arena.track.position.z = round.bin.position.z; arena.track.visible = state.level >= 3;
        if (round.body) { bottle.position.copy(round.body.position); bottle.quaternion.copy(round.body.quaternion); }
        else if (state.mode === "placing" || (state.mode === "result" && state.current === "vodka" && state.saved > 0)) {
            bottle.position.copy(placementFrom).lerp(new THREE.Vector3(TARA_SAFE.x, TARA_SAFE.y, TARA_SAFE.z), round.placingProgress); bottle.quaternion.identity();
        }
        else { bottle.position.set(TARA_ORIGIN.x, TARA_ORIGIN.y, TARA_ORIGIN.z); bottle.rotation.set(0, 0, -aim.angle * 0.002); }
        bottle.visible = !(state.mode === "result" && state.current === "vodka" && !round.body && state.saved > 0);
        trajectory.visible = state.phase === "running" && state.mode === "aim";
        bounceMarker.visible = trajectory.visible && Boolean(bounceMarker.userData.predicted);
        renderer.render(scene, camera);
    });
    emit(true);
    return {
        get durationMs() { return round.durationMs; },
        start() { cancelDrag(); round.start(); savedCount = 0; arena.safeBottles.clear(); sound.arm(); last = performance.now(); setAim(0, 42, true); dirty = true; emit(true); },
        flick, place, aim: (angle: number, power: number) => setAim(angle, power), pause,
        resume() { round.resume(); last = performance.now(); sound.arm(); dirty = true; emit(true); },
        mute(value: boolean) { sound.mute(value); },
        dispose() {
            disposed = true; renderer.setAnimationLoop(null); observer.disconnect(); cancelDrag(); document.removeEventListener("visibilitychange", visibility); window.removeEventListener("blur", pause);
            canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", up); canvas.removeEventListener("pointercancel", cancel); canvas.removeEventListener("lostpointercapture", cancel);
            round.dispose(); sound.dispose(); release([scene, ...models]); previewGeometry.dispose(); previewMaterial.dispose(); environment.dispose(); key.shadow.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
        },
    };
}
export type TaraScene = Awaited<ReturnType<typeof createTaraScene>>;
