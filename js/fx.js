// Visual Effects (FX) Engine for Persian Nut Sort Game
// Batched 1-draw-call trail points + 1-draw-call InstancedMesh confetti + clean GPU disposal.

class FXManager {
    constructor(scene, qualityParams) {
        this.scene = scene;
        this.quality = qualityParams || (window.DeviceProfile ? window.DeviceProfile.params : {
            fx: { trailPoolSize: 120, confettiCount: 140, spiralStars: 28, spiralGlow: true }
        });
        this.activeSpirals = new Map(); // boltIndex -> { group, spiralMesh, glowMesh, starsMesh, rotSpeed, birthTime }
        this.clock = new THREE.Clock();

        this.particleTexture = this.generateStarTexture();

        // 1. Single-Draw-Call Batched Trail Particle System (replaces 80-120 individual THREE.Points)
        this.trailPoolSize = this.quality.fx.trailPoolSize;
        this.trailCursor = 0;
        this.activeTrailCount = 0;
        this.trailPositions = new Float32Array(this.trailPoolSize * 3);
        this.trailColors = new Float32Array(this.trailPoolSize * 3);
        this.trailMeta = [];

        for (let i = 0; i < this.trailPoolSize; i++) {
            this.trailPositions[i * 3] = 0;
            this.trailPositions[i * 3 + 1] = -9999;
            this.trailPositions[i * 3 + 2] = 0;
            this.trailColors[i * 3] = 0;
            this.trailColors[i * 3 + 1] = 0;
            this.trailColors[i * 3 + 2] = 0;
            this.trailMeta.push({
                life: 0,
                decay: 2.4,
                r: 1, g: 1, b: 1,
                vx: 0, vy: 0, vz: 0
            });
        }

        const trailGeom = new THREE.BufferGeometry();
        trailGeom.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
        trailGeom.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 3));

        const trailMat = new THREE.PointsMaterial({
            size: 0.30,
            map: this.particleTexture,
            vertexColors: true,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.trailPoints = new THREE.Points(trailGeom, trailMat);
        this.trailPoints.visible = false;
        this.trailPoints.frustumCulled = false;
        this.scene.add(this.trailPoints);

        // 2. Single-Draw-Call InstancedMesh Victory Confetti (replaces 60-150 separate THREE.Mesh)
        this.confettiMax = this.quality.fx.confettiCount;
        this.confettiGeometry = new THREE.PlaneGeometry(0.12, 0.12);
        this.confettiMaterial = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            side: THREE.DoubleSide
        });
        this.confettiPalette = [0x00d2d3, 0xf1c40f, 0xee5253, 0x2e86de, 0x10ac84, 0x8854d0]
            .map(hex => new THREE.Color(hex).convertSRGBToLinear());

        this.confettiMesh = new THREE.InstancedMesh(this.confettiGeometry, this.confettiMaterial, this.confettiMax);
        this.confettiMesh.visible = false;
        this.confettiMesh.frustumCulled = false;
        this.scene.add(this.confettiMesh);

        this.confettiData = [];
        this.confettiActive = false;
        this._dummy = new THREE.Object3D();
        this._tmpColor = new THREE.Color();
    }

    hasActiveFastFX() {
        return this.activeTrailCount > 0 || this.confettiActive;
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

    // Create glowing spiral ribbon around a completed bolt
    createCompletedSpiral(boltIndex, worldPos, colorHex = 0xffd32a) {
        if (this.activeSpirals.has(boltIndex)) return;

        const group = new THREE.Group();
        group.position.copy(worldPos);

        const points = [];
        const turns = 2.5;
        const height = 2.4;
        const radius = 0.85;
        const count = 64;

        for (let i = 0; i <= count; i++) {
            const t = i / count;
            const angle = t * Math.PI * 2 * turns;
            points.push(new THREE.Vector3(
                radius * Math.cos(angle),
                0.35 + t * height,
                radius * Math.sin(angle)
            ));
        }

        const curve = new THREE.CatmullRomCurve3(points);
        const tubeGeom = new THREE.TubeGeometry(curve, 56, 0.052, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(colorHex).convertSRGBToLinear(),
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending
        });
        const spiralMesh = new THREE.Mesh(tubeGeom, tubeMat);
        group.add(spiralMesh);

        // Secondary glow ribbon (skipped on LOW tier)
        let glowMesh = null;
        if (this.quality.fx.spiralGlow) {
            const tubeGeom2 = new THREE.TubeGeometry(curve, 56, 0.085, 6, false);
            const tubeMat2 = new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0.35,
                blending: THREE.AdditiveBlending
            });
            glowMesh = new THREE.Mesh(tubeGeom2, tubeMat2);
            group.add(glowMesh);
        }

        // Sparkle Star Particle Halo
        const starCount = this.quality.fx.spiralStars;
        const starGeom = new THREE.BufferGeometry();
        const positions = new Float32Array(starCount * 3);

        for (let i = 0; i < starCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const r = 0.65 + Math.random() * 0.45;
            positions[i * 3] = r * Math.cos(angle);
            positions[i * 3 + 1] = 0.4 + Math.random() * 2.3;
            positions[i * 3 + 2] = r * Math.sin(angle);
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
            group,
            spiralMesh,
            glowMesh,
            starsMesh,
            rotSpeed: 2.2,
            birthTime: performance.now()
        });
    }

    _disposeSpiralItem(item) {
        if (!item) return;
        this.scene.remove(item.group);
        if (item.spiralMesh) {
            item.spiralMesh.geometry.dispose();
            item.spiralMesh.material.dispose();
        }
        if (item.glowMesh) {
            item.glowMesh.geometry.dispose();
            item.glowMesh.material.dispose();
        }
        if (item.starsMesh) {
            item.starsMesh.geometry.dispose();
            item.starsMesh.material.dispose();
        }
    }

    removeCompletedSpiral(boltIndex) {
        if (!this.activeSpirals.has(boltIndex)) return;
        this._disposeSpiralItem(this.activeSpirals.get(boltIndex));
        this.activeSpirals.delete(boltIndex);
    }

    clearAllSpirals() {
        this.activeSpirals.forEach(item => this._disposeSpiralItem(item));
        this.activeSpirals.clear();
    }

    clearConfetti() {
        this.confettiData.length = 0;
        this.confettiActive = false;
        this.confettiMesh.visible = false;
    }

    // Spawn flight trail particle into the single batched THREE.Points buffer
    spawnTrailParticle(pos, colorHex = 0xa55eea) {
        let slotIdx = -1;
        for (let i = 0; i < this.trailPoolSize; i++) {
            const candidate = this.trailCursor;
            this.trailCursor = (this.trailCursor + 1) % this.trailPoolSize;
            if (this.trailMeta[candidate].life <= 0) {
                slotIdx = candidate;
                break;
            }
        }
        if (slotIdx === -1) return;

        this._tmpColor.setHex(colorHex).convertSRGBToLinear();
        const m = this.trailMeta[slotIdx];
        m.life = 1.0;
        m.decay = 2.4;
        m.r = this._tmpColor.r;
        m.g = this._tmpColor.g;
        m.b = this._tmpColor.b;
        m.vx = (Math.random() - 0.5) * 0.2;
        m.vy = (Math.random() - 0.5) * 0.2;
        m.vz = (Math.random() - 0.5) * 0.2;

        const base = slotIdx * 3;
        this.trailPositions[base] = pos.x;
        this.trailPositions[base + 1] = pos.y;
        this.trailPositions[base + 2] = pos.z;
        this.trailColors[base] = m.r;
        this.trailColors[base + 1] = m.g;
        this.trailColors[base + 2] = m.b;

        this.activeTrailCount++;
        this.trailPoints.visible = true;
        this.trailPoints.geometry.attributes.position.needsUpdate = true;
        this.trailPoints.geometry.attributes.color.needsUpdate = true;
    }

    // Single-draw-call instanced confetti celebration for victory
    spawnVictoryConfetti() {
        this.confettiData.length = 0;
        const dummy = this._dummy;

        for (let i = 0; i < this.confettiMax; i++) {
            const px = (Math.random() - 0.5) * 8;
            const py = 3.5 + Math.random() * 2;
            const pz = (Math.random() - 0.5) * 3;

            this.confettiData.push({
                x: px, y: py, z: pz,
                vx: (Math.random() - 0.5) * 3,
                vy: 1 + Math.random() * 3,
                vz: (Math.random() - 0.5) * 2,
                rx: Math.random() * Math.PI,
                ry: Math.random() * Math.PI,
                rz: Math.random() * Math.PI,
                vrx: Math.random() * 8,
                vry: Math.random() * 8,
                vrz: Math.random() * 8,
                life: 3.5
            });

            dummy.position.set(px, py, pz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            this.confettiMesh.setMatrixAt(i, dummy.matrix);

            const col = this.confettiPalette[i % this.confettiPalette.length];
            if (typeof this.confettiMesh.setColorAt === 'function') {
                this.confettiMesh.setColorAt(i, col);
            }
        }

        this.confettiMesh.instanceMatrix.needsUpdate = true;
        if (this.confettiMesh.instanceColor) {
            this.confettiMesh.instanceColor.needsUpdate = true;
        }
        this.confettiMesh.visible = true;
        this.confettiActive = true;
    }

    // Per-frame update loop
    update(delta) {
        // 1. Animate completed spirals
        if (this.activeSpirals.size > 0) {
            const now = performance.now();
            const pulse = 0.7 + 0.3 * Math.sin(now * 0.005);
            this.activeSpirals.forEach(item => {
                item.group.rotation.y += item.rotSpeed * delta;
                item.spiralMesh.material.opacity = pulse;
                if (item.glowMesh) {
                    item.glowMesh.material.opacity = pulse * 0.45;
                }

                const positions = item.starsMesh.geometry.attributes.position.array;
                for (let i = 1; i < positions.length; i += 3) {
                    positions[i] += delta * 0.3;
                    if (positions[i] > 2.8) positions[i] = 0.4;
                }
                item.starsMesh.geometry.attributes.position.needsUpdate = true;
            });
        }

        // 2. Animate single-draw-call batched trail particles
        if (this.activeTrailCount > 0) {
            let stillAlive = 0;
            for (let i = 0; i < this.trailPoolSize; i++) {
                const m = this.trailMeta[i];
                if (m.life <= 0) continue;

                m.life -= m.decay * delta;
                const base = i * 3;
                if (m.life <= 0) {
                    m.life = 0;
                    this.trailPositions[base + 1] = -9999;
                    this.trailColors[base] = 0;
                    this.trailColors[base + 1] = 0;
                    this.trailColors[base + 2] = 0;
                } else {
                    stillAlive++;
                    this.trailPositions[base] += m.vx * delta;
                    this.trailPositions[base + 1] += m.vy * delta;
                    this.trailPositions[base + 2] += m.vz * delta;
                    this.trailColors[base] = m.r * m.life;
                    this.trailColors[base + 1] = m.g * m.life;
                    this.trailColors[base + 2] = m.b * m.life;
                }
            }
            this.activeTrailCount = stillAlive;
            this.trailPoints.visible = stillAlive > 0;
            this.trailPoints.geometry.attributes.position.needsUpdate = true;
            this.trailPoints.geometry.attributes.color.needsUpdate = true;
        }

        // 3. Animate single-draw-call instanced victory confetti
        if (this.confettiActive) {
            let alive = 0;
            const dummy = this._dummy;
            for (let i = 0; i < this.confettiData.length; i++) {
                const c = this.confettiData[i];
                if (c.life <= 0) {
                    dummy.position.set(0, -9999, 0);
                    dummy.scale.set(0, 0, 0);
                    dummy.updateMatrix();
                    this.confettiMesh.setMatrixAt(i, dummy.matrix);
                    continue;
                }
                c.life -= delta;
                if (c.life <= 0) {
                    dummy.position.set(0, -9999, 0);
                    dummy.scale.set(0, 0, 0);
                    dummy.updateMatrix();
                    this.confettiMesh.setMatrixAt(i, dummy.matrix);
                } else {
                    alive++;
                    c.vy -= 9.8 * delta;
                    c.x += c.vx * delta;
                    c.y += c.vy * delta;
                    c.z += c.vz * delta;
                    if (c.y < -0.1) {
                        c.y = -0.1;
                        c.vx = 0; c.vy = 0; c.vz = 0;
                    }
                    c.rx += c.vrx * delta;
                    c.ry += c.vry * delta;
                    c.rz += c.vrz * delta;

                    dummy.position.set(c.x, c.y, c.z);
                    dummy.rotation.set(c.rx, c.ry, c.rz);
                    dummy.scale.set(1, 1, 1);
                    dummy.updateMatrix();
                    this.confettiMesh.setMatrixAt(i, dummy.matrix);
                }
            }
            this.confettiMesh.instanceMatrix.needsUpdate = true;
            if (alive === 0) {
                this.confettiActive = false;
                this.confettiMesh.visible = false;
            }
        }
    }
}

window.FXManager = FXManager;
