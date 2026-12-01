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
    // HIGH = today's desktop visuals (pixelRatio and shadow map capped at
    // more reasonable 2 / 2048² — visually indistinguishable, far cheaper).
    const TIERS = {
        LOW: Object.freeze({
            tier: 'LOW',
            antialias: false,
            precision: 'mediump',
            maxPixelRatio: 1.5,
            shadows: { enabled: false, mapSize: 1024, soft: false },
            castShadowMode: 'none', // 'none' | 'structural' | 'all'
            nut: {
                materialClass: 'standard',   // no clearcoat/transmission/bump pipeline
                sharedMaterials: true,       // one material per color, no per-nut clone
                clearcoat: 0,
                transmission: 0,
                holeSegments: 24,
                extrudeSteps: 1,
                bevelSegments: 2,
                innerThreadRadialSeg: 12,
                innerThreadHeightSeg: 1
            },
            bolt: {
                latheSegments: 24,
                threadPitch: 0.144,
                capSegments: 24,
                rimSegments: 24,
                baseSegments: 24,
                flangeSegments: 24,
                hitboxSegments: 8,
                ringSegments: 24
            },
            fx: {
                trailPoolSize: 40,
                confettiCount: 60,
                spiralStars: 12,
                spiralGlow: false
            },
            env: { bgWidth: 1024, bgHeight: 576, bokehCount: 20, tableSize: 512 },
            texCacheMax: 2,
            parallax: false
        }),

        MID: Object.freeze({
            tier: 'MID',
            antialias: false,
            precision: 'highp',
            maxPixelRatio: 2,
            shadows: { enabled: true, mapSize: 1024, soft: false },
            castShadowMode: 'structural',
            nut: {
                materialClass: 'physical',
                sharedMaterials: true,
                clearcoat: 0.6,
                transmission: 0,
                holeSegments: 32,
                extrudeSteps: 2,
                bevelSegments: 3,
                innerThreadRadialSeg: 20,
                innerThreadHeightSeg: 4
            },
            bolt: {
                latheSegments: 40,
                threadPitch: 0.096,
                capSegments: 32,
                rimSegments: 32,
                baseSegments: 36,
                flangeSegments: 32,
                hitboxSegments: 12,
                ringSegments: 32
            },
            fx: {
                trailPoolSize: 80,
                confettiCount: 100,
                spiralStars: 20,
                spiralGlow: true
            },
            env: { bgWidth: 1536, bgHeight: 864, bokehCount: 32, tableSize: 768 },
            texCacheMax: 4,
            parallax: false
        }),

        HIGH: Object.freeze({
            tier: 'HIGH',
            antialias: true,
            precision: 'highp',
            maxPixelRatio: 2,
            shadows: { enabled: true, mapSize: 2048, soft: true },
            castShadowMode: 'all',
            nut: {
                materialClass: 'physical',
                sharedMaterials: false,
                clearcoat: 1.0,
                transmission: 0.02,
                holeSegments: 48,
                extrudeSteps: 2,
                bevelSegments: 5,
                innerThreadRadialSeg: 32,
                innerThreadHeightSeg: 8
            },
            bolt: {
                latheSegments: 64,
                threadPitch: 0.072,
                capSegments: 48,
                rimSegments: 48,
                baseSegments: 48,
                flangeSegments: 40,
                hitboxSegments: 16,
                ringSegments: 36
            },
            fx: {
                trailPoolSize: 120,
                confettiCount: 150,
                spiralStars: 30,
                spiralGlow: true
            },
            env: { bgWidth: 2048, bgHeight: 1152, bokehCount: 48, tableSize: 1024 },
            texCacheMax: 4,
            parallax: true
        })
    };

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
        const mem = navigator.deviceMemory || 4; // GB (Chrome-only; Safari undefined → 4)
        const dpr = window.devicePixelRatio || 1;

        // Desktop default
        if (!coarse && !mobileUA && cores >= 4) return 'HIGH';

        // Weak phones: few cores, little RAM, or very dense retina panels
        if ((coarse || mobileUA) && (cores <= 4 || mem <= 3 || dpr > 2.6)) return 'LOW';

        // Modern phones (coarse pointer, ≥6 cores, ≥4 GB)
        return 'MID';
    }

    const profile = {
        tierName: detectTier(),
        params: null,
        tiers: TIERS, // all tier definitions (e.g. for WebGL-failure LOW retry)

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
