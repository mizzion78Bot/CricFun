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
    // Everything outside your head goes through this filter, so a helmet can muffle it.
    this.outside = this.ctx.createBiquadFilter();
    this.outside.type = 'lowpass'; this.outside.frequency.value = 20000;
    this.masterGain.connect(this.outside); this.outside.connect(this.ctx.destination);
    this.insideGain = this.ctx.createGain(); // breath and heartbeat, never muffled
    this.insideGain.gain.value = this.muted ? 0 : 0.7;
    this.insideGain.connect(this.ctx.destination);
    this.masterGain.gain.value = this.muted ? 0 : 0.7;
    
    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.connect(this.masterGain);
    this.ambienceGain.gain.value = 0.15;
    
    // Generate all sounds
    this.generateAllSounds();
    
    // Start ambience
    this.startAmbience();
    
    this.startWind();
    this.setHeadgear(this.headgear);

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
    this.buffers.breath = this.generateBreath();
    this.buffers.heart = this.generateThump(52, 0.32, 16);
    this.buffers.clonk = this.generateThump(310, 0.16, 34);
    this.buffers.clap = this.generateBatSound('thick');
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
    const duration=type==='sweet'?0.16:type==='edge'?0.065:0.12;
    const rate=this.ctx.sampleRate,buffer=this.ctx.createBuffer(1,Math.ceil(rate*duration),rate),data=buffer.getChannelData(0);
    const modes=type==='sweet'?[620,1290,2370]:type==='thick'?[180,410,730]:type==='toe'?[330,890,1660]:[1950,3710,5260];
    let previous=0;
    for(let i=0;i<data.length;i++){
      const t=i/rate,noise=Math.random()*2-1,transient=(noise-previous)*Math.exp(-t*(type==='edge'?260:700));previous=noise;
      const body=modes.reduce((v,f,j)=>v+Math.sin(2*Math.PI*f*t)*Math.exp(-t*(35+j*32))/(j+1),0);
      data[i]=(body*0.36+transient*0.3)*(1-Math.exp(-t*6000));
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
    const rate=this.ctx.sampleRate,buffer=this.ctx.createBuffer(1,Math.ceil(rate*0.12),rate),data=buffer.getChannelData(0);
    let filtered=0;
    for(let i=0;i<data.length;i++){const t=i/rate;filtered=filtered*0.75+(Math.random()*2-1)*0.25;data[i]=(filtered*0.65+Math.sin(2*Math.PI*75*t)*0.18)*Math.exp(-t*48);}
    return buffer;
  }

  generateWhoosh() {
    const rate=this.ctx.sampleRate,buffer=this.ctx.createBuffer(1,Math.ceil(rate*0.23),rate),data=buffer.getChannelData(0);
    let low=0,slow=0;
    for(let i=0;i<data.length;i++){
      const t=i/data.length,white=Math.random()*2-1;low+=0.16*(white-low);slow+=0.025*(white-slow);
      data[i]=(low-slow)*Math.sin(Math.PI*t)**1.5*0.75;
    }
    return buffer;
  }

  generateBreath() {
    const rate = this.ctx.sampleRate, buffer = this.ctx.createBuffer(1, Math.ceil(rate * 1.5), rate), data = buffer.getChannelData(0);
    let low = 0, slow = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate, white = Math.random() * 2 - 1;
      low += 0.12 * (white - low); slow += 0.02 * (white - slow);
      const shape = t < 0.6 ? Math.sin(Math.PI * t / 0.6) * 0.6 : t > 0.75 ? Math.sin(Math.PI * (t - 0.75) / 0.75) : 0;
      data[i] = (low - slow) * shape;
    }
    return buffer;
  }

  generateThump(freq, duration, fade) {
    const rate = this.ctx.sampleRate, buffer = this.ctx.createBuffer(1, Math.ceil(rate * duration), rate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) { const t = i / rate; data[i] = Math.sin(2 * Math.PI * freq * t * (1 - t * 0.6)) * Math.exp(-t * fade) * (1 - Math.exp(-t * 900)); }
    return buffer;
  }

  startWind() {
    const source = this.ctx.createBufferSource(), band = this.ctx.createBiquadFilter();
    source.buffer = this.buffers.ambience; source.loop = true; source.playbackRate.value = 0.7;
    band.type = 'bandpass'; band.frequency.value = 480; band.Q.value = 0.6;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
    source.connect(band); band.connect(this.windGain); this.windGain.connect(this.masterGain); source.start();
  }

  // A helmet closes the world in a little; a cap leaves it open, with the wind.
  setHeadgear(kind) {
    this.headgear = kind;
    if (!this.ctx || !this.outside) return;
    const now = this.ctx.currentTime;
    this.outside.frequency.setTargetAtTime(kind === 'helmet' ? 3200 : 20000, now, 0.1);
    this.windGain?.gain.setTargetAtTime(kind === 'cap' ? 0.5 : 0, now, 0.2);
  }

  playInside(name, gain, rate = 1) {
    if (this.muted || !this.buffers[name]) return;
    const source = this.ctx.createBufferSource(), volume = this.ctx.createGain();
    source.buffer = this.buffers[name]; source.playbackRate.value = rate; volume.gain.value = gain;
    source.connect(volume); volume.connect(this.insideGain); source.start();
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
    if (this.insideGain) this.insideGain.gain.value = muted ? 0 : 0.7;
  }

  setMasterVolume(vol) {
    if (!this.muted) this.masterGain.gain.value = vol;
  }
}

// Singleton
export const audio = new AudioEngine();