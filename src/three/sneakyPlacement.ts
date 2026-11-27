import type { SneakySetting } from "../game/sneakyLevels";
import type { createSneakyRoom } from "./sneakyRoom";

export const SNEAKY_PLACEMENT = {
    living: { x: 0.65, y: 0.054, z: -1.95, seated: true },
    cleaning: { x: 0.65, y: -0.06, z: 0.2, seated: false },
    kitchen: { x: 0.65, y: -0.06, z: -1.6, seated: false },
    garden: { x: -0.65, y: -0.065, z: -1.8, seated: false },
    car: { x: -0.95, y: 0, z: -0.55, seated: true },
    grocery: { x: 0.65, y: -0.06, z: -1.95, seated: false },
    birthday: { x: 0.65, y: 0, z: -2.25, seated: true },
} as const;

export function placeSneakyCharacter(actors: ReturnType<typeof createSneakyRoom>, setting: SneakySetting, attention: number, time: number, working: boolean) {
    const pose = SNEAKY_PLACEMENT[setting];
    actors.person.position.set(pose.x, pose.y, pose.z);
    actors.person.rotation.y = setting === "car" ? Math.PI : setting === "kitchen" ? 2.3 + (-0.25 - 2.3) * attention : -0.25;
    actors.seatedLegs.visible = pose.seated; actors.standingLegs.visible = !pose.seated; actors.phone.visible = setting === "living";
    if (working && setting !== "living") {
        const movement = Math.sin(time * 2.8);
        actors.questionArm.rotation.x = setting === "kitchen" ? -0.65 + movement * 0.15 : setting === "car" ? -0.5 : setting === "grocery" ? -0.3 + movement * 0.15 : movement * 0.12;
        actors.questionArm.rotation.z = setting === "birthday" ? 0.12 : 0;
    }
}
