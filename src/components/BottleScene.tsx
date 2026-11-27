import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { bottleScale, formatSize } from "../data/bottleModel";
import type { BottleAsset } from "../data/bottleModel";
import type { BottleSize, BottleCrowd } from "../types";
import { createBottleCrowd, crowdCameraLift } from "../three/bottleCrowd";
import { createCrowdBackdrop } from "../three/crowdBackdrop";
const bottlePhoto = "/images/lauaviin.jpeg";
import { createPourAnimation } from "../three/pourAnimation";
import { createGlassBreakSound } from "../three/glassBreakSound";
import { idleRotationSpeed } from "../three/idleRotation";
import { modeledChasers } from "../data/chasers";
import { createBottleVolumeLabel, type VolumeLabel } from "../three/bottleVolumeLabel";

export const normalizeBottle = (object: THREE.Object3D) => {
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    const extent = bounds.getSize(new THREE.Vector3());
    if (!Number.isFinite(extent.y) || extent.y <= 0) throw new Error("Model has no measurable geometry");
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = 6.2 / extent.y;
    const normalized = new THREE.Group();
    normalized.add(object);
    normalized.scale.setScalar(scale);
    normalized.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    return { normalized, width: Math.max(extent.x, extent.z) * scale };
};

const disposeModel = (object: THREE.Object3D) => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    object.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return;
        geometries.add(child.geometry);
        (Array.isArray(child.material) ? child.material : [child.material]).forEach(material => {
            materials.add(material);
            Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value); });
        });
    });
    textures.forEach(texture => texture.dispose());
    materials.forEach(material => material.dispose());
    geometries.forEach(geometry => geometry.dispose());
};

type Props = { size:BottleSize; asset:BottleAsset; crowd:BottleCrowd };

const BottleScene = ({ size, asset, crowd }: Props) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const sizeRef = useRef(size);
    const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
    sizeRef.current = size;
    const crowdRef = useRef(crowd);
    crowdRef.current = crowd;

    useEffect(() => {
        const mount = mountRef.current;
        if (!mount) return;
        setStatus("loading");
        let disposed = false;
        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        } catch {
            setStatus("error");
            return;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.95;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.domElement.setAttribute("aria-hidden", "true");
        mount.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0xffffff);
        const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 2000);
        const backgroundCrowd = createBottleCrowd(scene);
        const backdrop = createCrowdBackdrop(renderer, scene, camera);
        const cameraTarget = new THREE.Vector3(0, 0.25, 0);

        const room = new RoomEnvironment();
        const pmrem = new THREE.PMREMGenerator(renderer);
        const environment = pmrem.fromScene(room, 0.04);
        scene.environment = environment.texture;
        room.dispose();
        pmrem.dispose();
        scene.add(new THREE.HemisphereLight(0xffffff, 0xb0b0b0, 1));
        const key = new THREE.SpotLight(0xffffff, 80, 30, Math.PI / 5, 1, 2);
        key.position.set(-2, 7, 4);
        key.target.position.set(0, -3.1, 0);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.radius = 4;
        key.shadow.normalBias = 0.03;
        scene.add(key, key.target);
        const fill = new THREE.DirectionalLight(0xffffff, 1);
        fill.position.set(4, 3, -2);
        scene.add(fill);

        const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.12 }));
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -3.12;
        ground.receiveShadow = true;
        scene.add(ground);

        const shadowCanvas = document.createElement("canvas");
        shadowCanvas.width = shadowCanvas.height = 128;
        const context = shadowCanvas.getContext("2d")!;
        const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64);
        gradient.addColorStop(0, "rgba(0,0,0,0.18)");
        gradient.addColorStop(0.4, "rgba(0,0,0,0.08)");
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 128, 128);
        const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
        const contactShadow = new THREE.Mesh(
            new THREE.PlaneGeometry(3.3, 2.3),
            new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })
        );
        contactShadow.rotation.x = -Math.PI / 2;
        contactShadow.position.y = -3.115;
        scene.add(contactShadow);

        // The model is normalized once. Only this parent changes with the selected volume.
        const carrier = new THREE.Group();
        carrier.position.y = -3.1;
        carrier.scale.setScalar(bottleScale(sizeRef.current));
        scene.add(carrier);
        let modelWidth = 3;
        let model: THREE.Object3D | null = null;
        let volumeLabel: VolumeLabel = null;
        let pouring: ReturnType<typeof createPourAnimation> = null;
        let currentFraming = 0;
        let currentCrowdLift = 0;
        const sound = createGlassBreakSound();
        let manual = false;
        const stage = mount.parentElement!;
        let lastAvailability = "";

        const frameCamera = (framing = currentFraming) => {
            currentFraming = framing;
            const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
            const height = THREE.MathUtils.lerp(8.5, 9.6, framing);
            const width = THREE.MathUtils.lerp(modelWidth * bottleScale(1) * 1.6, 9.2, framing);
            const distance = Math.max(height / (2 * Math.tan(halfFov)), width / (2 * Math.tan(halfFov) * camera.aspect));
            const x = -1.1 * framing;
            // Reveal the crowd from above, without zooming the foreground action away.
            camera.position.set(x, 0.6 + currentCrowdLift * (1 - 0.78 * framing), distance * (1 + 0.025 * currentCrowdLift / 4.2));
            cameraTarget.x = x;
            cameraTarget.y = 0.25 + currentCrowdLift * 0.05 * (1 - framing);
            camera.lookAt(cameraTarget);
        };

        const resize = () => {
            const width = mount.clientWidth;
            const height = mount.clientHeight;
            if (!width || !height) return;
            camera.aspect = width / height;
            frameCamera();
            camera.updateProjectionMatrix();
            renderer.setSize(width, height);
            backdrop.render(backgroundCrowd.revision);
        };
        camera.position.set(0, 0.7, 17);
        const observer = new ResizeObserver(resize);
        observer.observe(mount);
        resize();

        const loaded = (object: THREE.Object3D) => {
            if (disposed) { disposeModel(object); return; }
            try {
                volumeLabel = createBottleVolumeLabel(object);
                volumeLabel?.update(sizeRef.current);
                const { normalized, width } = normalizeBottle(object);
                modelWidth = width;
                object.traverse(child => {
                    if (!(child instanceof THREE.Mesh)) return;
                    child.castShadow = true;
                    child.receiveShadow = true;
                });
                model = normalized;
                backgroundCrowd.setVolumeLabel(volumeLabel);
                backgroundCrowd.setVodka(normalized.clone(true));
                carrier.add(normalized);
                pouring = createPourAnimation(scene, carrier, normalized, () => { if (manual) sound.play(); }, camera,
                    () => stage.dispatchEvent(new Event("shot-taken")));
                resize();
                setStatus("ready");
            } catch {
                backgroundCrowd.setVolumeLabel(null);
                volumeLabel?.dispose(); volumeLabel = null;
                disposeModel(object);
                setStatus("error");
            }
        };
        const failed = () => { if (!disposed) setStatus("error"); };
        if (asset.format === "glb") new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(asset.url, gltf => loaded(gltf.scene), undefined, failed);
        else new FBXLoader().load(asset.url, loaded, undefined, failed);

        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const requestPour = () => {
            if (!reducedMotion.matches && pouring?.start()) { manual = true; sound.arm(); }
        };
        stage.addEventListener("pour-request", requestPour);
        const cancelPour = () => { pouring?.cancel(); manual = false; };
        stage.addEventListener("pour-cancel", cancelPour);
        let visible = true;
        let last = performance.now();
        const intersection = new IntersectionObserver(([entry]) => {
            if (!visible && entry.isIntersecting) last = performance.now();
            visible = entry.isIntersecting;
        });
        intersection.observe(mount);
        const visibilityChanged = () => { last = performance.now(); };
        document.addEventListener("visibilitychange", visibilityChanged);
        renderer.setAnimationLoop(now => {
            const elapsed = Math.max(0, (now - last) / 1000);
            const delta = Math.min(elapsed, 0.15);
            last = now;
            if (!visible || document.hidden) return;
            const targetScale = bottleScale(sizeRef.current);
            const nextScale = reducedMotion.matches ? targetScale : THREE.MathUtils.damp(carrier.scale.x, targetScale, 8, delta);
            carrier.scale.setScalar(nextScale);
            volumeLabel?.update(sizeRef.current);
            backgroundCrowd.update(crowdRef.current, sizeRef.current);
            const shownChasers = modeledChasers.includes(crowdRef.current.chaserId) ? crowdRef.current.chasers : 0;
            const desiredLift = crowdCameraLift(crowdRef.current.vodka + shownChasers);
            currentCrowdLift = reducedMotion.matches || Math.abs(currentCrowdLift - desiredLift) < 0.002 ? desiredLift : THREE.MathUtils.damp(currentCrowdLift, desiredLift, 6, delta);
            renderer.domElement.dataset.crowdVodka = String(crowdRef.current.vodka);
            renderer.domElement.dataset.crowdChasers = String(crowdRef.current.chasers);
            renderer.domElement.dataset.crowdChaserId = crowdRef.current.chaserId;
            renderer.domElement.dataset.crowdReady = String(backgroundCrowd.ready);
            renderer.domElement.dataset.crowdRenderedVodka = String(backgroundCrowd.counts.vodka);
            renderer.domElement.dataset.crowdRenderedChasers = String(backgroundCrowd.counts.chasers);
            renderer.domElement.dataset.crowdChaserModel = modeledChasers.includes(crowdRef.current.chaserId) ? crowdRef.current.chaserId : "none";
            renderer.domElement.dataset.volume = String(sizeRef.current);
            renderer.domElement.dataset.labelVolume = volumeLabel?.text ?? "unavailable";
            renderer.domElement.dataset.modelScale = String(nextScale);
            const pose = pouring?.update(elapsed, reducedMotion.matches);
            const busy = Boolean(pose && pose.phase !== "idle");
            if (!busy) manual = false;
            const available = Boolean(pouring && !reducedMotion.matches);
            const availability = `${available}:${busy}`;
            if (availability !== lastAvailability) {
                lastAvailability = availability;
                stage.dispatchEvent(new CustomEvent("pour-state", { detail:{ available, busy } }));
            }
            if (model && !pouring && !reducedMotion.matches) carrier.rotation.y += delta * idleRotationSpeed(carrier.rotation.y);
            frameCamera(pose?.framing);
            mount.dataset.pourActive = String(Boolean(pose && pose.phase !== "idle"));
            renderer.domElement.dataset.pourPhase = pose?.phase ?? "idle";
            renderer.domElement.dataset.glassAsset = pouring?.glassAsset ?? "none";
            renderer.domElement.dataset.glassFill = String(pose?.fill ?? 0);
            renderer.domElement.dataset.capLift = String(pose?.capLift ?? 0);
            renderer.domElement.dataset.rotation = String(carrier.rotation.y);
            renderer.domElement.dataset.cameraLift = String(currentCrowdLift);
            renderer.domElement.dataset.cameraY = String(camera.position.y);
            renderer.domElement.dataset.cameraZ = String(camera.position.z);
            backdrop.render(backgroundCrowd.revision);
        });

        return () => {
            disposed = true;
            renderer.setAnimationLoop(null);
            observer.disconnect();
            intersection.disconnect();
            document.removeEventListener("visibilitychange", visibilityChanged);
            pouring?.dispose();
            volumeLabel?.dispose();
            backgroundCrowd.dispose();
            backdrop.dispose();
            stage.removeEventListener("pour-request", requestPour);
            stage.removeEventListener("pour-cancel", cancelPour);
            sound.dispose();
            if (model) disposeModel(model);
            ground.geometry.dispose();
            ground.material.dispose();
            contactShadow.geometry.dispose();
            contactShadow.material.dispose();
            shadowTexture.dispose();
            environment.dispose();
            key.shadow.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
            renderer.domElement.remove();
        };
    }, [asset.url, asset.format]);

    return (
        <div className={`bottle-canvas is-${status}`} ref={mountRef} role="img" aria-label={`Pudelimudel, ${formatSize(size)}`} aria-busy={status === "loading"}>
            {status === "loading" && <span className="model-status"><span className="loader" /></span>}
            {status === "error" && <div className="model-fallback"><img src={bottlePhoto} alt="Laua Viina pudel" /></div>}
        </div>
    );
};
export default BottleScene;
