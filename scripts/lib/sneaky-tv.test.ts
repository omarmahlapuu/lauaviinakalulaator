import assert from "node:assert/strict";
import test from "node:test";
import { MeshBasicMaterial, PerspectiveCamera, Vector3, VideoTexture } from "three";
import { createSneakyTV } from "../../src/three/sneakyTV";
import { frameSneakyTV, sneakyTurnProgress, SNEAKY_TURN_SECONDS } from "../../src/three/sneakyIntro";

class Video extends EventTarget {
    muted = false; defaultMuted = false; loop = false; playsInline = false; preload = ""; src = "";
    paused = true; readyState = 2; videoWidth = 640; videoHeight = 360; currentTime = 0;
    attempts = 0; loads = 0; blocked = false;
    setAttribute() {}
    removeAttribute(name: string) { if (name === "src") this.src = ""; }
    load() { this.loads++; }
    pause() { this.paused = true; }
    async play() { this.attempts++; if (this.blocked) throw new Error("Gesture required"); this.paused = false; }
}
test("TV starts muted, loops and continues its timeline when the round starts", async () => {
    const video = new Video(), material = new MeshBasicMaterial({ color: 0x91b9bc }); let frames = 0;
    const tv = createSneakyTV(material, () => frames++, video as unknown as HTMLVideoElement);
    assert(video.muted && video.defaultMuted && video.loop && video.playsInline);
    assert.equal(video.src, "/video/sneaky-tv.mp4");
    tv.sync(true); await Promise.resolve();
    assert(tv.playing); assert.equal(video.attempts, 1);
    video.dispatchEvent(new Event("loadeddata"));
    assert(material.map instanceof VideoTexture); assert.equal(frames, 1);
    assert.equal(material.color.r, 2); assert.equal(material.color.g, 2); assert.equal(material.color.b, 2);
    assert.equal(material.map.repeat.y, 1); assert(material.map.repeat.x < 1);
    video.currentTime = 12;
    tv.sync(true); tv.retry();
    assert.equal(video.currentTime, 12); assert.equal(video.attempts, 1);
    tv.sync(false); assert(video.paused);
    tv.sync(true); await Promise.resolve();
    assert.equal(video.currentTime, 12); assert(!video.paused);
    tv.dispose(); assert(video.paused); assert.equal(video.src, ""); assert.equal(video.loads, 1);
    assert.equal(material.map, null);
    const attempts = video.attempts; tv.sync(true); tv.retry();
    assert.equal(video.attempts, attempts);
    material.dispose();
});
test("opening view watches the TV and keeps it above portrait instructions", () => {
    for (const aspect of [1512 / 650, 390 / 574]) {
        const camera = new PerspectiveCamera(33, aspect, 0.05, 60);
        camera.position.set(0.65, 2.6, 7.2);
        const tv = new Vector3(aspect < 0.85 ? -0.45 : -3.2, aspect < 0.85 ? 3.05 : 1.55, -3.35);
        frameSneakyTV(camera, tv); camera.updateMatrixWorld(true);
        const projected = tv.project(camera);
        assert(Math.abs(projected.x) < 1e-8);
        assert(Math.abs(projected.y - (aspect < 0.85 ? 0.68 : 0)) < 1e-8);
    }
});
test("turn eases monotonically to gameplay without overshoot or abrupt endpoints", () => {
    assert.equal(sneakyTurnProgress(-1), 0); assert.equal(sneakyTurnProgress(SNEAKY_TURN_SECONDS + 1), 1);
    assert.equal(sneakyTurnProgress(SNEAKY_TURN_SECONDS / 2), 0.5);
    let previous = 0;
    for (let i = 0; i <= 90; i++) {
        const value = sneakyTurnProgress(i / 100);
        assert(value >= previous && value <= 1); previous = value;
    }
    assert(sneakyTurnProgress(0.01) < 0.001);
    assert(1 - sneakyTurnProgress(SNEAKY_TURN_SECONDS - 0.01) < 0.001);
});
test("blocked autoplay can retry on a gesture without losing playback position", async () => {
    const video = new Video(), material = new MeshBasicMaterial(); video.blocked = true;
    const tv = createSneakyTV(material, () => {}, video as unknown as HTMLVideoElement);
    tv.sync(true); await new Promise(resolve => setImmediate(resolve));
    assert(!tv.playing); assert.equal(video.attempts, 1);
    tv.sync(true); assert.equal(video.attempts, 1);
    video.blocked = false; video.currentTime = 4; tv.retry(); await Promise.resolve();
    assert(tv.playing); assert.equal(video.currentTime, 4);
    tv.dispose(); material.dispose();
});
