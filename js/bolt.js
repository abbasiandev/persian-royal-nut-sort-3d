// Ultra-Realistic 3D Physical Threaded Bolt Generator
// Replaces low-res bump textures with genuine 3D physical machined trapezoidal thread geometry

class BoltFactory {
    constructor(qualityParams) {
        this.quality = qualityParams || (window.DeviceProfile ? window.DeviceProfile.params : {
            castShadowMode: 'all',
            bolt: { latheSegments: 64, threadPitch: 0.072, capSegments: 48, rimSegments: 48, baseSegments: 48, flangeSegments: 40, hitboxSegments: 16, ringSegments: 36 }
        });
        this.hairlineTexture = this.generateHairlineBrushedTexture();
        this.concentricCapTexture = this.generateConcentricCapTexture();
        this.shadowTexture = this.generateShadowTexture();

        // High-end CNC Machined Stainless Steel / Damascus Material
        this.threadedSteelMaterial = new THREE.MeshPhysicalMaterial({
            color: 0xeeeeee,
            metalness: 0.96,
            roughness: 0.16,
            clearcoat: 0.45,
            clearcoatRoughness: 0.12,
            bumpMap: this.hairlineTexture,
            bumpScale: 0.005,
            reflectivity: 1.0
        });

        // Top Cap Concentric Brushed Steel Material
        this.topCapMaterial = new THREE.MeshStandardMaterial({
            color: 0xf5f6fa,
            metalness: 0.95,
            roughness: 0.22,
            bumpMap: this.concentricCapTexture,
            bumpScale: 0.015
        });

        // Persian Antique Brass Rosette Base Material
        this.brassBaseMaterial = new THREE.MeshPhysicalMaterial({
            color: 0xc8963e, // Rich Persian Antique Brass
            metalness: 0.92,
            roughness: 0.25,
            clearcoat: 0.6,
            clearcoatRoughness: 0.15,
            bumpMap: this.hairlineTexture,
            bumpScale: 0.008
        });

        // Polished Steel Flange Ring
        this.steelFlangeMaterial = new THREE.MeshPhysicalMaterial({
            color: 0xdcdde1,
            metalness: 0.95,
            roughness: 0.14,
            clearcoat: 0.8
        });
    }

    generateShadowTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createRadialGradient(64, 64, 16, 64, 64, 64);
        grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
        grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.32)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        return new THREE.CanvasTexture(canvas);
    }

    generateHairlineBrushedTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, 256, 1024);

        // Vertical micro-hairline lathe scratches
        for (let x = 0; x < 256; x += 2) {
            const val = Math.floor(128 + (Math.random() - 0.5) * 45);
            ctx.fillStyle = `rgb(${val}, ${val}, ${val})`;
            ctx.fillRect(x, 0, 1 + Math.random(), 1024);
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(1, 2);
        return texture;
    }

    generateConcentricCapTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, 512, 512);

        // Concentric circular turned scratches matching real bolt top
        for (let r = 8; r < 250; r += 2) {
            const val = Math.floor(128 + Math.sin(r * 2.8) * 35 + (Math.random() - 0.5) * 25);
            ctx.strokeStyle = `rgb(${val}, ${val}, ${val})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(256, 256, r, 0, Math.PI * 2);
            ctx.stroke();
        }

        const texture = new THREE.CanvasTexture(canvas);
        return texture;
    }

    /**
     * Builds genuine 3D physical trapezoidal threads using LatheGeometry
     */
    createPhysicalThreadGeometry(totalHeight, maxStack) {
        const points = [];
        const pitch = this.quality.bolt.threadPitch; // Tight, ultra-crisp thread pitch (~40 threads per bolt on HIGH)
        const rootR = 0.205;  // Inner root of thread
        const crestR = 0.245; // Outer peak/crest of thread

        // Bottom start (anchor to base)
        points.push(new THREE.Vector2(0.01, 0));
        points.push(new THREE.Vector2(rootR, 0));

        const numThreads = Math.floor(totalHeight / pitch);
        for (let i = 0; i < numThreads; i++) {
            const y0 = i * pitch;
            const y1 = y0 + pitch * 0.28;
            const y2 = y0 + pitch * 0.52;
            const y3 = y0 + pitch * 0.82;

            // Physical trapezoidal tooth:
            // 1. Root trough
            points.push(new THREE.Vector2(rootR, y0));
            // 2. Up-slope to sharp crest
            points.push(new THREE.Vector2(crestR, y1));
            // 3. Flat crest plateau
            points.push(new THREE.Vector2(crestR, y2));
            // 4. Down-slope back to root
            points.push(new THREE.Vector2(rootR, y3));
        }

        // Top chamfer transition
        const topY = numThreads * pitch;
        points.push(new THREE.Vector2(crestR * 0.95, topY + 0.03));
        points.push(new THREE.Vector2(crestR * 0.65, topY + 0.06));
        points.push(new THREE.Vector2(0.01, topY + 0.06));

        // 64 radial segments for pristine circular smoothness (tier-scaled)
        const geom = new THREE.LatheGeometry(points, this.quality.bolt.latheSegments);
        geom.computeVertexNormals();
        return { geom, actualHeight: topY + 0.06 };
    }

    createBolt(boltIndex, maxStack = 4) {
        const group = new THREE.Group();
        group.userData = {
            boltIndex: boltIndex,
            isBolt: true,
            stack: [],
            maxStack: maxStack
        };

        // 0. Soft Contact Ambient Occlusion Shadow Disc on Table (Grounds the bolt realistically)
        const shadowGeom = new THREE.PlaneGeometry(1.85, 1.85);
        shadowGeom.rotateX(-Math.PI / 2);
        shadowGeom.translate(0, 0.003, 0);
        const shadowMat = new THREE.MeshBasicMaterial({
            map: this.shadowTexture,
            transparent: true,
            opacity: 0.85,
            depthWrite: false
        });
        const shadowMesh = new THREE.Mesh(shadowGeom, shadowMat);
        group.add(shadowMesh);

        // Natural casual game proportions matching shot_01.webp:
        // Collar top is at y = 0.16. Each nut is 0.455 tall.
        // 4 nuts stacked span from y = 0.16 to y = 1.98.
        const threadRodHeight = 0.16 + maxStack * 0.455 + 0.04; // ~2.02

        // 1. Genuine 3D Physical Threaded Rod
        const { geom: threadGeom, actualHeight } = this.createPhysicalThreadGeometry(threadRodHeight, maxStack);
        const rodMesh = new THREE.Mesh(threadGeom, this.threadedSteelMaterial);
        rodMesh.castShadow = this.quality.castShadowMode !== 'none';
        rodMesh.receiveShadow = true;
        rodMesh.userData = { boltIndex: boltIndex };
        group.add(rodMesh);

        // 2. Machined Beveled Top Cap (sits right above 4th nut, matching shot_01.webp)
        const capGeom = new THREE.CylinderGeometry(0.245 * 0.94, 0.245 * 0.98, 0.08, this.quality.bolt.capSegments);
        capGeom.translate(0, actualHeight + 0.04, 0);
        const capMesh = new THREE.Mesh(capGeom, this.topCapMaterial);
        capMesh.castShadow = this.quality.castShadowMode !== 'none';
        capMesh.userData = { boltIndex: boltIndex };
        group.add(capMesh);

        // Top cap beveled rim ring
        const rimGeom = new THREE.TorusGeometry(0.245 * 0.92, 0.018, 16, this.quality.bolt.rimSegments);
        rimGeom.rotateX(Math.PI / 2);
        rimGeom.translate(0, actualHeight + 0.08, 0);
        const rimMesh = new THREE.Mesh(rimGeom, this.threadedSteelMaterial);
        rimMesh.userData = { boltIndex: boltIndex };
        group.add(rimMesh);

        // 3. Persian Antique Brass Rosette Base (Sleek, monolithic flanged pedestal)
        const baseGeom = new THREE.CylinderGeometry(0.72, 0.80, 0.10, this.quality.bolt.baseSegments);
        baseGeom.translate(0, 0.05, 0);
        const baseMesh = new THREE.Mesh(baseGeom, this.brassBaseMaterial);
        baseMesh.castShadow = this.quality.castShadowMode !== 'none';
        baseMesh.receiveShadow = true;
        baseMesh.userData = { boltIndex: boltIndex };
        group.add(baseMesh);

        // Polished Steel Collar Step (Nut seat at y = 0.16)
        const flangeGeom = new THREE.CylinderGeometry(0.46, 0.52, 0.06, this.quality.bolt.flangeSegments);
        flangeGeom.translate(0, 0.13, 0);
        const flangeMesh = new THREE.Mesh(flangeGeom, this.steelFlangeMaterial);
        flangeMesh.castShadow = this.quality.castShadowMode !== 'none';
        flangeMesh.userData = { boltIndex: boltIndex };
        group.add(flangeMesh);

        // 4. Interaction Click Hitbox (Raycast-active, 0 opacity, clean 0.64 non-overlapping radius)
        const hitGeom = new THREE.CylinderGeometry(0.64, 0.64, actualHeight + 0.6, this.quality.bolt.hitboxSegments);
        hitGeom.translate(0, (actualHeight + 0.6) / 2, 0);
        const hitMat = new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0.0,
            depthWrite: false
        });
        const hitMesh = new THREE.Mesh(hitGeom, hitMat);
        hitMesh.userData = { boltIndex: boltIndex, isHitbox: true };
        group.add(hitMesh);
        // Expose for hitbox-only raycasting (scene queries group.userData.hitMesh)
        group.userData.hitMesh = hitMesh;

        // 5. Valid Drop Target Glow Ring (Pulsing Persian Gold at base when a compatible nut is lifted)
        const ringGeom = new THREE.RingGeometry(0.70, 0.98, this.quality.bolt.ringSegments);
        ringGeom.rotateX(-Math.PI / 2);
        ringGeom.translate(0, 0.015, 0);
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xffd700,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const targetRingMesh = new THREE.Mesh(ringGeom, ringMat);
        targetRingMesh.userData = { isTargetRing: true, boltIndex: boltIndex };
        group.add(targetRingMesh);
        group.userData.targetRingMesh = targetRingMesh;

        return group;
    }

    getNutY(stackIndex) {
        // Nut 0 sits flush on the collar seat (y = 0.16) with nut half-height 0.235 => center at 0.395
        return 0.395 + stackIndex * 0.455;
    }

    getHoverY(maxStack = 4) {
        // Lifts smoothly just above the bolt's top cap (~2.08) for natural flight
        return 2.45;
    }
}

window.BoltFactory = BoltFactory;
