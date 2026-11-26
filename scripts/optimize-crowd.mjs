import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, simplify, prune, meshopt, textureCompress } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { resolve } from "node:path";

const [source, name] = process.argv.slice(2);
if (!source || !["limpa", "arctic", "mahl", "vodka"].includes(name)) throw new Error("Provide the original GLB and limpa, arctic, mahl or vodka.");
const far = process.argv.includes("--far");
const output = resolve(`public/models/crowd-${name}${far ? "-far" : ""}.glb`);
if (resolve(source) === output) throw new Error("Keep the original separate.");
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder":MeshoptEncoder, "meshopt.decoder":MeshoptDecoder });
const document = await io.read(source);
await document.transform(dedup(), simplify({ simplifier:MeshoptSimplifier, ratio:far ? 0.002 : 0.25, error:far ? 0.04 : 0.0008 }),
    textureCompress({ encoder:sharp, slots:/baseColorTexture/, resize:far ? [1024,1024] : [2048,2048], targetFormat:"jpeg", quality:92 }),
    textureCompress({ encoder:sharp, slots:/normalTexture|metallicRoughnessTexture/, resize:far ? [256,256] : [1024,1024], targetFormat:"png" }),
    prune(), meshopt({ encoder:MeshoptEncoder, level:"medium" }));
await io.write(output, document);
console.log(output);
