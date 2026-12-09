/**
 * Persian Royal Nut Sort 3D - Device Profile & Quality Tiers
 * Core Layer: Static device capability detection → render quality parameters.
 * Resolved ONCE before the WebGL context is created (antialias cannot be
 * changed post-creation, so this module must load before scene.js).
 *
 * Node-safe: every browser API access is typeof-guarded so the clean
 * architecture test suite can require() this module under Node.
 */

(function (global) {
    'use strict';

    // Concrete parameter values per quality tier.
    // Mobile tiers (LOW/MID) use the ultra-fast studio MatCap pipeline + contact AO
    // shadow discs so mid-range phones (e.g. Redmi Note 12 / Adreno 610, Mali-G52)
    // run at a locked 60 FPS with crisp metallic bolts and vivid jewel enamel nuts.
    const TIERS = {
        LOW: Object.freeze({
            tier: 'LOW',
            renderMode: 'matcap',
            antialias: false,
            precision: 'highp',
            maxPixelRatio: 1.25,
            minPixelRatio: 1.0,
            shadows: { enabled: false, mapSize: 512, soft: false },
            castShadowMode: 'none', // 'none' | 'structural' | 'all'
            nut: {
                materialClass: 'matcap',
                sharedMaterials: true,
                includeInnerThread: false,
                clearcoat: 0,
                transmission: 0,
                holeSegments: 16,
                extrudeSteps: 1,
                bevelSegments: 2,
                innerThreadRadialSeg: 12,
                innerThreadHeightSeg: 1
            },
            bolt: {
                radialSegments: 22,
                latheSegments: 22,
                threadPitch: 0.092,
                threadTexWidth: 256,
                threadTexHeight: 512,
                capSegments: 22,
                rimSegments: 22,
                baseSegments: 22,
                flangeSegments: 22,
                hitboxSegments: 8,
                ringSegments: 22
            },
            fx: {
                trailPoolSize: 36,
                confettiCount: 48,
                spiralStars: 12,
                spiralGlow: false,
                trailStride: 2
            },
            env: { bgWidth: 768, bgHeight: 432, bokehCount: 16, tableSize: 512 },
            texCacheMax: 2,
            parallax: false
        }),

        MID: Object.freeze({
            tier: 'MID',
            renderMode: 'matcap',
            antialias: true,
            precision: 'highp',
            maxPixelRatio: 1.6,
            minPixelRatio: 1.1,
            shadows: { enabled: false, mapSize: 1024, soft: false },
            castShadowMode: 'none',
            nut: {
                materialClass: 'matcap',
                sharedMaterials: true,
                includeInnerThread: false,
                clearcoat: 0,
                transmission: 0,
                holeSegments: 20,
                extrudeSteps: 1,
                bevelSegments: 2,
                innerThreadRadialSeg: 16,
                innerThreadHeightSeg: 1
            },
            bolt: {
                radialSegments: 28,
                latheSegments: 28,
                threadPitch: 0.088,
                threadTexWidth: 512,
                threadTexHeight: 1024,
                capSegments: 28,
                rimSegments: 28,
                baseSegments: 28,
                flangeSegments: 28,
                hitboxSegments: 10,
                ringSegments: 28
            },
            fx: {
                trailPoolSize: 64,
                confettiCount: 72,
                spiralStars: 18,
                spiralGlow: true,
                trailStride: 2
            },
            env: { bgWidth: 1024, bgHeight: 576, bokehCount: 24, tableSize: 512 },
            texCacheMax: 3,
            parallax: false
        }),

        HIGH: Object.freeze({
            tier: 'HIGH',
            renderMode: 'pbr',
            antialias: true,
            precision: 'highp',
            maxPixelRatio: 2,
            minPixelRatio: 1.5,
            shadows: { enabled: true, mapSize: 2048, soft: true },
            castShadowMode: 'all',
            nut: {
                materialClass: 'physical',
                sharedMaterials: true,
                includeInnerThread: true,
                clearcoat: 0.75,
                transmission: 0,
                holeSegments: 36,
                extrudeSteps: 1,
                bevelSegments: 4,
                innerThreadRadialSeg: 24,
                innerThreadHeightSeg: 1
            },
            bolt: {
                radialSegments: 40,
                latheSegments: 40,
                threadPitch: 0.084,
                threadTexWidth: 512,
                threadTexHeight: 1024,
                capSegments: 40,
                rimSegments: 40,
                baseSegments: 40,
                flangeSegments: 36,
                hitboxSegments: 12,
                ringSegments: 36
            },
            fx: {
                trailPoolSize: 120,
                confettiCount: 140,
                spiralStars: 28,
                spiralGlow: true,
                trailStride: 1
            },
            env: { bgWidth: 2048, bgHeight: 1152, bokehCount: 48, tableSize: 1024 },
            texCacheMax: 4,
            parallax: true
        })
    };

    const WEAK_MOBILE_GPU_RE = /Adreno\s*\(TM\)\s*(3|4|5\d\d|610|612)|Mali-(4|T|G3|G51|G52|G57|G68)|PowerVR|Apple A(8|9|10|11)\b|SwiftShader/i;

    function isWeakMobileGPU(rendererString) {
        if (!rendererString || typeof rendererString !== 'string') return false;
        return WEAK_MOBILE_GPU_RE.test(rendererString);
    }

    function detectTier() {
        // No browser APIs (e.g. Node test run) → assume desktop-class
        if (typeof window === 'undefined' || typeof navigator === 'undefined') {
            return 'HIGH';
        }

        // Manual override (QA/debug) — requires reload to apply
        try {
            if (typeof localStorage !== 'undefined' && global.GameConfig && global.GameConfig.STORAGE_KEYS) {
                const override = localStorage.getItem(global.GameConfig.STORAGE_KEYS.QUALITY_OVERRIDE);
                if (override && TIERS[override.toUpperCase()]) {
                    return override.toUpperCase();
                }
            }
        } catch (e) { /* storage blocked — continue with auto detection */ }

        let coarse = false;
        try {
            coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
        } catch (e) { /* matchMedia unavailable */ }

        const mobileUA = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent || '');
        const cores = navigator.hardwareConcurrency || 4;
        const hasMem = typeof navigator.deviceMemory === 'number';
        const mem = hasMem ? navigator.deviceMemory : 4; // Safari omits deviceMemory

        // Desktop default
        if (!coarse && !mobileUA && cores >= 4) return 'HIGH';

        // Only demote genuinely constrained phones (≤2 cores or explicitly ≤3 GB RAM).
        // Avoid demoting iOS Safari devices where hardwareConcurrency is privacy-capped at 4.
        if ((coarse || mobileUA) && (cores <= 2 || (hasMem && mem <= 3))) return 'LOW';

        // Modern phones (iPhone, modern Android)
        return 'MID';
    }

    const profile = {
        tierName: detectTier(),
        params: null,
        tiers: TIERS, // all tier definitions (e.g. for WebGL-failure LOW retry)
        isWeakMobileGPU,

        get tier() { return this.tierName; },

        get isCoarsePointer() {
            try {
                return typeof window !== 'undefined' &&
                    typeof window.matchMedia === 'function' &&
                    window.matchMedia('(pointer: coarse)').matches;
            } catch (e) {
                return false;
            }
        }
    };
    profile.params = TIERS[profile.tierName];

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = profile;
    }
    if (typeof global !== 'undefined') {
        global.DeviceProfile = profile;
    }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
