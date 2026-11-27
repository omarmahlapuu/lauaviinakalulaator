import * as THREE from "three";
import Matter from "matter-js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createGlassBreakSound } from "../three/glassBreakSound";
import { NinjaRound, targetSize } from "./ninjaRound";
import type { NinjaKind, NinjaSnapshot, NinjaEvent } from "./ninjaRound";

export type NinjaFeedback = { text:string; danger:boolean; id:number };
const kinds:NinjaKind[] = ["limpa", "arctic", "mahl", "vodka"];
const names = { limpa:"Limpa", arctic:"Arctic", mahl:"Mahl", vodka:"Laua Viin" };
type Fragment = { object:THREE.Group; body:Matter.Body; plane:THREE.Plane; local:THREE.Plane; born:number; materials:THREE.Material[] };

const releaseModels = (models:THREE.Object3D[]) => {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
    models.forEach(model => model.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => {
            materials.add(material);
            Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value); });
        });
    }));
    geometries.forEach(value => value.dispose()); materials.forEach(value => value.dispose()); textures.forEach(value => value.dispose());
};

export const createNinjaScene = async (mount:HTMLElement, onChange:(state:NinjaSnapshot) => void, onFeedback:(feedback:NinjaFeedback) => void, signal:AbortSignal) => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const loaded = await Promise.allSettled(kinds.map(kind => loader.loadAsync(`/models/${kind === "vodka" ? "laua-viin" : `crowd-${kind}`}.glb`)));
    const models = loaded.flatMap(result => result.status === "fulfilled" ? [result.value.scene] : []);
    if (signal.aborted || loaded.some(result => result.status === "rejected")) {
        releaseModels(models); throw new Error(signal.aborted ? "Cancelled" : "Pudeleid ei saanud laadida.");
    }
    let renderer:THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias:true, alpha:false, preserveDrawingBuffer:true }); }
    catch { releaseModels(models); throw new Error("3D-mängu ei saanud käivitada."); }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
    renderer.localClippingEnabled = true;
    renderer.domElement.setAttribute("aria-hidden", "true"); mount.prepend(renderer.domElement);
    const trail = document.createElement("canvas"); trail.className = "ninja-trail"; trail.setAttribute("aria-hidden", "true"); mount.append(trail);
    const ink = trail.getContext("2d");
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xfafafa);
    const camera = new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, 4000); camera.position.z = 1500;
    const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(room, 0.04); room.dispose(); pmrem.dispose(); scene.environment = environment.texture;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb2bcc2, 1.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(-400, 700, 1000); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 1.2); fill.position.set(600, 100, 500); scene.add(fill);
    const templates = new Map<NinjaKind, THREE.Group>();
    models.forEach((model,i) => {
        const bounds = new THREE.Box3().setFromObject(model), center = bounds.getCenter(new THREE.Vector3());
        const scale = 1 / bounds.getSize(new THREE.Vector3()).y;
        const template = new THREE.Group(); template.add(model); template.scale.setScalar(scale); template.position.copy(center.multiplyScalar(-scale));
        templates.set(kinds[i], template);
    });
    const round = new NinjaRound(Math.max(1,mount.clientWidth), Math.max(1,mount.clientHeight));
    const actors = new Map<number, { object:THREE.Group; button:HTMLButtonElement }>();
    const fragments:Fragment[] = [];
    const particles:{ body:Matter.Body; born:number; ttl:number; size:number; color:THREE.Color }[] = [];
    const particleGeometry = new THREE.SphereGeometry(1, 6, 4);
    const particleMaterial = new THREE.MeshPhysicalMaterial({ roughness:0.1, metalness:0, clearcoat:1, transparent:true, opacity:0.8 });
    const spray = new THREE.InstancedMesh(particleGeometry, particleMaterial, 160); spray.count = 0; spray.frustumCulled = false; scene.add(spray);
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const sound = createGlassBreakSound(0.06);
    let muted = false, lastAudio = -Infinity, feedbackId = 0, lastKey = "", disposed = false;
    let pointer:number | null = null, stroke = 0, previous = { x:0, y:0 };
    let trailPoints:{ x:number; y:number; at:number }[] = [];
    const preview = new THREE.Group(); scene.add(preview);
    const displays = kinds.map(kind => { const object = new THREE.Group(); object.add(templates.get(kind)!.clone(true)); preview.add(object); return object; });
    const emit = () => {
        const state = round.snapshot, key = JSON.stringify(state);
        if (key !== lastKey) { lastKey = key; onChange(state); }
        mount.dataset.phase = state.phase;
        mount.dataset.score = String(state.score);
        mount.dataset.level = String(state.level); mount.dataset.stage = state.stage; mount.dataset.wave = String(state.wave);
    };
    const disposeFragment = (fragment:Fragment) => {
        fragment.object.removeFromParent(); fragment.materials.forEach(material => material.dispose());
        Matter.Composite.remove(round.physics.world, fragment.body);
    };
    const clearEffects = () => {
        fragments.splice(0).forEach(disposeFragment);
        particles.splice(0).forEach(particle => Matter.Composite.remove(round.physics.world, particle.body));
        trailPoints = []; spray.count = 0;
    };
    const makeObject = (kind:NinjaKind) => { const group = new THREE.Group(); group.add(templates.get(kind)!.clone(true)); return group; };
    const split = (event:NinjaEvent) => {
        const actor = actors.get(event.target.id);
        if (!actor) return;
        actor.object.updateMatrixWorld(true);
        const center = new THREE.Vector3(event.target.body.position.x, -event.target.body.position.y, 0);
        const normal = new THREE.Vector3(event.direction.y, event.direction.x, 0).normalize();
        const cut = new THREE.Plane(normal, -normal.dot(center));
        const local = cut.clone().applyMatrix4(actor.object.matrixWorld.clone().invert());
        for (const sign of [-1,1]) {
            const object = actor.object.clone(true), plane = new THREE.Plane(), materials:THREE.Material[] = [];
            object.traverse(child => {
                if (!(child instanceof THREE.Mesh)) return;
                const copy = (material:THREE.Material) => {
                    const result = material.clone(); result.clippingPlanes = [plane]; result.side = THREE.DoubleSide;
                    result.transparent = true; materials.push(result); return result;
                };
                child.material = Array.isArray(child.material) ? child.material.map(copy) : copy(child.material);
            });
            const body = Matter.Bodies.rectangle(event.target.body.position.x, event.target.body.position.y, 10, 10, { frictionAir:0, collisionFilter:{ mask:0 }, angle:event.target.body.angle });
            Matter.Body.setVelocity(body, { x:event.target.body.velocity.x + normal.x * sign * 3.5, y:event.target.body.velocity.y - normal.y * sign * 3.5 - 1 });
            Matter.Body.setAngularVelocity(body, sign * 0.045);
            Matter.Composite.add(round.physics.world, body); scene.add(object);
            const fragment = { object, body, plane, local:sign === 1 ? local.clone() : local.clone().negate(), born:round.elapsed, materials };
            object.updateMatrixWorld(true); plane.copy(fragment.local).applyMatrix4(object.matrixWorld); fragments.push(fragment);
        }
        const color = new THREE.Color(event.target.kind === "mahl" ? 0xf4a91e : event.target.kind === "arctic" ? 0xd9d65c : 0xf2c54b);
        for (let i=0;i<(reducedMotion.matches ? 3 : 14) && particles.length < 160;i++) {
            const body = Matter.Bodies.circle(center.x, -center.y, 2, { frictionAir:0.01, collisionFilter:{ mask:0 } });
            Matter.Body.setVelocity(body, { x:(Math.random()-0.5)*13, y:-Math.random()*9-2 });
            Matter.Composite.add(round.physics.world, body);
            particles.push({ body, born:round.elapsed, ttl:0.55+Math.random()*0.4, size:2+Math.random()*3.5, color });
        }
    };
    const events = () => {
        for (const event of round.drainEvents()) {
            if (event.type === "slice") {
                split(event);
                if (!muted && performance.now() - lastAudio > 100) { sound.play(); lastAudio = performance.now(); }
                onFeedback({ text:event.combo > 1 ? `${event.combo}× KOMBO · +${event.points}` : `+${event.points}`, danger:false, id:++feedbackId });
            } else onFeedback({ text:event.type === "danger" ? "LAUDUR JÄI ETTE!" : "PEALEKAS LÄKS KAOTSI!", danger:true, id:++feedbackId });
        }
        emit();
    };
    const syncActors = () => {
        for (const [id,actor] of actors) if (!round.targets.has(id)) { actor.object.removeFromParent(); actor.button.remove(); actors.delete(id); }
        for (const target of round.targets.values()) {
            let actor = actors.get(target.id);
            if (!actor) {
                const button = document.createElement("button"); button.type = "button"; button.className = "ninja-key-target";
                button.setAttribute("aria-label", `${target.kind === "vodka" ? "Ära lõika" : "Lõika"} ${names[target.kind]}`);
                button.dataset.kind = target.kind;
                button.addEventListener("click", event => {
                    if (event.detail !== 0) return;
                    sound.arm(); round.slice(target.body.position, target.body.position, ++stroke); events();
                });
                mount.append(button); actor = { object:makeObject(target.kind), button }; scene.add(actor.object); actors.set(target.id,actor);
            }
            actor.object.position.set(target.body.position.x, -target.body.position.y, 0);
            actor.object.rotation.set(0.12, Math.sin(round.elapsed + target.id) * 0.12, -target.body.angle);
            actor.object.scale.setScalar(target.size);
            const bounds = target.body.bounds;
            Object.assign(actor.button.style, { left:`${bounds.min.x}px`, top:`${bounds.min.y}px`, width:`${bounds.max.x-bounds.min.x}px`, height:`${bounds.max.y-bounds.min.y}px` });
            actor.button.disabled = round.snapshot.phase !== "running" || bounds.min.y > round.height || bounds.max.y < 0 || bounds.min.x > round.width || bounds.max.x < 0;
        }
        preview.visible = round.snapshot.phase === "ready";
    };
    const resize = () => {
        const width = mount.clientWidth, height = mount.clientHeight;
        if (!width || !height) return;
        if (round.snapshot.phase === "running" && (width !== round.width || height !== round.height)) { round.pause(); pointer = null; emit(); }
        clearEffects(); round.resize(width,height);
        camera.right = width; camera.bottom = -height; camera.updateProjectionMatrix();
        renderer.setSize(width,height);
        const ratio = renderer.getPixelRatio(); trail.width = width*ratio; trail.height = height*ratio;
        ink?.setTransform(ratio,0,0,ratio,0,0);
        displays.forEach((object,i) => {
            const short = innerHeight <= 500;
            const size = short ? Math.min(100,width*0.08,height*0.3) : Math.min(targetSize(width)*1.15, width*0.2, height*0.42);
            object.position.set(width * (short ? 0.64+i*0.1 : 0.16+i*0.225), short ? -height*0.53 : -Math.min(height*0.76,height-size/2-35), 0);
            object.scale.setScalar(size);
            object.rotation.z = (i-1.5)*0.09;
        });
        syncActors(); renderer.render(scene,camera);
    };
    const observer = new ResizeObserver(resize); observer.observe(mount); resize();
    const position = (event:PointerEvent) => {
        const box = mount.getBoundingClientRect();
        return { x:Math.max(0,Math.min(round.width,event.clientX-box.left)), y:Math.max(0,Math.min(round.height,event.clientY-box.top)) };
    };
    const down = (event:PointerEvent) => {
        if (!event.isPrimary || event.button !== 0 || round.snapshot.phase !== "running") return;
        event.preventDefault(); sound.arm(); pointer = event.pointerId; stroke++; previous = position(event);
        mount.setPointerCapture(event.pointerId);
        trailPoints = [{ ...previous, at:performance.now() }]; round.slice(previous,previous,stroke); events();
    };
    const move = (event:PointerEvent) => {
        if (event.pointerId !== pointer || round.snapshot.phase !== "running") return;
        for (const point of event.getCoalescedEvents?.().length ? event.getCoalescedEvents() : [event]) {
            const next = position(point); round.slice(previous,next,stroke); previous = next;
            trailPoints.push({ ...next, at:performance.now() });
        }
        events();
    };
    const up = (event:PointerEvent) => { if (event.pointerId === pointer) pointer = null; };
    mount.addEventListener("pointerdown",down); mount.addEventListener("pointermove",move);
    mount.addEventListener("pointerup",up); mount.addEventListener("pointercancel",up); mount.addEventListener("lostpointercapture",up);
    const visibility = () => { if (document.hidden) { round.pause(); pointer = null; emit(); } };
    document.addEventListener("visibilitychange",visibility);
    const dummy = new THREE.Object3D(); let last = performance.now(), renderedPhase = "";
    renderer.setAnimationLoop(now => {
        const delta = Math.min(0.1,Math.max(0,(now-last)/1000)); last = now;
        if (document.hidden || disposed) return;
        const phase = round.snapshot.phase;
        if (phase !== "running" && phase === renderedPhase) return;
        renderedPhase = phase;
        round.update(delta); events(); syncActors();
        for (let i=fragments.length-1;i>=0;i--) {
            const fragment = fragments[i], age = round.elapsed-fragment.born;
            if (age > 0.9) { disposeFragment(fragment); fragments.splice(i,1); continue; }
            fragment.object.position.set(fragment.body.position.x,-fragment.body.position.y,0);
            fragment.object.rotation.z = -fragment.body.angle;
            fragment.object.updateMatrixWorld(true); fragment.plane.copy(fragment.local).applyMatrix4(fragment.object.matrixWorld);
            fragment.materials.forEach(material => material.opacity = Math.min(1,(0.9-age)*3));
        }
        for (let i=particles.length-1;i>=0;i--) if (round.elapsed-particles[i].born > particles[i].ttl) {
            Matter.Composite.remove(round.physics.world,particles[i].body); particles.splice(i,1);
        }
        particles.forEach((particle,i) => {
            dummy.position.set(particle.body.position.x,-particle.body.position.y,15);
            dummy.scale.setScalar(particle.size*Math.min(1,(particle.ttl-round.elapsed+particle.born)*5)); dummy.updateMatrix();
            spray.setMatrixAt(i,dummy.matrix); spray.setColorAt(i,particle.color);
        });
        spray.count = particles.length; spray.instanceMatrix.needsUpdate = true;
        if (spray.instanceColor) spray.instanceColor.needsUpdate = true;
        if (ink) {
            ink.clearRect(0,0,round.width,round.height); trailPoints = trailPoints.filter(point => now-point.at < 150).slice(-36);
            if (trailPoints.length > 1) {
                ink.lineCap = "round"; ink.lineJoin = "round";
                for (const [color,width] of [["#d8282b",7],["#ffffff",2]] as const) {
                    ink.strokeStyle = color; ink.lineWidth = width; ink.beginPath();
                    trailPoints.forEach((point,i) => i ? ink.lineTo(point.x,point.y) : ink.moveTo(point.x,point.y)); ink.stroke();
                }
            }
        }
        renderer.render(scene,camera);
    });
    emit();
    return {
        get durationMs() { return Math.round(round.elapsed * 1000); },
        start() {
            resize(); clearEffects(); round.start(); syncActors(); sound.arm(); pointer = null; emit();
        },
        pause() { round.pause(); pointer = null; trailPoints = []; emit(); },
        resume() { resize(); round.resume(); last = performance.now(); sound.arm(); emit(); },
        mute(value:boolean) { muted = value; },
        dispose() {
            disposed = true; renderer.setAnimationLoop(null); observer.disconnect();
            document.removeEventListener("visibilitychange",visibility);
            mount.removeEventListener("pointerdown",down); mount.removeEventListener("pointermove",move);
            mount.removeEventListener("pointerup",up); mount.removeEventListener("pointercancel",up); mount.removeEventListener("lostpointercapture",up);
            clearEffects(); round.dispose(); actors.forEach(actor => actor.button.remove()); actors.clear();
            particleGeometry.dispose(); particleMaterial.dispose(); spray.dispose(); environment.dispose();
            releaseModels(models); sound.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); trail.remove();
        },
    };
};
export type NinjaScene = Awaited<ReturnType<typeof createNinjaScene>>;
