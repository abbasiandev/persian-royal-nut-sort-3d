// Ultra-High Resolution 3D Nut Factory with Minakari Enamel & Mystery Seals
// Uses shared base & inner-thread geometries, linear-calibrated sRGB jewel colors,
// and IBL-backed materials for rich Persian enamel visuals at 60 FPS on mobile.

class NutFactory {
    constructor(qualityParams) {
        this.quality = qualityParams || (window.DeviceProfile ? window.DeviceProfile.params : {
            castShadowMode: 'all',
            nut: {
                materialClass: 'physical', sharedMaterials: true, clearcoat: 0.75,
                transmission: 0, holeSegments: 36, extrudeSteps: 1, bevelSegments: 4,
                innerThreadRadialSeg: 24, innerThreadHeightSeg: 1
            }
        });
        this.baseGeometry = this.createNutGeometry();
        this.innerThreadGeometry = this.createInnerThreadGeometry();

        const q = this.quality.nut;
        // Only generate expensive 1024² filigree bump texture on physical/HIGH tier
        this.arabesqueTexture = q.materialClass === 'physical' ? this.generatePersianArabesqueTexture() : null;
        this.mysteryTexture = this.generateMysterySealTexture();
        this.materials = {};
        this.initMaterials();

        // Shared inner-thread brass/gold material (calibrated sRGB -> linear for true rich gold)
        this.innerThreadMaterial = new THREE.MeshStandardMaterial({
            color: new THREE.Color(0xd8a840).convertSRGBToLinear(),
            metalness: 0.85,
            roughness: 0.24,
            envMapIntensity: 1.2
        });
    }

    createNutGeometry() {
        const q = this.quality.nut;

        // Hexagonal outer shape
        const shape = new THREE.Shape();
        const outerRadius = 0.58;
        for (let i = 0; i < 6; i++) {
            const angle = (i * 60) * Math.PI / 180;
            const x = outerRadius * Math.cos(angle);
            const y = outerRadius * Math.sin(angle);
            if (i === 0) shape.moveTo(x, y);
            else shape.lineTo(x, y);
        }
        shape.closePath();

        // Circular inner through-hole (smooth clearance around 0.245 bolt)
        const holeRadius = 0.275;
        const holePath = new THREE.Path();
        for (let i = 0; i <= q.holeSegments; i++) {
            const angle = (i / q.holeSegments) * Math.PI * 2;
            const x = holeRadius * Math.cos(angle);
            const y = holeRadius * Math.sin(angle);
            if (i === 0) holePath.moveTo(x, y);
            else holePath.lineTo(x, y);
        }
        shape.holes.push(holePath);

        const extrudeSettings = {
            steps: q.extrudeSteps,
            depth: 0.38,
            bevelEnabled: true,
            bevelThickness: 0.045,
            bevelSize: 0.045,
            bevelOffset: 0,
            bevelSegments: q.bevelSegments
        };

        const geom = new THREE.ExtrudeGeometry(shape, extrudeSettings);
        geom.center();
        geom.rotateX(Math.PI / 2);
        geom.computeVertexNormals();
        return geom;
    }

    createInnerThreadGeometry() {
        const q = this.quality.nut;
        return new THREE.CylinderGeometry(
            0.274, 0.274, 0.42,
            q.innerThreadRadialSeg || 20,
            q.innerThreadHeightSeg || 1,
            true
        );
    }

    generatePersianArabesqueTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, 512, 512);

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;

        for (let x = 64; x < 512; x += 128) {
            for (let y = 64; y < 512; y += 128) {
                ctx.save();
                ctx.translate(x, y);
                for (let r = 0; r < 8; r++) {
                    ctx.rotate(Math.PI / 4);
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.quadraticCurveTo(14, 24, 0, 44);
                    ctx.quadraticCurveTo(-14, 24, 0, 0);
                    ctx.stroke();
                }
                ctx.beginPath();
                ctx.arc(0, 0, 16, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(2, 2);
        return texture;
    }

    generateMysterySealTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#222222';
        ctx.fillRect(0, 0, 512, 512);

        // Carved gold seal with royal talisman symbol
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(256, 256, 180, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(256, 256, 194, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffd700';
        ctx.font = 'bold 165px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('؟', 256, 256);

        const texture = new THREE.CanvasTexture(canvas);
        return texture;
    }

    initMaterials() {
        const q = this.quality.nut;
        const isPhysical = q.materialClass === 'physical';
        const MaterialClass = isPhysical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;

        for (const [key, colorData] of Object.entries(window.NUT_COLORS)) {
            // Convert sRGB hex to linear space so Three.js r128 sRGBEncoding renders
            // rich, deep jewel-toned Minakari glaze instead of washed-out pastel.
            const jewelColor = new THREE.Color(colorData.hex).convertSRGBToLinear();
            const opts = {
                color: jewelColor,
                metalness: 0.22,
                roughness: 0.16,
                envMapIntensity: 1.05
            };
            if (isPhysical) {
                opts.clearcoat = q.clearcoat;
                opts.clearcoatRoughness = 0.08;
                opts.reflectivity = 1.0;
                if (this.arabesqueTexture) {
                    opts.bumpMap = this.arabesqueTexture;
                    opts.bumpScale = 0.004;
                }
            }
            this.materials[key] = new MaterialClass(opts);
        }

        // Mystery / Talisman Seal Material (respects tier materialClass!)
        const mysteryOpts = {
            color: new THREE.Color(0x1e272e).convertSRGBToLinear(),
            emissive: new THREE.Color(0xd4af37).convertSRGBToLinear(),
            emissiveIntensity: 0.30,
            metalness: 0.78,
            roughness: 0.24,
            envMapIntensity: 1.15,
            bumpMap: this.mysteryTexture,
            bumpScale: 0.014
        };
        if (isPhysical) {
            mysteryOpts.clearcoat = 0.8;
        }
        this.mysteryMaterial = new MaterialClass(mysteryOpts);
    }

    createNut(colorKey, isMystery = false) {
        const q = this.quality.nut;
        let material;
        if (isMystery) {
            material = q.sharedMaterials ? this.mysteryMaterial : this.mysteryMaterial.clone();
        } else {
            const base = this.materials[colorKey] || this.materials.TURQUOISE;
            material = q.sharedMaterials ? base : base.clone();
        }
        const mesh = new THREE.Mesh(this.baseGeometry, material);
        mesh.castShadow = this.quality.castShadowMode !== 'none';
        mesh.receiveShadow = true;
        mesh.userData = {
            colorKey: colorKey,
            realColorKey: colorKey,
            isMystery: isMystery,
            isNut: true,
            isSharedMaterial: Boolean(q.sharedMaterials),
            boltIndex: undefined,
            currentBolt: undefined
        };

        // Shared inner golden thread ring (zero per-nut geometry allocation)
        const innerThread = new THREE.Mesh(this.innerThreadGeometry, this.innerThreadMaterial);
        innerThread.userData = {
            isNutChild: true,
            boltIndex: undefined,
            currentBolt: undefined
        };
        mesh.add(innerThread);

        return mesh;
    }

    revealMysteryNut(mesh) {
        if (!mesh.userData.isMystery) return;
        mesh.userData.isMystery = false;

        const realColor = mesh.userData.realColorKey;
        const targetMat = this.materials[realColor] || this.materials.TURQUOISE;

        // Reuse shared material when sharedMaterials is enabled (prevents GPU leak)
        if (!mesh.userData.isSharedMaterial && mesh.material && mesh.material !== this.mysteryMaterial) {
            mesh.material.dispose();
        }
        mesh.material = this.quality.nut.sharedMaterials ? targetMat : targetMat.clone();
        mesh.userData.colorKey = realColor;
    }
}

window.NutFactory = NutFactory;
