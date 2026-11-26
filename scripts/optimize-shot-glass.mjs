import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, simplify, prune, meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";

if (!process.argv[2]) throw new Error("Provide the original shot glass GLB path.");
const output = resolve("public/models/shot-glass.glb");
if (resolve(process.argv[2]) === output) throw new Error("Keep the original separate from the web copy.");
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const document = await io.read(process.argv[2]);
const material = document.createMaterial("Clear glass").setMetallicFactor(0).setRoughnessFactor(0.06);
document.getRoot().listMeshes().forEach(mesh => mesh.listPrimitives().forEach(primitive => primitive.setMaterial(material)));
await document.transform(dedup(), simplify({ simplifier:MeshoptSimplifier, ratio:0.22, error:0.0004, lockBorder:true }), prune(), meshopt({ encoder:MeshoptEncoder, level:"medium" }));
await mkdir(resolve("public/models"), { recursive:true });
await io.write(output, document);
console.log(`Optimized shot glass: ${output}`);
