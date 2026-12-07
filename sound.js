import { clamp } from './stages.js';

export class EngineSound {
  start() {
    if (!this.context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      const ctx = this.context = new Audio();
      this.volume = ctx.createGain();
      this.volume.gain.value = 0;
      this.volume.connect(ctx.destination);
      this.engine = ctx.createOscillator();
      this.engine.type = 'sawtooth';
      this.engine.frequency.value = 45;
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 440;
      const motor = ctx.createGain();
      motor.gain.value = .28;
      this.engine.connect(this.filter).connect(motor).connect(this.volume);
      this.engine.start();
      const samples = ctx.createBuffer(1, ctx.sampleRate*2,ctx.sampleRate);
      const buffer = samples.getChannelData(0);
      for(let i=1;i<buffer.length;i++) buffer[i]=buffer[i-1]*.66+(Math.random()-.5)*.62;
      const noise=ctx.createBufferSource();noise.buffer=samples;noise.loop=true;
      this.gravel=ctx.createGain();this.gravel.gain.value=0;
      noise.connect(this.gravel).connect(this.volume);noise.start();
    }
    if(this.context.state === 'suspended') this.context.resume().catch(()=>{});
  }

  update(drive, throttle) {
    if(!this.context) return;
    const now=this.context.currentTime;
    const speed=drive.kmh, gear=Number(drive.gear)||1;
    this.engine.frequency.setTargetAtTime(39+clamp((speed-(gear-1)*25)*2.14,0,88)+(throttle?22:2),now,.11);
    this.filter.frequency.setTargetAtTime((throttle?580:260)+speed*2,now,.16);
    this.gravel.gain.setTargetAtTime(Math.min(.36,speed*.0019+drive.slip*.021)*(drive.offroad?1.7:1),now,.18);
  }

  mute(muted) {
    if(this.context) this.volume.gain.setTargetAtTime(muted ? 0 : .32,this.context.currentTime,.06);
  }
}
