/**
 * Persian Royal Nut Sort 3D - Device Feedback Adapter
 * Clean Architecture Interface Adapter Layer: Encapsulates hardware/device vibration APIs.
 * Prevents browser Web API leakages into Core Application Use Cases.
 */

(function (global) {
    'use strict';

    class DeviceFeedbackAdapter {
        /**
         * @param {Object} config GameConfig instance
         */
        constructor(config) {
            this.config = config || global.GameConfig;
            this.hasVibration = typeof navigator !== 'undefined' && Boolean(navigator.vibrate);
        }

        /**
         * Low-level vibration driver
         * @param {number|Array<number>} pattern
         */
        vibrate(pattern) {
            if (this.hasVibration) {
                try {
                    navigator.vibrate(pattern);
                } catch (e) {
                    // Suppress permissions or device error
                }
            }
        }

        // Semantic Domain Actions
        triggerSelect() {
            this.vibrate(this.config.HAPTIC.SELECT);
        }

        triggerLand() {
            this.vibrate(this.config.HAPTIC.LAND);
        }

        triggerError() {
            this.vibrate(this.config.HAPTIC.ERROR);
        }

        triggerBoltComplete() {
            this.vibrate(this.config.HAPTIC.BOLT_COMPLETE);
        }

        triggerMysteryReveal() {
            this.vibrate(this.config.HAPTIC.MYSTERY_REVEAL);
        }

        triggerVictory() {
            this.vibrate(this.config.HAPTIC.VICTORY);
        }

        triggerStarPop() {
            this.vibrate(this.config.HAPTIC.STAR_POP);
        }
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = DeviceFeedbackAdapter;
    }
    if (typeof global !== 'undefined') {
        global.DeviceFeedbackAdapter = DeviceFeedbackAdapter;
    }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
