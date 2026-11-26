import * as THREE from "three";
import { POUR_DURATION, SHOT_THROW_START, pourPose, smooth } from "./pourTimeline";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { createShotGlassMaterial, prepareShotGlass } from "./shotGlass";
import { idleRotationSpeed } from "./idleRotation";

const FLOOR = -3.1;
const GLASS_X = 1.65;
const TILT = -1.94;
const LANDING = { x:3.4, z:-4.8 };

export const createPourAnimation = (scene: THREE.Scene, carrier: THREE.Group, model: THREE.Object3D, onBreak = () => {}, camera?: THREE.PerspectiveCamera, onShotTaken = () => {}) => {
    const cap = model.getObjectByName("LauaViinCap");
    if (!cap) return null;
    scene.updateMatrixWorld(true);
    const capBounds = new THREE.Box3().setFromObject(cap);
    const seam = carrier.worldToLocal(new THREE.Vector3(0, capBounds.min.y, 0)).y;
    const capSize = capBounds.getSize(new THREE.Vector3()).divide(carrier.getWorldScale(new THREE.Vector3()));
    const capRadius = Math.max(capSize.x, capSize.z) * 0.45;
    const neckRadius = capRadius * 0.9;
    const neckHeight = capSize.y * 0.7;
    const originalParent = cap.parent!;
    const originalTransform = { position: cap.position.clone(), rotation: cap.quaternion.clone(), scale: cap.scale.clone() };
    const pivot = new THREE.Group();
    pivot.position.y = 3.1;
    carrier.add(pivot);
    pivot.attach(model);
    const capMotion = new THREE.Group();
    capMotion.position.y = seam;
    carrier.add(capMotion);
    capMotion.attach(cap);

    const generated: THREE.Object3D[] = [];
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const mesh = <G extends THREE.BufferGeometry, M extends THREE.Material>(geometry: G, material: M, parent: THREE.Object3D) => {
        geometries.add(geometry);
        materials.add(material);
        const object = new THREE.Mesh(geometry, material);
        parent.add(object);
        generated.push(object);
        return object;
    };
    const glassMaterial = createShotGlassMaterial();
    const neckMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xbfcfd0, roughness: 0.065, metalness: 0, transmission: 0.9,
        thickness: 0.06, ior: 1.52, envMapIntensity: 1.4, clearcoat: 1,
        side: THREE.DoubleSide, depthWrite: false,
    });
    const edgeMaterial = new THREE.MeshStandardMaterial({ color: 0x6f8186, roughness: 0.2, metalness: 0.65, transparent: true, opacity: 0.45, depthWrite: false });
    const waterMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xc5e0e6, roughness: 0.07, metalness: 0, transmission: 0.88,
        thickness: 0.3, ior: 1.333, envMapIntensity: 1.5, clearcoat: 1,
        transparent: true, opacity: 0.9, depthWrite: false,
    });
    // The scanned exterior has no glass beneath the cap. Rebuild it inside the
    // closed cap, attached to the bottle pivot rather than the removable lid.
    const neck = new THREE.Group();
    neck.name = "BottleNeck";
    neck.position.set(0, seam - 3.1, 0);
    pivot.add(neck);
    const neckProfile = [
        [neckRadius * 1.06, -0.12], [neckRadius * 1.06, -0.02],
        [neckRadius, 0.015], [neckRadius, neckHeight - 0.025],
        [neckRadius - 0.006, neckHeight - 0.008], [neckRadius - 0.018, neckHeight],
        [neckRadius - 0.032, neckHeight - 0.008], [neckRadius - 0.038, neckHeight - 0.025],
        [neckRadius - 0.038, -0.12], [neckRadius * 1.06, -0.12],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    mesh(new THREE.LatheGeometry(neckProfile, 64), neckMaterial, neck).name = "BottleNeckGlass";
    const mouth = new THREE.Group();
    mouth.name = "BottleMouth";
    mouth.position.y = neckHeight;
    neck.add(mouth);
    const opening = mesh(new THREE.CircleGeometry(neckRadius - 0.038, 48), new THREE.MeshStandardMaterial({ color: 0x455451, roughness: 0.27 }), mouth);
    opening.rotation.x = -Math.PI / 2;
    opening.position.y = -neckHeight - 0.08;
    const lip = mesh(new THREE.TorusGeometry(neckRadius - 0.018, 0.012, 10, 64), neckMaterial, mouth);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = -0.012;
    const threadPoints = Array.from({ length:145 }, (_, i) => {
        const t = i / 144, angle = t * Math.PI * 4.4;
        return new THREE.Vector3(Math.cos(angle) * (neckRadius + 0.007), neckHeight * (0.15 + t * 0.64), Math.sin(angle) * (neckRadius + 0.007));
    });
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(threadPoints), 144, 0.01, 8, false), neckMaterial, neck).name = "BottleNeckThread";
    const capLining = new THREE.MeshStandardMaterial({ color: 0x821319, roughness: 0.6, side: THREE.BackSide });
    const lining = mesh(new THREE.CylinderGeometry(capRadius, capRadius, capSize.y - 0.035, 48, 1, true), capLining, capMotion);
    lining.position.y = capSize.y / 2;
    const underside = mesh(new THREE.CircleGeometry(capRadius, 48), new THREE.MeshStandardMaterial({ color: 0x821319, roughness: 0.6, side: THREE.DoubleSide }), capMotion);
    underside.name = "CapInnerRoof";
    underside.rotation.x = Math.PI / 2;
    underside.position.y = capSize.y - 0.025;

    const glass = new THREE.Group();
    glass.name = "ShotGlassRig";
    scene.add(glass);
    const profile = [
        [0, 0.015], [0.3, 0.015], [0.34, 0.035], [0.365, 0.09],
        [0.445, 1.02], [0.445, 1.065], [0.431, 1.08], [0.416, 1.06],
        [0.325, 0.21], [0.29, 0.175], [0, 0.175],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const vessel = mesh(new THREE.LatheGeometry(profile, 80), glassMaterial, glass);
    vessel.castShadow = true;
    const rim = mesh(new THREE.TorusGeometry(0.429, 0.012, 10, 80), edgeMaterial, glass);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.068;
    const base = mesh(new THREE.TorusGeometry(0.327, 0.02, 10, 64), edgeMaterial, glass);
    base.rotation.x = Math.PI / 2;
    base.position.y = 0.06;
    let disposed = false;
    let customGlass = false;
    const releaseGlass = (object: THREE.Object3D) => object.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return;
        child.geometry.dispose();
        (Array.isArray(child.material) ? child.material : [child.material]).forEach(value => value.dispose());
    });
    if (typeof window !== "undefined") new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(`${import.meta.env.BASE_URL}models/shot-glass.glb`, gltf => {
        if (disposed) { releaseGlass(gltf.scene); return; }
        try {
            const prepared = prepareShotGlass(gltf.scene);
            glass.add(prepared.group);
            prepared.group.traverse(child => { if (child instanceof THREE.Mesh) geometries.add(child.geometry); });
            materials.add(prepared.material);
            generated.push(prepared.group);
            vessel.visible = rim.visible = base.visible = false;
            customGlass = true;
        } catch { releaseGlass(gltf.scene); }
    }, undefined, () => { /* Keep the procedural glass if the optional asset cannot load. */ });
    const liquid = mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true), waterMaterial, glass);
    const liquidVertices = liquid.geometry.getAttribute("position");
    const liquidTemplate = Float32Array.from(liquidVertices.array);
    const surface = mesh(new THREE.CircleGeometry(1, 64), waterMaterial, glass);
    surface.rotation.x = -Math.PI / 2;
    const meniscus = mesh(new THREE.TorusGeometry(1, 0.013, 8, 64), edgeMaterial, glass);
    meniscus.rotation.x = Math.PI / 2;
    const ripple = mesh(new THREE.TorusGeometry(1, 0.008, 8, 48), waterMaterial, glass);
    ripple.rotation.x = Math.PI / 2;
    const glassShadow = mesh(new THREE.CircleGeometry(0.54, 48), new THREE.MeshBasicMaterial({ color: 0x899294, transparent: true, opacity: 0.08, depthWrite: false }), scene);
    glassShadow.name = "ShotGlassShadow";
    glassShadow.rotation.x = -Math.PI / 2;
    glassShadow.position.set(GLASS_X, FLOOR + 0.01, 0);
    const debris = new THREE.Group();
    debris.name = "ShotGlassDebris";
    scene.add(debris);
    const shardMaterial = new THREE.MeshStandardMaterial({ color:0xa9c5ce, metalness:0.45, roughness:0.12, transparent:true, opacity:0.7, side:THREE.DoubleSide });
    const shards = Array.from({ length:32 }, (_, i) => {
        const geometry = new THREE.BufferGeometry();
        const width = 0.08 + (i % 5) * 0.035;
        geometry.setAttribute("position", new THREE.Float32BufferAttribute([-width,0,0, width,0,0.015, 0,0.12 + (i % 4) * 0.06,0],3));
        geometry.computeVertexNormals();
        return mesh(geometry, shardMaterial, debris);
    });

    const stream = new THREE.Mesh(new THREE.BufferGeometry(), waterMaterial);
    scene.add(stream);
    const spray = new THREE.Group();
    scene.add(spray);
    const dropGeometry = new THREE.SphereGeometry(0.024, 6, 4);
    const drops = Array.from({ length:24 }, () => mesh(dropGeometry, waterMaterial, spray));
    const start = new THREE.Vector3(), end = new THREE.Vector3(), control = new THREE.Vector3();
    const throwPath = new THREE.QuadraticBezierCurve3();
    const throwCenter = new THREE.Vector3(), throwOffset = new THREE.Vector3();
    const releaseRotation = new THREE.Euler(-1.5, 0, 0);
    let elapsed = 0;
    let requested = false;
    let playing = false;
    let initialYaw = 0;
    let broken = false;
    let shotTaken = false;
    const idle = () => {
        pivot.position.set(0, 3.1, 0);
        pivot.rotation.z = 0;
        pivot.rotation.x = 0;
        capMotion.position.set(0, seam, 0);
        capMotion.rotation.set(0, 0, 0);
        glass.visible = stream.visible = false;
        glassShadow.visible = false;
        debris.visible = false;
        spray.visible = false;
    };
    idle();

    return {
        get glassAsset() { return customGlass ? "meshy" : "procedural"; },
        cancel() { playing = false; requested = false; elapsed = 0; idle(); carrier.rotation.y = 0; },
        start() {
            if (playing || requested) return false;
            requested = true;
            return true;
        },
        update(delta: number, reducedMotion: boolean) {
            if (reducedMotion) {
                idle();
                elapsed = 0;
                broken = false;
                requested = false;
                playing = false;
                carrier.rotation.y = 0;
                return { framing: 0, phase: "idle", fill: 0, capLift: 0 };
            }
            if (!playing) {
                carrier.rotation.y += Math.min(delta, 0.15) * idleRotationSpeed(carrier.rotation.y);
                if (!requested) return { framing: 0, phase: "idle", fill: 0, capLift: 0 };
                requested = false;
                playing = true;
                elapsed = 0;
                broken = false;
                initialYaw = THREE.MathUtils.euclideanModulo(carrier.rotation.y + Math.PI, 2 * Math.PI) - Math.PI;
                shotTaken = false;
            } else elapsed += delta;
            if (!shotTaken && elapsed >= 8.9) {
                shotTaken = true;
                onShotTaken();
            }
            if (elapsed >= POUR_DURATION) {
                idle();
                carrier.rotation.y = 0;
                playing = false;
                return { framing: 0, phase: "idle", fill: 0, capLift: 0 };
            }
            const pose = pourPose(elapsed);
            carrier.rotation.y = initialYaw * (1 - smooth(elapsed, 0, 1.1));
            const setDown = pose.capPark;
            capMotion.position.set(-1.55 * setDown, (seam + pose.capLift) * (1 - setDown) + 0.025 * setDown + Math.sin(setDown * Math.PI) * 0.55, 0.5 * setDown);
            capMotion.rotation.y = pose.capTurn + Math.sin(elapsed * 28) * 0.06 * (1 - setDown) * pose.capLift;
            capMotion.rotation.z = Math.sin(setDown * Math.PI) * 0.18;
            const wrist = pose.flow * (0.025 * Math.sin(elapsed * 17) + 0.012 * Math.sin(elapsed * 31));
            pivot.rotation.z = TILT * pose.tilt + wrist;
            if (elapsed > 2.4 && elapsed < 3.3) pivot.rotation.z += Math.sin((elapsed - 2.4) * 22) * 0.09 * Math.exp(-(elapsed - 2.4) * 5);
            pivot.rotation.x = pose.flow * Math.sin(elapsed * 13) * 0.012;
            // Align the tilted mouth with the glass independently of the chosen bottle scale.
            const reach = seam - 3.1 + neckHeight;
            pivot.position.set((1.4 / carrier.scale.x + Math.sin(TILT) * reach) * pose.tilt, 3.1 + 0.7 * pose.tilt, 0);
            glass.visible = !pose.impact;
            const arrival = smooth(elapsed, 0, 0.5);
            const approach = pose.drink;
            const cameraZ = camera?.position.z ?? 25;
            const targetX = (camera?.position.x ?? -1.1) + 0.12;
            const targetY = (camera?.position.y ?? 0.6) - 0.65;
            glass.position.set(THREE.MathUtils.lerp(GLASS_X, targetX, approach) + (1 - arrival) * 2.4 + Math.sin(pose.drink * Math.PI) * 0.75,
                THREE.MathUtils.lerp(FLOOR, targetY, approach),
                approach * (cameraZ - 3.5));
            glass.scale.setScalar(1 + approach * 0.12);
            const sip = smooth(elapsed, 8, 8.8);
            glass.rotation.set(-sip * 1.5, Math.sin(pose.drink * Math.PI) * 0.12, Math.sin(pose.drink * Math.PI) * -0.13);
            if (elapsed >= SHOT_THROW_START) {
                // Launch the centre of the glass from the sip pose, not its base.
                // Linear release timing avoids a hesitant, eased-out start.
                throwOffset.set(0, 0.54 * 1.12, 0).applyEuler(releaseRotation);
                throwPath.v0.set(targetX, targetY, cameraZ - 3.5).add(throwOffset);
                throwPath.v2.set(LANDING.x, FLOOR + 0.53, LANDING.z);
                throwPath.v1.lerpVectors(throwPath.v0, throwPath.v2, 0.5);
                throwPath.v1.y = Math.max(throwPath.v0.y, throwPath.v2.y) + 1.4;
                throwPath.v1.z = THREE.MathUtils.lerp(throwPath.v0.z, throwPath.v2.z, 0.45);
                throwPath.getPoint(pose.toss, throwCenter);
                glass.rotation.set(-1.5 + pose.toss * Math.PI * 3, Math.sin(pose.toss * Math.PI) * 0.2, pose.toss * Math.PI * 2);
                glass.scale.setScalar(1.12);
                throwOffset.set(0, 0.54 * 1.12, 0).applyEuler(glass.rotation);
                glass.position.copy(throwCenter).sub(throwOffset);
            }
            glassShadow.visible = pose.drink < 0.01 || (pose.toss > 0 && pose.debris < 0.7);
            glassShadow.position.set(elapsed >= SHOT_THROW_START ? throwCenter.x : glass.position.x, FLOOR + 0.01, elapsed >= SHOT_THROW_START ? throwCenter.z : glass.position.z);
            glassShadow.scale.setScalar(elapsed >= SHOT_THROW_START ? 0.85 + Math.max(0, throwCenter.y - FLOOR) * 0.06 : 1);
            glassShadow.material.opacity = 0.08 * (1 - smooth(pose.debris, 0, 0.7));
            debris.visible = pose.impact;
            if (pose.impact) {
                if (!broken) { broken = true; onBreak(); }
                const t = pose.debris;
                shardMaterial.opacity = 0.7 * (1 - smooth(t, 1.25, 2.4));
                shards.forEach((shard, i) => {
                    const angle = i * 2.39996;
                    const speed = 0.5 + (i % 7) * 0.18;
                    const flight = Math.min(t, 0.6 + (i % 4) * 0.12);
                    shard.position.set(LANDING.x + Math.cos(angle) * speed * flight + flight * 0.25, FLOOR + 0.025 + Math.max(0, (1.7 + (i % 4) * 0.25) * t - 4.9 * t * t), LANDING.z + Math.sin(angle) * speed * flight - flight * 1.8);
                    shard.rotation.set(t * (i % 5 + 2), angle, t * (i % 7 + 1));
                });
            }
            const level = 0.68 * pose.fill;
            const bottomRadius = customGlass ? 0.245 : 0.323;
            const radius = bottomRadius + (customGlass ? 0.145 : 0.091) * (level / 0.85);
            liquid.visible = surface.visible = meniscus.visible = pose.fill > 0.001;
            for (let i = 0; i < liquidVertices.count; i++) {
                const r = liquidTemplate[i * 3 + 1] > 0 ? radius : bottomRadius;
                liquidVertices.setX(i, liquidTemplate[i * 3] * r);
                liquidVertices.setZ(i, liquidTemplate[i * 3 + 2] * r);
            }
            liquidVertices.needsUpdate = true;
            liquid.scale.set(1, Math.max(0.001, level), 1);
            liquid.position.y = 0.19 + level / 2;
            surface.scale.setScalar(radius);
            surface.position.y = 0.19 + level;
            meniscus.scale.setScalar(radius);
            meniscus.position.y = surface.position.y + 0.003;
            ripple.visible = pose.flow > 0.01;
            ripple.scale.setScalar(radius * (0.25 + 0.7 * ((elapsed * 2) % 1)));
            ripple.position.y = surface.position.y + 0.009;
            surface.rotation.set(-Math.PI / 2 + pose.flow * Math.sin(elapsed * 21) * 0.045, 0, 0);
            spray.visible = pose.flow > 0.01;
            drops.forEach((drop, i) => {
                const age = ((elapsed * 1.7 + i / drops.length) % 1) * 0.48;
                const angle = i * 2.39996;
                const speed = 1.2 + (i % 5) * 0.25;
                drop.position.set(GLASS_X + Math.cos(angle) * age * speed, FLOOR + surface.position.y + age * (2.8 + (i % 5) * 0.3) - 4.9 * age * age, Math.sin(angle) * age * speed);
                drop.scale.set(1, 1.5 - age, 1);
                drop.visible = drop.position.y > FLOOR + 0.02;
            });
            stream.visible = pose.flow > 0.005;
            if (stream.visible) {
                carrier.updateMatrixWorld(true);
                mouth.getWorldPosition(start);
                end.set(GLASS_X, FLOOR + surface.position.y, 0);
                control.set(start.x + 0.15 + Math.sin(elapsed * 23) * 0.025, start.y - 0.22, Math.sin(elapsed * 19) * 0.025);
                const curve = new THREE.QuadraticBezierCurve3(start, control, end);
                stream.geometry.dispose();
                stream.geometry = new THREE.TubeGeometry(curve, 20, 0.032 * pose.flow * (1 + Math.sin(elapsed * 27) * 0.12), 8, false);
            }
            return { framing: pose.framing, phase: pose.phase, fill: pose.fill, capLift: pose.capLift };
        },
        dispose() {
            disposed = true;
            generated.forEach(object => object.removeFromParent());
            geometries.forEach(geometry => geometry.dispose());
            materials.forEach(material => material.dispose());
            stream.geometry.dispose();
            stream.removeFromParent();
            glass.removeFromParent();
            debris.removeFromParent();
            spray.removeFromParent();
            mouth.removeFromParent();
            neck.removeFromParent();
            originalParent.add(cap);
            cap.position.copy(originalTransform.position);
            cap.quaternion.copy(originalTransform.rotation);
            cap.scale.copy(originalTransform.scale);
            capMotion.removeFromParent();
        },
    };
};
