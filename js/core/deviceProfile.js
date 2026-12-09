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
    // All tiers use highp precision + IBL-backed MeshStandardMaterial bolts so
    // metallic threads stay crisp, smooth, and moiré-free on every phone screen.
    const TIERS = {
        LOW: Object.freeze({
            tier: 'LOW',
            antialias: false,
            precision: 'highp',
            maxPixelRatio: 1.5,
            shadows: { enabled: false, mapSize: 512, soft: false },
            castShadowMode: 'none', // 'none' | 'structural' | 'all'
            nut: {
                materialClass: 'standard',   // fast single-lobe PBR with IBL
                sharedMaterials: true,       // one material per color, no per-nut clone
                clearcoat: 0,
                transmission: 0,
                holeSegments: 20,
                extrudeSteps: 1,
                bevelSegments: 2,
                innerThreadRadialSeg: 16,
                innerThreadHeightSeg: 1
            },
            bolt: {
                radialSegments: 24,
                latheSegments: 24,
                threadPitch: 0.092,
                threadTexWidth: 256,
                threadTexHeight: 512,
                capSegments: 24,
                rimSegments: 24,
                baseSegments: 24,
                flangeSegments: 24,
                hitboxSegments: 8,
                ringSegments: 24
            },
            fx: {
                trailPoolSize: 48,
                confettiCount: 60,
                spiralStars: 14,
                spiralGlow: false
            },
            env: { bgWidth: 1024, bgHeight: 576, bokehCount: 20, tableSize: 512 },
            texCacheMax: 2,
            parallax: false
        }),

        MID: Object.freeze({
            tier: 'MID',
            antialias: true,
            precision: 'highp',
            maxPixelRatio: 2,
            shadows: { enabled: true, mapSize: 1024, soft: false },
            castShadowMode: 'structural',
            nut: {
                materialClass: 'standard',   // rich glossy enamel via PMREM IBL at 2.5x faster mobile GPU cost
                sharedMaterials: true,
                clearcoat: 0,
                transmission: 0,
                holeSegments: 28,
                extrudeSteps: 1,
                bevelSegments: 3,
                innerThreadRadialSeg: 20,
                innerThreadHeightSeg: 1
            },
            bolt: {
                radialSegments: 32,
                latheSegments: 32,
                threadPitch: 0.088,
                threadTexWidth: 512,
                threadTexHeight: 1024,
                capSegments: 32,
                rimSegments: 32,
                baseSegments: 32,
                flangeSegments: 32,
                hitboxSegments: 10,
                ringSegments: 32
            },
            fx: {
                trailPoolSize: 80,
                confettiCount: 90,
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
                sharedMaterials: true,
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
