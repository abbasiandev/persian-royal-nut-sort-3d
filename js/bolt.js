// Ultra-Crisp CNC Machined 3D Threaded Bolt Generator
// Uses hardware-filtered helical tangent-space normal + cavity AO + roughness maps
// with studio IBL reflections and 100% shared geometries across bolts for sharp
// moiré-free visuals and blazing 60 FPS mobile rendering.

class BoltFactory {
    constructor(qualityParams, maxAnisotropy = 4) {
        this.quality = qualityParams || (window.DeviceProfile ? window.DeviceProfile.params : {
            castShadowMode: 'all',
            bolt: {
                radialSegments: 40, latheSegments: 40, threadPitch: 0.084,
                threadTexWidth: 512, threadTexHeight: 1024,
                capSegments: 40, rimSegments: 40, baseSegments: 40,
                flangeSegments: 36, hitboxSegments: 12, ringSegments: 36
            }
        });
        this.maxAnisotropy = Math.min(8, Math.max(1, maxAnisotropy || 4));
        this._geometryCache = new Map(); // maxStack -> shared geometries bundle

        const threadMaps = this.generateHelicalThreadMaps();
        this.threadAlbedoMap = threadMaps.albedo;
        this.threadNormalMap = threadMaps.normal;
        this.threadRoughnessMap = threadMaps.roughness;

        this.concentricCapNormal = this.generateConcentricNormalTexture();
        this.shadowTexture = this.generateShadowTexture();

        // Fast, crisp PBR Stainless Steel Material (IBL-driven, zero clearcoat overhead)
        this.threadedSteelMaterial = new THREE.MeshStandardMaterial({
            color: new THREE.Color(0xf4f8fc).convertSRGBToLinear(),
            map: this.threadAlbedoMap,
            normalMap: this.threadNormalMap,
            normalScale: new THREE.Vector2(1.15, 1.35),
            roughnessMap: this.threadRoughnessMap,
            metalness: 0.88,
            roughness: 1.0, // modulated by threadRoughnessMap (0.16 on crests -> 0.65 in troughs)
            envMapIntensity: 1.55
        });

        // Top Cap Concentric Brushed Steel Material
        this.topCapMaterial = new THREE.MeshStandardMaterial({
            color: new THREE.Color(0xeef3f8).convertSRGBToLinear(),
            metalness: 0.88,
            roughness: 0.22,
            normalMap: this.concentricCapNormal,
            normalScale: new THREE.Vector2(0.45, 0.45),
            envMapIntensity: 1.5
        });

        // Persian Antique Brass Rosette Base Material
        this.brassBaseMaterial = new THREE.MeshStandardMaterial({
            color: new THREE.Color(0xd8a23c).convertSRGBToLinear(),
            metalness: 0.88,
            roughness: 0.24,
            normalMap: this.concentricCapNormal,
            normalScale: new THREE.Vector2(0.28, 0.28),
            envMapIntensity: 1.45
        });

        // Polished Steel Collar Flange Ring
        this.steelFlangeMaterial = new THREE.MeshStandardMaterial({
            color: new THREE.Color(0xe2e8f0).convertSRGBToLinear(),
            metalness: 0.88,
            roughness: 0.18,
            envMapIntensity: 1.5
        });

        // Shared static shadow & invisible raycast-only hitbox materials
        this.sharedShadowMaterial = new THREE.MeshBasicMaterial({
            map: this.shadowTexture,
            transparent: true,
            opacity: 0.78,
            depthWrite: false
        });

        // material.visible = false skips GPU draw call while Raycaster still hits it!
        this.sharedHitMaterial = new THREE.MeshBasicMaterial({
            visible: false
        });
    }

    _configureTexture(canvas, { isSRGB = false, repeat = false } = {}) {
        const texture = new THREE.CanvasTexture(canvas);
        if (isSRGB && THREE.sRGBEncoding) {
            texture.encoding = THREE.sRGBEncoding;
        }
        if (repeat) {
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
        }
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = this.maxAnisotropy;
        return texture;
    }

    generateShadowTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 64);
        grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
        grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.30)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        const tex = new THREE.CanvasTexture(canvas);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        return tex;
    }

    /**
     * Generates a seamless 1-start helical machined screw thread map trio:
     * - albedo (sRGB cavity AO + bright brushed steel crests)
     * - normal (tangent-space helical trapezoidal flanks, mipmap-safe & moiré-free)
     * - roughness (polished crests 0.16, satin flanks 0.32, matte recessed roots 0.68)
     */
    generateHelicalThreadMaps() {
        const W = this.quality.bolt.threadTexWidth || 512;
        const H = this.quality.bolt.threadTexHeight || 1024;
        const numThreads = 22;

        const albedoCanvas = document.createElement('canvas');
        albedoCanvas.width = W;
        albedoCanvas.height = H;
        const albedoCtx = albedoCanvas.getContext('2d');
        const albedoImg = albedoCtx.createImageData(W, H);

        const normalCanvas = document.createElement('canvas');
        normalCanvas.width = W;
        normalCanvas.height = H;
        const normalCtx = normalCanvas.getContext('2d');
        const normalImg = normalCtx.createImageData(W, H);

        const roughCanvas = document.createElement('canvas');
        roughCanvas.width = W;
        roughCanvas.height = H;
        const roughCtx = roughCanvas.getContext('2d');
        const roughImg = roughCtx.createImageData(W, H);

        const aData = albedoImg.data;
        const nData = normalImg.data;
        const rData = roughImg.data;

        // Subtle deterministic brushed-lathe horizontal grain per scanline
        const grain = new Float32Array(H);
        for (let y = 0; y < H; y++) {
            const g = Math.sin(y * 12.9898) * 43758.5453;
            grain[y] = (g - Math.floor(g) - 0.5) * 14;
        }

        // Smoothstep helper for clean anti-aliased bevel transitions
        const smooth = (edge0, edge1, x) => {
            const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
            return t * t * (3 - 2 * t);
        };

        for (let y = 0; y < H; y++) {
            // Canvas y=0 is top (v=1 in Three.js UV), y=H-1 is bottom (v=0)
            const v = 1 - (y / H);
            const lineGrain = grain[y];

            for (let x = 0; x < W; x++) {
                const u = x / W;
                // Seamless 1-start helical phase across circumference
                const p = (v * numThreads + u) % 1.0;

                // Trapezoidal machined profile with crisp chamfered transitions:
                // Root: [0.00..0.16] & [0.92..1.00]
                // Up-flank (facing UP): [0.16..0.42]
                // Crest plateau: [0.42..0.66]
                // Down-flank (facing DOWN): [0.66..0.92]
                let heightVal = 0;
                let slopeV = 0;

                if (p < 0.16) {
                    heightVal = 0.0;
                    slopeV = 0.0;
                } else if (p < 0.42) {
                    const t = (p - 0.16) / 0.26;
                    heightVal = smooth(0, 1, t);
                    // Derivative of smoothstep 6*t*(1-t) peaks smoothly at center of flank
                    slopeV = 6 * t * (1 - t) * 0.92;
                } else if (p < 0.66) {
                    heightVal = 1.0;
                    slopeV = 0.0;
                } else if (p < 0.92) {
                    const t = (p - 0.66) / 0.26;
                    heightVal = 1.0 - smooth(0, 1, t);
                    slopeV = -6 * t * (1 - t) * 0.92;
                } else {
                    heightVal = 0.0;
                    slopeV = 0.0;
                }

                // Tangent-space normal (helical pitch angle tilt in X, flank tilt in Y)
                const nxRaw = slopeV * 0.10; // slight helical slant along circumference
                const nyRaw = slopeV * 0.96; // strong crisp flank tilt along bolt axis
                const nzRaw = 0.68;
                const invLen = 1.0 / Math.sqrt(nxRaw * nxRaw + nyRaw * nyRaw + nzRaw * nzRaw);

                const idx = (y * W + x) * 4;

                nData[idx]     = Math.round((nxRaw * invLen * 0.5 + 0.5) * 255);
                nData[idx + 1] = Math.round((nyRaw * invLen * 0.5 + 0.5) * 255);
                nData[idx + 2] = Math.round((nzRaw * invLen * 0.5 + 0.5) * 255);
                nData[idx + 3] = 255;

                // Cavity AO + luminous brushed stainless steel crest albedo
                // Root = clean machined steel shadow (~102), Crest = bright polished silver (~246)
                const baseShade = 102 + heightVal * 144 + lineGrain * (0.35 + 0.65 * heightVal);
                const rVal = Math.max(0, Math.min(255, Math.round(baseShade * 0.97)));
                const gVal = Math.max(0, Math.min(255, Math.round(baseShade * 0.99)));
                const bVal = Math.max(0, Math.min(255, Math.round(baseShade * 1.03)));

                aData[idx]     = rVal;
                aData[idx + 1] = gVal;
                aData[idx + 2] = bVal;
                aData[idx + 3] = 255;

                // Roughness map: polished shiny crests (0.16), matte shaded troughs (0.62)
                const rough = Math.round((0.62 - heightVal * 0.46) * 255);
                rData[idx]     = rough;
                rData[idx + 1] = rough;
                rData[idx + 2] = rough;
                rData[idx + 3] = 255;
            }
        }

        albedoCtx.putImageData(albedoImg, 0, 0);
        normalCtx.putImageData(normalImg, 0, 0);
        roughCtx.putImageData(roughImg, 0, 0);

        return {
            albedo: this._configureTexture(albedoCanvas, { isSRGB: true, repeat: true }),
            normal: this._configureTexture(normalCanvas, { isSRGB: false, repeat: true }),
            roughness: this._configureTexture(roughCanvas, { isSRGB: false, repeat: true })
        };
    }

    /**
     * Generates a clean concentric turned-lathe normal map for the bolt cap & brass base.
     */
    generateConcentricNormalTexture() {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;

        for (let y = 0; y < size; y++) {
            const dy = y - half;
            for (let x = 0; x < size; x++) {
                const dx = x - half;
                const r = Math.sqrt(dx * dx + dy * dy);
                const wave = Math.cos(r * 0.65) * 0.22;
                const nx = r > 0.5 ? (dx / r) * wave : 0;
                const ny = r > 0.5 ? (-dy / r) * wave : 0;
                const nz = 1.0;
                const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
                const idx = (y * size + x) * 4;
                data[idx]     = Math.round((nx * invLen * 0.5 + 0.5) * 255);
                data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
                data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
                data[idx + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);
        return this._configureTexture(canvas, { isSRGB: false, repeat: false });
    }

    /**
     * Returns cached, shared bolt geometries for a given maxStack (zero per-bolt allocation).
     */
    getSharedGeometries(maxStack = 4) {
        if (this._geometryCache.has(maxStack)) {
            return this._geometryCache.get(maxStack);
        }

        const q = this.quality.bolt;
        const radialSeg = q.radialSegments || q.latheSegments || 32;
        const actualHeight = 0.16 + maxStack * 0.455 + 0.06; // ~2.04

        // 0. Contact AO Shadow Plane
        const shadowGeom = new THREE.PlaneGeometry(1.85, 1.85);
        shadowGeom.rotateX(-Math.PI / 2);
        shadowGeom.translate(0, 0.003, 0);

        // 1. Clean Machined Threaded Rod (exact uniform UV cylinder for crisp helical normal map)
        const rodHeight = actualHeight - 0.14;
        const threadGeom = new THREE.CylinderGeometry(0.242, 0.242, rodHeight, radialSeg, 1, true);
        threadGeom.translate(0, 0.14 + rodHeight / 2, 0);

        // 2. Machined Beveled Top Cap
        const capGeom = new THREE.CylinderGeometry(0.228, 0.244, 0.085, q.capSegments || 32);
        capGeom.translate(0, actualHeight + 0.04, 0);

        // Top cap beveled chamfer rim ring
        const rimGeom = new THREE.TorusGeometry(0.226, 0.017, 10, q.rimSegments || 32);
        rimGeom.rotateX(Math.PI / 2);
        rimGeom.translate(0, actualHeight + 0.08, 0);

        // 3. Persian Antique Brass Rosette Base
        const baseGeom = new THREE.CylinderGeometry(0.72, 0.80, 0.10, q.baseSegments || 32);
        baseGeom.translate(0, 0.05, 0);

        // Polished Steel Collar Step (Nut seat at y = 0.16)
        const flangeGeom = new THREE.CylinderGeometry(0.46, 0.52, 0.06, q.flangeSegments || 32);
        flangeGeom.translate(0, 0.13, 0);

        // 4. Interaction Click Hitbox (Raycast-only)
        const hitGeom = new THREE.CylinderGeometry(0.64, 0.64, actualHeight + 0.6, q.hitboxSegments || 10);
        hitGeom.translate(0, (actualHeight + 0.6) / 2, 0);

        // 5. Valid Drop Target Glow Ring
        const ringGeom = new THREE.RingGeometry(0.70, 0.98, q.ringSegments || 32);
        ringGeom.rotateX(-Math.PI / 2);
        ringGeom.translate(0, 0.015, 0);

        const bundle = {
            actualHeight,
            shadowGeom,
            threadGeom,
            capGeom,
            rimGeom,
            baseGeom,
            flangeGeom,
            hitGeom,
            ringGeom
        };
        this._geometryCache.set(maxStack, bundle);
        return bundle;
    }

    createBolt(boltIndex, maxStack = 4) {
        const g = this.getSharedGeometries(maxStack);
        const castShadow = this.quality.castShadowMode !== 'none';

        const group = new THREE.Group();
        group.userData = {
            boltIndex: boltIndex,
            isBolt: true,
            stack: [],
            maxStack: maxStack
        };

        // 0. Soft Contact Ambient Occlusion Shadow Disc on Table
        const shadowMesh = new THREE.Mesh(g.shadowGeom, this.sharedShadowMaterial);
        group.add(shadowMesh);

        // 1. Machined Helical Threaded Rod
        const rodMesh = new THREE.Mesh(g.threadGeom, this.threadedSteelMaterial);
        rodMesh.castShadow = castShadow;
        rodMesh.receiveShadow = true;
        rodMesh.userData = { boltIndex: boltIndex };
        group.add(rodMesh);

        // 2. Machined Beveled Top Cap & Rim
        const capMesh = new THREE.Mesh(g.capGeom, this.topCapMaterial);
        capMesh.castShadow = castShadow;
        capMesh.userData = { boltIndex: boltIndex };
        group.add(capMesh);

        const rimMesh = new THREE.Mesh(g.rimGeom, this.steelFlangeMaterial);
        rimMesh.userData = { boltIndex: boltIndex };
        group.add(rimMesh);

        // 3. Persian Antique Brass Rosette Base & Steel Collar Flange
        const baseMesh = new THREE.Mesh(g.baseGeom, this.brassBaseMaterial);
        baseMesh.castShadow = castShadow;
        baseMesh.receiveShadow = true;
        baseMesh.userData = { boltIndex: boltIndex };
        group.add(baseMesh);

        const flangeMesh = new THREE.Mesh(g.flangeGeom, this.steelFlangeMaterial);
        flangeMesh.castShadow = castShadow;
        flangeMesh.receiveShadow = true;
        flangeMesh.userData = { boltIndex: boltIndex };
        group.add(flangeMesh);

        // 4. Interaction Click Hitbox (Raycast-active, shared geom + shared mat)
        const hitMesh = new THREE.Mesh(g.hitGeom, this.sharedHitMaterial);
        hitMesh.userData = { boltIndex: boltIndex, isHitbox: true };
        group.add(hitMesh);
        group.userData.hitMesh = hitMesh;

        // 5. Valid Drop Target Glow Ring (per-bolt material since opacity/color animates per bolt)
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xffd700,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const targetRingMesh = new THREE.Mesh(g.ringGeom, ringMat);
        targetRingMesh.visible = false; // hidden until bolt is highlighted (0 idle draw calls!)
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
