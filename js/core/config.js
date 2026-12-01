/**
 * Persian Royal Nut Sort 3D - Core Game Configuration
 * Clean Architecture Domain Layer: Centralized Constants, Dimensions, Timings, and Rewards.
 * Zero Magic Numbers across the entire application.
 */

(function (global) {
    'use strict';

    const GameConfig = Object.freeze({
        // 1. Board & Physics Dimensions
        PHYSICS: Object.freeze({
            STACK_MAX: 4,
            MAX_EXTRA_BOLTS: 2,
            BOLT_SPACING: 1.35,
            NUT_COLLAR_Y: 0.16,
            NUT_BASE_Y: 0.395,
            NUT_STEP_Y: 0.455,
            BASE_HOVER_Y: 2.45,
            HOVER_STACK_STEP_Y: 0.44,
            ARC_PEAK_BASE: 0.55,
            ARC_PEAK_STEP: 0.2,
            CLICK_HITBOX_RADIUS: 0.64,
            CLICK_HITBOX_HEIGHT_PAD: 0.6,
            TARGET_RING_INNER: 0.70,
            TARGET_RING_OUTER: 0.98,
            BASE_ROSETTE_BOTTOM_RADIUS: 0.80,
            BASE_ROSETTE_TOP_RADIUS: 0.72,
            BASE_ROSETTE_HEIGHT: 0.10,
            COLLAR_FLANGE_BOTTOM_RADIUS: 0.52,
            COLLAR_FLANGE_TOP_RADIUS: 0.46,
            COLLAR_FLANGE_HEIGHT: 0.06
        }),

        // 2. Camera & Viewport Calculations
        CAMERA: Object.freeze({
            FOV: 42,
            NEAR: 0.1,
            FAR: 100,
            DEFAULT_POSITION: Object.freeze({ x: 0, y: 3.2, z: 7.8 }),
            DEFAULT_LOOK_AT: Object.freeze({ x: 0, y: 1.4, z: 0 }),
            FRAME_LOOK_AT: Object.freeze({ x: 0, y: 1.1, z: 0 }),
            BASE_EYE_Y: 2.6,
            BASE_TARGET_Z: 7.2,
            MIN_ASPECT: 0.4,
            SPAN_PADDING: 2.2,
            PARALLAX_X_FACTOR: 0.35,
            PARALLAX_Y_FACTOR: 0.20,
            PARALLAX_DAMPING: 0.05
        }),

        // 3. Animation Timings & Durations (in seconds, unless suffixed with _MS)
        ANIMATION: Object.freeze({
            LIFT_DURATION: 0.22,
            DROP_DURATION: 0.20,
            SWITCH_DROP_DURATION: 0.16,
            UNMOVED_DROP_DURATION: 0.18,
            FLIGHT_DURATION: 0.42,
            STAGGER_DELAY: 0.08,
            ROTATION_LIFT_SPEED: 6.0,
            ROTATION_FLIGHT_X_SPEED: 12.0,
            ROTATION_DROP_SPEED: 18.0,
            WOBBLE_DURATION_MS: 260,
            WOBBLE_AMPLITUDE: 0.14,
            WOBBLE_FREQUENCY: 6.0,
            STAR_POP_INITIAL_DELAY_MS: 400,
            STAR_POP_STAGGER_MS: 280,
            COIN_ROLL_INTERVAL_MS: 45,
            TOAST_DEFAULT_DURATION_MS: 3800,
            HINT_BANNER_TIMEOUT_MS: 4000,
            HINT_LIFT_BOUNCE_MS: 1500,
            TARGET_RING_FLASH_MS: 300,
            MODAL_OPEN_DELAY_MS: 500
        }),

        // 4. Scoring, Stars, and Economic Rewards
        ECONOMY: Object.freeze({
            DEFAULT_MIN_MOVES: 8,
            STAR_3_DELTA: 2,   // movesCount <= minMoves + 2 => 3 stars
            STAR_2_DELTA: 6,   // movesCount <= minMoves + 6 => 2 stars
            BASE_WIN_COINS: 150,
            COINS_PER_STAR: 50,
            XP_PER_STAR: 35,
            INITIAL_PLAYER_COINS: 500,
            INITIAL_PLAYER_XP: 150,
            INITIAL_PLAYER_LEVEL: 1
        }),

        // 5. Tactile Vibration (Haptic Feedback) Patterns (in milliseconds)
        HAPTIC: Object.freeze({
            SELECT: 15,
            LAND: 25,
            ERROR: Object.freeze([35, 45, 35]),
            BOLT_COMPLETE: Object.freeze([40, 60, 40]),
            MYSTERY_REVEAL: Object.freeze([20, 50, 80]),
            VICTORY: Object.freeze([60, 80, 60, 100, 150]),
            STAR_POP: 40
        }),

        // 6. Audio Synthesis Frequencies & Timings
        AUDIO: Object.freeze({
            SELECT_CLICKS_COUNT: 4,
            SELECT_START_FREQ: 1600,
            SELECT_RAMP_FREQ: 700,
            SELECT_PING_FREQ: 2400,
            CLINK_BASE_FREQ: 1200,
            BOLT_COMPLETE_CHORD: Object.freeze([523.25, 659.25, 783.99, 1046.50]), // C Major Arpeggio
            STAR_POP_NOTES: Object.freeze([523.25, 659.25, 783.99]),
            VICTORY_NOTES: Object.freeze([392.00, 523.25, 659.25, 783.99, 1046.50])
        }),

        // 7. Colors & Aesthetics
        COLORS: Object.freeze({
            GOLDEN_ACCENT: 0xffd700,
            GOLDEN_HEX_STRING: '#ffd700',
            ERROR_RED: 0xff3838,
            COMPLETED_GOLD: 0xffd32a,
            TABLE_RUNNER_CENTER: 'rgba(130, 25, 40, 0.95)',
            TABLE_RUNNER_EDGE: 'rgba(100, 20, 30, 0.85)',
            GOLD_FILIGREE_BORDER: 'rgba(212, 175, 55, 0.85)'
        }),

        // 8. Authentic Persian Names Pool for Random Suggestions
        PERSIAN_NAMES: Object.freeze([
            'کوروش زرگر', 'نگین شاهی', 'سهراب دلاور', 'پریسا اصفهانی',
            'بهرام گور', 'شیدا پارسی', 'آرش کمانگیر', 'روژان سلطنتی',
            'سپهر کیانی', 'آناهیتا میناکار', 'فرزاد صفوی', 'درسا زرین',
            'مهرشاد قاجار', 'افسانه فیروزه', 'کیوان خسروی'
        ]),

        // 9. Persian Localized Messages & Strings
        STRINGS_FA: Object.freeze({
            DEFAULT_PLAYER_NAME: 'استاد پارسی',
            DEFAULT_TITLE: 'شاگرد زرگر',
            LEVEL_PREFIX: 'مرحله',
            MOVES_PREFIX: 'حرکت:',
            TARGET_PREFIX: 'هدف:',
            DEADLOCK_BANNER: 'بن‌بست! هیچ حرکت مجازی باقی نمانده است.',
            HINT_BANNER_ACTIVE: 'راهنما فعال شد',
            HINT_MOVE_TEMPLATE: (from, to) => `انتقال از پیچ ${from} به پیچ ${to}`,
            WIN_TITLE: 'شاهکار! مرحله با موفقیت حل شد',
            WIN_DESC: 'تمام مهره‌های نفیس پارسی در جایگاه شاهی خود مرتب شدند.',
            COINS_EARNED_PREFIX: '+',
            COINS_EARNED_SUFFIX: 'سکه شاهی',
            WELCOME_BACK_TOAST: (name, lvl) => `خوش برگشتید، ${name}! پیشرفت شما از مرحله ${lvl} بارگذاری شد.`,
            NAME_SAVED_TOAST: (name) => `نام شاهی «${name}» ثبت شد. پیروز باشید!`
        }),

        // 10. LocalStorage Keys (SSOT persistence)
        STORAGE_KEYS: Object.freeze({
            PLAYER_NAME: 'persian_royal_player_name',
            LAST_LEVEL: 'persian_nut_last_level',
            PROFILE_DATA: 'royal_nut_profile',
            UNLOCKED_TROPHIES: 'persian_royal_trophies',
            HAPTICS_ENABLED: 'persian_royal_haptics_enabled',
            QUALITY_OVERRIDE: 'persian_royal_quality'
        }),

        // 11. Royal Trophies & Achievements Roster
        TROPHIES: Object.freeze([
            Object.freeze({
                id: 'FIRST_STEP',
                titleFa: 'نخستین گام شاهی',
                descFa: 'حل موفقیت‌آمیز اولین مرحله از مهره‌چین سلطنتی',
                rewardCoins: 50,
                icon: 'icon-trophy',
                targetLevel: 1
            }),
            Object.freeze({
                id: 'PERFECT_TRIUMPH',
                titleFa: 'پیروزی زرین (۳ ستاره)',
                descFa: 'کسب امتیاز کامل و ۳ ستاره طلایی در هر یک از مراحل',
                rewardCoins: 75,
                icon: 'icon-star'
            }),
            Object.freeze({
                id: 'TURQUOISE_MASTER',
                titleFa: 'استاد فیروزه‌تراش',
                descFa: 'پایان موفقیت‌آمیز تالار فیروزه و عبور از مرحله ۳',
                rewardCoins: 100,
                icon: 'icon-crown',
                targetLevel: 3
            }),
            Object.freeze({
                id: 'STRATEGIC_GENIUS',
                titleFa: 'تدبیر شاهنشاهی',
                descFa: 'اتمام یک مرحله بدون استفاده از دکمه بازگشت (Undo)',
                rewardCoins: 120,
                icon: 'icon-lantern'
            }),
            Object.freeze({
                id: 'MINAKARI_CHAMPION',
                titleFa: 'قهرمان میناکاری',
                descFa: 'فتح کامل سرسرای لاجورد و یاقوت و عبور از مرحله ۶',
                rewardCoins: 150,
                icon: 'icon-trophy',
                targetLevel: 6
            }),
            Object.freeze({
                id: 'ROYAL_ARCHITECT',
                titleFa: 'معمار اعظم دربار',
                descFa: 'گذر از ایوان زمرد و رسیدن به مرحله ۱۰ سلطنتی',
                rewardCoins: 250,
                icon: 'icon-palace',
                targetLevel: 10
            })
        ])
    });

    // Universal Persian Digits Formatter
    const toPersianDigits = function (num) {
        if (num === null || num === undefined) return '';
        const faDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
        return String(num).replace(/[0-9]/g, d => faDigits[parseInt(d, 10)]);
    };

    // Export universally (Browser global + Node.js / ServiceWorker environment)
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { GameConfig, toPersianDigits };
    }
    if (typeof global !== 'undefined') {
        global.GameConfig = GameConfig;
        global.toPersianDigits = toPersianDigits;
    }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
