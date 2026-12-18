/** Costa Vela · original Web Audio instruments and scores. No sample downloads. */
export const STATIONS = ['Радио выкл.', 'Marea 88.2', 'Pulse 104.7', 'Isla 96.5']
export const TRACKS = [
  {artist:'', title:''},
  {artist:'Luna Vértiz', title:'Afterglow'},
  {artist:'Silo 7', title:'Night Current'},
  {artist:'Sol de Ámbar', title:'Arena Rosa'},
]
export interface SoundState {
  menu?: boolean
  paused?: boolean
  vehicle?: string | boolean
  speed?: number    // metres per second
  throttle?: number // 0..1
  drift?: boolean | number
  wanted?: number
  rain?: number     // 0..1
  beach?: number    // 0..1
  night?: number    // 0..1
  swimming?: boolean
  running?: boolean
}
const clamp = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(n, 1)) : 0
const hz = (key: number) => 440 * 2 ** ((key - 69) / 12)
const random = (lo: number, hi: number) => lo + (hi - lo) * Math.random()
const glide = (param: AudioParam, n: number, ctx: AudioContext, lag = .05) =>
  param.setTargetAtTime(n, ctx.currentTime, lag)

type Bed = { gain: GainNode, freq: AudioParam }
type Voice = OscillatorType | PeriodicWave
// Eight bars per progression. Index zero is the title score.
const chords = [
  [[38,53,57,60,64],[38,53,57,60,64],[34,53,57,62,65],[34,53,57,60,65],
   [41,52,57,60,67],[36,52,55,62,67],[31,50,53,58,65],[33,52,55,61,64]],
  [[33,52,55,60,64],[29,52,53,57,60],[36,52,55,59,64],[31,50,55,59,62],
   [33,52,55,60,67],[29,48,53,57,64],[38,53,57,60,65],[40,52,56,59,62]],
  [[37,52,56,59,63],[37,52,56,59,64],[33,52,56,59,61],[35,51,54,59,63],
   [37,52,56,59,64],[37,52,56,59,63],[30,49,52,57,61],[32,48,51,56,60]],
  [[38,53,57,60,64],[31,53,55,59,62],[36,52,55,59,62],[33,52,55,57,60],
   [38,53,57,60,64],[31,53,55,59,62],[36,52,55,59,64],[33,52,55,58,61]]
]
const bpm = [75, 96, 123, 108]

class Soundtrack {
  private ctx!: AudioContext
  private output!: GainNode
  private fxBus!: GainNode
  private air!: GainNode
  private score!: GainNode
  private echo!: GainNode
  private delay!: DelayNode
  private hiss!: AudioBuffer
  private pad!: PeriodicWave
  private bell!: PeriodicWave
  private engine!: PeriodicWave
  private beds: Record<string, Bed> = {}
  private lastFx: Record<string, number> = {}
  private state: SoundState = { menu: true }
  private lastMix = -1
  private nextStep = 0
  private nextAmbient = 0
  private nextMusic = 0
  private beat = 0
  private channel = -1
  private prevSpeed = 0
  private gearbox = 1
  private shiftTime = -1
  private preferredRadio = 1
  private master = .78
  private soundtrack = .68
  private timer?: number
  private failed = false

  get volume() { return this.master }
  set volume(value: number) {
    this.master = clamp(value)
    if (this.ctx) glide(this.output.gain, this.master, this.ctx)
  }
  get music() { return this.soundtrack }
  set music(value: number) { this.soundtrack = clamp(value) }
  get radio() { return this.preferredRadio }
  set radio(value: number) {
    this.preferredRadio = Number.isInteger(value) && value >= 0 && value < STATIONS.length ? value : 0
  }
  nextRadio() {
    this.radio = (this.radio + 1) % STATIONS.length
    this.fx('radio')
    return STATIONS[this.radio]
  }
  start() {
    if (this.failed || typeof AudioContext === 'undefined') return
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext({latencyHint: 'interactive'})
        this.setup()
      } catch (error) {
        console.warn('Звук недоступен', error)
        this.failed = true
        return
      }
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
  }
  update(state: SoundState) { this.state = state }
  private setup() {
    const ctx = this.ctx
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -13
    limiter.ratio.value = 5
    limiter.knee.value = 10
    limiter.attack.value = .003
    limiter.release.value = .22
    limiter.connect(ctx.destination)
    this.output = this.bus(limiter, this.volume)
    this.fxBus = this.bus(this.output, 1)
    this.air = this.bus(this.output, 0)
    this.score = this.bus(this.output, 0)
    this.echo = this.bus(this.output, 0)
    const delay = this.delay = ctx.createDelay(1)
    delay.delayTime.value = .287
    const cut = ctx.createBiquadFilter()
    cut.type = 'lowpass'
    cut.frequency.value = 2600
    delay.connect(cut).connect(this.echo)
    cut.connect(this.bus(delay, .31))
    // A separate send for the title and radio avoids echoes leaking through mutes.
    this.score.connect(delay)

    this.hiss = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const noise = this.hiss.getChannelData(0)
    for (let i = 0; i < noise.length; i++) noise[i] = random(-1, 1)
    const wave = (amps: number[]) =>
      ctx.createPeriodicWave(new Float32Array(amps.length), Float32Array.from(amps))
    this.pad = wave([0,1,.43,.16,.09,.04,.03,.01])
    this.bell = wave([0,1,.16,.03,.15,.01,.03,.05])
    this.engine = wave([0,.6,.44,.2,.83,.13,.18,.09,.4,.19,.16,.23,.18,.03,.06,.02,.11])
    this.bed('wind', 380, undefined, .55)
    this.bed('city', 115, undefined, .75)
    this.bed('surf', 1000, undefined, .5)
    this.bed('rain', 5200, undefined, .5)
    this.bed('road', 540, undefined, .75)
    this.bed('slide', 1650, undefined, 6)
    this.bed('skid', 850, 'triangle')
    this.bed('motor', 35, this.engine)
    this.bed('exhaust', 32, 'triangle')
    this.bed('police', 570, 'triangle')
    this.bed('rotor', 38, this.engine)
    document.addEventListener('visibilitychange', this.visibility)
    this.timer = window.setInterval(() => this.tick(), 48)
    this.tick()
  }
  dispose() {
    window.clearInterval(this.timer)
    document.removeEventListener('visibilitychange', this.visibility)
    if (this.ctx) void this.ctx.close().catch(() => {})
    this.failed = true
  }
  private visibility = () => {
    if (document.hidden) void this.ctx.suspend().catch(() => {})
    else this.start()
  }
  private bus(target: AudioNode, amount: number) {
    const gain = this.ctx.createGain()
    gain.gain.value = amount
    gain.connect(target)
    return gain
  }
  private osc(freq: number, voice: Voice) {
    const source = this.ctx.createOscillator()
    if (typeof voice === 'string') source.type = voice as OscillatorType
    else source.setPeriodicWave(voice)
    source.frequency.value = freq
    return source
  }
  private noise(freq: number, q: number, type: BiquadFilterType = 'bandpass') {
    const filter = this.ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = freq
    filter.Q.value = q
    const source = this.ctx.createBufferSource()
    source.buffer = this.hiss
    source.loop = true
    source.connect(filter)
    return {source, filter}
  }
  private bed(name: string, f: number, voice?: Voice, q = 1) {
    const gain = this.bus(this.air, 0)
    if (voice) {
      const source = this.osc(f, voice)
      source.connect(gain)
      source.start()
      this.beds[name] = {gain, freq: source.frequency}
    } else {
      const {source, filter} = this.noise(f, q)
      filter.connect(gain)
      source.start(0, Math.random() * 2.9)
      this.beds[name] = {gain, freq: filter.frequency}
    }
  }
  private mix(name: string, vol: number, freq: number, lag = .095) {
    const b = this.beds[name]
    glide(b.gain.gain, Math.max(0, vol), this.ctx, lag)
    glide(b.freq, freq, this.ctx, lag)
  }
  private env(bus: AudioNode, at: number, amount: number, length: number, attack: number, pan: number) {
    let target = bus
    if (pan && this.ctx.createStereoPanner) {
      const stereo = this.ctx.createStereoPanner()
      stereo.pan.value = clamp((pan + 1) / 2) * 2 - 1
      stereo.connect(target)
      target = stereo
    }
    const g = this.bus(target, 0)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(Math.max(.0001, amount), at + attack)
    g.gain.exponentialRampToValueAtTime(.00001, at + length)
    return g
  }
  private note(bus: AudioNode, at: number, f: number, len: number, v: number,
    type: Voice = 'sine', end = f, pan = 0, attack = .003) {
    const o = this.osc(f, type)
    if (end !== f) {
      o.frequency.setValueAtTime(f, at)
      o.frequency.exponentialRampToValueAtTime(end, at + len * .63)
    }
    o.connect(this.env(bus, at, v, len, attack, pan))
    o.start(at)
    o.stop(at + len + .01)
  }
  private burst(bus: AudioNode, at: number, f: number, len: number, v: number,
    q: number, pan = 0, attack = .002) {
    const {source, filter} = this.noise(f, q)
    filter.connect(this.env(bus, at, v, len, attack, pan))
    source.start(at, Math.random() * 2.9)
    source.stop(at + len + .01)
  }
  private tick() {
    const ctx = this.ctx
    if (ctx.state !== 'running' || document.hidden) return
    const t = ctx.currentTime
    const s = this.state
    const menu = !!s.menu
    const pause = !!s.paused
    const car = !menu && !!s.vehicle
    const ch = (menu || car) && this.radio ? this.radio : -1
    glide(this.air.gain, pause ? .12 : menu ? .53 : 1, ctx, .11)
    if (this.channel !== ch) {
      this.channel = ch
      this.beat = 0
      this.nextMusic = t + .09
      // Drop sustained notes from the previous station before fading in.
      const old = this.score
      glide(old.gain, 0, ctx, .025)
      this.score = this.bus(this.output, 0)
      this.score.connect(this.delay)
      this.delay.delayTime.setTargetAtTime(45 / (bpm[ch] || 100), t, .025)
      window.setTimeout(() => old.disconnect(), 280)
    }
    const gain = ch < 0 ? 0 : this.music * (pause ? .18 : menu ? .9 : .72)
    glide(this.score.gain, gain, ctx, .17)
    glide(this.echo.gain, gain ? .23 : 0, ctx, .1)
    if (gain && this.volume) {
      const unit = 15 / bpm[ch]
      // Use the audio clock, so slow rendering doesn't change tempo.
      if (this.nextMusic < t) this.nextMusic = t + .012
      while (this.nextMusic < t + .18) {
        // Marea has a four-bar cinematic opening on the title screen.
        const intro = menu && ch === 1 && this.beat < 64
        this.scoreStep(intro ? 0 : ch, this.beat++, this.nextMusic, unit)
        this.nextMusic += unit
      }
    }
    if (!this.volume || pause) return
    const speed = Math.min(140, Math.abs(s.speed || 0))
    const beach = menu ? 1 : clamp(s.beach || 0)
    const rain = menu ? 0 : clamp(s.rain || 0)
    const night = clamp(s.night || 0)
    const stars = menu ? 0 : clamp((s.wanted || 0) / 5)
    const wave = (.58 + .37 * Math.sin(t * .72) + .05 * Math.sin(t * 3.87))
    const sway = Math.sin(t * .35) + Math.sin(t * .84) * .34
    this.mix('surf', (.04 + wave * .104) * beach, 590 + 450 * wave, .24)
    this.mix('city', (.067 - night * .021) * (1 - beach * .69), 120 + 27 * sway, .38)
    this.mix('wind', .029 + rain * .056 + sway * .006, 405 + 140 * sway, .4)
    this.mix('rain', .099 * rain, 4700 + 350 * sway, .3)
    const chase = .5 + Math.sin(t * (stars > .65 ? 9.8 : 2.48)) * .5
    this.mix('police', stars ? (.027 + stars * .033) * (.87 + .1 * sway) : 0,
      605 + 402 * chase, .045)
    const heli = s.vehicle === 'heli'
    const boat = s.vehicle === 'boat'
    const bike = s.vehicle === 'bike'
    const truck = s.vehicle === 'truck'
    const surface = car && !boat && !heli
    const skid = surface ? clamp(Number(s.drift || 0)) * clamp(speed / 5) : 0
    this.mix('slide', .355 * skid, 1620 + 370 * sway, .045)
    this.mix('skid', .068 * skid, 780 + 115 * sway + random(-70, 70), .045)
    this.mix('road', car ? clamp(speed / 48) * (boat ? .23 : .113) : 0, 375 + speed * 15)
    const dt = Math.max(.01, t - this.lastMix)
    const throttle = clamp(Math.max(s.throttle || 0, (speed - this.prevSpeed) / dt * .2))
    this.lastMix = t
    this.prevSpeed = speed
    const span = truck ? 9 : 13.3
    if (!car) this.gearbox = 1
    else if (surface && t - this.shiftTime > .42) {
      const gear = this.gearbox
      if (speed > gear * span && gear < 6) this.gearbox++
      if (speed < (gear - 1) * span * .81 && gear > 1) this.gearbox--
      if (this.gearbox !== gear) this.shiftTime = t
    }
    const shift = t - this.shiftTime < .105 ? .38 : 1
    const rev = (speed + .5) / (this.gearbox * span + .4)
    const freq = heli ? 36 + 9 * throttle : boat ? 28 + Math.min(85, speed * 2.1) :
      (18 + 71 * Math.min(1.19, rev) + throttle * 14 + skid * 7) *
      (truck ? .63 : bike ? 1.74 : 1)
    const motor = car ? (.082 + throttle * .065 + clamp(speed / 17) * .071) * shift : 0
    this.mix('motor', motor, freq + random(-.55, .55), .08)
    this.mix('exhaust', motor * .72, freq * 1.992 + .28 * sway, .075)
    this.mix('rotor', heli ? .095 : stars >= .6 ? .047 : 0, 26 + 2 * sway)
    if (!menu && !car && speed > .38 && t >= this.nextStep) {
      const swim = !!s.swimming
      this.nextStep = t + (swim ? .63 : s.running ? .285 : Math.max(.235, .55 - speed * .049))
      this.fx(swim ? 'splash' : 'step', swim ? .58 : clamp(speed / 2), random(-.19, .19))
    }
    if (!menu && t >= this.nextAmbient) {
      this.nextAmbient = t + random(4.8, 12)
      const pan = random(-.88, .88)
      if (beach > .45 && night < .45 && rain < .4) this.fx('gull', .34, pan)
      else if (Math.random() < .3) this.fx('horn', .14, pan)
      else this.fx('traffic', .65, pan)
    }
  }
  private scoreStep(ch: number, beat: number, at: number, u: number) {
    const out = this.score
    const bar = Math.floor(beat / 16)
    const b = beat % 16
    const c = chords[ch][bar % 8]
    const synth = ch === 1
    const house = ch === 2
    const latin = ch === 3
    const breakdown = bar % 16 > 13
    const tone = (key: number, ticks: number, level: number, voice: Voice, pan = 0, attack = .009) =>
      this.note(out, at, hz(key), u * ticks, level, voice, hz(key), pan, attack)
    if (!ch) {
      // Soft Rhodes harmonics, slow breathing bass, detuned stereo swells.
      if (!b) {
        tone(c[0], 24, .142, 'sine', 0, .24)
        for (let i = 1; i < c.length; i++) {
          const f = hz(c[i])
          const p = i % 2 ? .63 : -.63
          this.note(out, at + i * .023, f, u * 32, .052, this.pad, f * 1.002, p, .59)
          this.note(out, at, f * .998, u * 27, .042, 'sine', f, -p, .74)
        }
      }
      const motif = bar % 4 === 3 ? [2,4,3,1] : [4,2,3,4]
      const index = (bar % 2 ? [2,6,8,14] : [0,5,10,12]).indexOf(b)
      if (index >= 0) {
        const key = c[motif[index]] + (index === 1 || bar % 4 === 1 ? 12 : 0)
        tone(key, 13, .068, this.bell, .23, .023)
        tone(key + 12, 4, .013, 'sine', -.36)
      }
      if (!(b % 8)) this.note(out, at, 85, .79, .086, 'sine', 39)
      if (bar % 8 === 7 && b === 8) this.burst(out, at, 2100, 2.4, .088, .5, -.29, 1.59)
      return
    }
    const kick = latin ? [0,6,10,12].includes(b) : !(b % 4)
    if (kick && (!breakdown || b === 0)) {
      this.note(out, at, 148, .155, .29, 'sine', 44)
      this.note(out, at + .018, 63, .37, .27, 'sine', 43)
      this.burst(out, at, 3200, .049, .093, .56)
    }
    if ((latin ? [3,8,14].includes(b) : b % 8 === 4) && !breakdown) {
      for (let i = 0; i < 3; i++) this.burst(out, at + i * .012, 1300 + i * 293, .112, .18, .53, (i - 1) * .4)
      this.burst(out, at + .009, 5160, .237, .18, .62)
      this.note(out, at, 227, .16, .128, 'triangle', 148)
    }
    if ((b % 2 === 0 || (!synth && b % 4 === 3)) && (!breakdown || b % 4 === 2)) {
      const open = b % 4 === 2
      this.burst(out, at + (b % 2 ? .015 : 0), 9520, open ? .17 : .057,
        open ? .083 : .042, 1.78, open ? -.24 : .36)
    }
    if (latin && [2,5,7,9,12,15].includes(b)) {
      const f = b % 3 ? 237 : 390
      this.note(out, at + .007, f * 1.22, .25, .123, this.bell, f, -.42)
      this.burst(out, at, 2500, .072, .081, .66, -.36)
    }
    const bass = latin ? [0,5,10,14] : house ? [2,3,6,10,11,14] : [0,2,4,6,8,10,12,14]
    if (bass.includes(b) && (!breakdown || b < 4)) {
      const key = c[0] + (b === 10 && bar % 2 ? 7 : [3,6,11].includes(b) ? 12 : 0)
      tone(key, latin ? 7 : 3.5, .24, this.pad)
      tone(key, 4.2, .13, 'sine')
    }
    if ((latin ? [0,6,12] : house ? [2,7,10] : [0]).includes(b)) {
      for (let i = 1; i < c.length; i++) {
        tone(c[i], synth ? 23 : latin ? 5.7 : 4.8, .069, latin ? this.bell : this.pad,
          i % 2 ? -.56 : .56, synth ? .119 : .009)
      }
    }
    const arp = latin ? [4,3,1,2,3,4] : house ? [1,3,4,2,4,3] : [2,3,4,2,1,4]
    const index = (bar % 2 ? [0,2,5,8,11,14] : [2,4,7,10,12,15]).indexOf(b)
    if (index >= 0 && (bar % 4 !== 2 || b < 8)) {
      const key = c[arp[index]] + (index % 3 && !house ? 12 : 0)
      tone(key, house ? 3.3 : 5.8, .096, latin ? this.bell : this.pad, index % 2 ? .26 : -.18)
      if (bar % 8 >= 4) tone(key + 12, 2.3, .025, 'sine', -.15)
    }
  }
  fx(name: string, intensity = 1, pan = 0) {
    const ctx = this.ctx
    if (!ctx || this.failed || ctx.state !== 'running' || !this.volume || document.hidden) return
    const out = this.fxBus
    const at = ctx.currentTime
    const v = clamp(intensity)
    const gap = name === 'crash' ? .22 : name === 'hover' ? .085 : name === 'hurt' ? .14 : .035
    if (!v || at - (this.lastFx[name] ?? -1) < gap) return
    this.lastFx[name] = at
    const thud = (delay:number, f:number, end:number, len:number, amount:number, voice:Voice='sine', attack=.003) =>
      this.note(out, at+delay, f, len, v*amount, voice, end, pan, attack)
    const air = (delay:number, f:number, len:number, amount:number, q=.6, attack=.002) =>
      this.burst(out, at+delay, f, len, v*amount, q, pan, attack)
    const chime = (delay:number, key:number, level=.11, len=.45) =>
      thud(delay,hz(key),hz(key),len,level,this.bell,.007)
    switch (name) {
      case 'step':
        thud(0,random(103,137),49,.16,.117)
        air(0,random(310,500),.159,.253,.45)
        air(.046,random(1520,2230),.115,.061,.55,.016)
        break
      case 'jump': air(0,640,.235,.21,.37,.036); thud(.01,130,61,.16,.085); break
      case 'land': thud(0,112,41,.31,.26); air(0,340,.32,.33); air(.016,1700,.19,.12); break
      case 'splash':
        air(0,530,.43,.35,.62,.028)
        air(.066,2610,.56,.158,.61,.063)
        for (let i=0; i<6; i++) {
          const f=random(360,1120)
          thud(random(.04,.24),f,f*1.6,.087,.037)
        }
        break
      case 'pistol': case 'gun': case 'shot': case 'shoot': case 'rifle': case 'shotgun': case 'smg': {
        const heavy = name === 'shotgun'
        const fast = name === 'smg' || name === 'rifle'
        const scale = (heavy ? 1.57 : fast ? .76 : 1) * random(.91,1.08)
        air(0,4160,.077*scale,.59,.34)
        air(.002,899,.195*scale,.78,.52)
        air(0,194,.46*scale,.87,.68)
        thud(0,180/scale,42,.29*scale,.52,'triangle')
        air(.077,1450,.45,.21,.62)
        air(.146,430,.88*scale,.24,.53)
        thud(.15,1340,1220,.119,.038,'triangle')
        break
      }
      case 'hit': air(0,735,.112,.41); thud(.003,199,46,.13,.17); break
      case 'hurt': air(0,541,.21,.28); thud(0,115,33,.43,.34,'triangle'); thud(.19,78,48,.27,.22); break
      case 'empty': air(0,2420,.073,.17,1.2); thud(0,2140,1324,.033,.056,'triangle'); break
      case 'reload':
        for (const d of [0,.18,.62,.71,.94,1.04]) {
          air(d,random(1240,4200),.096,.225,1.4)
          thud(d,random(450,980),230,.074,.095,this.bell)
        }
        air(.32,1950,.356,.118,.91,.14)
        break
      case 'explosion': case 'thunder': {
        const thunder = name==='thunder'
        air(0,thunder?430:1450,.49,.49,.39)
        air(.083,276,2.4,.62,.49,.073)
        for (let i=0;i<6;i++) {
          const t=i*(thunder ? .38 : .13)
          air(t,random(95,180),1.87,.71/(1+i*.3),.67,.029)
          thud(t,random(65,128),31,1.2,.36/(1+i*.5),'triangle',.015)
        }
        break
      }
      case 'crash':
        air(0,145,.68,.87,.43)
        air(.009,1260,.31,.53,.53)
        thud(0,142,37,.37,.46,'triangle')
        for(let i=0;i<8;i++) {
          const f=random(1130,4250)
          thud(random(.03,.26),f,f*.93,.211,.041,this.bell)
        }
        break
      case 'enter': case 'exit': case 'door':
        air(0,1370,.11,.16)
        air(.18,370,.22,.42)
        thud(.18,106,47,.27,.34,'triangle')
        if (name==='enter') thud(.27,31,78,.62,.15,this.engine,.092)
        break
      case 'horn':
        for(const f of [349,440]) thud(0,f,f*.996,.59,.184,this.pad,.071)
        break
      case 'police': case 'siren':
        thud(0,617,930,.49,.088,'triangle',.117)
        thud(.19,933,610,.5,.091,'triangle',.081)
        break
      case 'traffic':
        air(0,409,3.49,.131,.45,1.22)
        thud(.021,117,64,3.17,.047,this.engine,1.14)
        break
      case 'gull':
        thud(0,985,1450,.54,.067,this.pad,.087)
        thud(.23,1430,809,.65,.079,this.pad,.04)
        thud(.64,1230,933,.47,.045,this.pad,.058)
        break
      case 'death': thud(0,167,31,2.38,.31,this.pad,.081); air(0,470,1.82,.235,.35,.076); break
      case 'respawn': case 'start':
        thud(0,56,83,.88,.21,this.pad,.105); air(.019,1110,.54,.095,.52,.108)
        chime(.07,57,.12,1.4);chime(.139,64,.099,1.27);chime(.228,71,.082,1.24)
        break
      case 'hover': thud(0,841,602,.062,.048); break
      case 'click': case 'ui': air(0,2350,.042,.084); thud(0,790,505,.077,.066); break
      case 'open': thud(0,328,534,.146,.086); air(0,1630,.14,.069); break
      case 'close': thud(0,421,207,.144,.086); break
      case 'success': case 'cash': case 'reward':
        [69,73,76,83].forEach((n,i)=>chime(i*.062,n,.112,.64)); break
      case 'fail': chime(0,57); chime(.133,53); break
      case 'gps': case 'message': chime(0,76,.082); chime(.087,81,.083); break
      case 'radio': air(0,3000,.22,.14,.56); thud(.065,837,837,.086,.048); break
    }
  }
}

export const audio = new Soundtrack()
if (typeof window !== 'undefined') {
  const start = () => audio.start()
  window.addEventListener('pointerdown', start, {once:true, capture:true})
  window.addEventListener('keydown', start, {once:true, capture:true})
  if (import.meta.hot) import.meta.hot.dispose(() => {
    window.removeEventListener('pointerdown', start, true)
    window.removeEventListener('keydown', start, true)
    audio.dispose()
  })
}
