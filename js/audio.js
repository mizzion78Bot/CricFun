// audio.js - Synthesised audio (WebAudio, no external files)

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
    this.ambienceGain = null;
    this.ambienceSource = null;
    this.ambienceBuffer = null;
    
    // Sound buffers (generated procedurally)
    this.buffers = {
      bounce: null,
      batSweet: null,
      batThick: null,
      batEdge: null,
      stumps: null,
      crowdRoar: null,
      crowdGroan: null,
      footsteps: null,
      whoosh: null,
    };
  }

  async init() {
    if (this.ctx) { this.unlock(); return; }
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);
    this.masterGain.gain.value = this.muted ? 0 : 0.7;
    
    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.connect(this.masterGain);
    this.ambienceGain.gain.value = 0.15;
    
    // Generate all sounds
    this.generateAllSounds();
    
    // Start ambience
    this.startAmbience();
    
    // Unlock on first interaction
    document.body.addEventListener('click', () => this.unlock(), { once: true });
    document.body.addEventListener('keydown', () => this.unlock(), { once: true });
  }

  unlock() {
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume();
    }
  }

  generateAllSounds() {
    // Ambience: low crowd murmur
    this.buffers.ambience = this.generateNoise(8, 'pink', 0.1);
    
    // Ball bounce on pitch
    this.buffers.bounce = this.generateBounce();
    
    // Bat sounds - three distinct types
    this.buffers.batSweet = this.generateBatSound('sweet'); // crisp crack
    this.buffers.batThick = this.generateBatSound('thick'); // dull thud
    this.buffers.batToe = this.generateBatSound('toe');
    this.buffers.batEdge = this.generateBatSound('edge'); // sharp tick
    
    // Stumps hit
    this.buffers.stumps = this.generateStumps();
    
    // Crowd reactions
    this.buffers.crowdRoar = this.generateCrowd('roar');
    this.buffers.crowdGroan = this.generateCrowd('groan');
    
    // Bowler footsteps
    this.buffers.footsteps = this.generateFootsteps();
    
    // Bat whoosh
    this.buffers.whoosh = this.generateWhoosh();
  }

  generateNoise(duration, type = 'white', gain = 1) {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      
      if (type === 'pink') {
        // Paul Kellet's pink noise filter
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * gain * 0.11;
        b6 = white * 0.115926;
      } else {
        data[i] = white * gain;
      }
    }
    return buffer;
  }

  generateBounce() {
    // Short thud with pitch drop
    const duration = 0.15;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 30);
      const freq = 120 * Math.exp(-t * 15) + 40;
      data[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.5;
    }
    return buffer;
  }

  generateBatSound(type) {
    const duration = type === 'sweet' ? 0.12 : type === 'thick' ? 0.15 : 0.08;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      let env, freq, noiseAmt;
      
      if (type === 'sweet') {
        // Crisp crack - high freq transient + body
        env = Math.exp(-t * 80);
        freq = 2200 * Math.exp(-t * 100) + 800;
        noiseAmt = 0.3 * Math.exp(-t * 50);
        data[i] = (Math.sin(2 * Math.PI * freq * t) * 0.7 + (Math.random() * 2 - 1) * noiseAmt) * env;
      } else if (type === 'thick') {
        // Dull thud - low freq
        env = Math.exp(-t * 40);
        freq = 180 * Math.exp(-t * 30) + 80;
        data[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.6;
      } else if(type === 'toe') {
        data[i]=(Math.sin(2*Math.PI*320*t)*0.35+(Math.random()*2-1)*0.15)*Math.exp(-t*95);
      } else { // edge
        // Sharp tick
        env = Math.exp(-t * 200);
        freq = 4000 * Math.exp(-t * 150);
        data[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.4;
      }
    }
    return buffer;
  }

  generateStumps() {
    // Wood shattering
    const duration = 0.3;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 15);
      const noise = (Math.random() * 2 - 1) * env * 0.5;
      const tone = Math.sin(2 * Math.PI * (150 + 100 * Math.exp(-t * 10)) * t) * env * 0.3;
      data[i] = noise + tone;
    }
    return buffer;
  }

  generateCrowd(type) {
    const duration = type === 'roar' ? 2.0 : 1.5;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(2, length, sampleRate); // stereo
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const env = type === 'roar' 
        ? Math.min(1, t * 2) * Math.exp(-t * 0.8)
        : Math.exp(-t * 1.2);
      
      // Layered voices
      let sample = 0;
      for (let h = 0; h < 8; h++) {
        const freq = 100 + h * 80 + Math.random() * 40;
        sample += Math.sin(2 * Math.PI * freq * t + Math.random() * Math.PI * 2) * 0.05;
      }
      sample += (Math.random() * 2 - 1) * 0.1 * env;
      
      left[i] = sample * env * 0.7;
      right[i] = sample * env * 0.7 * (0.8 + Math.random() * 0.4);
    }
    return buffer;
  }

  generateFootsteps() {
    // Rhythmic footsteps
    const duration = 2.0;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      // 4 steps per second, accelerating
      const stepRate = 3 + t * 2;
      const phase = (t * stepRate) % 1;
      
      if (phase < 0.1) {
        const stepEnv = Math.exp(-phase * 100);
        data[i] = (Math.random() * 2 - 1) * stepEnv * 0.3;
      }
    }
    return buffer;
  }

  generateWhoosh() {
    // Bat swing whoosh
    const duration = 0.3;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const env = Math.sin(Math.PI * t / duration) * 0.5;
      const noise = (Math.random() * 2 - 1) * 0.1;
      const pitch = 800 * (1 - t / duration) + 200;
      data[i] = (Math.sin(2 * Math.PI * pitch * t) * 0.2 + noise) * env;
    }
    return buffer;
  }

  startAmbience() {
    if (!this.buffers.ambience) return;
    
    this.ambienceSource = this.ctx.createBufferSource();
    this.ambienceSource.buffer = this.buffers.ambience;
    this.ambienceSource.loop = true;
    this.ambienceSource.connect(this.ambienceGain);
    this.ambienceSource.start();
  }

  play(bufferName, options = {}) {
    if (this.muted || !this.buffers[bufferName]) return;
    
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffers[bufferName];
    
    const gain = this.ctx.createGain();
    gain.gain.value = options.gain || 1;
    gain.connect(this.masterGain);
    
    source.connect(gain);
    source.start(this.ctx.currentTime + (options.delay || 0));
    
    // Pan if specified
    if (options.pan !== undefined) {
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = options.pan;
      source.disconnect();
      source.connect(pan);
      pan.connect(gain);
    }
    
    return source;
  }

  playBounce(pos) {
    // Pan based on ball X position
    const pan = Math.max(-1, Math.min(1, pos.x / 30));
    this.play('bounce', { gain: 0.6, pan });
  }

  playBatHit(quality, pos) {
    const pan = Math.max(-1, Math.min(1, pos.x / 30));
    const sounds = {
      sweet: { buffer: 'batSweet', gain: 0.8 },
      good: { buffer: 'batThick', gain: 0.6 },
      ok: { buffer: 'batToe', gain: 0.5 },
      poor: { buffer: 'batThick', gain: 0.4 },
      edge: { buffer: 'batEdge', gain: 0.7 },
    };
    const s = sounds[quality] || sounds.poor;
    this.play(s.buffer, { gain: s.gain, pan });
  }

  playStumps(pos) {
    const pan = Math.max(-1, Math.min(1, pos.x / 30));
    this.play('stumps', { gain: 0.8, pan });
  }

  playCrowd(type, intensity = 1) {
    const gain = type === 'roar' ? 0.4 * intensity : 0.3 * intensity;
    this.play(`crowd${type.charAt(0).toUpperCase() + type.slice(1)}`, { gain });
  }

  playFootsteps(rate = 1) {
    const source = this.play('footsteps', { gain: 0.45 });
    if (source) source.playbackRate.value = rate;
  }

  playWhoosh() {
    this.play('whoosh', { gain: 0.3 });
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 0.7;
  }

  setMasterVolume(vol) {
    if (!this.muted) this.masterGain.gain.value = vol;
  }
}

// Singleton
export const audio = new AudioEngine();