// Ultra-High Resolution 3D Nut Factory with Minakari Enamel & Mystery Seals

class NutFactory {
    constructor(qualityParams) {
        this.quality = qualityParams || (window.DeviceProfile ? window.DeviceProfile.params : {
            castShadowMode: 'all',
            nut: { materialClass: 'physical', sharedMaterials: false, clearcoat: 1.0, transmission: 0.02, holeSegments: 48, extrudeSteps: 2, bevelSegments: 5, innerThreadRadialSeg: 32, innerThreadHeightSeg: 8 }
        });
        this.baseGeometry = this.createNutGeometry();
        this.arabesqueTexture = this.generatePersianArabesqueTexture();
        this.mysteryTexture = this.generateMysterySealTexture();
        this.materials = {};
        this.initMaterials();
        // Shared inner-thread material (stateless — safe to share on all tiers)
        this.innerThreadMaterial = new THREE.MeshStandardMaterial({
            color: 0xd4af37,
            metalness: 0.95,
            roughness: 0.25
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

    generatePersianArabesqueTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, 1024, 1024);

        // Draw ultra-crisp Persian floral and geometric filigree pattern (4K sharpness)
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;

        for (let x = 128; x < 1024; x += 256) {
            for (let y = 128; y < 1024; y += 256) {
                // Persian 8-pointed solar rosette
                ctx.save();
                ctx.translate(x, y);
                for (let r = 0; r < 8; r++) {
                    ctx.rotate(Math.PI / 4);
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.quadraticCurveTo(28, 48, 0, 88);
                    ctx.quadraticCurveTo(-28, 48, 0, 0);
                    ctx.stroke();
                }
                ctx.beginPath();
                ctx.arc(0, 0, 32, 0, Math.PI * 2);
                ctx.stroke();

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
        canvas.width = 1024;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#222222';
        ctx.fillRect(0, 0, 1024, 1024);

        // Carved gold seal with royal talisman symbol
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.arc(512, 512, 360, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(512, 512, 385, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffd700';
        ctx.font = 'bold 320px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('؟', 512, 512);

        const texture = new THREE.CanvasTexture(canvas);
        return texture;
    }

    initMaterials() {
        const q = this.quality.nut;
        const MaterialClass = q.materialClass === 'standard' ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;

        for (const [key, colorData] of Object.entries(window.NUT_COLORS)) {
            const opts = {
                color: colorData.hex,
                metalness: 0.42, // Rich Persian Enamel over gold
                roughness: 0.12  // Smooth glazed finish
            };
            if (q.materialClass === 'physical') {
                opts.clearcoat = q.clearcoat;
                opts.clearcoatRoughness = 0.04;
                opts.reflectivity = 1.0;
                if (q.transmission > 0) {
                    opts.transmission = q.transmission;
                    opts.ior = 1.52;
                }
                opts.bumpMap = this.arabesqueTexture;
                opts.bumpScale = 0.007; // Subtle, refined filigree carving
            }
            this.materials[key] = new MaterialClass(opts);
        }

        // Mystery / Talisman Seal Material
        this.mysteryMaterial = new THREE.MeshPhysicalMaterial({
            color: 0x1e272e,
            emissive: 0xd4af37,
            emissiveIntensity: 0.28,
            metalness: 0.85,
            roughness: 0.22,
            clearcoat: 0.9,
            bumpMap: this.mysteryTexture,
            bumpScale: 0.018
        });
    }

    createNut(colorKey, isMystery = false) {
        const q = this.quality.nut;
        // Shared materials skip the clone (LOW/MID): one material per color across all nuts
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
            boltIndex: undefined,
            currentBolt: undefined
        };

        // Inner golden thread ring
        const innerThreadGeom = new THREE.CylinderGeometry(0.274, 0.274, 0.42, q.innerThreadRadialSeg, q.innerThreadHeightSeg, true);
        const innerThread = new THREE.Mesh(innerThreadGeom, this.innerThreadMaterial);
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

        mesh.material = targetMat.clone();
        mesh.userData.colorKey = realColor;

        if (window.sounds && window.sounds.playMysteryReveal) {
            window.sounds.playMysteryReveal();
        }
    }
}

window.NutFactory = NutFactory;
