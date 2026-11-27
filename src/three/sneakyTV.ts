import { MeshBasicMaterial, SRGBColorSpace, VideoTexture } from "three";

export function createSneakyTV(material: MeshBasicMaterial, onFrame: () => void, video = document.createElement("video")) {
    video.muted = true; video.defaultMuted = true; video.loop = true;
    video.playsInline = true; video.preload = "auto";
    video.setAttribute("playsinline", ""); video.setAttribute("muted", "");
    video.src = "/video/sneaky-tv.mp4";
    const texture = new VideoTexture(video); texture.colorSpace = SRGBColorSpace;
    const originalColor = material.color.clone();
    let requested = false, disposed = false;
    const loaded = () => {
        if (disposed) return;
        // Cover the physical screen without stretching the source video.
        const aspect = video.videoWidth / video.videoHeight, screenAspect = 1.74 / 1.05;
        texture.repeat.set(Math.min(1, screenAspect / aspect), Math.min(1, aspect / screenAspect));
        texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
        material.map = texture; material.color.setScalar(2); material.needsUpdate = true; onFrame();
    };
    const play = () => {
        void video.play().then(() => { if (disposed || !requested) video.pause(); }).catch(() => {
            // Some embedded browsers require a gesture; retry when the user starts.
        });
    };
    video.addEventListener("loadeddata", loaded);
    return {
        get playing() { return !video.paused && video.readyState >= 2; },
        sync(playing: boolean) {
            if (disposed || requested === playing) return;
            requested = playing;
            if (playing) play(); else video.pause();
        },
        retry() { if (!disposed && requested && video.paused) play(); },
        dispose() {
            disposed = true; requested = false; video.pause();
            video.removeEventListener("loadeddata", loaded);
            video.removeAttribute("src"); video.load();
            material.map = null; material.color.copy(originalColor); material.needsUpdate = true;
            texture.dispose();
        },
    };
}
