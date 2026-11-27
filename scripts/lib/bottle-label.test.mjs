import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { createBottleVolumeLabel, labelTriangleTransform, volumeLabelMappings, volumeLabelText } from "../../src/three/bottleVolumeLabel.ts";

const triangle = [{ x: 0, y: 0 }, { x: 256, y: 0 }, { x: 0, y: 96 }];
const point = (angle, y) => [Math.sin(angle) * 0.24, y, Math.cos(angle) * 0.24];
function fixture() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([...point(0.5, -0.69), ...point(0.9, -0.69), ...point(0.5, -0.73)], 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0.1, 0.2, 0.2, 0.2, 0.1, 0.3], 2));
    const map = new THREE.Texture({ width: 2048, height: 2048 }); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = new THREE.Texture({ width: 2048, height: 2048 });
    const surface = new THREE.Texture({ width: 1024, height: 1024 });
    const material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: surface, metalnessMap: surface });
    const body = new THREE.Mesh(geometry, material); body.name = "LauaViinBody";
    const root = new THREE.Group(); root.add(body); root.updateMatrixWorld(true);
    return { root, body, material, map, normalMap, surface };
}
function withCanvas(run) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
    const canvases = [], printed = [];
    Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement() {
        const canvas = { width: 0, height: 0, getContext() { return {
            drawImage() {}, getImageData: () => ({ data: Uint8ClampedArray.from([220, 5, 8, 255]) }),
            fillRect() {}, fillText(text) { printed.push(text); }, save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, clip() {}, setTransform() {},
        }; } }; canvases.push(canvas); return canvas;
    } } });
    try { run({ canvases, printed }); } finally {
        if (previous) Object.defineProperty(globalThis, "document", previous); else Reflect.deleteProperty(globalThis, "document");
    }
}

test("volume wording matches all three selected sizes", () => {
    assert.deepEqual([0.5, 0.7, 1].map(volumeLabelText), ["0.5 L", "0.7 L", "1 L"]);
});
test("atlas transforms preserve triangle corners and winding through fragmented UV islands", () => {
    for (const destination of [triangle, [{ x: 20, y: 90 }, { x: 20, y: 10 }, { x: 60, y: 90 }], [{ x: 100, y: 40 }, { x: 45, y: 180 }, { x: 200, y: 20 }]]) {
        const [a, b, c, d, e, f] = labelTriangleTransform(triangle, destination);
        triangle.forEach((p, i) => {
            assert(Math.abs(a * p.x + c * p.y + e - destination[i].x) < 1e-9);
            assert(Math.abs(b * p.x + d * p.y + f - destination[i].y) < 1e-9);
        });
    }
    assert.equal(labelTriangleTransform([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }], triangle), null);
});
test("projection only selects the volume region, not the neck, back or missing-UV geometry", () => {
    const { body } = fixture(); assert.equal(volumeLabelMappings(body).length, 1);
    body.position.y = 2; body.updateMatrixWorld(); assert.equal(volumeLabelMappings(body).length, 0);
    body.position.y = 0; body.rotation.y = Math.PI; body.updateMatrixWorld(); assert.equal(volumeLabelMappings(body).length, 0);
    body.geometry.deleteAttribute("uv"); assert.deepEqual(volumeLabelMappings(body), []);
});
test("color and surface variants are cached without changing the original texture or mesh", () => withCanvas(({ canvases, printed }) => {
    const { root, body, material, map, normalMap, surface } = fixture();
    const sourceImage = map.image, positions = body.geometry.attributes.position.array.slice();
    const label = createBottleVolumeLabel(root); assert(label); assert.equal(material.map, map);
    label.update(0.7); const seven = material.map, normal = material.normalMap, roughness = material.roughnessMap;
    assert.notEqual(seven, map); assert.notEqual(seven.source, map.source); assert.equal(map.image, sourceImage);
    assert.equal(seven.flipY, map.flipY); assert.equal(seven.colorSpace, map.colorSpace);
    assert.notEqual(normal, normalMap); assert.notEqual(roughness, surface); assert.equal(material.metalnessMap, roughness);
    label.update(1); const litre = material.map; assert.notEqual(litre, seven);
    const count = canvases.length;
    for (let i = 0; i < 20; i++) {
        label.update(0.7); assert.equal(material.map, seven);
        label.update(1); assert.equal(material.map, litre); assert.equal(material.normalMap, normal);
        label.update(0.5); assert.equal(material.map, map); assert.equal(material.normalMap, normalMap); assert.equal(material.roughnessMap, surface);
    }
    assert.equal(canvases.length, count); assert.deepEqual(printed, ["0.7 L", "1 L"]);
    assert.deepEqual(body.geometry.attributes.position.array, positions); label.dispose();
}));
test("near/far crowd materials follow the label and regain their own maps on disposal", () => withCanvas(() => {
    const main = fixture(), far = fixture(); const label = createBottleVolumeLabel(main.root);
    label.update(1); label.applyTo(far.root);
    assert.equal(main.material.map, far.material.map); assert.equal(main.material.normalMap, far.material.normalMap);
    const generated = [main.material.map, main.material.normalMap, main.material.roughnessMap]; let disposed = 0;
    generated.forEach(texture => texture.addEventListener("dispose", () => disposed++));
    label.dispose(); assert.equal(disposed, 3); label.dispose(); assert.equal(disposed, 3);
    for (const f of [main, far]) { assert.equal(f.material.map, f.map); assert.equal(f.material.normalMap, f.normalMap); assert.equal(f.material.roughnessMap, f.surface); }
}));
test("unrecognized replacement models keep their original materials", () => {
    assert.equal(createBottleVolumeLabel(new THREE.Group()), null);
});
test("the supplied compressed GLB contains usable mappings for its actual volume print", async () => {
    await MeshoptDecoder.ready;
    const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
    const document = await io.read(new URL("../../public/models/laua-viin.glb", import.meta.url).pathname);
    const node = document.getRoot().listNodes().find(node => node.getName() === "LauaViinBody");
    const primitive = node.getMesh().listPrimitives()[0], geometry = new THREE.BufferGeometry();
    for (const [gltf, three] of [["POSITION", "position"], ["TEXCOORD_0", "uv"]]) {
        const a = primitive.getAttribute(gltf); geometry.setAttribute(three, new THREE.BufferAttribute(a.getArray(), a.getElementSize(), a.getNormalized()));
    }
    geometry.setIndex(new THREE.BufferAttribute(primitive.getIndices().getArray(), 1));
    const mesh = new THREE.Mesh(geometry); mesh.matrixWorld.fromArray(node.getWorldMatrix());
    const mappings = volumeLabelMappings(mesh);
    assert(mappings.length > 5 && mappings.length < 5000);
    assert(mappings.every(mapping => mapping.destination.every(p => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)));
    geometry.dispose(); mesh.material.dispose();
});
