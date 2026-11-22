// The world assembled: plan, content, city meshes, sky, weather, water, landmarks, and
// the questions everything else asks of it (how high is the ground here, what is in my
// way, which district is this).

import * as THREE from 'three';
import { Plan, D, DISTRICTS, LAKE } from './plan.js';
import { populate } from './lots.js';
import { City } from './city.js';
import { Sky, Weather } from './sky.js';
import { Water } from './water.js';
import { Landmarks, prepareLandmarks } from './landmarks.js';
import { Rain } from './rain.js';
import { pbrSky } from './pbr/hooks.js';

const yieldFrame = () => new Promise((r) => setTimeout(r, 0));

export class World {
    constructor(renderer, scene, quality, seed = 1) {
        this.renderer = renderer;
        this.scene = scene;
        this.quality = quality;
        this.seed = seed;
        this.time = 0;
        this._n = new THREE.Vector3();
    }

    async build(progress) {
        const t0 = performance.now();
        const steps = [];
        const mark = (name) => { steps.push(`${name} ${(performance.now() - t0).toFixed(0)}ms`); };
        progress(0.05, 'Shaping the island');
        await yieldFrame();
        this.plan = new Plan(this.seed);
        this.plan.build();
        mark('plan');
        progress(0.2, 'Laying out the streets and the blocks');
        await yieldFrame();
        this.content = populate(this.plan, this.seed, { treeDensity: this.quality.name === 'low' ? 0.55 : 1 });
        prepareLandmarks(this.content, this.plan);
        mark('content');
        progress(0.35, 'Painting facades, signs and roads');
        await yieldFrame();
        this.city = new City(this.plan, this.content, this.renderer, this.scene, this.quality);
        const prog = { textures: [0.5, 'Building the ground'], ground: [0.6, 'Raising the buildings'], buildings: [0.7, 'Roofs, tanks and containers'], details: [0.8, 'Planting trees'], streets: [0.88, 'Street lamps and signs'] };
        this.city.build((k) => { if (prog[k]) progress(prog[k][0], prog[k][1]); });
        mark('city');
        await yieldFrame();
        this.sky = new Sky(this.scene, this.quality);
        pbrSky(this.sky);
        this.weather = new Weather();
        this.water = new Water(this.plan, this.scene, this.sky.uniforms, this.quality);
        this.landmarks = new Landmarks(this.scene, this.content, this.plan);
        this.rain = new Rain(this.scene, { low: 2500, medium: 5000, high: 8000, ultra: 12000 }[this.quality.name] || 6000);
        this.lastCam = new THREE.Vector3();
        this.weather.onLightning = () => {
            const d = this.rain.strike(this.lastCam);
            if (this.onThunder) this.onThunder(d);
        };
        this.colliders = this.city.colliders;
        this.platforms = this.content.platforms || [];
        mark('sky+water+landmarks');
        progress(0.95, 'Opening the harbour');
        await yieldFrame();
        this.buildLog = steps;
        return this;
    }

    // Ground height under (x, z) for something at height y (platforms like the pier
    // count when they are not far above y).
    groundAt(x, z, y = 1e9) {
        let h = this.plan.heightAt(x, z);
        for (const p of this.platforms) {
            if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
            const t = (z - p.z0) / (p.z1 - p.z0);
            const ph = p.y0 + (p.y1 - p.y0) * t;
            if (ph > h && ph < y + 1.2) h = ph;
        }
        return h;
    }
    normalAt(x, z, out, y = 1e9) {
        const e = 1.5;
        const hx = this.groundAt(x + e, z, y) - this.groundAt(x - e, z, y);
        const hz = this.groundAt(x, z + e, y) - this.groundAt(x, z - e, y);
        return out.set(-hx, 2 * e, -hz).normalize();
    }
    waterLevelAt(x, z) {
        const dx = x - LAKE.x, dz = z - LAKE.z;
        if (dx * dx + dz * dz < (LAKE.r + 20) ** 2) return LAKE.level;
        return 0;
    }
    districtName(x, z) {
        const d = this.plan.districtNear(x, z);
        if (d === D.SEA) return 'Port Meridian Bay';
        return DISTRICTS[d].name;
    }

    update(dt, camPos, hour, quality) {
        const P = this.perf;
        let pt = P ? P.now() : 0;
        this.time += dt;
        this.sky.setHour(hour);
        this.weather.update(dt);
        this.sky.update(dt, this.time, this.weather, camPos, quality);
        if (P) pt = P.lap('sky', pt);
        this.water.update(dt, this.time, camPos, this.sky, this.weather);
        if (P) pt = P.lap('water', pt);
        this.city.update(dt, camPos, this.sky, this.weather);
        if (P) pt = P.lap('city', pt);
        this.landmarks.update(dt, this.time, hour, this.sky.dusk);
        this.lastCam.copy(camPos);
        this.rain.update(dt, this.time, camPos, this.weather, 1 - this.sky.night * 0.8);
        if (P) pt = P.lap('landmarks and rain', pt);
        this.sky.updateEnvironment(this.renderer, this.scene, dt, false, this.weather.id);
        if (P) P.lap('reflection probe', pt);
    }
}
