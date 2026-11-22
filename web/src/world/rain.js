// Rain: thousands of streaks that fall in a box round the camera, moved entirely in the
// vertex shader (no work for the processor per drop), slanted by the wind. Splashes
// flicker on the ground below. A lightning bolt now and then in storms.

import * as THREE from 'three';

export class Rain {
    constructor(scene, count) {
        this.count = count;
        const cap = Math.max(count, 12000);   // room for the ultra count, so quality can change in play
        const geo = new THREE.InstancedBufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
        const seeds = new Float32Array(cap * 4);
        for (let i = 0; i < cap; i++) { seeds[i * 4] = Math.random(); seeds[i * 4 + 1] = Math.random(); seeds[i * 4 + 2] = Math.random(); seeds[i * 4 + 3] = Math.random(); }
        geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
        geo.instanceCount = 0;
        this.uniforms = {
            uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(2, 1) },
            uAmount: { value: 0 }, uColor: { value: new THREE.Color(0.7, 0.75, 0.8) }, uCamVel: { value: new THREE.Vector3() },
        };
        this.mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: /* glsl */`
                attribute vec4 aSeed;
                uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; uniform vec3 uCamVel;
                varying float vA; varying float vY;
                const vec3 BOX = vec3(36.0, 26.0, 36.0);
                void main() {
                    float speed = 11.0 + aSeed.w * 4.0;
                    vec3 p = aSeed.xyz * BOX;
                    p.y -= uTime * speed;
                    p.xz += uWind * uTime * 0.6;
                    p = mod(p - uCam + BOX * 0.5, BOX) - BOX * 0.5 + uCam;
                    vec3 vel = vec3(uWind.x * 0.6, -speed, uWind.y * 0.6) - uCamVel * 0.5;
                    vec3 dir = normalize(vel);
                    float len = 1.1 + aSeed.w * 0.7;
                    vec3 toCam = normalize(cameraPosition - p);
                    vec3 side = normalize(cross(dir, toCam)) * 0.018 * (1.0 + length(cameraPosition - p) * 0.04);
                    vec3 wp = p + side * position.x * 2.0 - dir * position.y * len;
                    vA = (1.0 - position.y) * 0.9 + 0.1;
                    vY = position.y;
                    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
                }`,
            fragmentShader: /* glsl */`
                uniform vec3 uColor; uniform float uAmount;
                varying float vA; varying float vY;
                void main() { gl_FragColor = vec4(uColor, 0.5 * vA * uAmount); }`,
            transparent: true,
            depthWrite: false,
            fog: false,
            // the streak is turned to face the camera in the shader and its winding
            // depends on the fall direction: draw both sides
            side: THREE.DoubleSide,
        });
        this.mesh = new THREE.Mesh(geo, this.mat);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 8;
        scene.add(this.mesh);
        this.geo = geo;
        // lightning bolt
        this.bolt = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 1, fog: false, toneMapped: false }));
        this.bolt.frustumCulled = false;
        this.bolt.visible = false;
        scene.add(this.bolt);
        this.boltT = 0;
        this.lastCam = new THREE.Vector3();
    }

    strike(camPos) {
        const pts = [];
        const a = Math.random() * Math.PI * 2, d = 400 + Math.random() * 700;
        let x = camPos.x + Math.cos(a) * d, z = camPos.z + Math.sin(a) * d, y = 420;
        while (y > 5) {
            const nx = x + (Math.random() - 0.5) * 40, nz = z + (Math.random() - 0.5) * 40, ny = y - 20 - Math.random() * 30;
            pts.push(x, y, z, nx, ny, nz);
            if (Math.random() < 0.25) {
                const bx = nx + (Math.random() - 0.5) * 60, bz = nz + (Math.random() - 0.5) * 60;
                pts.push(nx, ny, nz, bx, ny - 40, bz);
            }
            x = nx; y = ny; z = nz;
        }
        this.bolt.geometry.dispose();
        this.bolt.geometry = new THREE.BufferGeometry();
        this.bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        this.bolt.visible = true;
        this.boltT = 0.25;
        return d;
    }

    update(dt, time, camPos, weather, light) {
        const amt = weather.rain;
        this.geo.instanceCount = amt > 0.02 ? Math.floor(this.count * Math.min(1, amt * 1.2)) : 0;
        this.mesh.visible = amt > 0.02;
        const u = this.uniforms;
        u.uTime.value = time;
        u.uCam.value.copy(camPos);
        u.uAmount.value = Math.min(1, amt * 1.5);
        u.uWind.value.set(weather.wind * 6, weather.wind * 3);
        if (dt > 0) u.uCamVel.value.copy(camPos).sub(this.lastCam).divideScalar(dt).clampLength(0, 40);
        this.lastCam.copy(camPos);
        u.uColor.value.setRGB(0.62, 0.68, 0.76).multiplyScalar(0.3 + 0.7 * light);
        if (this.boltT > 0) { this.boltT -= dt; this.bolt.material.opacity = Math.max(0, this.boltT * 4); if (this.boltT <= 0) this.bolt.visible = false; }
    }
}
