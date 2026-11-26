import * as THREE from "three";

// Render the static crowd separately, mixing 15% soft focus into the full-resolution image.
export const createCrowdBackdrop = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) => {
    const background = scene.background;
    // Keep the white backdrop white through the final ACES tone-mapping pass.
    const clear = background instanceof THREE.Color ? background.clone().multiplyScalar(8) : background;
    const targets = Array.from({ length:3 }, () => new THREE.WebGLRenderTarget(1, 1, { type:THREE.HalfFloatType }));
    targets[0].samples = Math.min(4, renderer.capabilities.maxSamples);
    const material = new THREE.ShaderMaterial({
        uniforms:{ image:{ value:targets[0].texture }, original:{ value:targets[0].texture }, direction:{ value:new THREE.Vector2() }, strength:{ value:1 } },
        vertexShader:"varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader:`uniform sampler2D image; uniform sampler2D original; uniform vec2 direction; uniform float strength; varying vec2 vUv;
            void main(){vec4 soft=texture2D(image,vUv)*0.4;
            soft+=(texture2D(image,vUv+direction)+texture2D(image,vUv-direction))*0.24;
            soft+=(texture2D(image,vUv+direction*2.)+texture2D(image,vUv-direction*2.))*0.06;
            gl_FragColor=mix(texture2D(original,vUv),soft,strength);}`,
        depthTest:false, depthWrite:false, toneMapped:false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2), material);
    const pass = new THREE.Scene(); pass.add(quad);
    const passCamera = new THREE.Camera();
    let signature = "";
    const size = new THREE.Vector2();
    return {
        render(revision: string) {
            renderer.getDrawingBufferSize(size); camera.updateMatrixWorld(true);
            const next = `${revision}:${size.x}:${size.y}:${camera.matrixWorld.elements.join()}:${camera.projectionMatrix.elements.join()}`;
            if (next !== signature) {
                signature = next;
                targets.forEach(target => { if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y); });
                const mask = camera.layers.mask;
                scene.traverse(object => { if (object instanceof THREE.Light) object.layers.enable(1); });
                camera.layers.set(1); scene.background = clear;
                renderer.setRenderTarget(targets[0]); renderer.render(scene,camera);
                material.uniforms.image.value = targets[0].texture;
                material.uniforms.strength.value = 1;
                material.uniforms.direction.value.set(2 / size.x, 0);
                renderer.setRenderTarget(targets[1]); renderer.render(pass,passCamera);
                material.uniforms.image.value = targets[1].texture;
                material.uniforms.strength.value = 0.15;
                material.uniforms.direction.value.set(0, 2 / size.y);
                renderer.setRenderTarget(targets[2]); renderer.render(pass,passCamera);
                camera.layers.mask = mask;
                renderer.setRenderTarget(null);
            }
            scene.background = targets[2].texture;
            renderer.render(scene,camera);
        },
        dispose() { scene.background = background; targets.forEach(target => target.dispose()); quad.geometry.dispose(); material.dispose(); },
    };
};
