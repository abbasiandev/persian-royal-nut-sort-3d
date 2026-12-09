// Enhanced ASMR & Persian Acoustic Audio Engine for Persian Nut Sort Game
// Features: DynamicsCompressor limiter bus, voice cap, cooldown throttling,
// smooth click-free envelopes, and clean stopAll() teardown.

class SoundManager {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.compressor = null;
        this.muted = false;
        this.musicPlaying = false;
        this.musicInterval = null;
        this.activeVoices = new Set();
        this.lastPlayAt = Object.create(null);
        this.MAX_ACTIVE_VOICES = 24;
    }

    init() {
        if (typeof window === 'undefined') return null;
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return null;
            this.ctx = new AudioContext();

            // Master limiter bus prevents digital clipping (> 0 dBFS) when multiple
            // notes or effects overlap on mobile speakers.
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.setValueAtTime(0.55, this.ctx.currentTime);

            if (typeof this.ctx.createDynamicsCompressor === 'function') {
                this.compressor = this.ctx.createDynamicsCompressor();
                this.compressor.threshold.setValueAtTime(-10, this.ctx.currentTime);
                this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
                this.compressor.ratio.setValueAtTime(12, this.ctx.currentTime);
                this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
                this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

                this.masterGain.connect(this.compressor);
                this.compressor.connect(this.ctx.destination);
            } else {
                this.masterGain.connect(this.ctx.destination);
            }
        }
        if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
            try {
                const p = this.ctx.resume();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch (e) { /* resume rejected before user gesture */ }
        }
        return this.ctx;
    }

    getOutputNode() {
        return this.masterGain || (this.ctx ? this.ctx.destination : null);
    }

    _canPlay(key, minGapMs = 35) {
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const prev = this.lastPlayAt[key] || 0;
        if (now - prev < minGapMs) return false;
        this.lastPlayAt[key] = now;
        return true;
    }

    _playTone({ type = 'sine', freq = 440, endFreq = null, linearFreq = false, start = null, duration = 0.2, peakGain = 0.16, attack = 0.008 }) {
        if (!this.ctx || this.ctx.state === 'closed') return null;
        // Avoid queueing a huge burst of oscillators while AudioContext is still suspended
        if (this.ctx.state !== 'running' && this.activeVoices.size >= 6) return null;
        if (this.activeVoices.size >= this.MAX_ACTIVE_VOICES) return null;
        const output = this.getOutputNode();
        if (!output) return null;

        const t0 = start !== null ? start : this.ctx.currentTime;
        const safeDur = Math.max(0.025, duration);
        const safeAttack = Math.min(attack, safeDur * 0.35);

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, freq), t0);
        if (endFreq !== null && endFreq !== freq) {
            const safeEnd = Math.max(20, endFreq);
            if (linearFreq) {
                osc.frequency.linearRampToValueAtTime(safeEnd, t0 + safeDur * 0.9);
            } else {
                osc.frequency.exponentialRampToValueAtTime(safeEnd, t0 + safeDur * 0.9);
            }
        }

        // Smooth attack & exponential release prevents speaker DC clicks/pops
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), t0 + safeAttack);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDur);

        osc.connect(gain);
        gain.connect(output);

        const voice = { osc, gain };
        this.activeVoices.add(voice);
        osc.onended = () => {
            this.activeVoices.delete(voice);
            try { osc.disconnect(); } catch (e) { }
            try { gain.disconnect(); } catch (e) { }
        };

        osc.start(t0);
        osc.stop(t0 + safeDur + 0.015);
        return voice;
    }

    stopAll() {
        if (!this.ctx) {
            this.activeVoices.clear();
            return;
        }
        const now = this.ctx.currentTime;
        this.activeVoices.forEach(voice => {
            try {
                voice.gain.gain.cancelScheduledValues(now);
                voice.gain.gain.setValueAtTime(0.0001, now);
                voice.osc.stop(now + 0.01);
            } catch (e) { /* already stopped */ }
            try { voice.osc.disconnect(); } catch (e) { }
            try { voice.gain.disconnect(); } catch (e) { }
        });
        this.activeVoices.clear();
    }

    toggleMute() {
        this.muted = !this.muted;
        if (this.muted) {
            this.stopAll();
            if (this.musicInterval) {
                clearInterval(this.musicInterval);
                this.musicInterval = null;
                this.musicPlaying = false;
            }
        }
        return this.muted;
    }

    // Physical ASMR Mechanical Unscrewing & Selection Sound
    playSelect() {
        if (this.muted || !this._canPlay('select', 35)) return;
        if (!this.init()) return;
        const t = this.ctx.currentTime;

        // 1. Helical Thread Micro-Ratchet Clicks (ASMR texture)
        const clickCount = 3;
        for (let i = 0; i < clickCount; i++) {
            this._playTone({
                type: 'triangle',
                freq: 1450 + i * 160,
                endFreq: 680,
                start: t + i * 0.032,
                duration: 0.028,
                peakGain: 0.11,
                attack: 0.003
            });
        }

        // 2. Soft Metallic Resonant Ping
        this._playTone({
            type: 'sine',
            freq: 1960,
            endFreq: 1320,
            start: t,
            duration: 0.15,
            peakGain: 0.10,
            attack: 0.005
        });
    }

    // Airy Whoosh with Soft Shimmer during flight
    playFlight() {
        if (this.muted || !this._canPlay('flight', 55)) return;
        if (!this.init()) return;
        const t = this.ctx.currentTime;

        this._playTone({
            type: 'sine',
            freq: 420,
            endFreq: 760,
            linearFreq: true,
            start: t,
            duration: 0.32,
            peakGain: 0.09,
            attack: 0.08
        });

        this._playTone({
            type: 'sine',
            freq: 1680,
            endFreq: 1240,
            linearFreq: true,
            start: t + 0.02,
            duration: 0.28,
            peakGain: 0.035,
            attack: 0.06
        });
    }

    // Resonant Metallic Clink on Landing with Physical Micro-Rebound
    playClink() {
        if (this.muted || !this._canPlay('clink', 40)) return;
        if (!this.init()) return;
        const t = this.ctx.currentTime;

        // Primary metallic body impact
        this._playTone({
            type: 'sine',
            freq: 1320,
            endFreq: 420,
            start: t,
            duration: 0.22,
            peakGain: 0.20,
            attack: 0.004
        });

        // Subtle metallic overtone
        this._playTone({
            type: 'triangle',
            freq: 2200,
            endFreq: 880,
            start: t,
            duration: 0.12,
            peakGain: 0.07,
            attack: 0.003
        });

        // Secondary chatter micro-rebound
        this._playTone({
            type: 'sine',
            freq: 1520,
            endFreq: 680,
            start: t + 0.045,
            duration: 0.14,
            peakGain: 0.10,
            attack: 0.004
        });
    }

    // Mystery Nut Unveiling Celestial Arpeggio
    playMysteryReveal() {
        if (this.muted || !this._canPlay('mystery', 80)) return;
        if (!this.init()) return;
        const t = this.ctx.currentTime;
        const notes = [659.25, 783.99, 1046.50, 1318.51]; // E5, G5, C6, E6

        notes.forEach((freq, idx) => {
            this._playTone({
                type: 'sine',
                freq,
                start: t + idx * 0.055,
                duration: 0.45,
                peakGain: 0.12,
                attack: 0.01
            });
        });
    }

    // Bolt Completion Magical Chime (Warm Royal Chime in C Major)
    playBoltComplete() {
        if (this.muted || !this._canPlay('boltComplete', 120)) return;
        if (!this.init()) return;
        const t = this.ctx.currentTime;
        // Harmonious C Major pentatonic chime (matches playWin key cleanly)
        const freqs = [523.25, 659.25, 783.99, 1046.50];

        freqs.forEach((f, idx) => {
            this._playTone({
                type: 'sine',
                freq: f,
                start: t + idx * 0.06,
                duration: 0.55,
                peakGain: 0.13,
                attack: 0.01
            });
        });
    }

    // Royal Victory Fanfare (Warm, Musical, Non-Clipping Celebration Chord)
    playWin() {
        if (this.muted || !this._canPlay('win', 400)) return;
        if (!this.init()) return;
        const t = this.ctx.currentTime;
        const notes = [
            { f: 523.25, time: 0.00, dur: 0.48, gain: 0.14 }, // C5
            { f: 659.25, time: 0.11, dur: 0.48, gain: 0.14 }, // E5
            { f: 783.99, time: 0.22, dur: 0.52, gain: 0.15 }, // G5
            { f: 1046.50, time: 0.34, dur: 0.72, gain: 0.16 } // C6
        ];

        notes.forEach(note => {
            // Warm fundamental
            this._playTone({
                type: 'sine',
                freq: note.f,
                start: t + note.time,
                duration: note.dur,
                peakGain: note.gain,
                attack: 0.012
            });
            // Gentle soft harmonic shimmer (quiet triangle a fifth/octave below harsh range)
            this._playTone({
                type: 'triangle',
                freq: note.f * 0.5,
                start: t + note.time,
                duration: note.dur * 0.85,
                peakGain: note.gain * 0.38,
                attack: 0.015
            });
        });
    }

    // Invalid Move Error Tone (soft low muted thud)
    playError() {
        if (this.muted || !this._canPlay('error', 90)) return;
        if (!this.init()) return;
        const t = this.ctx.currentTime;

        this._playTone({
            type: 'triangle',
            freq: 185,
            endFreq: 108,
            linearFreq: true,
            start: t,
            duration: 0.18,
            peakGain: 0.14,
            attack: 0.008
        });
    }

    // Crystalline Star Pop sound for victory sequence (in key with playWin!)
    playStarPop(starIdx = 0) {
        if (this.muted || !this._canPlay(`star_${starIdx}`, 80)) return;
        if (!this.init()) return;
        const t = this.ctx.currentTime;
        const baseFreq = [587.33, 783.99, 1046.50][starIdx % 3] || 587.33; // D5, G5, C6

        this._playTone({
            type: 'sine',
            freq: baseFreq,
            endFreq: baseFreq * 1.12,
            start: t,
            duration: 0.36,
            peakGain: 0.14,
            attack: 0.008
        });
    }

    // Soft Gold Coin Ticking sound for counting up rewards
    playCoinTick() {
        if (this.muted || !this._canPlay('coinTick', 55)) return;
        if (!this.init()) return;
        const t = this.ctx.currentTime;

        this._playTone({
            type: 'sine',
            freq: 1180 + Math.random() * 220,
            endFreq: 960,
            start: t,
            duration: 0.042,
            peakGain: 0.06,
            attack: 0.003
        });
    }
}

if (typeof window !== 'undefined') {
    window.sounds = new SoundManager();

    // Global first touch unblocker for iOS and mobile browsers
    window.addEventListener('pointerdown', () => {
        if (window.sounds) window.sounds.init();
    }, { once: true });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = SoundManager;
}
