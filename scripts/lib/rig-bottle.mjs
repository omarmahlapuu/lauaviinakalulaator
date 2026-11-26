// Clip triangles at the cap seam, interpolating the existing UVs and normals.
// The cap gets its own origin at the cut so it can rotate and lift independently.
export const rigBottle = document => {
    const root = document.getRoot();
    if (root.listNodes().some(node => node.getName() === "LauaViinCap")) return;
    const meshes = root.listMeshes();
    if (meshes.length !== 1 || meshes[0].listPrimitives().length !== 1) {
        throw new Error("Cap rigging expects a single bottle mesh.");
    }
    const mesh = meshes[0];
    const primitive = mesh.listPrimitives()[0];
    const semantics = primitive.listSemantics();
    if (semantics.some(key => !["POSITION", "NORMAL", "TEXCOORD_0"].includes(key))) {
        throw new Error("Unexpected bottle attributes; rig this model explicitly.");
    }
    const position = primitive.getAttribute("POSITION");
    const positions = position.getArray();
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < positions.length; i += 3) {
        minY = Math.min(minY, positions[i]);
        maxY = Math.max(maxY, positions[i]);
    }
    const cut = minY + (maxY - minY) * 0.934;
    const attributes = semantics.map(semantic => {
        const accessor = primitive.getAttribute(semantic);
        if (!(accessor.getArray() instanceof Float32Array)) throw new Error("Rig the original, unquantized GLB.");
        return { semantic, accessor, stride: accessor.getElementSize(), array: accessor.getArray() };
    });
    const parts = [false, true].map(upper => ({
        upper, indices: [], attributes: attributes.map(attribute => Array.from(attribute.array)),
        count: position.getCount(),
    }));
    const sourceIndices = primitive.getIndices()?.getArray() ?? Uint32Array.from({ length: position.getCount() }, (_, i) => i);
    const vertex = index => attributes.map(attribute => Array.from(attribute.array.subarray(index * attribute.stride, (index + 1) * attribute.stride)));
    const append = (part, values) => {
        const index = part.count++;
        values.forEach((value, attributeIndex) => part.attributes[attributeIndex].push(...value));
        return index;
    };
    const interpolate = (a, b, t) => a.map((values, attributeIndex) => {
        const output = values.map((value, i) => value + (b[attributeIndex][i] - value) * t);
        if (attributes[attributeIndex].semantic === "NORMAL") {
            const length = Math.hypot(...output) || 1;
            return output.map(value => value / length);
        }
        return output;
    });
    for (let i = 0; i < sourceIndices.length; i += 3) {
        const triangle = [sourceIndices[i], sourceIndices[i + 1], sourceIndices[i + 2]];
        const heights = triangle.map(index => positions[index * 3 + 1]);
        for (const part of parts) {
            const inside = height => part.upper ? height >= cut : height <= cut;
            if (heights.every(inside)) { part.indices.push(...triangle); continue; }
            if (heights.every(height => !inside(height))) continue;
            const polygon = [];
            for (let edge = 0; edge < 3; edge++) {
                const next = (edge + 1) % 3;
                const a = triangle[edge], b = triangle[next];
                const aInside = inside(heights[edge]), bInside = inside(heights[next]);
                if (aInside) polygon.push(a);
                if (aInside !== bInside) {
                    const t = (cut - heights[edge]) / (heights[next] - heights[edge]);
                    polygon.push(append(part, interpolate(vertex(a), vertex(b), t)));
                }
            }
            for (let corner = 1; corner < polygon.length - 1; corner++) part.indices.push(polygon[0], polygon[corner], polygon[corner + 1]);
        }
    }
    const buffer = root.listBuffers()[0];
    const makePrimitive = part => {
        const result = document.createPrimitive().setMode(primitive.getMode()).setMaterial(primitive.getMaterial());
        result.setIndices(document.createAccessor().setType("SCALAR").setArray(new Uint32Array(part.indices)).setBuffer(buffer));
        attributes.forEach((attribute, i) => {
            const array = new Float32Array(part.attributes[i]);
            if (part.upper && attribute.semantic === "POSITION") {
                for (let j = 1; j < array.length; j += 3) array[j] -= cut;
            }
            result.setAttribute(attribute.semantic, document.createAccessor().setType(attribute.accessor.getType()).setArray(array).setBuffer(buffer));
        });
        return result;
    };
    const bodyPrimitive = makePrimitive(parts[0]), capPrimitive = makePrimitive(parts[1]);
    mesh.setName("LauaViinBody").removePrimitive(primitive).addPrimitive(bodyPrimitive);
    primitive.dispose();
    const bodyNode = root.listNodes().find(node => node.getMesh() === mesh);
    if (!bodyNode) throw new Error("Bottle node not found");
    bodyNode.setName("LauaViinBody");
    const capMesh = document.createMesh("LauaViinCap").addPrimitive(capPrimitive);
    const capNode = document.createNode("LauaViinCap").setMesh(capMesh).setTranslation([0, cut, 0]);
    for (const scene of root.listScenes()) {
        if (scene.listChildren().includes(bodyNode)) scene.addChild(capNode);
    }
    console.log(`Rigged cap at ${cut.toFixed(4)}; ${parts[1].indices.length / 3} cap triangles before optimization.`);
};
