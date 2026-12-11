// Voice mode: talk to your own agent. The browser turns speech into text and reads answers aloud;
// app.js sends the words to the agent as a private ask and hands back the answer to speak.

const tokens = (text) => text.toLowerCase().match(/[㐀-鿿]|[\p{L}\p{N}]+/gu) || [];

// The language to read a text in: Chinese if it has Chinese characters, else English when it has Latin letters.
export function speechLang(text, fallback = 'en-US') {
  return /[㐀-鿿]/.test(text) ? 'zh-CN' : /[a-z]/i.test(text) ? 'en-US' : fallback;
}

// What the mic hears while the agent speaks is often the agent itself through the speakers.
// Words that are mostly the agent's own are that echo, not the person interrupting.
// shortcut: word overlap, not acoustic echo cancellation; loud speakers can still interrupt. Headphones avoid it.
export function isEcho(heard, spoken) {
  const said = new Set(tokens(spoken)), words = tokens(heard);
  return !words.length || words.filter((w) => said.has(w)).length / words.length >= 0.7;
}

const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;

export class Voice {
  // on: { state(name), heard(text, final), level(0..1), error(code) }
  constructor({ lang, on }) {
    Object.assign(this, { lang, on, state: 'idle', muted: false, spoken: '', quietSince: 0, active: false });
    this.canListen = Boolean(Recognition);
    this.canSpeak = Boolean(globalThis.speechSynthesis);
  }

  async start() {
    this.active = true;
    this.set('listening');
    // The mic level only animates the orb; recognition opens the mic on its own.
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!this.active) return this.release();
      this.audio = new AudioContext();
      const analyser = this.audio.createAnalyser(), data = new Uint8Array(512);
      analyser.fftSize = 512;
      this.audio.createMediaStreamSource(this.stream).connect(analyser);
      const tick = () => {
        if (!this.active) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        this.on.level(this.state === 'listening' && !this.muted ? Math.min(1, Math.sqrt(sum / data.length) * 5) : 0);
        this.frame = requestAnimationFrame(tick);
      };
      tick();
    } catch (error) {
      if (error.name === 'NotAllowedError') return this.on.error('mic-blocked');
    }
    this.listen();
  }

  listen() {
    if (!this.canListen || !this.active || this.muted || this.recognition) return;
    const r = new Recognition();
    Object.assign(r, { lang: this.lang, continuous: true, interimResults: true });
    r.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i], text = result[0].transcript.trim();
        // The last of the agent's words can still be recognised just after it stops talking.
        if ((this.state === 'speaking' || Date.now() - this.quietSince < 1500) && isEcho(text, this.spoken)) continue;
        if (this.state === 'speaking') {
          if (!result.isFinal && tokens(text).length < 2) continue;
          this.interrupt();
        }
        if (text) this.on.heard(text, result.isFinal);
      }
    };
    r.onerror = (event) => {
      if (['not-allowed', 'service-not-allowed'].includes(event.error)) { this.canListen = false; this.on.error('mic-blocked'); }
      else if (event.error === 'network') { this.canListen = false; this.on.error('network'); }
    };
    // Browsers end recognition after a pause or a minute; keep listening while voice mode is open.
    r.onend = () => {
      if (this.recognition !== r) return;
      this.recognition = null;
      if (this.active && !this.muted) setTimeout(() => this.listen(), 250);
    };
    this.recognition = r;
    try { r.start(); } catch { this.recognition = null; }
  }

  think() { this.set('thinking'); }

  speak(text) {
    this.spoken = text;
    if (!this.canSpeak) return this.set('listening');
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang(text, this.lang);
    u.voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === u.lang) ?? null;
    u.onend = u.onerror = () => { if (this.utterance === u) { this.utterance = null; this.quietSince = Date.now(); this.set('listening'); } };
    this.utterance = u;
    this.set('speaking');
    speechSynthesis.speak(u);
  }

  // Stop talking and listen: the person spoke over the agent or tapped the orb.
  interrupt() {
    if (this.state !== 'speaking') return;
    this.utterance = null;
    this.quietSince = Date.now();
    speechSynthesis.cancel();
    this.set('listening');
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) { this.recognition?.abort(); this.recognition = null; } else this.listen();
    this.set(this.state);
  }

  set(state) {
    this.state = state;
    this.on.state(state);
  }

  release() {
    cancelAnimationFrame(this.frame);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.audio?.close().catch(() => {});
    this.stream = this.audio = null;
  }

  stop() {
    this.active = false;
    const r = this.recognition;
    this.recognition = null;
    r?.abort();
    this.utterance = null;
    if (this.canSpeak) speechSynthesis.cancel();
    this.release();
  }
}
