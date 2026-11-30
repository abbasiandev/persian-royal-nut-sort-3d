/**
 * Persian Royal Nut Sort 3D - Level & Palette Repository
 * Clean Architecture Interface Adapter Layer: Implements ILevelRepository.
 * Completely isolates Preset Levels and Procedural Level Generator from Core Use Cases.
 */

(function (global) {
    'use strict';

    class LevelRepository {
        /**
         * @param {Object} [options]
         * @param {Array} [options.presetLevels]
         * @param {Object} [options.nutColors]
         * @param {Function} [options.levelGenerator]
         */
        constructor(options = {}) {
            this.presetLevels = options.presetLevels || global.PRESET_LEVELS || [];
            this.nutColors = options.nutColors || global.NUT_COLORS || {};
            this.levelGenerator = options.levelGenerator || global.getLevel || null;
        }

        /**
         * Fetches level layout data by level index.
         * @param {number} levelIndex
         * @returns {Object}
         */
        getLevel(levelIndex) {
            if (this.levelGenerator) {
                try {
                    const generated = this.levelGenerator(levelIndex);
                    if (generated && generated.bolts) return generated;
                } catch (e) { }
            }

            if (this.presetLevels[levelIndex]) {
                return this.presetLevels[levelIndex];
            }

            // Fallback: Level 1 or First Preset
            return this.presetLevels[1] || this.presetLevels[0] || {
                id: levelIndex,
                titleFa: `مرحله سلطنتی ${global.toPersianDigits ? global.toPersianDigits(levelIndex) : levelIndex}`,
                minMoves: 8,
                bolts: [
                    ['TURQUOISE', 'SAFFRON'],
                    ['SAFFRON', 'TURQUOISE'],
                    []
                ]
            };
        }

        /**
         * Retrieves palette definition and hexadecimal color for a given color key.
         * @param {string} colorKey
         * @returns {Object}
         */
        getColorDefinition(colorKey) {
            return this.nutColors[colorKey] || {
                hex: 0xffd700,
                css: '#ffd700',
                nameFa: 'زرین'
            };
        }

        /**
         * Returns hex value directly
         * @param {string} colorKey
         * @returns {number}
         */
        getColorHex(colorKey) {
            return this.getColorDefinition(colorKey).hex;
        }
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = LevelRepository;
    }
    if (typeof global !== 'undefined') {
        global.LevelRepository = LevelRepository;
    }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
