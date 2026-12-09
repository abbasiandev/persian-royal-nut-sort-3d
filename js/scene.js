// Ultra-High Resolution 3D Scene Adapter, Lighting, PBR Table Environment, and Camera
// Clean Architecture 3D View Adapter (ThreeGameView / GameScene)
// Encapsulates WebGL rendering, mesh life cycle, and tween animations.

class GameScene {
    constructor(canvasContainer, qualityParams) {
        // 1. Render Mode & Quality Parameters (MatCap fast path for mobile, PBR for desktop)
        this.quality = qualityParams || (window.DeviceProfile ? window.DeviceProfile.params : {
            renderMode: 'pbr',
            antialias: true, precision: 'highp', maxPixelRatio: 2, minPixelRatio: 1.5,
            shadows: { enabled: true, mapSize: 2048, soft: true }, castShadowMode: 'all',
            env: { bgWidth: 2048, bgHeight: 1152, bokehCount: 48, tableSize: 1024 },
            fx: { trailPoolSize: 120, confettiCount: 140, spiralStars: 28, spiralGlow: true, trailStride: 1 },
            texCacheMax: 4, parallax: true
        });

        this.container = canvasContainer;
        this.width = this.container.clientWidth || window.innerWidth;
        this.height = this.container.clientHeight || window.innerHeight;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(42, this.width / this.height, 0.1, 100);

        // Position camera matching the perspective of shot_01.webp
        this.camera.position.set(0, 3.2, 7.8);
        this.camera.lookAt(0, 1.4, 0);

        // Opaque WebGL swapchain (alpha: false, stencil: false) enables Chrome Android's
        // hardware overlay compositor path instead of per-frame full-screen alpha blending.
        this.renderer = new THREE.WebGLRenderer({
            antialias: this.quality.antialias,
            alpha: false,
            depth: true,
            stencil: false,
            preserveDrawingBuffer: false,
            powerPreference: 'high-performance',
            precision: this.quality.precision
        });
        this.renderer.setSize(this.width, this.height);

        // Inspect GPU renderer string so known entry/mid-low mobile GPUs (e.g. Adreno 610
        // on Redmi Note 12, Mali-G52/G57) start directly at a crisp, smooth pixelRatio.
        let gpuRenderer = '';
        try {
            const gl = this.renderer.getContext();
            const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
            if (ext) gpuRenderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
        } catch (e) { /* extension blocked */ }
        const isWeakGPU = Boolean(
            window.DeviceProfile &&
            typeof window.DeviceProfile.isWeakMobileGPU === 'function' &&
            window.DeviceProfile.isWeakMobileGPU(gpuRenderer)
        );
        const initialMaxDpr = (this.quality.renderMode === 'matcap' && isWeakGPU)
            ? Math.min(this.quality.maxPixelRatio, 1.35)
            : this.quality.maxPixelRatio;
        this._currentPixelRatio = Math.min(window.devicePixelRatio || 1, initialMaxDpr);
        this.renderer.setPixelRatio(this._currentPixelRatio);

        this.renderer.shadowMap.enabled = this.quality.shadows.enabled;
        this.renderer.shadowMap.autoUpdate = false;
        this.renderer.shadowMap.needsUpdate = this.quality.shadows.enabled;
        this.renderer.shadowMap.type = this.quality.shadows.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;
        if (THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;
        if (THREE.SRGBColorSpace) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.container.appendChild(this.renderer.domElement);

        this.maxAnisotropy = (this.renderer.capabilities && typeof this.renderer.capabilities.getMaxAnisotropy === 'function')
            ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
            : 4;

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.targetCamX = 0;
        this.targetCamY = 2.6;

        // Render, adaptive DPR guard & shadow scheduling flags
        this._needsRender = true;
        this._needsShadowUpdate = Boolean(this.quality.shadows.enabled);
        this._lastRenderTime = 0;
        this._lastAnimTick = 0;
        this._perfSamples = [];
        this._perfStepDowns = 0;
        this._prevAnimNow = 0;
        this._hitboxes = [];
        this._isCoarsePointer = Boolean(window.DeviceProfile && window.DeviceProfile.isCoarsePointer);

        // Theme texture cache: regenerate once per theme, not on every level load
        this._texCache = new Map();
        this._texCacheMax = this.quality.texCacheMax;
        this._cachedTextures = new Set();

        // Camera parallax is only meaningful with a fine pointer (mouse);
        // touch devices skip it so the camera matrix stops updating every frame.
        this.parallaxEnabled = this.quality.parallax &&
            ((typeof window.matchMedia !== 'function') || window.matchMedia('(pointer: fine)').matches);

        this.matcaps = null;
        if (this.quality.renderMode === 'matcap') {
            this.matcaps = this.createStudioMatcaps();
        } else {
            this.setupStudioEnvironment();
            this.setupLighting();
        }

        this.boltFactory = new BoltFactory(this.quality, this.maxAnisotropy, this.matcaps);
        this.nutFactory = new NutFactory(this.quality, this.matcaps);
        this.fx = new FXManager(this.scene, this.quality);

        // 3D Scene View Entities
        this.boltMeshes = []; // Array<{ boltIndex, group, posX, nutMeshes: Array<Mesh> }>
        this.activeAnimations = [];
        this.onBoltClick = null;
        this.onEmptySpaceClick = null;

        this.setupEnvironment();
        this.setupEventListeners();

        this.animate = this.animate.bind(this);
        this.clock = new THREE.Clock();
        this._rafId = requestAnimationFrame(this.animate);

        // Pause the render loop entirely while the tab is hidden (mobile battery/GPU saver)
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                cancelAnimationFrame(this._rafId);
            } else {
                this.clock.getDelta();
                this._lastAnimTick = 0;
                this._prevAnimNow = 0;
                this.markDirty(false);
                this._rafId = requestAnimationFrame(this.animate);
            }
        });
    }

    markDirty(updateShadows = false) {
        this._needsRender = true;
        if (updateShadows && this.quality.shadows.enabled) {
            this._needsShadowUpdate = true;
        }
    }

    /**
     * Generates lightweight 256×256 procedural Studio MatCap sphere textures ('steel',
     * 'brass', 'enamel') for mobile tiers. Eliminates PMREMGenerator and dynamic PBR lights
     * while delivering crisp metallic chrome threads, antique brass rosettes, and glossy enamel.
     */
    createStudioMatcaps() {
        const size = 256;
        const half = (size - 1) * 0.5;

        const norm = (x, y, z) => {
            const len = Math.sqrt(x * x + y * y + z * z) || 1;
            return [x / len, y / len, z / len];
        };
        const L1 = norm(0.32, 0.58, 0.75); // main studio key softbox
        const L2 = norm(0.75, 0.25, 0.60); // warm right lantern rim
        const L3 = norm(-0.78, 0.28, 0.55); // cool left reflector fill

        const makeMatcapTex = (shaderFn) => {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            const img = ctx.createImageData(size, size);
            const data = img.data;

            for (let py = 0; py < size; py++) {
                const rawNy = 1 - (py / half);
                for (let px = 0; px < size; px++) {
                    const rawNx = (px / half) - 1;
                    let nx = rawNx;
                    let ny = rawNy;
                    const r2 = nx * nx + ny * ny;
                    if (r2 > 1.0) {
                        const invR = 1.0 / Math.sqrt(r2);
                        nx *= invR;
                        ny *= invR;
                    }
                    const nz = Math.sqrt(Math.max(0, 1.0 - Math.min(1.0, r2)));
                    const [r, g, b] = shaderFn(nx, ny, nz);
                    const idx = (py * size + px) * 4;
                    data[idx]     = Math.max(0, Math.min(255, Math.round(r * 255)));
                    data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
                    data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
                    data[idx + 3] = 255;
                }
            }
            ctx.putImageData(img, 0, 0);
            const tex = new THREE.CanvasTexture(canvas);
            if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
            tex.generateMipmaps = false;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            return tex;
        };

        const steel = makeMatcapTex((nx, ny, nz) => {
            const ndl1 = Math.max(0, nx * L1[0] + ny * L1[1] + nz * L1[2]);
            const ndl2 = Math.max(0, nx * L2[0] + ny * L2[1] + nz * L2[2]);
            const ndl3 = Math.max(0, nx * L3[0] + ny * L3[1] + nz * L3[2]);
            const band = 0.56 + 0.26 * ny + 0.14 * Math.sin(ny * Math.PI);
            const spec1 = Math.pow(ndl1, 22) * 0.65;
            const spec2 = Math.pow(ndl2, 10) * 0.22;
            const fill3 = Math.pow(ndl3, 8) * 0.18;
            const rim = Math.pow(1 - nz, 2.6) * 0.28;
            return [
                band + spec1 + spec2 * 1.05 + fill3 * 0.80 + rim * 0.85,
                band * 1.01 + spec1 + spec2 * 0.95 + fill3 * 0.96 + rim * 0.95,
                band * 1.04 + spec1 + spec2 * 0.75 + fill3 * 1.08 + rim * 1.08
            ];
        });

        const brass = makeMatcapTex((nx, ny, nz) => {
            const ndl1 = Math.max(0, nx * L1[0] + ny * L1[1] + nz * L1[2]);
            const ndl2 = Math.max(0, nx * L2[0] + ny * L2[1] + nz * L2[2]);
            const envTone = 0.52 + 0.48 * ndl1 + 0.12 * ny;
            const spec1 = Math.pow(ndl1, 24) * 0.65;
            const spec2 = Math.pow(ndl2, 10) * 0.22;
            const rim = Math.pow(1 - nz, 2.6) * 0.25;
            return [
                0.78 * envTone + spec1 * 1.00 + spec2 * 1.00 + rim * 0.85,
                0.56 * envTone + spec1 * 0.90 + spec2 * 0.82 + rim * 0.65,
                0.22 * envTone + spec1 * 0.62 + spec2 * 0.45 + rim * 0.28
            ];
        });

        const enamel = makeMatcapTex((nx, ny, nz) => {
            const ndl1 = Math.max(0, nx * L1[0] + ny * L1[1] + nz * L1[2]);
            const diff = 0.62 + 0.36 * ndl1 + 0.10 * Math.max(0, ny);
            const spec = Math.pow(ndl1, 28) * 0.42;
            const rim = Math.pow(1 - nz, 3.0) * 0.18;
            const lum = Math.min(1.0, diff + spec + rim);
            return [lum, lum, lum];
        });

        return { steel, brass, enamel };
    }

    /**
     * Generates a lightweight procedural Studio IBL Environment Map via PMREMGenerator.
     * Gives metallic steel bolts, antique brass rosettes, and glazed Minakari nuts
     * luminous, photorealistic reflections instead of pitch-black dead metal.
     */
    setupStudioEnvironment() {
        if (typeof THREE.PMREMGenerator !== 'function') return;
        try {
            const envCanvas = document.createElement('canvas');
            envCanvas.width = 256;
            envCanvas.height = 128;
            const ctx = envCanvas.getContext('2d');

            // Smooth vertical studio sky-to-floor bounce gradient
            const grad = ctx.createLinearGradient(0, 0, 0, 128);
            grad.addColorStop(0.00, '#fff7e8'); // overhead warm studio ceiling
            grad.addColorStop(0.28, '#cbd7e6'); // bright studio upper wall
            grad.addColorStop(0.48, '#546478'); // neutral metallic horizon band
            grad.addColorStop(0.55, '#2b2230'); // royal velvet table reflection horizon
            grad.addColorStop(1.00, '#180f18'); // warm dark floor bounce
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 256, 128);

            // Overhead bright softbox strip (creates crisp vertical sheen on steel cylinders)
            const topBox = ctx.createLinearGradient(0, 8, 0, 44);
            topBox.addColorStop(0, 'rgba(255, 252, 245, 0.95)');
            topBox.addColorStop(1, 'rgba(255, 252, 245, 0.0)');
            ctx.fillStyle = topBox;
            ctx.fillRect(20, 8, 216, 36);

            // Left crisp studio cool-silver vertical reflector strip
            const leftStrip = ctx.createLinearGradient(28, 0, 76, 0);
            leftStrip.addColorStop(0, 'rgba(180, 235, 255, 0.0)');
            leftStrip.addColorStop(0.5, 'rgba(220, 248, 255, 0.92)');
            leftStrip.addColorStop(1, 'rgba(180, 235, 255, 0.0)');
            ctx.fillStyle = leftStrip;
            ctx.fillRect(28, 16, 48, 86);

            // Front-right warm golden palace lantern reflector strip
            const rightStrip = ctx.createLinearGradient(168, 0, 224, 0);
            rightStrip.addColorStop(0, 'rgba(255, 225, 160, 0.0)');
            rightStrip.addColorStop(0.5, 'rgba(255, 242, 200, 0.95)');
            rightStrip.addColorStop(1, 'rgba(255, 225, 160, 0.0)');
            ctx.fillStyle = rightStrip;
            ctx.fillRect(168, 14, 56, 88);

            // Front key highlight softbox
            const keySpot = ctx.createRadialGradient(128, 38, 4, 128, 38, 36);
            keySpot.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
            keySpot.addColorStop(0.5, 'rgba(255, 245, 230, 0.45)');
            keySpot.addColorStop(1, 'rgba(255, 245, 230, 0.0)');
            ctx.fillStyle = keySpot;
            ctx.fillRect(88, 0, 80, 76);

            const rawTex = new THREE.CanvasTexture(envCanvas);
            if (THREE.sRGBEncoding) rawTex.encoding = THREE.sRGBEncoding;
            rawTex.mapping = THREE.EquirectangularReflectionMapping;

            const pmrem = new THREE.PMREMGenerator(this.renderer);
            pmrem.compileEquirectangularShader();
            const rt = pmrem.fromEquirectangular(rawTex);
            this.envMap = rt.texture;
            this.scene.environment = this.envMap;

            rawTex.dispose();
            pmrem.dispose();
        } catch (err) {
            console.warn('[GameScene] Studio PMREM environment unavailable, using direct lights:', err);
        }
    }

    setupLighting() {
        // Warm sky + rich royal floor hemisphere bounce (works hand-in-hand with PMREM IBL)
        const hemiLight = new THREE.HemisphereLight(0xfff5e8, 0x261822, 0.60);
        this.scene.add(hemiLight);

        // Main warm key directional light (casts crisp shadows onto the velvet table)
        const dirLight = new THREE.DirectionalLight(0xfff4e6, 1.35);
        dirLight.position.set(4, 9, 7);
        dirLight.castShadow = this.quality.shadows.enabled;
        dirLight.shadow.mapSize.width = this.quality.shadows.mapSize;
        dirLight.shadow.mapSize.height = this.quality.shadows.mapSize;
        dirLight.shadow.camera.near = 0.5;
        dirLight.shadow.camera.far = 24;
        dirLight.shadow.camera.left = -7.5;
        dirLight.shadow.camera.right = 7.5;
        dirLight.shadow.camera.top = 5.5;
        dirLight.shadow.camera.bottom = -2;
        dirLight.shadow.bias = -0.0005;
        dirLight.shadow.normalBias = 0.02;
        this.scene.add(dirLight);

        // Persian Dynamic rim / fill light from left (adapts to level theme)
        this.leftRimLight = new THREE.DirectionalLight(0x00d2d3, 0.72);
        this.leftRimLight.position.set(-6, 4, -2);
        this.scene.add(this.leftRimLight);

        // Warm golden rim light from right rear (adapts to level theme)
        this.rightRimLight = new THREE.DirectionalLight(0xf39c12, 0.58);
        this.rightRimLight.position.set(6, 4, -4);
        this.scene.add(this.rightRimLight);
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
                fogColor: 0x011721,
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
                fogColor: 0x21020a,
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
                fogColor: 0x211600,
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
                fogColor: 0x040f21,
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
                fogColor: 0x011a13,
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
                fogColor: 0x180624,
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
                fogColor: 0x1f0c00,
                cssBackground: 'radial-gradient(ellipse at 50% 35%, #4a2003 0%, #260f01 50%, #0d0400 100%)'
            }
        };

        return THEMES[themeKey] || THEMES.AMETHYST;
    }

    generateLuxuryBackgroundTexture(themeKey = 'AMETHYST', levelIndex = 1) {
        const theme = this.getPalaceTheme(themeKey);
        const env = this.quality.env;
        const canvas = document.createElement('canvas');
        canvas.width = env.bgWidth;
        canvas.height = env.bgHeight;
        const ctx = canvas.getContext('2d');
        // All drawing below uses native 2048×1152 coordinates; the scale
        // renders it at the tier's resolution (cheap textures on mobile).
        ctx.scale(env.bgWidth / 2048, env.bgHeight / 1152);

        // Level-independent seed (texture is cached per theme, so it must not vary per level)
        const themeSeed = (themeKey.charCodeAt(0) + themeKey.length) * 7.7;
        const pseudoRand = (i) => {
            const x = Math.sin(themeSeed * 127.1 + i * 311.7) * 43758.5453123;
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

        // 4. Procedural Persian Architectural Arch (stable per theme)
        const ARCH_TYPES = { TURQUOISE: 0, POMEGRANATE: 1, EMERALD: 2, AMETHYST: 0 };
        const archType = (ARCH_TYPES[themeKey] !== undefined) ? ARCH_TYPES[themeKey] : (themeKey.length % 3);
        ctx.save();

        if (archType === 0) {
            ctx.strokeStyle = theme.archStroke;
            ctx.lineWidth = 16;
            ctx.beginPath();
            ctx.moveTo(240, 950);
            ctx.bezierCurveTo(340, 420, 780, 240, 1024, 210);
            ctx.bezierCurveTo(1268, 240, 1708, 420, 1808, 950);
            ctx.stroke();

            ctx.strokeStyle = theme.archInnerStroke;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(290, 950);
            ctx.bezierCurveTo(380, 450, 800, 280, 1024, 250);
            ctx.bezierCurveTo(1248, 280, 1668, 450, 1758, 950);
            ctx.stroke();
        } else if (archType === 1) {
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

        // 5. Hanging Traditional Persian Lanterns
        const lanternDefs = [
            { x: 340, y: 380, chainLen: 380, scale: 0.85 },
            { x: 1720, y: 360, chainLen: 360, scale: 0.95 },
            { x: 1024, y: 190, chainLen: 190, scale: 0.7 }
        ];

        lanternDefs.forEach(l => {
            ctx.strokeStyle = 'rgba(255, 215, 0, 0.28)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(l.x, 0);
            ctx.lineTo(l.x, l.chainLen);
            ctx.stroke();

            ctx.save();
            ctx.translate(l.x, l.chainLen);
            ctx.scale(l.scale, l.scale);

            ctx.fillStyle = 'rgba(255, 230, 130, 0.85)';
            ctx.beginPath();
            ctx.arc(0, 0, 32, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = 'rgba(212, 175, 55, 0.85)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(0, -42);
            ctx.lineTo(26, -16);
            ctx.lineTo(22, 28);
            ctx.lineTo(0, 48);
            ctx.lineTo(-22, 28);
            ctx.lineTo(-26, -16);
            ctx.closePath();
            ctx.stroke();
            ctx.restore();
        });

        // 6. Luxury Persian Arabesque Ceiling Rosettes
        const rosetteCount = 3;
        for (let r = 0; r < rosetteCount; r++) {
            const rx = 360 + r * 650;
            const ry = 150 + Math.sin(r + levelIndex) * 35;
            ctx.save();
            ctx.translate(rx, ry);
            ctx.strokeStyle = 'rgba(255, 215, 0, 0.08)';
            ctx.lineWidth = 2;

            for (let petal = 0; petal < 12; petal++) {
                ctx.rotate(Math.PI / 6);
                ctx.beginPath();
                ctx.ellipse(0, 48, 12, 36, 0, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();
        }

        // 7. Bokeh Dust Motes & Golden Light Particles
        for (let i = 0; i < env.bokehCount; i++) {
            const bx = pseudoRand(i * 3 + 1) * 2048;
            const by = pseudoRand(i * 3 + 2) * 1050;
            const bRadius = 4 + pseudoRand(i * 3 + 3) * 32;
            const col = theme.bokehColors[i % theme.bokehColors.length];

            const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, bRadius);
            bGrad.addColorStop(0, col);
            bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

            ctx.fillStyle = bGrad;
            ctx.beginPath();
            ctx.arc(bx, by, bRadius, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();

        const texture = new THREE.CanvasTexture(canvas);
        if (THREE.sRGBEncoding) texture.encoding = THREE.sRGBEncoding;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        return texture;
    }

    generateTableTexture(themeKey = 'TURQUOISE') {
        const tableSize = this.quality.env.tableSize;
        const tableCanvas = document.createElement('canvas');
        tableCanvas.width = tableSize;
        tableCanvas.height = tableSize;
        const ctx = tableCanvas.getContext('2d');
        // Native 1024² coordinates, rendered at the tier's resolution
        ctx.scale(tableSize / 1024, tableSize / 1024);

        // 1. Rich dark antique walnut wood base
        const woodGrad = ctx.createRadialGradient(512, 512, 80, 512, 512, 650);
        woodGrad.addColorStop(0, '#1c100a');
        woodGrad.addColorStop(0.5, '#120904');
        woodGrad.addColorStop(0.85, '#0a0402');
        woodGrad.addColorStop(1, '#050201');
        ctx.fillStyle = woodGrad;
        ctx.fillRect(0, 0, 1024, 1024);

        // Subtle concentric wood growth rings
        for (let i = 0; i < 32; i++) {
            const rad = 100 + i * 22;
            ctx.strokeStyle = `rgba(180, 110, 50, ${0.025 + (i % 3) * 0.015})`;
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.arc(512, 512, rad, 0, Math.PI * 2);
            ctx.stroke();
        }

        // 2. Central Palace Velvet Runner tailored to Theme
        const runnerPalette = {
            TURQUOISE: ['#04202c', '#08384d', '#0c4d6a', '#08384d', '#04202c'],
            POMEGRANATE: ['#28040d', '#420716', '#5c0b1f', '#420716', '#28040d'],
            SAFFRON: ['#2e1f02', '#473003', '#664504', '#473003', '#2e1f02'],
            LAPIS: ['#061329', '#0c234a', '#12336b', '#0c234a', '#061329'],
            EMERALD: ['#032118', '#07382a', '#0b4d3a', '#07382a', '#032118'],
            AMETHYST: ['#1c072b', '#2e0c47', '#421266', '#2e0c47', '#1c072b'],
            AMBER: ['#2b1202', '#451d03', '#632904', '#451d03', '#2b1202']
        };

        const colors = runnerPalette[themeKey] || runnerPalette.TURQUOISE;
        const runnerGrad = ctx.createLinearGradient(0, 0, 0, 1024);
        runnerGrad.addColorStop(0, colors[0]);
        runnerGrad.addColorStop(0.3, colors[1]);
        runnerGrad.addColorStop(0.5, colors[2]);
        runnerGrad.addColorStop(0.7, colors[3]);
        runnerGrad.addColorStop(1, colors[4]);
        ctx.fillStyle = runnerGrad;
        ctx.fillRect(160, 0, 704, 1024);

        // Persian gold embroidery borders (Khatam-Kari filigree)
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.85)';
        ctx.lineWidth = 8;
        ctx.strokeRect(160, 0, 704, 1024);

        ctx.strokeStyle = 'rgba(255, 215, 0, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(175, 0, 674, 1024);

        // Corner golden arabesque solar motifs
        const corners = [[160, 100], [160, 924], [864, 100], [864, 924]];
        corners.forEach(([cx, cy]) => {
            ctx.fillStyle = 'rgba(255, 215, 0, 0.7)';
            ctx.beginPath();
            ctx.arc(cx, cy, 6, 0, Math.PI * 2);
            ctx.fill();
        });

        // Baked soft studio spotlight vignette (keeps unlit MeshBasicMaterial lush on mobile!)
        if (this.quality.renderMode === 'matcap') {
            const spotGrad = ctx.createRadialGradient(512, 480, 90, 512, 512, 620);
            spotGrad.addColorStop(0, 'rgba(255, 240, 220, 0.16)');
            spotGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.0)');
            spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
            ctx.fillStyle = spotGrad;
            ctx.fillRect(0, 0, 1024, 1024);
        }

        const texture = new THREE.CanvasTexture(tableCanvas);
        if (THREE.sRGBEncoding) texture.encoding = THREE.sRGBEncoding;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = this.maxAnisotropy;
        return texture;
    }

    /**
     * Center-crops the 16:9 palace background texture to match the active viewport aspect
     * so portrait phones display proportional arches and lanterns with zero horizontal squashing.
     */
    updateBackgroundAspect() {
        if (!this.bgTexture || !this.width || !this.height) return;
        const viewAspect = this.width / this.height;
        const texAspect = 2048 / 1152;
        if (viewAspect < texAspect) {
            const cropWidth = Math.max(0.28, viewAspect / texAspect);
            this.bgTexture.repeat.set(cropWidth, 1);
            this.bgTexture.offset.set((1 - cropWidth) * 0.5, 0);
        } else {
            const cropHeight = Math.max(0.28, texAspect / viewAspect);
            this.bgTexture.repeat.set(1, cropHeight);
            this.bgTexture.offset.set(0, (1 - cropHeight) * 0.5);
        }
        this.bgTexture.needsUpdate = true;
    }

    updateThemeBackground(dominantColorKey = 'TURQUOISE', levelIndex = 1) {
        const theme = this.getPalaceTheme(dominantColorKey);

        // Cache textures per theme (generation is expensive; theme only changes every few levels)
        let cached = this._texCache.get(dominantColorKey);
        if (!cached) {
            // LRU eviction of the oldest theme when the cache is full
            if (this._texCache.size >= this._texCacheMax) {
                const oldestKey = this._texCache.keys().next().value;
                const oldest = this._texCache.get(oldestKey);
                if (oldest) {
                    if (oldest.bg) oldest.bg.dispose();
                    if (oldest.table) oldest.table.dispose();
                    this._cachedTextures.delete(oldest.bg);
                    this._cachedTextures.delete(oldest.table);
                }
                this._texCache.delete(oldestKey);
            }
            cached = {
                bg: this.generateLuxuryBackgroundTexture(dominantColorKey, levelIndex),
                table: this.generateTableTexture(dominantColorKey)
            };
            this._texCache.set(dominantColorKey, cached);
            this._cachedTextures.add(cached.bg);
            this._cachedTextures.add(cached.table);
        }

        this.bgTexture = cached.bg;
        this.scene.background = this.bgTexture;
        this.updateBackgroundAspect();

        if (this.leftRimLight) {
            this.leftRimLight.color.setHex(theme.rimLight);
        }
        if (this.rightRimLight) {
            this.rightRimLight.color.setHex(theme.accentLight);
        }

        if (this.tableMesh && this.tableMesh.material) {
            // Dispose a replaced non-cached map (e.g. the initial setupEnvironment texture)
            const oldMap = this.tableMesh.material.map;
            if (oldMap && oldMap !== cached.table && !this._cachedTextures.has(oldMap)) {
                oldMap.dispose();
            }
            this.tableMesh.material.map = cached.table;
            this.tableMesh.material.needsUpdate = true;
        }

        if (this.scene.fog && theme.fogColor) {
            this.scene.fog.color.setHex(theme.fogColor);
        }

        const container = document.getElementById('game-container');
        if (container && theme.cssBackground) {
            container.style.background = theme.cssBackground;
        }
        this.markDirty(false);
    }

    updateAtmosphereTheme(dominantColorKey, levelIndex) {
        this.updateThemeBackground(dominantColorKey, levelIndex);
    }

    setupEnvironment() {
        const tableTexture = this.generateTableTexture('TURQUOISE');
        const isMatcap = this.quality.renderMode === 'matcap';
        const tableGeom = new THREE.CylinderGeometry(24, 26, 0.8, isMatcap ? 24 : 48);
        const tableMat = isMatcap
            ? new THREE.MeshBasicMaterial({
                map: tableTexture,
                color: new THREE.Color(1.32, 1.32, 1.32)
            })
            : new THREE.MeshStandardMaterial({
                map: tableTexture,
                roughness: 0.88, // Deep matte royal velvet — prevents studio envMap glare washout!
                metalness: 0.04,
                envMapIntensity: 0.22
            });
        this.tableMesh = new THREE.Mesh(tableGeom, tableMat);
        this.tableMesh.position.set(0, -0.4, 0);
        this.tableMesh.receiveShadow = !isMatcap;
        this.scene.add(this.tableMesh);

        // Atmospheric Persian Palace Fog to blend distant horizons seamlessly
        this.scene.fog = new THREE.FogExp2(0x011721, 0.022);
        this.updateThemeBackground('TURQUOISE', 1);
    }

    setupEventListeners() {
        window.addEventListener('resize', () => this.onWindowResize());

        if (this.parallaxEnabled) {
            window.addEventListener('pointermove', (e) => {
                const normX = (e.clientX / window.innerWidth) * 2 - 1;
                const normY = (e.clientY / window.innerHeight) * 2 - 1;
                this.targetCamX = normX * 0.35;
                this.targetCamY = 2.6 - normY * 0.20;
                this.markDirty(false);
            });
        }

        this.container.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    }

    onWindowResize() {
        this.width = this.container.clientWidth || window.innerWidth;
        this.height = this.container.clientHeight || window.innerHeight;

        this.camera.aspect = this.width / this.height;
        this.updateCameraFraming(this.boltMeshes.length || 4);
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.width, this.height);
        this.updateBackgroundAspect();
        this.markDirty(false);
    }

    updateCameraFraming(boltCount) {
        if (!this.camera) return;
        const count = Math.max(3, boltCount || 4);
        const boltSpan = (count - 1) * 1.35 + 2.2;

        const vFovTan = Math.tan((this.camera.fov * Math.PI) / 360);
        const isPortrait = this.camera.aspect < 1.0;

        // In portrait mode on mobile, use ergonomic aspect factor with safe bounds
        const effectiveAspect = Math.max(0.38, this.camera.aspect);
        const reqZforWidth = (boltSpan * 0.5) / (vFovTan * effectiveAspect);
        const reqZforHeight = 3.6 / vFovTan;

        const targetZ = Math.max(7.2, Math.max(reqZforWidth, reqZforHeight));
        this.camera.position.z = targetZ;

        if (isPortrait) {
            // Elevated dynamic eye level to maintain rich 3D tactile perspective and safe margins
            const elevation = Math.min(1.2, (targetZ - 7.2) * 0.08);
            this.camera.position.y = 2.6 + elevation;
            this.camera.lookAt(0, 1.25, 0);
        } else {
            this.camera.position.y = 2.6;
            this.camera.lookAt(0, 1.10, 0);
        }
        this.camera.updateProjectionMatrix();
    }

    onPointerDown(event) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        // Raycast only against cached bolt hitboxes (zero per-tap array allocation)
        const intersects = this.raycaster.intersectObjects(this._hitboxes, false);

        for (let hit of intersects) {
            let obj = hit.object;
            // Ignore nuts currently flying in animation to prevent race conditions!
            if (obj.userData && obj.userData.inFlight) continue;

            while (obj) {
                if (obj.userData && obj.userData.boltIndex !== undefined) {
                    if (this.onBoltClick) {
                        this.onBoltClick(obj.userData.boltIndex);
                    }
                    return;
                }
                obj = obj.parent;
            }
        }

        // Tapping empty space / background
        if (this.onEmptySpaceClick) {
            this.onEmptySpaceClick();
        }
    }

    // ====================================================================
    // Board Rebuild & Mesh Life Cycle (Driven by SSOT Snapshot)
    // ====================================================================

    rebuildBoard(snapshot) {
        // Clear existing 3D elements and dispose per-instance materials (geometries are shared!)
        this.boltMeshes.forEach(b => {
            if (b.targetRingMesh && b.targetRingMesh.material) {
                b.targetRingMesh.material.dispose();
            }
            this.scene.remove(b.group);
            b.nutMeshes.forEach(m => {
                if (m.userData && !m.userData.isSharedMaterial && m.material) {
                    m.material.dispose();
                }
                this.scene.remove(m);
            });
        });
        this.boltMeshes = [];
        this.activeAnimations = [];
        this.wobble = null;
        this.fx.clearAllSpirals();
        if (typeof this.fx.clearConfetti === 'function') this.fx.clearConfetti();

        const boltCount = snapshot.bolts.length;
        const spacing = 1.35;
        const startX = -((boltCount - 1) * spacing) / 2;

        snapshot.bolts.forEach((nutList, bIdx) => {
            const posX = startX + bIdx * spacing;
            const boltGroup = this.boltFactory.createBolt(bIdx, 4);
            boltGroup.position.set(posX, 0, 0);
            this.scene.add(boltGroup);

            const nutMeshes = [];
            nutList.forEach((nutData, sIdx) => {
                const nutMesh = this.nutFactory.createNut(nutData.colorKey, nutData.isMystery);
                const nutY = this.boltFactory.getNutY(sIdx);
                nutMesh.position.set(posX, nutY, 0);
                nutMesh.userData.boltIndex = bIdx;
                nutMesh.userData.stackIndex = sIdx;
                nutMesh.userData.inFlight = false;
                nutMesh.children.forEach(c => c.userData.boltIndex = bIdx);
                this.scene.add(nutMesh);
                nutMeshes.push(nutMesh);
            });

            this.boltMeshes.push({
                boltIndex: bIdx,
                group: boltGroup,
                posX: posX,
                nutMeshes: nutMeshes,
                targetRingMesh: boltGroup.userData.targetRingMesh
            });
        });

        this._hitboxes = this.boltMeshes.map(b => b.group.userData.hitMesh).filter(Boolean);
        this.updateCameraFraming(boltCount);
        this.onWindowResize();
        this.markDirty(true);
    }

    addNewBoltMesh(newBoltIndex, totalBolts) {
        const spacing = 1.35;
        const startX = -((totalBolts - 1) * spacing) / 2;

        // Reposition existing bolts
        this.boltMeshes.forEach((b, idx) => {
            const posX = startX + idx * spacing;
            b.posX = posX;
            b.group.position.x = posX;
            b.nutMeshes.forEach(m => m.position.x = posX);
            if (this.fx.activeSpirals.has(b.boltIndex)) {
                this.fx.removeCompletedSpiral(b.boltIndex);
                this.fx.createCompletedSpiral(b.boltIndex, new THREE.Vector3(posX, 0, 0));
            }
        });

        // Add new empty bolt
        const newPosX = startX + newBoltIndex * spacing;
        const newGroup = this.boltFactory.createBolt(newBoltIndex, 4);
        newGroup.position.set(newPosX, 0, 0);
        this.scene.add(newGroup);

        this.boltMeshes.push({
            boltIndex: newBoltIndex,
            group: newGroup,
            posX: newPosX,
            nutMeshes: [],
            targetRingMesh: newGroup.userData.targetRingMesh
        });

        this._hitboxes = this.boltMeshes.map(b => b.group.userData.hitMesh).filter(Boolean);
        this.updateCameraFraming(totalBolts);
        this.markDirty(true);
    }

    // ====================================================================
    // Visual Destination Indicators & Feedback
    // ====================================================================

    highlightValidDestinations(sourceBoltIndex, matchColor, maxStack) {
        this.boltMeshes.forEach(b => {
            if (b.boltIndex === sourceBoltIndex) return;
            const ring = b.targetRingMesh;
            if (!ring) return;

            const canAccept = (b.nutMeshes.length < maxStack) && (
                b.nutMeshes.length === 0 ||
                b.nutMeshes[b.nutMeshes.length - 1].userData.colorKey === matchColor
            );

            if (canAccept) {
                ring.material.color.setHex(0xffd700);
                ring.material.opacity = 0.85;
                ring.visible = true;
            } else {
                ring.material.opacity = 0.0;
                ring.visible = false;
            }
        });
        this.markDirty(false);
    }

    clearTargetIndicators() {
        this.boltMeshes.forEach(b => {
            if (b.targetRingMesh) {
                b.targetRingMesh.material.opacity = 0.0;
                b.targetRingMesh.material.color.setHex(0xffd700);
                b.targetRingMesh.visible = false;
            }
        });
        this.markDirty(false);
    }

    flashBoltBaseRingRed(boltIndex) {
        const bolt = this.boltMeshes[boltIndex];
        const ring = bolt?.targetRingMesh;
        if (ring) {
            ring.material.color.setHex(0xff3838);
            ring.material.opacity = 0.95;
            ring.visible = true;
            this.markDirty(false);
            setTimeout(() => {
                ring.material.opacity = 0.0;
                ring.material.color.setHex(0xffd700);
                ring.visible = false;
                this.markDirty(false);
            }, 300);
        }
    }

    shakeHoveredNuts() {
        const liftingAnims = this.activeAnimations.filter(a => a.type === 'linear' || a.isLifted);
        if (liftingAnims.length === 0) return;

        // State-based wobble, advanced by the main rAF loop (no nested requestAnimationFrame)
        const animCfg = (window.GameConfig && window.GameConfig.ANIMATION) || {};
        this.wobble = {
            anims: liftingAnims,
            elapsed: 0,
            duration: (animCfg.WOBBLE_DURATION_MS || 260) / 1000,
            amplitude: animCfg.WOBBLE_AMPLITUDE || 0.14,
            frequency: animCfg.WOBBLE_FREQUENCY || 6.0,
            baseXs: liftingAnims.map(a => a.mesh.position.x)
        };
        this.markDirty(false);
    }

    pulseHintSourceBolt(boltIndex) {
        const bolt = this.boltMeshes[boltIndex];
        if (!bolt || bolt.nutMeshes.length === 0) return;
        const topNut = bolt.nutMeshes[bolt.nutMeshes.length - 1];
        topNut.position.y += 0.2;
        this.markDirty(true);
        setTimeout(() => {
            if (topNut) {
                topNut.position.y -= 0.2;
                this.markDirty(true);
            }
        }, 1500);
    }

    // ====================================================================
    // Nut Batch Lift & Drop Animations
    // ====================================================================

    animateBatchLift(boltIndex, count, onComplete) {
        const bolt = this.boltMeshes[boltIndex];
        if (!bolt || bolt.nutMeshes.length < count) return;

        const baseHoverY = this.boltFactory.getHoverY();
        const batch = bolt.nutMeshes.slice(bolt.nutMeshes.length - count);

        batch.forEach((mesh, idx) => {
            const hoverY = baseHoverY + idx * 0.44;
            mesh.userData.inFlight = true;
            this.activeAnimations.push({
                mesh: mesh,
                startPos: mesh.position.clone(),
                targetPos: new THREE.Vector3(bolt.posX, hoverY, 0),
                progress: 0,
                duration: 0.22,
                type: 'linear',
                isLifted: true,
                onComplete: () => {
                    mesh.userData.inFlight = false;
                    if (idx === batch.length - 1 && onComplete) onComplete();
                }
            });
        });
    }

    animateBatchDrop(boltIndex, count, onComplete) {
        const bolt = this.boltMeshes[boltIndex];
        if (!bolt || bolt.nutMeshes.length < count) return;

        const batch = bolt.nutMeshes.slice(bolt.nutMeshes.length - count);
        const startIndex = bolt.nutMeshes.length - count;

        batch.forEach((mesh, idx) => {
            const originalY = this.boltFactory.getNutY(startIndex + idx);
            mesh.userData.inFlight = true;
            this.activeAnimations.push({
                mesh: mesh,
                startPos: mesh.position.clone(),
                targetPos: new THREE.Vector3(bolt.posX, originalY, 0),
                progress: 0,
                duration: 0.20,
                type: 'linear',
                onComplete: () => {
                    mesh.userData.inFlight = false;
                    if (idx === batch.length - 1 && onComplete) onComplete();
                }
            });
        });
    }

    animateSwitchDrop(boltIndex, count) {
        const bolt = this.boltMeshes[boltIndex];
        if (!bolt || bolt.nutMeshes.length < count) return;

        const batch = bolt.nutMeshes.slice(bolt.nutMeshes.length - count);
        const startIndex = bolt.nutMeshes.length - count;

        batch.forEach((mesh, idx) => {
            const origY = this.boltFactory.getNutY(startIndex + idx);
            mesh.userData.inFlight = true;
            this.activeAnimations.push({
                mesh: mesh,
                startPos: mesh.position.clone(),
                targetPos: new THREE.Vector3(bolt.posX, origY, 0),
                progress: 0,
                duration: 0.16,
                type: 'linear',
                onComplete: () => {
                    mesh.userData.inFlight = false;
                }
            });
        });
    }

    animateExcessReturn(boltIndex, excessCount) {
        const bolt = this.boltMeshes[boltIndex];
        if (!bolt) return;
        const batch = bolt.nutMeshes.slice(bolt.nutMeshes.length - excessCount);
        const startIndex = bolt.nutMeshes.length - excessCount;

        batch.forEach((mesh, idx) => {
            const origY = this.boltFactory.getNutY(startIndex + idx);
            mesh.userData.inFlight = true;
            this.activeAnimations.push({
                mesh: mesh,
                startPos: mesh.position.clone(),
                targetPos: new THREE.Vector3(bolt.posX, origY, 0),
                progress: 0,
                duration: 0.18,
                type: 'linear',
                onComplete: () => {
                    mesh.userData.inFlight = false;
                }
            });
        });
    }

    // ====================================================================
    // Cascading Parabolic Flight Move
    // ====================================================================

    animateCascadingMove({ sourceBoltIndex, targetBoltIndex, transferCount, colorKey, onNutLanded, onComplete }) {
        const sourceBolt = this.boltMeshes[sourceBoltIndex];
        const targetBolt = this.boltMeshes[targetBoltIndex];
        if (!sourceBolt || !targetBolt) return;

        // Pop moving meshes from source bolt view array
        const movingMeshes = sourceBolt.nutMeshes.splice(sourceBolt.nutMeshes.length - transferCount, transferCount);
        const startTargetIndex = targetBolt.nutMeshes.length;

        // Push into target bolt view array
        movingMeshes.forEach((mesh, idx) => {
            targetBolt.nutMeshes.push(mesh);
            mesh.userData.boltIndex = targetBoltIndex;
            mesh.userData.stackIndex = startTargetIndex + idx;
            mesh.userData.inFlight = true;
            mesh.children.forEach(c => c.userData.boltIndex = targetBoltIndex);
        });

        const baseHoverY = this.boltFactory.getHoverY();
        const colorHex = window.NUT_COLORS[colorKey]?.hex || 0xffffff;

        movingMeshes.forEach((mesh, idx) => {
            const staggerDelay = idx * 0.08;
            const targetY = this.boltFactory.getNutY(startTargetIndex + idx);
            const arcPeak = baseHoverY + 0.55 + idx * 0.2;

            this.activeAnimations.push({
                mesh: mesh,
                startX: sourceBolt.posX,
                endX: targetBolt.posX,
                hoverY: baseHoverY + idx * 0.44,
                arcPeak: arcPeak,
                targetY: targetY,
                progress: -staggerDelay,
                duration: 0.42,
                type: 'arcMove',
                colorHex: colorHex,
                trailTick: idx,
                onComplete: () => {
                    mesh.userData.inFlight = false;
                    mesh.position.set(targetBolt.posX, targetY, 0);
                    if (onNutLanded) onNutLanded(idx);

                    if (idx === movingMeshes.length - 1 && onComplete) {
                        onComplete();
                    }
                }
            });
        });
    }

    canFastForwardLifting() {
        return this.activeAnimations.length > 0 && this.activeAnimations.every(a => a.type === 'linear');
    }

    fastForwardLifting() {
        const anims = [...this.activeAnimations];
        this.activeAnimations = [];
        anims.forEach(anim => {
            if (anim.targetPos) anim.mesh.position.copy(anim.targetPos);
            if (anim.mesh.userData) anim.mesh.userData.inFlight = false;
            if (anim.onComplete) {
                try {
                    anim.onComplete();
                } catch (err) {
                    console.error('[GameScene] fastForwardLifting callback error:', err);
                }
            }
        });
        this.markDirty(true);
    }

    clearAllAnimations() {
        this.activeAnimations = [];
        this.wobble = null;
        this.markDirty(true);
    }

    // ====================================================================
    // FX & Particle Adapters
    // ====================================================================

    addCompletedSpiral(boltIndex, colorHex) {
        const bolt = this.boltMeshes[boltIndex];
        if (bolt) {
            this.fx.createCompletedSpiral(boltIndex, new THREE.Vector3(bolt.posX, 0, 0), colorHex);
            this.markDirty(false);
        }
    }

    removeCompletedSpiral(boltIndex) {
        this.fx.removeCompletedSpiral(boltIndex);
        this.markDirty(false);
    }

    revealMysteryNutMesh(boltIndex, stackIndex) {
        const bolt = this.boltMeshes[boltIndex];
        if (bolt && bolt.nutMeshes[stackIndex]) {
            this.nutFactory.revealMysteryNut(bolt.nutMeshes[stackIndex]);
            this.markDirty(false);
        }
    }

    spawnVictoryFX() {
        this.fx.spawnVictoryConfetti();
        this.markDirty(false);
    }

    // ====================================================================
    // Three.js Render & Animation Loop
    // ====================================================================

    updateAnimations(delta) {
        for (let i = this.activeAnimations.length - 1; i >= 0; i--) {
            const anim = this.activeAnimations[i];
            anim.progress += delta / anim.duration;

            if (anim.progress < 0) continue; // stagger delay

            if (anim.type === 'linear') {
                const t = Math.min(1, anim.progress);
                // Crisp cubic ease-out for responsive, snappy nut lift & drop
                const inv = 1 - t;
                const ease = 1 - inv * inv * inv;
                anim.mesh.position.lerpVectors(anim.startPos, anim.targetPos, ease);
                anim.mesh.rotation.y += delta * 6;
            } else if (anim.type === 'arcMove') {
                const t = Math.min(1, anim.progress);

                if (t < 0.6) {
                    const subT = t / 0.6;
                    const easeX = Math.sin((subT * Math.PI) / 2);
                    const currentX = anim.startX + (anim.endX - anim.startX) * easeX;
                    const arcY = anim.hoverY + Math.sin(subT * Math.PI) * 0.45;
                    anim.mesh.position.set(currentX, arcY, 0);
                    anim.mesh.rotation.y += delta * 12;
                    anim.mesh.rotation.z = (anim.endX - anim.startX) * 0.15 * Math.sin(subT * Math.PI);

                    const stride = (this.quality.fx && this.quality.fx.trailStride) || 1;
                    anim.trailTick = ((anim.trailTick || 0) + 1);
                    if (anim.trailTick % stride === 0) {
                        this.fx.spawnTrailParticle(anim.mesh.position, anim.colorHex);
                    }
                } else {
                    const subT = (t - 0.6) / 0.4;
                    const easeY = subT * subT;
                    const currentY = anim.hoverY + (anim.targetY - anim.hoverY) * easeY;
                    anim.mesh.position.set(anim.endX, currentY, 0);
                    anim.mesh.rotation.z = 0;
                    anim.mesh.rotation.y += delta * 18;
                }
            }

            if (anim.progress >= 1) {
                // CRITICAL: Always remove animation BEFORE running onComplete so a throwing
                // or re-entrant callback can NEVER trigger an infinite 60 FPS crash-loop!
                this.activeAnimations.splice(i, 1);
                if (anim.onComplete) {
                    try {
                        anim.onComplete();
                    } catch (err) {
                        console.error('[GameScene] Animation onComplete error:', err);
                    }
                }
            }
        }

        // Advance hover wobble (folded in from the former nested rAF loop)
        if (this.wobble) {
            const w = this.wobble;
            w.elapsed += delta;
            const p = w.elapsed / w.duration;
            if (p >= 1) {
                w.anims.forEach((anim, i) => { anim.mesh.position.x = w.baseXs[i]; });
                this.wobble = null;
            } else {
                const offset = Math.sin(p * Math.PI * w.frequency) * w.amplitude * (1 - p);
                w.anims.forEach((anim, i) => { anim.mesh.position.x = w.baseXs[i] + offset; });
            }
        }
    }

    animate(now = performance.now()) {
        this._rafId = requestAnimationFrame(this.animate);

        const hasAnimations = this.activeAnimations.length > 0 || Boolean(this.wobble);
        const hasFastFX = this.fx ? this.fx.hasActiveFastFX() : false;
        const hasSpirals = this.fx ? this.fx.activeSpirals.size > 0 : false;

        let cameraMoving = false;
        if (this.parallaxEnabled && this.targetCamX !== undefined) {
            const dx = this.targetCamX - this.camera.position.x;
            const dy = this.targetCamY - this.camera.position.y;
            if (Math.abs(dx) > 0.0008 || Math.abs(dy) > 0.0008) {
                cameraMoving = true;
            }
        }

        // Idle mobile GPU pacing: skip identical frames when completely static,
        // and pace idle spiral-only frames cleanly (~30fps) on touch devices.
        if (!hasAnimations && !hasFastFX && !cameraMoving && !this._needsRender) {
            this._prevAnimNow = 0;
            if (!hasSpirals) {
                this._lastAnimTick = now;
                return;
            }
            if (this._isCoarsePointer && (now - this._lastRenderTime) < 32) return;
        }

        const delta = this._lastAnimTick ? Math.min((now - this._lastAnimTick) / 1000, 0.05) : 0.016;
        this._lastAnimTick = now;

        if (cameraMoving) {
            this.camera.position.x += (this.targetCamX - this.camera.position.x) * 0.05;
            this.camera.position.y += (this.targetCamY - this.camera.position.y) * 0.05;
            this.camera.lookAt(0, 1.10, 0);
        }

        if (hasAnimations) {
            // Adaptive DPR Guard: if sustained mid-animation frame times exceed 23ms (< 43 FPS),
            // step down pixelRatio smoothly to restore locked 60 FPS on slow mobile GPUs.
            if (this._prevAnimNow) {
                const dtMs = now - this._prevAnimNow;
                if (dtMs > 4 && dtMs < 120) {
                    this._perfSamples.push(dtMs);
                    if (this._perfSamples.length >= 18) {
                        const avgMs = this._perfSamples.reduce((a, b) => a + b, 0) / this._perfSamples.length;
                        const minDpr = this.quality.minPixelRatio || 1.0;
                        if (avgMs > 23 && this._perfStepDowns < 3 && this._currentPixelRatio > minDpr) {
                            this._currentPixelRatio = Math.max(minDpr, +(this._currentPixelRatio - 0.2).toFixed(2));
                            this.renderer.setPixelRatio(this._currentPixelRatio);
                            this._perfStepDowns++;
                        }
                        this._perfSamples.length = 0;
                    }
                }
            }
            this._prevAnimNow = now;
            this.updateAnimations(delta);
            this._needsRender = true;
            if (this.quality.shadows.enabled) this._needsShadowUpdate = true;
        } else {
            this._prevAnimNow = 0;
        }

        if (this.fx && (hasFastFX || hasSpirals)) {
            this.fx.update(delta);
        }

        if (this._needsShadowUpdate && this.renderer.shadowMap.enabled) {
            this.renderer.shadowMap.needsUpdate = true;
            this._needsShadowUpdate = false;
        }

        this.renderer.render(this.scene, this.camera);
        this._needsRender = false;
        this._lastRenderTime = now;
    }
}

window.GameScene = GameScene;
