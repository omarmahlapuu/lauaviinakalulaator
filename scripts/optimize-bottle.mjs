import { stat, writeFile, rename, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { dedup, meshopt, prune, simplify, textureCompress } from "@gltf-transform/functions";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { rigBottle } from "./lib/rig-bottle.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const input = process.argv[2];
if (!input) throw new Error("Usage: npm run optimize:bottle -- /path/to/source.glb");
const source = resolve(input);
const output = resolve(root, "public/models/laua-viin.glb");
if (source === output) throw new Error("Use the original source file; the web copy must be a different file.");

await MeshoptEncoder.ready;
const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const document = await io.read(source);
const triangles = () => document.getRoot().listMeshes().reduce((total, mesh) =>
    total + mesh.listPrimitives().reduce((count, primitive) => count + (primitive.getIndices()?.getCount() ?? primitive.getAttribute("POSITION").getCount()) / 3, 0), 0);
const originalTriangles = triangles();
rigBottle(document);
await document.transform(
    dedup(),
    simplify({ simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.0008, lockBorder: true }),
    textureCompress({ encoder: sharp, slots: /baseColorTexture/, resize: [2048, 2048], targetFormat: "jpeg", quality: 92, chromaSubsampling: "4:4:4" }),
    textureCompress({ encoder: sharp, slots: /normalTexture/, resize: [2048, 2048], targetFormat: "png" }),
    textureCompress({ encoder: sharp, slots: /metallicRoughnessTexture/, resize: [1024, 1024], targetFormat: "png" }),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 14, quantizeNormal: 12, quantizeTexcoord: 14 }),
);
const binary = await io.writeBinary(document);
await mkdir(dirname(output), { recursive: true });
await writeFile(output + ".tmp", binary);
await rename(output + ".tmp", output);
console.log(JSON.stringify({
    sourceBytes: (await stat(source)).size,
    outputBytes: binary.byteLength,
    originalTriangles,
    webTriangles: triangles(),
    textures: document.getRoot().listTextures().map(texture => ({ size: texture.getSize(), format: texture.getMimeType() })),
    output,
}, null, 2));
