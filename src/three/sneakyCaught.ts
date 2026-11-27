import * as THREE from "three";
import type { SneakySetting } from "../game/sneakyLevels";
import { SNEAKY_PLACEMENT } from "./sneakyPlacement";
import type { createSneakyRoom } from "./sneakyRoom";

type Actors = ReturnType<typeof createSneakyRoom>;
const smooth = (value: number) => { const t = THREE.MathUtils.clamp(value, 0, 1); return t * t * (3 - 2 * t); };
const mixAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const ground = (setting: SneakySetting, z: number) => setting === "living" ? z < 0.85 ? -0.006 : -0.045 : setting === "garden" ? -0.065 : -0.06;

export function createSneakyCaughtPlan(setting: SneakySetting, camera: THREE.PerspectiveCamera) {
    const placement = SNEAKY_PLACEMENT[setting], origin = new THREE.Vector3(placement.x, placement.y, placement.z);
    const viewer = camera.position.clone(), forward = camera.getWorldDirection(new THREE.Vector3());
    const direction = new THREE.Vector3(forward.x, 0, forward.z).normalize();
    const near = setting === "car";
    const destination = viewer.clone().addScaledVector(direction, camera.aspect < 0.85 ? 1.65 : 1.4);
    destination.y = ground(setting, destination.z);
    const stand = setting === "living" ? 0.38 : setting === "birthday" ? 0.34 : 0;
    const exit = setting === "living" ? new THREE.Vector3(origin.x, ground(setting, -0.6), -0.6)
        : setting === "birthday" ? new THREE.Vector3(-0.5, -0.06, origin.z) : origin.clone();
    const waypoints = [exit.clone()];
    if (setting === "birthday") waypoints.push(new THREE.Vector3(-0.5, -0.06, -3.2), new THREE.Vector3(-3.8, -0.06, -3.2), new THREE.Vector3(-3.8, -0.06, 1.1));
    if (setting === "grocery") waypoints.push(new THREE.Vector3(-0.65, -0.06, -1.95), new THREE.Vector3(-0.65, -0.06, 1.1));
    waypoints.push(destination);
    const path = new THREE.CatmullRomCurve3(waypoints, false, "catmullrom", 0.1);
    const arrival = near ? 0.16 : stand + (setting === "birthday" ? 1.65 : setting === "garden" ? 1.15 : 1.02);
    const impacts = [arrival + 0.3, arrival + 0.8] as const;
    return { setting, origin, viewer, forward, path, exit, stand, arrival, impacts, duration: impacts[1] + 0.52, near, portrait: camera.aspect < 0.85 };
}
export type SneakyCaughtPlan = ReturnType<typeof createSneakyCaughtPlan>;

export function sampleSneakyCaught(plan: SneakyCaughtPlan, seconds: number) {
    const time = THREE.MathUtils.clamp(seconds, 0, plan.duration);
    const travel = smooth((time - plan.stand) / Math.max(0.01, plan.arrival - plan.stand));
    const standing = !plan.near && time >= plan.stand;
    const position = plan.near ? plan.origin.clone() : time < plan.stand
        ? plan.origin.clone().lerp(plan.exit, smooth(time / plan.stand)) : plan.path.getPointAt(travel);
    if (standing) position.y = ground(plan.setting, position.z);
    const tangent = plan.path.getTangentAt(Math.min(0.999, travel));
    const facing = Math.atan2(plan.viewer.x - position.x, plan.viewer.z - position.z);
    const walkingHeading = mixAngle(Math.atan2(tangent.x, tangent.z), facing, smooth((travel - 0.8) / 0.2));
    const heading = plan.near ? Math.PI : mixAngle(-0.25, walkingHeading, smooth((time - plan.stand) / 0.24));
    const walk = !plan.near && standing ? Math.sin(travel * Math.PI) : 0;
    const strikes = plan.impacts.map(impact => {
        const windup = smooth((time - impact + 0.28) / 0.18) * (1 - smooth((time - impact) / 0.24));
        const extension = smooth((time - impact + 0.09) / 0.09) * (1 - smooth((time - impact) / 0.2));
        return { windup, extension };
    });
    const shake = new THREE.Vector3(); let roll = 0;
    plan.impacts.forEach((impact, index) => {
        const age = time - impact;
        if (age < 0 || age > 0.23) return;
        const envelope = Math.exp(-age * 20), side = index ? -1 : 1;
        shake.x += Math.cos(age * 145) * 0.045 * envelope * side;
        shake.y += Math.sin(age * 170) * 0.025 * envelope;
        shake.z += Math.cos(age * 115) * 0.035 * envelope;
        roll += Math.cos(age * 135) * 0.025 * envelope * side;
    });
    return { time, position, heading, standing, walk, strikes, shake, roll, done: seconds >= plan.duration };
}

function segment(mesh: THREE.Mesh<THREE.CapsuleGeometry>, from: THREE.Vector3, to: THREE.Vector3) {
    const direction = to.clone().sub(from), length = direction.length();
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.scale.y = length / (mesh.geometry.parameters.height + mesh.geometry.parameters.radius * 2);
}

export function createSneakyCaughtAnimation(actors: Actors) {
    const controlled = [actors.upperBody, actors.questionArm, actors.leftArm, actors.rightUpper, actors.rightLower, actors.rightFist, actors.leftUpper, actors.leftLower, actors.leftFist, ...actors.walkLegs];
    const homes = controlled.map(object => ({ object, position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone() }));
    const restore = () => homes.forEach(({ object, position, quaternion, scale }) => { object.position.copy(position); object.quaternion.copy(quaternion); object.scale.copy(scale); });
    let plan: SneakyCaughtPlan | undefined, elapsed = 0, hits = 0;
    return {
        get active() { return Boolean(plan && elapsed < plan.duration); },
        get elapsed() { return elapsed; },
        get hits() { return hits; },
        start(setting: SneakySetting, camera: THREE.PerspectiveCamera) { restore(); plan = createSneakyCaughtPlan(setting, camera); elapsed = 0; hits = 0; },
        reset() { restore(); plan = undefined; elapsed = 0; hits = 0; },
        advance(delta: number) {
            if (!plan || !Number.isFinite(delta) || delta <= 0) return [];
            elapsed = Math.min(plan.duration, elapsed + delta);
            const events: number[] = [];
            while (hits < 2 && elapsed >= plan.impacts[hits]) events.push(hits++);
            return events;
        },
        pose(camera: THREE.PerspectiveCamera) {
            if (!plan) return;
            restore();
            const sample = sampleSneakyCaught(plan, elapsed), stride = (elapsed - plan.stand) * 17;
            actors.person.position.copy(sample.position);
            actors.person.rotation.set(0, sample.heading, 0);
            actors.seatedLegs.visible = !sample.standing; actors.standingLegs.visible = sample.standing; actors.phone.visible = false;
            const attack = Math.max(...sample.strikes.map(strike => strike.extension));
            actors.upperBody.rotation.set(sample.walk * 0.1 + attack * 0.12, 0, plan.near ? smooth(elapsed / 0.3) * 0.3 + attack * 0.06 : 0);
            actors.walkLegs.forEach((leg, index) => {
                const step = Math.sin(stride + index * Math.PI) * sample.walk;
                leg.rotation.x = step * 0.3; leg.position.y += Math.abs(step) * 0.07;
            });
            actors.person.position.y += Math.abs(Math.sin(stride)) * sample.walk * 0.015;
            actors.head.rotation.set(-0.03, plan.near ? -1.9 : 0, -0.07);
            actors.brows.forEach((brow, index) => { brow.rotation.z = index ? 0.34 : -0.34; });
            actors.mouth.scale.set(0.033, 0.032, 0.012);
            actors.questionArm.rotation.set(Math.sin(stride) * sample.walk * 0.22, 0, 0);
            actors.leftArm.rotation.set(-Math.sin(stride) * sample.walk * 0.22, 0, 0);
            actors.person.updateMatrixWorld(true);
            const head = actors.head.getWorldPosition(new THREE.Vector3());
            camera.position.copy(plan.viewer);
            camera.position.y = THREE.MathUtils.lerp(plan.viewer.y, plan.near ? plan.viewer.y : 2.2, smooth(elapsed / Math.max(0.3, plan.arrival)));
            if (!plan.near && !plan.portrait && camera.aspect < 0.85) camera.position.addScaledVector(plan.forward, -0.25);
            const aim = plan.viewer.clone().addScaledVector(plan.forward, 8).lerp(head, smooth(elapsed / 0.35));
            camera.lookAt(aim);
            sample.strikes.forEach((strike, index) => {
                if (strike.windup < 0.001 && strike.extension < 0.001) return;
                const left = plan!.near || index === 1;
                const arm = left ? actors.leftArm : actors.questionArm, side = left ? -1 : 1;
                arm.rotation.set(0, 0, 0); arm.updateWorldMatrix(true, false);
                const goal = arm.worldToLocal(camera.position.clone().add(new THREE.Vector3(0, -0.04, 0))).clampLength(0.1, 0.82);
                const wrist = new THREE.Vector3(side * 0.33, 0.13, 0.08).lerp(goal, strike.extension);
                const elbow = new THREE.Vector3(side * 0.38, -0.14, 0.07).lerp(wrist.clone().multiplyScalar(0.5).add(new THREE.Vector3(side * 0.2, -0.1, 0)), strike.extension);
                const baseElbow = left ? new THREE.Vector3(-0.12, -0.46, 0.16) : new THREE.Vector3(0.12, -0.45, 0.14);
                const baseWrist = left ? new THREE.Vector3(0.15, -0.37, 0.48) : new THREE.Vector3(-0.17, -0.37, 0.48);
                elbow.lerpVectors(baseElbow, elbow, strike.windup); wrist.lerpVectors(baseWrist, wrist, strike.windup);
                segment(left ? actors.leftUpper : actors.rightUpper, new THREE.Vector3(), elbow);
                segment(left ? actors.leftLower : actors.rightLower, elbow, wrist);
                const fist = left ? actors.leftFist : actors.rightFist;
                fist.position.copy(wrist); fist.scale.lerp(new THREE.Vector3(0.09, 0.09, 0.085), strike.windup);
            });
            camera.position.add(sample.shake.clone().applyQuaternion(camera.quaternion));
            camera.rotateZ(sample.roll);
        },
    };
}
