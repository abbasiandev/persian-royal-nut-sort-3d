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

            // Persisted haptics preference (default ON). Node-safe: guarded reads.
            let stored = null;
            try {
                if (typeof localStorage !== 'undefined' && this.config.STORAGE_KEYS) {
                    stored = localStorage.getItem(this.config.STORAGE_KEYS.HAPTICS_ENABLED);
                }
            } catch (e) {
                // Storage blocked/unavailable — fall back to default
            }
            this.enabled = stored !== '0';
        }

        /**
         * Enable/disable haptic feedback and persist the choice.
         * @param {boolean} on
         */
        setEnabled(on) {
            this.enabled = Boolean(on);
            try {
                if (typeof localStorage !== 'undefined' && this.config.STORAGE_KEYS) {
                    localStorage.setItem(this.config.STORAGE_KEYS.HAPTICS_ENABLED, this.enabled ? '1' : '0');
                }
            } catch (e) {
                // Storage blocked — setting applies for this session only
            }
        }

        /**
         * Toggle haptics; returns the new state.
         * @returns {boolean}
         */
        toggleEnabled() {
            this.setEnabled(!this.enabled);
            return this.enabled;
        }

        /**
         * Low-level vibration driver
         * @param {number|Array<number>} pattern
         */
        vibrate(pattern) {
            if (!this.enabled) return;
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
