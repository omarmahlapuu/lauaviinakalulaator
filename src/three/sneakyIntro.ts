import { MathUtils, type PerspectiveCamera, type Vector3 } from "three";

export const SNEAKY_TURN_SECONDS = 0.9;

export function frameSneakyTV(camera: PerspectiveCamera, television: Vector3) {
    camera.lookAt(television);
    // Keep the TV above the bottom-aligned portrait introduction.
    if (camera.aspect < 0.85) camera.rotateX(-Math.atan(Math.tan(MathUtils.degToRad(camera.fov / 2)) * 0.68));
}

export function sneakyTurnProgress(elapsed: number) {
    const t = MathUtils.clamp(elapsed / SNEAKY_TURN_SECONDS, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
}
