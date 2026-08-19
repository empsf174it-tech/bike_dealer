/**
 * MotoPoint | Preloader
 * Ignition-sequence loading animation + an exhaust note.
 * Audio is the recorded clip in assets/audio/, with a synthesised engine as
 * fallback. Browsers block autoplay until the visitor interacts, so a "tap to
 * rev" prompt is shown whenever the automatic attempt is refused.
 * Skipped entirely under prefers-reduced-motion.
 */
(function () {
    'use strict';

    var root = document.getElementById('preloader');
    if (!root) return;

    var audioEl = document.getElementById('exhaustAudio');

    var barFill   = document.getElementById('preBarFill');
    var countEl   = document.getElementById('preCount');
    var taglineEl = document.getElementById('preTagline');
    var soundBtn  = document.getElementById('preSound');

    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var seen    = sessionStorage.getItem('mp-intro') === '1';

    document.documentElement.classList.add('is-loading');

    /* ------------------------------------------------------------------
       Exhaust note — starter crank, idle rumble, two throttle blips, settle.
       Detuned saw "cylinders" plus filtered noise, gated by a firing-pulse
       oscillator so it reads as a big twin rather than a synth tone.
       ------------------------------------------------------------------ */
    function playExhaust() {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error('no webaudio');

        var ctx = new AC();
        var t0  = ctx.currentTime;

        var out = ctx.createGain();
        out.gain.value = 0.0001;
        out.connect(ctx.destination);

        // Gentle drive keeps the low end from turning to mud.
        var shaper = ctx.createWaveShaper();
        var curve  = new Float32Array(1024);
        for (var i = 0; i < 1024; i++) {
            curve[i] = Math.tanh(((i / 512) - 1) * 2.2);
        }
        shaper.curve = curve;
        shaper.connect(out);

        var body = ctx.createBiquadFilter();          // exhaust pipe resonance
        body.type = 'lowpass';
        body.frequency.value = 620;
        body.Q.value = 6;
        body.connect(shaper);

        // Firing pulses gate everything at engine frequency.
        var gate = ctx.createGain();
        gate.gain.value = 0;
        gate.connect(body);

        var pulse = ctx.createOscillator();
        pulse.type = 'sawtooth';
        var pulseDepth = ctx.createGain();
        pulseDepth.gain.value = 0.6;
        pulse.connect(pulseDepth).connect(gate.gain);

        var pulseOffset = ctx.createConstantSource();
        pulseOffset.offset.value = 0.55;
        pulseOffset.connect(gate.gain);

        // Cylinders.
        var cyls = [
            { type: 'sawtooth', mul: 1,    det: -7, gain: 0.50 },
            { type: 'sawtooth', mul: 2,    det:  9, gain: 0.26 },
            { type: 'square',   mul: 0.5,  det:  0, gain: 0.34 },
            { type: 'sawtooth', mul: 3.02, det: 14, gain: 0.09 }
        ];
        var oscs = [];
        cyls.forEach(function (c) {
            var o = ctx.createOscillator();
            o.type = c.type;
            o.detune.value = c.det;
            var g = ctx.createGain();
            g.gain.value = c.gain;
            o.connect(g).connect(gate);
            oscs.push({ osc: o, mul: c.mul });
        });

        // Combustion hiss / air rush.
        var noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 3), ctx.sampleRate);
        var data = noiseBuf.getChannelData(0);
        for (var n = 0; n < data.length; n++) {
            data[n] = (Math.random() * 2 - 1) * 0.55;
        }
        var noise = ctx.createBufferSource();
        noise.buffer = noiseBuf;
        noise.loop = true;

        var noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.value = 900;
        noiseFilter.Q.value = 0.8;

        var noiseGain = ctx.createGain();
        noiseGain.gain.value = 0.12;
        noise.connect(noiseFilter).connect(noiseGain).connect(gate);

        // RPM curve, in Hz of firing pulses.
        var rpm = [
            [0.00,  22], [0.35,  24], [0.55, 118], [1.00,  62],
            [1.15,  34], [1.45, 152], [1.90,  70], [2.45,  26], [2.90, 20]
        ];
        pulse.frequency.setValueAtTime(rpm[0][1], t0);
        oscs.forEach(function (o) {
            o.osc.frequency.setValueAtTime(rpm[0][1] * o.mul, t0);
        });
        rpm.forEach(function (p) {
            pulse.frequency.linearRampToValueAtTime(p[1], t0 + p[0]);
            oscs.forEach(function (o) {
                o.osc.frequency.linearRampToValueAtTime(p[1] * o.mul, t0 + p[0]);
            });
            body.frequency.linearRampToValueAtTime(360 + p[1] * 9, t0 + p[0]);
            noiseFilter.frequency.linearRampToValueAtTime(700 + p[1] * 14, t0 + p[0]);
        });

        // Master envelope.
        [[0.00, 0.0001], [0.12, 0.16], [0.55, 0.30],
         [1.45, 0.34],   [2.40, 0.16], [3.00, 0.0001]].forEach(function (p) {
            out.gain.linearRampToValueAtTime(p[1], t0 + p[0]);
        });

        [pulse, pulseOffset, noise].concat(oscs.map(function (o) { return o.osc; }))
            .forEach(function (node) {
                node.start(t0);
                node.stop(t0 + 3.05);
            });

        setTimeout(function () {
            if (ctx.close) { ctx.close(); }
        }, 3400);

        // Resolve only if the context is genuinely running — a suspended
        // context makes no sound, and must count as a failure so the caller
        // can fall back to the "tap to rev" prompt.
        var kick = ctx.state === 'suspended' && ctx.resume ? ctx.resume() : Promise.resolve();
        return kick.catch(function () {}).then(function () {
            if (ctx.state !== 'running') throw new Error('audio context blocked');
        });
    }

    /* ------------------------------------------------------------------
       Recorded exhaust note (assets/audio/exhaust-note.*).
       Starts at the throttle blip, fades in, holds, fades out.
       ------------------------------------------------------------------ */
    var CLIP_START = 5.6;   // the hardest run of revs in the clip (5.5s-9.5s)
    var CLIP_HOLD  = 3000;  // ms at full level before the fade-out
    var CLIP_PEAK  = 0.55;

    function playFile() {
        if (!audioEl || !audioEl.canPlayType) return Promise.reject(new Error('no audio element'));
        if (!audioEl.canPlayType('audio/mpeg')) {
            return Promise.reject(new Error('unsupported format'));
        }

        function seek() {
            try { audioEl.currentTime = CLIP_START; } catch (e) { /* not seekable yet */ }
        }
        if (audioEl.readyState >= 1) {
            seek();
        } else {
            // Metadata still in flight — seek as soon as the duration is known.
            audioEl.addEventListener('loadedmetadata', seek, { once: true });
        }
        audioEl.volume = 0;

        var play = audioEl.play();
        if (!play || !play.then) play = Promise.resolve();

        return play.then(function () {
            // Some browsers resolve play() and then silently pause when the
            // gesture requirement is unmet — treat that as a failure.
            if (audioEl.paused) throw new Error('playback blocked');
            fadeTo(CLIP_PEAK, 500);
            setTimeout(function () {
                fadeTo(0, 900, function () { audioEl.pause(); });
            }, CLIP_HOLD);
        });
    }

    function fadeTo(to, ms, cb) {
        var from  = audioEl.volume;
        var start = performance.now();
        (function step(now) {
            var k = Math.min(1, (now - start) / ms);
            audioEl.volume = Math.max(0, Math.min(1, from + (to - from) * k));
            if (k < 1) {
                requestAnimationFrame(step);
            } else if (cb) {
                cb();
            }
        })(start);
    }

    // Recorded note first; the synthesised engine covers missing/blocked files.
    function tryPlay() {
        return playFile().catch(function () {
            try {
                return Promise.resolve(playExhaust());
            } catch (e) {
                return Promise.reject(e);
            }
        });
    }

    /* ------------------------------------------------------------------
       Progress
       ------------------------------------------------------------------ */
    var TAGLINES = [
        [0,  'Warming the engine'],
        [35, 'Checking 147 points'],
        [68, 'Rolling out the floor'],
        [92, 'Ready to ride']
    ];

    var progress   = 0;
    var target     = 8;
    var pageLoaded = false;
    var done       = false;

    function release() {
        pageLoaded = true;
        target = 100;
    }
    window.addEventListener('load', release);
    // Safety net: never trap the visitor behind the curtain.
    setTimeout(release, 6000);

    var minShow  = reduced || seen ? 600 : 2200;
    var duration = reduced || seen ? 900 : 2900;
    var started  = performance.now();

    function tick(now) {
        var elapsed = now - started;

        if (!pageLoaded) {
            // Ease toward 92% while assets are still in flight.
            target = Math.min(92, (elapsed / duration) * 100);
        }
        progress += (target - progress) * 0.12;
        if (target === 100 && progress > 99.4) progress = 100;

        var pct = Math.round(progress);
        if (countEl) countEl.textContent = pct;
        if (barFill) barFill.style.transform = 'scaleX(' + (progress / 100) + ')';
        root.style.setProperty('--pre-progress', (progress / 100).toFixed(4));

        if (taglineEl) {
            for (var i = TAGLINES.length - 1; i >= 0; i--) {
                if (pct >= TAGLINES[i][0]) {
                    if (taglineEl.textContent !== TAGLINES[i][1]) {
                        taglineEl.textContent = TAGLINES[i][1];
                    }
                    break;
                }
            }
        }

        if (progress >= 100 && elapsed > minShow) {
            finish();
            return;
        }
        requestAnimationFrame(tick);
    }

    function finish() {
        if (done) return;
        done = true;
        sessionStorage.setItem('mp-intro', '1');
        root.classList.add('is-done');
        document.documentElement.classList.remove('is-loading');
        setTimeout(function () {
            if (root.parentNode) root.parentNode.removeChild(root);
            document.documentElement.classList.add('intro-complete');
        }, 900);
    }

    requestAnimationFrame(tick);

    /* ------------------------------------------------------------------
       Sound gating — browsers block audio until the visitor has interacted
       with the page, so an autoplay attempt is only ever an optimistic first
       try. When it fails we surface the prompt and arm a one-shot listener
       that survives the loader closing, so the first click anywhere revs it.
       ------------------------------------------------------------------ */
    if (reduced) {
        if (soundBtn && soundBtn.parentNode) soundBtn.parentNode.removeChild(soundBtn);
    } else {
        var fired = false;

        var markRevving = function () {
            fired = true;
            root.classList.add('is-revving');
            if (soundBtn) soundBtn.hidden = true;
        };

        var rev = function () {
            if (fired) return;
            markRevving();
            tryPlay().catch(function () {});
            document.removeEventListener('pointerdown', rev);
            document.removeEventListener('keydown', rev);
        };

        var arm = function () {
            if (fired) return;
            if (soundBtn) soundBtn.hidden = false;
            document.addEventListener('pointerdown', rev);
            document.addEventListener('keydown', rev);
        };

        if (audioEl && audioEl.load) audioEl.load();
        tryPlay().then(markRevving).catch(arm);

        if (soundBtn) soundBtn.addEventListener('click', rev);
    }
})();
