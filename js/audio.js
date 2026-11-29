// Enhanced ASMR & Persian Acoustic Audio Engine for Persian Nut Sort Game

class SoundManager {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.musicPlaying = false;
        this.musicInterval = null;
    }

    init() {
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContext();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    toggleMute() {
        this.muted = !this.muted;
        if (this.muted && this.musicInterval) {
            clearInterval(this.musicInterval);
            this.musicInterval = null;
            this.musicPlaying = false;
        }
        return this.muted;
    }

    // Physical ASMR Mechanical Unscrewing & Selection Sound
    playSelect() {
        if (this.muted) return;
        this.init();
        const t = this.ctx.currentTime;

        // 1. Helical Thread Micro-Ratchet Clicks (ASMR texture)
        const clickCount = 4;
        for (let i = 0; i < clickCount; i++) {
            const clickTime = t + i * 0.035;
            const clickOsc = this.ctx.createOscillator();
            const clickGain = this.ctx.createGain();

            clickOsc.type = 'triangle';
            clickOsc.frequency.setValueAtTime(1600 + i * 180, clickTime);
            clickOsc.frequency.exponentialRampToValueAtTime(700, clickTime + 0.02);

            clickGain.gain.setValueAtTime(0.18, clickTime);
            clickGain.gain.exponentialRampToValueAtTime(0.001, clickTime + 0.025);

            clickOsc.connect(clickGain);
            clickGain.connect(this.ctx.destination);

            clickOsc.start(clickTime);
            clickOsc.stop(clickTime + 0.03);
        }

        // 2. High Metallic Resonant Ping
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2200, t);
        osc.frequency.exponentialRampToValueAtTime(1400, t + 0.16);

        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(t);
        osc.stop(t + 0.2);
    }

    // Airy Whoosh with Stardust Shimmer during flight
    playFlight() {
        if (this.muted) return;
        this.init();
        const t = this.ctx.currentTime;

        // Aerodynamic whoosh
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, t);
        osc.frequency.linearRampToValueAtTime(920, t + 0.2);
        osc.frequency.linearRampToValueAtTime(540, t + 0.42);

        gain.gain.setValueAtTime(0.04, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.2);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(t);
        osc.stop(t + 0.46);

        // Shimmer overtone
        const shimmer = this.ctx.createOscillator();
        const shimmerGain = this.ctx.createGain();
        shimmer.type = 'triangle';
        shimmer.frequency.setValueAtTime(2400, t);
        shimmer.frequency.linearRampToValueAtTime(3200, t + 0.25);
        shimmer.frequency.linearRampToValueAtTime(1800, t + 0.42);

        shimmerGain.gain.setValueAtTime(0.02, t);
        shimmerGain.gain.linearRampToValueAtTime(0.06, t + 0.2);
        shimmerGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);

        shimmer.connect(shimmerGain);
        shimmerGain.connect(this.ctx.destination);

        shimmer.start(t);
        shimmer.stop(t + 0.45);
    }

    // Resonant Heavy Metallic Clink on Landing with Physical Micro-Rebounds
    playClink() {
        if (this.muted) return;
        this.init();
        const t = this.ctx.currentTime;

        // Primary metallic body impact
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(1520, t);
        osc1.frequency.exponentialRampToValueAtTime(420, t + 0.26);

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(3100, t);
        osc2.frequency.exponentialRampToValueAtTime(850, t + 0.16);

        gain.gain.setValueAtTime(0.38, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.ctx.destination);

        osc1.start(t);
        osc2.start(t);
        osc1.stop(t + 0.3);
        osc2.stop(t + 0.3);

        // Secondary chatter micro-rebound
        const osc3 = this.ctx.createOscillator();
        const gain3 = this.ctx.createGain();
        osc3.type = 'sine';
        osc3.frequency.setValueAtTime(1750, t + 0.045);
        osc3.frequency.exponentialRampToValueAtTime(700, t + 0.18);

        gain3.gain.setValueAtTime(0, t);
        gain3.gain.setValueAtTime(0.2, t + 0.045);
        gain3.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

        osc3.connect(gain3);
        gain3.connect(this.ctx.destination);

        osc3.start(t + 0.045);
        osc3.stop(t + 0.2);
    }

    // Mystery Nut Unveiling Celestial Arpeggio
    playMysteryReveal() {
        if (this.muted) return;
        this.init();
        const t = this.ctx.currentTime;
        const notes = [880, 1174.66, 1479.98, 1760, 2349.32]; // D5, F#5, A5, D6, F#6

        notes.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const start = t + idx * 0.05;

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, start);

            gain.gain.setValueAtTime(0.18, start);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);

            osc.connect(gain);
            gain.connect(this.ctx.destination);

            osc.start(start);
            osc.stop(start + 0.65);
        });
    }

    // Bolt Completion Magical Chime (Persian Isfahan Modal Resonance)
    playBoltComplete() {
        if (this.muted) return;
        this.init();
        const t = this.ctx.currentTime;
        // Persian Isfahan scale harmonic frequencies
        const freqs = [587.33, 739.99, 880.00, 1174.66, 1479.98];

        freqs.forEach((f, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const start = t + idx * 0.065;

            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, start);

            gain.gain.setValueAtTime(0.22, start);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);

            osc.connect(gain);
            gain.connect(this.ctx.destination);

            osc.start(start);
            osc.stop(start + 0.9);
        });
    }

    // Royal Victory Fanfare
    playWin() {
        if (this.muted) return;
        this.init();
        const t = this.ctx.currentTime;
        const notes = [
            { f: 523.25, time: 0 },
            { f: 659.25, time: 0.12 },
            { f: 783.99, time: 0.24 },
            { f: 1046.50, time: 0.36 },
            { f: 1318.51, time: 0.52 },
            { f: 1567.98, time: 0.70 }
        ];

        notes.forEach(note => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const start = t + note.time;

            osc.type = 'triangle';
            osc.frequency.setValueAtTime(note.f, start);

            gain.gain.setValueAtTime(0.25, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.9);

            osc.connect(gain);
            gain.connect(this.ctx.destination);

            osc.start(start);
            osc.stop(start + 1.0);
        });
    }

    // Invalid Move Error Tone with spring wobble
    playError() {
        if (this.muted) return;
        this.init();
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(190, t);
        osc.frequency.linearRampToValueAtTime(110, t + 0.18);

        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(t);
        osc.stop(t + 0.22);
    }

    // Crystalline Star Pop sound for victory sequence
    playStarPop(starIdx = 0) {
        if (this.muted) return;
        this.init();
        const t = this.ctx.currentTime;
        const baseFreq = [880, 1174.66, 1567.98][starIdx % 3] || 880;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq, t);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, t + 0.08);

        gain.gain.setValueAtTime(0.24, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(t);
        osc.stop(t + 0.5);
    }

    // Gold coin ticking sound for counting up rewards
    playCoinTick() {
        if (this.muted) return;
        this.init();
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(2600 + Math.random() * 400, t);
        osc.frequency.exponentialRampToValueAtTime(1800, t + 0.04);

        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(t);
        osc.stop(t + 0.06);
    }
}

window.sounds = new SoundManager();

// Global first touch unblocker for iOS and mobile browsers
window.addEventListener('pointerdown', () => {
    if (window.sounds) window.sounds.init();
}, { once: true });
