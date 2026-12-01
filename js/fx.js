// Visual Effects (FX) Engine for Persian Nut Sort Game

class FXManager {
    constructor(scene, qualityParams) {
        this.scene = scene;
        this.quality = qualityParams || (window.DeviceProfile ? window.DeviceProfile.params : {
            fx: { trailPoolSize: 120, confettiCount: 150, spiralStars: 30, spiralGlow: true }
        });
        this.activeSpirals = new Map(); // boltIndex -> { mesh, stars, rotationSpeed }
        this.confettiParticles = [];
        this.clock = new THREE.Clock();

        this.particleTexture = this.generateStarTexture();

        // Pre-allocated trail particle pool (no per-frame geometry/material allocation)
        this.trailPool = [];
        this.trailCursor = 0;
        const poolSize = this.quality.fx.trailPoolSize;
        for (let i = 0; i < poolSize; i++) {
            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
            const mat = new THREE.PointsMaterial({
                size: 0.28,
                color: 0xa55eea,
                map: this.particleTexture,
                transparent: true,
                opacity: 0.9,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            const points = new THREE.Points(geom, mat);
            points.visible = false;
            points.frustumCulled = false;
            this.scene.add(points);
            this.trailPool.push({
                points: points,
                geom: geom,
                mat: mat,
                life: 0,
                velocity: new THREE.Vector3()
            });
        }

        // Shared confetti resources (one geometry, one material per color)
        this.confettiGeometry = new THREE.PlaneGeometry(0.12, 0.12);
        this.confettiMaterials = [0x00d2d3, 0xf1c40f, 0xee5253, 0x2e86de, 0x10ac84, 0x8854d0]
            .map(color => new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide }));
    }

    generateStarTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');

        const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
        grad.addColorStop(0.3, 'rgba(255, 230, 150, 0.8)');
        grad.addColorStop(0.7, 'rgba(255, 200, 50, 0.2)');
        grad.addColorStop(1, 'rgba(255, 200, 50, 0)');

        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 64, 64);

        // 8-point Persian star sparkle
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(32, 4); ctx.lineTo(32, 60);
        ctx.moveTo(4, 32); ctx.lineTo(60, 32);
        ctx.stroke();

        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(12, 12); ctx.lineTo(52, 52);
        ctx.moveTo(52, 12); ctx.lineTo(12, 52);
        ctx.stroke();

        return new THREE.CanvasTexture(canvas);
    }

    // Create the iconic glowing spiral ribbon around a completed bolt (matching shot_01.webp)
    createCompletedSpiral(boltIndex, worldPos, colorHex = 0xffd32a) {
        if (this.activeSpirals.has(boltIndex)) return;

        const group = new THREE.Group();
        group.position.copy(worldPos);

        // 1. Generate Helical Ribbon Curve
        const points = [];
        const turns = 2.5;
        const height = 2.4;
        const radius = 0.85;
        const count = 90;

        for (let i = 0; i <= count; i++) {
            const t = i / count;
            const angle = t * Math.PI * 2 * turns;
            const x = radius * Math.cos(angle);
            const z = radius * Math.sin(angle);
            const y = 0.35 + t * height;
            points.push(new THREE.Vector3(x, y, z));
        }

        const curve = new THREE.CatmullRomCurve3(points);
        const tubeGeom = new THREE.TubeGeometry(curve, 80, 0.055, 8, false);
        const tubeMat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending
        });
        const spiralMesh = new THREE.Mesh(tubeGeom, tubeMat);
        group.add(spiralMesh);

        // Secondary glow ribbon (skipped on LOW tier)
        let glowMesh = null;
        if (this.quality.fx.spiralGlow) {
            const tubeGeom2 = new THREE.TubeGeometry(curve, 80, 0.09, 8, false);
            const tubeMat2 = new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0.4,
                blending: THREE.AdditiveBlending
            });
            glowMesh = new THREE.Mesh(tubeGeom2, tubeMat2);
            group.add(glowMesh);
        }

        // 2. Sparkle Star Particle Halo
        const starCount = this.quality.fx.spiralStars;
        const starGeom = new THREE.BufferGeometry();
        const positions = new Float32Array(starCount * 3);
        const scales = new Float32Array(starCount);

        for (let i = 0; i < starCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const r = 0.65 + Math.random() * 0.45;
            positions[i * 3] = r * Math.cos(angle);
            positions[i * 3 + 1] = 0.4 + Math.random() * 2.3;
            positions[i * 3 + 2] = r * Math.sin(angle);
            scales[i] = 0.15 + Math.random() * 0.25;
        }

        starGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const starMat = new THREE.PointsMaterial({
            size: 0.28,
            map: this.particleTexture,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const starsMesh = new THREE.Points(starGeom, starMat);
        group.add(starsMesh);

        this.scene.add(group);
        this.activeSpirals.set(boltIndex, {
            group: group,
            spiralMesh: spiralMesh,
            glowMesh: glowMesh,
            starsMesh: starsMesh,
            rotSpeed: 2.2,
            birthTime: performance.now()
        });
    }

    removeCompletedSpiral(boltIndex) {
        if (!this.activeSpirals.has(boltIndex)) return;
        const item = this.activeSpirals.get(boltIndex);
        this.scene.remove(item.group);
        this.activeSpirals.delete(boltIndex);
    }

    clearAllSpirals() {
        this.activeSpirals.forEach(item => {
            this.scene.remove(item.group);
        });
        this.activeSpirals.clear();
    }

    // Spawn flight trail particle behind flying nut (like shot_01.webp violet trail)
    // Uses the pre-allocated pool — zero geometry/material allocation per call.
    spawnTrailParticle(pos, colorHex = 0xa55eea) {
        // Recycle a dead slot; fall back to round-robin over the oldest slot
        let slot = null;
        for (let i = 0; i < this.trailPool.length; i++) {
            const candidate = this.trailPool[this.trailCursor];
            this.trailCursor = (this.trailCursor + 1) % this.trailPool.length;
            if (candidate.life <= 0) { slot = candidate; break; }
        }
        if (!slot) return;

        slot.mat.color.setHex(colorHex);
        const posAttr = slot.geom.attributes.position;
        posAttr.setXYZ(0, pos.x, pos.y, pos.z);
        posAttr.needsUpdate = true;
        slot.points.visible = true;
        slot.mat.opacity = 0.9;
        slot.mat.size = 0.28;
        slot.life = 1.0;
        slot.decay = 2.4; // disappears in ~0.4s
        slot.velocity.set(
            (Math.random() - 0.5) * 0.2,
            (Math.random() - 0.5) * 0.2,
            (Math.random() - 0.5) * 0.2
        );
    }

    // Confetti celebration for victory
    spawnVictoryConfetti() {
        const count = this.quality.fx.confettiCount;

        for (let i = 0; i < count; i++) {
            const mat = this.confettiMaterials[Math.floor(Math.random() * this.confettiMaterials.length)];
            const mesh = new THREE.Mesh(this.confettiGeometry, mat);

            mesh.position.set(
                (Math.random() - 0.5) * 8,
                3.5 + Math.random() * 2,
                (Math.random() - 0.5) * 3
            );

            this.scene.add(mesh);
            this.confettiParticles.push({
                mesh: mesh,
                vel: new THREE.Vector3(
                    (Math.random() - 0.5) * 3,
                    1 + Math.random() * 3,
                    (Math.random() - 0.5) * 2
                ),
                rotVel: new THREE.Vector3(
                    Math.random() * 8,
                    Math.random() * 8,
                    Math.random() * 8
                ),
                life: 3.5
            });
        }
    }

    // Per-frame update loop
    update(delta) {
        // Animate completed spirals
        const now = performance.now();
        this.activeSpirals.forEach(item => {
            item.group.rotation.y += item.rotSpeed * delta;
            // Pulsing opacity
            const pulse = 0.7 + 0.3 * Math.sin(now * 0.005);
            item.spiralMesh.material.opacity = pulse;
            if (item.glowMesh) {
                item.glowMesh.material.opacity = pulse * 0.5;
            }

            // Float stars slightly
            const positions = item.starsMesh.geometry.attributes.position.array;
            for (let i = 1; i < positions.length; i += 3) {
                positions[i] += delta * 0.3;
                if (positions[i] > 2.8) positions[i] = 0.4;
            }
            item.starsMesh.geometry.attributes.position.needsUpdate = true;
        });

        // Animate pooled trail particles
        for (let i = 0; i < this.trailPool.length; i++) {
            const p = this.trailPool[i];
            if (p.life <= 0) continue;
            p.life -= p.decay * delta;
            if (p.life <= 0) {
                p.points.visible = false;
            } else {
                p.points.position.addScaledVector(p.velocity, delta);
                p.mat.opacity = p.life * 0.9;
                p.mat.size = 0.28 * (1 + (1 - p.life) * 0.8);
            }
        }

        // Animate victory confetti
        for (let i = this.confettiParticles.length - 1; i >= 0; i--) {
            const c = this.confettiParticles[i];
            c.life -= delta;
            if (c.life <= 0) {
                this.scene.remove(c.mesh); // geometry/material are shared — never disposed here
                this.confettiParticles.splice(i, 1);
            } else {
                c.vel.y -= 9.8 * delta; // Gravity
                c.mesh.position.addScaledVector(c.vel, delta);
                c.mesh.rotation.x += c.rotVel.x * delta;
                c.mesh.rotation.y += c.rotVel.y * delta;
                c.mesh.rotation.z += c.rotVel.z * delta;

                if (c.mesh.position.y < -0.1) {
                    c.mesh.position.y = -0.1;
                    c.vel.set(0, 0, 0);
                }
            }
        }
    }
}

window.FXManager = FXManager;
