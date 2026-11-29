// Three.js Scene Setup, Lighting, Table Environment, and Camera

class GameScene {
    constructor(canvasContainer) {
        this.container = canvasContainer;
        this.width = this.container.clientWidth || window.innerWidth;
        this.height = this.container.clientHeight || window.innerHeight;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(42, this.width / this.height, 0.1, 100);

        // Position camera matching the perspective of shot_01.webp
        this.camera.position.set(0, 3.2, 7.8);
        this.camera.lookAt(0, 1.4, 0);

        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
            precision: 'highp'
        });
        this.renderer.setSize(this.width, this.height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.22;
        if (THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;
        if (THREE.SRGBColorSpace) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.container.appendChild(this.renderer.domElement);

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.targetCamX = 0;
        this.targetCamY = 3.2;

        this.boltFactory = new BoltFactory();
        this.nutFactory = new NutFactory();
        this.fx = new FXManager(this.scene);

        this.setupLighting();
        this.setupEnvironment();
        this.setupEventListeners();

        this.animate = this.animate.bind(this);
        this.clock = new THREE.Clock();
        requestAnimationFrame(this.animate);
    }

    setupLighting() {
        // Soft warm ambient base
        const ambientLight = new THREE.AmbientLight(0xfff5ea, 0.65);
        this.scene.add(ambientLight);

        // Main warm key directional light (Sunset / Palace lantern)
        const dirLight = new THREE.DirectionalLight(0xffeedd, 1.45);
        dirLight.position.set(4, 9, 7);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 4096;
        dirLight.shadow.mapSize.height = 4096;
        dirLight.shadow.camera.near = 0.5;
        dirLight.shadow.camera.far = 25;
        dirLight.shadow.camera.left = -7;
        dirLight.shadow.camera.right = 7;
        dirLight.shadow.camera.top = 6;
        dirLight.shadow.camera.bottom = -2;
        dirLight.shadow.bias = -0.0003;
        this.scene.add(dirLight);

        // Persian Dynamic rim / fill light from left (adapts to level theme)
        this.leftRimLight = new THREE.DirectionalLight(0x00d2d3, 0.65);
        this.leftRimLight.position.set(-6, 4, -2);
        this.scene.add(this.leftRimLight);

        // Warm golden rim light from right rear (adapts to level theme)
        this.rightRimLight = new THREE.DirectionalLight(0xf39c12, 0.5);
        this.rightRimLight.position.set(6, 4, -4);
        this.scene.add(this.rightRimLight);

        // Point light on the bolts row for intense specular reflection
        const specularPoint = new THREE.PointLight(0xffffff, 0.5, 12);
        specularPoint.position.set(0, 4, 3);
        this.scene.add(specularPoint);
    }

    getPalaceTheme(themeKey) {
        const THEMES = {
            TURQUOISE: {
                id: 'TURQUOISE',
                nameFa: 'ایوان فیروزه و آسمان نیشابور',
                skyStops: ['#04485c', '#022a38', '#011721', '#010c12'],
                windowGlow: { center: [340, 500], r1: 30, r2: 520, c1: 'rgba(0, 210, 211, 0.38)', c2: 'rgba(72, 219, 251, 0.16)' },
                lanternGlow: { center: [1720, 520], r1: 25, r2: 440, c1: 'rgba(255, 230, 150, 0.55)', c2: 'rgba(0, 210, 211, 0.28)' },
                archStroke: 'rgba(0, 210, 211, 0.22)',
                archInnerStroke: 'rgba(255, 215, 0, 0.14)',
                bokehColors: ['rgba(0, 210, 211, 0.28)', 'rgba(72, 219, 251, 0.20)', 'rgba(255, 215, 0, 0.28)'],
                rimLight: 0x00d2d3,
                accentLight: 0xf1c40f,
                cssBackground: 'radial-gradient(ellipse at 50% 35%, #084c61 0%, #032433 50%, #010d14 100%)'
            },
            POMEGRANATE: {
                id: 'POMEGRANATE',
                nameFa: 'عمارت یاقوت و انار شیراز',
                skyStops: ['#610a23', '#3b0514', '#21020a', '#0d0004'],
                windowGlow: { center: [300, 520], r1: 30, r2: 520, c1: 'rgba(255, 107, 129, 0.38)', c2: 'rgba(238, 82, 83, 0.18)' },
                lanternGlow: { center: [1740, 540], r1: 25, r2: 420, c1: 'rgba(255, 215, 120, 0.55)', c2: 'rgba(255, 107, 107, 0.25)' },
                archStroke: 'rgba(238, 82, 83, 0.22)',
                archInnerStroke: 'rgba(255, 215, 0, 0.14)',
                bokehColors: ['rgba(238, 82, 83, 0.28)', 'rgba(255, 107, 129, 0.20)', 'rgba(255, 215, 0, 0.30)'],
                rimLight: 0xee5253,
                accentLight: 0xffd700,
                cssBackground: 'radial-gradient(ellipse at 50% 35%, #4d0a1c 0%, #29040e 50%, #0e0105 100%)'
            },
            SAFFRON: {
                id: 'SAFFRON',
                nameFa: 'ایوان زرین و خورشید زعفرانی',
                skyStops: ['#614203', '#3d2801', '#211600', '#0d0800'],
                windowGlow: { center: [300, 500], r1: 30, r2: 520, c1: 'rgba(255, 211, 42, 0.38)', c2: 'rgba(241, 196, 15, 0.18)' },
                lanternGlow: { center: [1740, 520], r1: 25, r2: 450, c1: 'rgba(255, 240, 180, 0.58)', c2: 'rgba(243, 156, 18, 0.28)' },
                archStroke: 'rgba(241, 196, 15, 0.24)',
                archInnerStroke: 'rgba(255, 235, 120, 0.15)',
                bokehColors: ['rgba(255, 211, 42, 0.28)', 'rgba(241, 196, 15, 0.22)', 'rgba(255, 255, 255, 0.25)'],
                rimLight: 0xf1c40f,
                accentLight: 0xff9f43,
                cssBackground: 'radial-gradient(ellipse at 50% 35%, #523703 0%, #2b1c01 50%, #100a00 100%)'
            },
            LAPIS: {
                id: 'LAPIS',
                nameFa: 'گنبد لاجوردی شاهی',
                skyStops: ['#0f3260', '#091e3d', '#040f21', '#01050d'],
                windowGlow: { center: [320, 510], r1: 30, r2: 520, c1: 'rgba(84, 160, 255, 0.38)', c2: 'rgba(46, 134, 222, 0.18)' },
                lanternGlow: { center: [1730, 530], r1: 25, r2: 430, c1: 'rgba(255, 235, 160, 0.54)', c2: 'rgba(84, 160, 255, 0.25)' },
                archStroke: 'rgba(46, 134, 222, 0.24)',
                archInnerStroke: 'rgba(255, 215, 0, 0.14)',
                bokehColors: ['rgba(84, 160, 255, 0.28)', 'rgba(46, 134, 222, 0.22)', 'rgba(255, 215, 0, 0.25)'],
                rimLight: 0x2e86de,
                accentLight: 0x00d2d3,
                cssBackground: 'radial-gradient(ellipse at 50% 35%, #0f3260 0%, #081a33 50%, #02070e 100%)'
            },
            EMERALD: {
                id: 'EMERALD',
                nameFa: 'پردیس و باغ زمردین',
                skyStops: ['#074d39', '#032e22', '#011a13', '#000a07'],
                windowGlow: { center: [300, 500], r1: 30, r2: 520, c1: 'rgba(29, 209, 161, 0.38)', c2: 'rgba(16, 172, 132, 0.18)' },
                lanternGlow: { center: [1740, 530], r1: 25, r2: 440, c1: 'rgba(255, 240, 160, 0.56)', c2: 'rgba(29, 209, 161, 0.25)' },
                archStroke: 'rgba(16, 172, 132, 0.24)',
                archInnerStroke: 'rgba(255, 215, 0, 0.14)',
                bokehColors: ['rgba(29, 209, 161, 0.28)', 'rgba(16, 172, 132, 0.20)', 'rgba(255, 215, 0, 0.28)'],
                rimLight: 0x10ac84,
                accentLight: 0xf1c40f,
                cssBackground: 'radial-gradient(ellipse at 50% 35%, #084a37 0%, #03241b 50%, #010e0a 100%)'
            },
            AMETHYST: {
                id: 'AMETHYST',
                nameFa: 'شبستان یاقوت ارغوانی و مینا',
                skyStops: ['#4b1b6d', '#2c0d42', '#180624', '#08010d'],
                windowGlow: { center: [310, 510], r1: 30, r2: 520, c1: 'rgba(165, 94, 234, 0.38)', c2: 'rgba(136, 84, 208, 0.18)' },
                lanternGlow: { center: [1730, 530], r1: 25, r2: 430, c1: 'rgba(255, 225, 150, 0.54)', c2: 'rgba(165, 94, 234, 0.26)' },
                archStroke: 'rgba(136, 84, 208, 0.24)',
                archInnerStroke: 'rgba(255, 215, 0, 0.14)',
                bokehColors: ['rgba(165, 94, 234, 0.28)', 'rgba(136, 84, 208, 0.20)', 'rgba(255, 215, 0, 0.28)'],
                rimLight: 0x8854d0,
                accentLight: 0xff6b81,
                cssBackground: 'radial-gradient(ellipse at 50% 35%, #3c1357 0%, #1f082e 50%, #09010e 100%)'
            },
            AMBER: {
                id: 'AMBER',
                nameFa: 'سرای کهربا و مس کهن',
                skyStops: ['#5c2804', '#381701', '#1f0c00', '#0c0400'],
                windowGlow: { center: [320, 510], r1: 30, r2: 520, c1: 'rgba(255, 159, 67, 0.38)', c2: 'rgba(230, 126, 34, 0.18)' },
                lanternGlow: { center: [1740, 530], r1: 25, r2: 440, c1: 'rgba(255, 235, 160, 0.56)', c2: 'rgba(255, 159, 67, 0.28)' },
                archStroke: 'rgba(230, 126, 34, 0.24)',
                archInnerStroke: 'rgba(255, 215, 0, 0.14)',
                bokehColors: ['rgba(255, 159, 67, 0.28)', 'rgba(230, 126, 34, 0.20)', 'rgba(255, 215, 0, 0.30)'],
                rimLight: 0xe67e22,
                accentLight: 0xf1c40f,
                cssBackground: 'radial-gradient(ellipse at 50% 35%, #4a2003 0%, #260f01 50%, #0d0400 100%)'
            }
        };

        return THEMES[themeKey] || THEMES.AMETHYST;
    }

    generateLuxuryBackgroundTexture(themeKey = 'AMETHYST', levelIndex = 1) {
        const theme = this.getPalaceTheme(themeKey);
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 1152;
        const ctx = canvas.getContext('2d');

        // Pseudo-random deterministic hash helper based on levelIndex
        const pseudoRand = (i) => {
            const x = Math.sin(levelIndex * 127.1 + i * 311.7) * 43758.5453123;
            return x - Math.floor(x);
        };

        // 1. Deep Royal Persian Atmosphere (2K Edge-to-Edge)
        const skyGrad = ctx.createRadialGradient(1024, 520, 90, 1024, 520, 1320);
        skyGrad.addColorStop(0, theme.skyStops[0]);
        skyGrad.addColorStop(0.35, theme.skyStops[1]);
        skyGrad.addColorStop(0.70, theme.skyStops[2]);
        skyGrad.addColorStop(1, theme.skyStops[3]);
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, 2048, 1152);

        // 2. Persian Palace Arched Window Silhouette with warm themed glow
        const wg = theme.windowGlow;
        const sunsetGrad = ctx.createRadialGradient(wg.center[0], wg.center[1], wg.r1, wg.center[0], wg.center[1], wg.r2);
        sunsetGrad.addColorStop(0, wg.c1);
        sunsetGrad.addColorStop(0.48, wg.c2);
        sunsetGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sunsetGrad;
        ctx.fillRect(0, 80, 960, 960);

        // 3. Warm Traditional Palace Lantern Glow Orbs
        const lg = theme.lanternGlow;
        const lampGrad = ctx.createRadialGradient(lg.center[0], lg.center[1], lg.r1, lg.center[0], lg.center[1], lg.r2);
        lampGrad.addColorStop(0, lg.c1);
        lampGrad.addColorStop(0.35, 'rgba(255, 180, 50, 0.32)');
        lampGrad.addColorStop(0.7, lg.c2);
        lampGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = lampGrad;
        ctx.fillRect(1260, 120, 788, 900);

        // 4. Procedural Persian Architectural Arch (Changes style smoothly per level!)
        const archType = Math.abs(levelIndex) % 3;
        ctx.save();

        if (archType === 0) {
            // Classic Persian Pointed Arch (طاق جناغی صفوی)
            ctx.strokeStyle = theme.archStroke;
            ctx.lineWidth = 16;
            ctx.beginPath();
            ctx.moveTo(240, 950);
            ctx.bezierCurveTo(340, 420, 780, 240, 1024, 210);
            ctx.bezierCurveTo(1268, 240, 1708, 420, 1808, 950);
            ctx.stroke();

            // Inner gold filigree line
            ctx.strokeStyle = theme.archInnerStroke;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(290, 950);
            ctx.bezierCurveTo(380, 450, 800, 280, 1024, 250);
            ctx.bezierCurveTo(1248, 280, 1668, 450, 1758, 950);
            ctx.stroke();
        } else if (archType === 1) {
            // Persian Multi-Foil Toranj Arch (طاق ترنجی و شمسه‌ای)
            ctx.strokeStyle = theme.archStroke;
            ctx.lineWidth = 14;
            ctx.beginPath();
            ctx.arc(1024, 880, 680, Math.PI, 0);
            ctx.stroke();

            ctx.strokeStyle = theme.archInnerStroke;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(1024, 880, 645, Math.PI, 0);
            ctx.stroke();

            // Crown cusps
            for (let c = 0; c <= 8; c++) {
                const angle = Math.PI - (c / 8) * Math.PI;
                const cx = 1024 + 680 * Math.cos(angle);
                const cy = 880 - 680 * Math.sin(angle);
                ctx.beginPath();
                ctx.arc(cx, cy, 28, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(255, 215, 0, 0.08)';
                ctx.stroke();
            }
        } else {
            // Grand Royal Palace Archway with dual side niches
            ctx.strokeStyle = theme.archStroke;
            ctx.lineWidth = 18;
            ctx.beginPath();
            ctx.moveTo(200, 950);
            ctx.quadraticCurveTo(240, 360, 1024, 230);
            ctx.quadraticCurveTo(1808, 360, 1848, 950);
            ctx.stroke();

            ctx.strokeStyle = theme.archInnerStroke;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(250, 950);
            ctx.quadraticCurveTo(280, 390, 1024, 270);
            ctx.quadraticCurveTo(1768, 390, 1798, 950);
            ctx.stroke();
        }

        // 5. Hanging Traditional Persian Lanterns (چراغدان‌های سنتی معلق با زنجیر زرین)
        const lanternDefs = [
            { x: 340, y: 380, chainLen: 380, scale: 0.85 },
            { x: 1720, y: 360, chainLen: 360, scale: 0.95 },
            { x: 1024, y: 190, chainLen: 190, scale: 0.7 }
        ];

        lanternDefs.forEach(l => {
            // Golden Hanging Chain
            ctx.strokeStyle = 'rgba(255, 215, 0, 0.28)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(l.x, 0);
            ctx.lineTo(l.x, l.y - 45 * l.scale);
            ctx.stroke();

            // Brass Top Dome
            ctx.fillStyle = '#b38728';
            ctx.beginPath();
            ctx.arc(l.x, l.y - 45 * l.scale, 20 * l.scale, Math.PI, 0);
            ctx.fill();

            // Glowing Glass Body
            const bodyGrad = ctx.createRadialGradient(l.x, l.y, 5 * l.scale, l.x, l.y, 35 * l.scale);
            bodyGrad.addColorStop(0, '#fff4cc');
            bodyGrad.addColorStop(0.5, theme.bokehColors[0]);
            bodyGrad.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
            ctx.fillStyle = bodyGrad;
            ctx.beginPath();
            ctx.arc(l.x, l.y, 30 * l.scale, 0, Math.PI * 2);
            ctx.fill();

            // Lower Crystal / Tassel
            ctx.fillStyle = '#d4af37';
            ctx.beginPath();
            ctx.moveTo(l.x - 10 * l.scale, l.y + 30 * l.scale);
            ctx.lineTo(l.x + 10 * l.scale, l.y + 30 * l.scale);
            ctx.lineTo(l.x, l.y + 55 * l.scale);
            ctx.closePath();
            ctx.fill();
        });

        // 6. Scattered Celestial Persian Stardust & Atmospheric Bokeh Orbs
        for (let i = 0; i < 26; i++) {
            const bx = 100 + pseudoRand(i * 3) * 1848;
            const by = 80 + pseudoRand(i * 3 + 1) * 780;
            const br = 12 + pseudoRand(i * 3 + 2) * 52;
            const bColor = theme.bokehColors[i % theme.bokehColors.length];

            const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
            bGrad.addColorStop(0, bColor);
            bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = bGrad;
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();

            // Twinkling Persian 8-pointed star dust
            if (i % 3 === 0) {
                ctx.save();
                ctx.translate(bx, by);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
                ctx.lineWidth = 1.8;
                for (let r = 0; r < 4; r++) {
                    ctx.rotate(Math.PI / 4);
                    ctx.beginPath();
                    ctx.moveTo(-10, 0);
                    ctx.lineTo(10, 0);
                    ctx.stroke();
                }
                ctx.restore();
            }
        }

        // 7. Subtle Persian Ceiling Medallion (شمسه‌کاری شاهی)
        ctx.save();
        ctx.translate(1024, 210);
        ctx.strokeStyle = 'rgba(255, 215, 0, 0.08)';
        ctx.lineWidth = 2.5;
        for (let r = 0; r < 12; r++) {
            ctx.rotate(Math.PI / 6);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(24, 42, 0, 80);
            ctx.quadraticCurveTo(-24, 42, 0, 0);
            ctx.stroke();
        }
        ctx.restore();

        // 8. Cinematic Vignette
        const vigGrad = ctx.createRadialGradient(1024, 576, 550, 1024, 576, 1280);
        vigGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vigGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0.24)');
        vigGrad.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
        ctx.fillStyle = vigGrad;
        ctx.fillRect(0, 0, 2048, 1152);

        ctx.restore();

        const tex = new THREE.CanvasTexture(canvas);
        if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
        if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        return tex;
    }

    updateThemeBackground(themeKey = 'AMETHYST', levelIndex = 1) {
        const theme = this.getPalaceTheme(themeKey);

        // Dispose previous texture to prevent memory leaks
        if (this.currentBgTexture) {
            this.currentBgTexture.dispose();
        }

        // Generate and assign 100% full-viewport seamless background
        this.currentBgTexture = this.generateLuxuryBackgroundTexture(themeKey, levelIndex);
        this.scene.background = this.currentBgTexture;

        // Adapt scene rim lights to harmonize with the level's gem color!
        if (this.leftRimLight) {
            this.leftRimLight.color.setHex(theme.rimLight);
        }
        if (this.rightRimLight) {
            this.rightRimLight.color.setHex(theme.accentLight);
        }

        // Also update HTML canvas container fallback CSS gradient for instant visual cohesion
        const container = document.getElementById('game-container');
        if (container) {
            container.style.background = theme.cssBackground;
        }

        return theme;
    }

    setupEnvironment() {
        // 1. Full-screen 100% edge-to-edge Scene Background (NEVER cuts off, NO black bars!)
        this.currentBgTexture = this.generateLuxuryBackgroundTexture('AMETHYST', 1);
        this.scene.background = this.currentBgTexture;

        // 2. Realistic Persian Walnut Wood Table (Massive, seamless grounded surface)
        const tableCanvas = document.createElement('canvas');
        tableCanvas.width = 1024;
        tableCanvas.height = 1024;
        const ctx = tableCanvas.getContext('2d');

        // Dark rich polished walnut base with depth
        const grad = ctx.createLinearGradient(0, 0, 1024, 0);
        grad.addColorStop(0, '#26140b');
        grad.addColorStop(0.5, '#3a1f12');
        grad.addColorStop(1, '#26140b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1024, 1024);

        // Wood grain stripes
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        for (let i = 0; i < 1024; i += 6) {
            ctx.fillRect(i, 0, 3, 1024);
        }

        // Soft subtle warm Khatam table runner band
        const runnerGrad = ctx.createLinearGradient(0, 0, 0, 1024);
        runnerGrad.addColorStop(0, 'rgba(100, 20, 30, 0.85)');
        runnerGrad.addColorStop(0.5, 'rgba(130, 25, 40, 0.95)');
        runnerGrad.addColorStop(1, 'rgba(100, 20, 30, 0.85)');
        ctx.fillStyle = runnerGrad;
        ctx.fillRect(100, 0, 824, 1024);

        // Fine gold Khatam filigree inlay borders
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.85)';
        ctx.lineWidth = 10;
        ctx.strokeRect(100, 0, 824, 1024);

        ctx.strokeStyle = 'rgba(255, 215, 0, 0.55)';
        ctx.lineWidth = 3;
        ctx.strokeRect(115, 0, 794, 1024);

        const tableTexture = new THREE.CanvasTexture(tableCanvas);
        tableTexture.wrapS = THREE.RepeatWrapping;
        tableTexture.wrapT = THREE.RepeatWrapping;

        // Massive circular/oval table that extends far beyond camera view in all directions
        const tableGeom = new THREE.CylinderGeometry(28, 30, 0.8, 64);
        const tableMat = new THREE.MeshStandardMaterial({
            map: tableTexture,
            roughness: 0.28, // Polished satin sheen
            metalness: 0.14
        });
        const table = new THREE.Mesh(tableGeom, tableMat);
        table.position.set(0, -0.4, 0); // Top of table is exactly at y = 0
        table.receiveShadow = true;
        this.scene.add(table);
    }

    setupEventListeners() {
        window.addEventListener('resize', () => this.onWindowResize());

        // Pointer move for dynamic 3D camera parallax
        window.addEventListener('pointermove', (e) => {
            const normX = (e.clientX / window.innerWidth) * 2 - 1;
            const normY = (e.clientY / window.innerHeight) * 2 - 1;
            this.targetCamX = normX * 0.35;
            this.targetCamY = 2.6 - normY * 0.20;
        });

        // Handle both pointer and touch
        this.container.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    }

    onWindowResize() {
        this.width = this.container.clientWidth || window.innerWidth;
        this.height = this.container.clientHeight || window.innerHeight;

        this.camera.aspect = this.width / this.height;

        const boltCount = window.gameController?.bolts?.length || 4;
        this.updateCameraFraming(boltCount);

        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.width, this.height);
    }

    updateCameraFraming(boltCount) {
        if (!this.camera) return;
        const count = Math.max(3, boltCount || 4);
        const boltSpan = (count - 1) * 1.35 + 2.2;

        const vFovTan = Math.tan((this.camera.fov * Math.PI) / 360);
        const reqZforWidth = (boltSpan * 0.5) / (vFovTan * Math.max(0.4, this.camera.aspect));
        const reqZforHeight = 3.6 / vFovTan;

        const targetZ = Math.max(7.2, Math.max(reqZforWidth, reqZforHeight));
        this.camera.position.z = targetZ;
        this.camera.position.y = 2.6; // Eye level across the table
        this.camera.lookAt(0, 1.1, 0);
        this.camera.updateProjectionMatrix();
    }

    onPointerDown(event) {
        if (!window.gameController) return;

        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObjects(this.scene.children, true);

        let boltFound = false;
        for (let hit of intersects) {
            let obj = hit.object;
            // Climb up to find userData with boltIndex or currentBolt
            while (obj) {
                if (obj.userData) {
                    if (obj.userData.boltIndex !== undefined) {
                        window.gameController.handleBoltClick(obj.userData.boltIndex);
                        boltFound = true;
                        return;
                    }
                    if (obj.userData.currentBolt !== undefined) {
                        window.gameController.handleBoltClick(obj.userData.currentBolt);
                        boltFound = true;
                        return;
                    }
                }
                obj = obj.parent;
            }
        }

        // Tapping empty space / background: deselect active nut smoothly
        if (!boltFound && window.gameController.selectedBoltIndex !== null) {
            const activeBolt = window.gameController.bolts[window.gameController.selectedBoltIndex];
            if (activeBolt) {
                window.gameController.deselectTopBatch(activeBolt);
            }
        }
    }

    animate() {
        requestAnimationFrame(this.animate);
        const delta = this.clock.getDelta();

        // Smooth camera parallax damping
        if (this.targetCamX !== undefined) {
            this.camera.position.x += (this.targetCamX - this.camera.position.x) * 0.05;
            this.camera.position.y += (this.targetCamY - this.camera.position.y) * 0.05;
            this.camera.lookAt(0, 1.10, 0);
        }

        // Update FX
        if (this.fx) {
            this.fx.update(delta);
        }

        // Update active animation tweens
        if (window.gameController) {
            window.gameController.updateAnimations(delta);
        }

        this.renderer.render(this.scene, this.camera);
    }
}

window.GameScene = GameScene;
