// All sound is generated locally. Short band-limited buffers keep streaming and
// per-frame work low on phones, including LAN sessions without AudioWorklet.
const SR = 24000
const TAU = 2 * Math.PI
const WHEEL = 2.31 // circumference in metres
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t) }
const blend = (a, b, t) => a + (b - a) * t

function randomStream(seed) {
  return () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
}

export function makeLibrary(ctx) {
  const random = randomStream(0x72dc0a17)
  const signed = () => 2 * random() - 1

  // Overlap the start of each noise loop with the continuation of its tail.
  // Periodic mechanical impulses wrap directly instead, preserving their timing.
  function make(length, fill, { stereo = false, overlap = false, rms = 0 } = {}) {
    const n = Math.round(length * SR)
    const fade = overlap ? Math.round(.064 * SR) : 0
    const buffer = ctx.createBuffer(stereo ? 2 : 1, n, SR)
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const out = buffer.getChannelData(ch)
      const data = fade ? new Float32Array(n + fade) : out
      fill(data)
      if (fade) {
        out.set(data.subarray(0, n))
        for (let i = 0; i < fade; i++) out[i] = blend(data[n + i], data[i], smooth(i / fade))
      }
      let peak = .0001, energy = .0001
      for (let i = 0; i < n; i++) {
        peak = Math.max(peak, Math.abs(out[i]))
        energy += out[i] * out[i]
      }
      const gain = Math.min(.94 / peak, rms ? rms * Math.sqrt(n / energy) : Infinity)
      for (let i = 0; i < n; i++) out[i] *= gain
    }
    return buffer
  }

  // A short, slightly detuning resonance after a mechanical excitation.
  function tap(out, at, hz, decay, level, drop = .06) {
    const start = Math.floor(at * SR)
    const step = TAU * hz / SR, damp = Math.exp(-1 / (decay * SR))
    let a = 1, phase = 0
    for (let i = start; i < out.length && a > .003; i++) {
      phase += step * (1 - drop * (1 - a))
      out[i] += Math.sin(phase) * a * level
      a *= damp
    }
  }

  // A band of turbulence with a soft attack followed by a pressure decay.
  function spray(out, at, seconds, level, lowHz, highHz, attack = .02) {
    const lo = 1 - Math.exp(-TAU * lowHz / SR), hi = 1 - Math.exp(-TAU * highHz / SR)
    const start = Math.floor(at * SR), n = Math.round(seconds * SR)
    const gain = level / Math.sqrt(hi - lo)
    let x = 0, y = 0
    for (let j = 0; j < n && start + j < out.length; j++) {
      const w = signed(), t = j / n
      x += lo * (w - x)
      y += hi * (w - y)
      const env = t < attack ? smooth(t / attack) : (1 - (t - attack) / (1 - attack)) ** 3
      out[start + j] += (y - x) * gain * env
    }
  }

  // Wind eddies separate into buffeting and rushing air at the filter stage.
  const breeze = make(4.531, out => {
    let bass = 0, mid = 0, air = 0, gust = 0
    for (let i = 0; i < out.length; i++) {
      const w = signed()
      bass += .009 * (w - bass)
      mid += .065 * (w - mid)
      air += .37 * (w - air)
      gust += .0012 * (signed() - gust)
      out[i] = (3.8 * bass + 1.46 * mid + .5 * air + .21 * w) * clamp(1 + 15 * gust, .23, 1.86)
    }
  }, { stereo: true, overlap: true, rms: .18 })

  // A spray veil over churning water. Short rising resonances approximate air
  // bubbles releasing while successive plumes hit the pool below the falls.
  const cascade = make(3.257, out => {
    let low = 0, body = 0, wave = 0
    for (let i = 0; i < out.length; i++) {
      const w = signed()
      wave += .0004 * (signed() - wave)
      low += .012 * (w - low)
      body += .16 * (w - body)
      out[i] = 1.35 * low + .34 * body + .17 * w * clamp(.8 + 30 * wave, .14, 1.65)
    }
    for (let i = 0; i < 54; i++) {
      const t = random() * out.length / SR
      tap(out, t, 490 + random() * 1200, .008, .18 * random(), -.44)
      if (i % 3 === 0) spray(out, t, .08 + random() * .35, .27, 170, 5600, .21)
    }
  }, { stereo: true, overlap: true, rms: .17 })

  // Tyre rumble, fine tread and discrete pebbles, at a nominal 16 m/s.
  const tyre = make(WHEEL * 15 / 16, out => {
    let body = 0, grains = 0, soil = 0
    for (let i = 0; i < out.length; i++) {
      const w = signed()
      body += .026 * (w - body)
      grains += .29 * (w - grains)
      soil += .004 * (signed() - soil)
      const rotation = TAU * (16 / WHEEL) * i / SR
      const load = 1 + .16 * Math.sin(rotation) + .073 * Math.sin(3 * rotation)
      out[i] = (body * 2.8 + grains * .46 + w * .043) * clamp(1 + 9 * soil, .27, 1.85) * load
    }
    for (let i = 0; i < 290; i++) {
      const t = random() * out.length / SR
      spray(out, t, .004 + random() * .032, .15 + random() * .46, 170, 1800 + 3500 * random())
      if (i % 10 === 0) tap(out, t, 85 + random() * 95, .013, .15 + .28 * random(), .32)
    }
  }, { overlap: true, rms: .17 })

  // Two speed ranges keep freehub pawls sounding metallic at walking speed.
  function freehub(speed, turns) {
    const teeth = 18, seconds = WHEEL * turns / speed
    const period = seconds / (turns * teeth)
    return make(seconds, out => {
      const temp = new Float32Array(out.length + 1200)
      for (let i = 0; i < turns * teeth; i++) {
        const t = (i + .12 + signed() * .083) * period
        const a = .27 + .73 * random()
        spray(temp, t, .003, a, 2200, 9500)
        tap(temp, t, 2480 + signed() * 190, .00086, .48 * a)
        tap(temp, t + .00025, 4800 + signed() * 290, .00062, .29 * a)
        if (random() < .73) tap(temp, t + .00084, 930 + 100 * signed(), .0014, .15 * a)
      }
      out.set(temp.subarray(0, out.length))
      for (let i = 0; i < 1200; i++) out[i] += temp[out.length + i]
    }, { rms: .105 })
  }

  const pads = make(1.397, out => {
    let filter = 0, rough = 0, phase = 0
    for (let i = 0; i < out.length; i++) {
      const w = signed()
      filter += .32 * (w - filter)
      rough += .01 * (signed() - rough)
      phase += TAU / SR * (1650 + 1800 * rough + 190 * w)
      out[i] = (filter + .12 * w + rough * Math.sin(phase)) * (.45 + 4 * Math.abs(rough))
    }
  }, { overlap: true, rms: .155 })

  // The brief disc grab is separate from steady pad friction. Holding a
  // brake must not generate a sustained whistle.
  const grab = make(.32, out => {
    let phase = 0, flutter = 0
    for (let i = 0; i < out.length; i++) {
      const t = i / out.length
      flutter += .005 * (signed() - flutter)
      phase += TAU / SR * (1440 - 590 * t + 1980 * flutter + 94 * signed())
      const pressure = smooth(t / .09) * (1 - smooth((t - .09) / .83))
      out[i] = pressure * (.45 + 8 * Math.abs(flutter)) * (Math.sin(phase) + .17 * Math.sin(2.1 * phase))
    }
    spray(out, 0, .26, .86, 370, 6300, .071)
  })

  const metal = make(.21, out => {
    for (const [at, level] of [[0, 1], [.009, .67], [.028, .53], [.054, .23], [.112, .14]]) {
      spray(out, at, .016, level, 540, 8500)
      tap(out, at, 645 + 90 * signed(), .008, .24 * level)
      tap(out, at, 2870 + 470 * signed(), .004, .39 * level)
      tap(out, at, 5740 + 530 * signed(), .006, .18 * level)
    }
  })

  const chips = Array.from({ length: 6 }, (_, type) => make(.195, out => {
    for (let i = 0; i < 3 + type; i++) {
      const t = i ? random() ** 2 * .133 : 0
      const a = i ? .19 + .44 * random() : 1
      spray(out, t, .019 + random() * .046, a, 190, 1100 + 5700 * random(), .14)
      tap(out, t + .001, 310 + 1400 * random(), .002 + .008 * random(), .33 * a, .23)
    }
    tap(out, .004, 105 + 138 * random(), .017, .36 + .37 * random(), .21)
    spray(out, 0, .134, .67, 55, 410, .071)
  }))

  const blades = make(.44, out => {
    spray(out, 0, .42, .65, 240, 1870, .27)
    for (let i = 0; i < 39; i++) {
      const t = .015 + .24 * random()
      spray(out, t, .011 + .042 * random(), .17 + .54 * random(), 670, 1450 + 4100 * random(), .35)
    }
  })

  const impact = make(.61, out => {
    // The first pressure pulse is followed by the rear wheel and fork return.
    for (const [t, v] of [[0, 1], [.052, .54], [.157, .16]]) {
      spray(out, t, .24, .91 * v, 50, 270, .044)
      spray(out, t, .17, .22 * v, 170, 2350, .066)
      tap(out, t, 115, .047, .81 * v, .56)
      tap(out, t + .004, 192, .021, .47 * v, .28)
    }
    spray(out, .072, .467, .18, 70, 850, .17)
    for (let i = 0; i < .004 * SR; i++) out[i] *= smooth(i / (.004 * SR))
  })

  const skid = make(.83, out => {
    spray(out, 0, .74, .91, 180, 2050, .125)
    spray(out, .018, .67, .42, 780, 5900, .068)
    for (let i = 0; i < 55; i++) {
      const t = .64 * random() ** 1.8
      spray(out, t, .014 + .076 * random(), .67 * (1 - t), 240, 1900 + 5800 * random())
    }
  }, { stereo: true })

  const flyby = make(.93, out => {
    spray(out, 0, .88, .97, 70, 960, .28)
    spray(out, .024, .64, .33, 1050, 7400, .39)
    for (let i = 0; i < 7; i++) spray(out, .17 + i * .033, .12, .3, 60, 1700, .12)
  }, { stereo: true })

  // Wind-borne seabird. A breathy, wavering glissando, never a fixed pitch.
  const bird = make(1.03, out => {
    let phase = 0, hiss = 0, jitter = 0
    for (let i = 0; i < out.length; i++) {
      const t = i / out.length
      jitter += .019 * (signed() - jitter)
      hiss += .65 * (signed() - hiss)
      const hz = 1270 + 450 * Math.sin(3.94 * t + .32) + 46 * Math.sin(t * 28) + 147 * jitter
      phase += TAU * hz / SR
      const env = smooth(t / .18) * (1 - smooth((t - .28) / .71)) * (1 + .1 * Math.sin(t * 96))
      out[i] = env * (Math.sin(phase) + .24 * Math.sin(2 * phase) + .31 * hiss + .11 * Math.sin(3.13 * phase))
    }
  })
  // Short synthetic transients, with distinct attacks for a brass token,
  // an electronic timing gate and the diffuse clap of the finish crowd.
  const pickup=make(.33,out=>{
    tap(out,0,1810,.048,.74,.008)
    tap(out,.01,2840,.063,.31,.012)
    spray(out,0,.026,.13,950,7800,.011)
  })
  const start=make(.26,out=>{
    tap(out,0,780,.06,.62,.002)
    tap(out,.004,1560,.042,.17,.003)
  })
  const crowd=make(1.9,out=>{
    spray(out,0,1.82,.29,260,2560,.55)
    for(let i=0;i<154;i++){
      const at=random()*1.74
      spray(out,at,.057,.25+random()*.24,375,4300,.014)
      tap(out,at,375+random()*600,.007,.124,.22)
    }
  },{stereo:true})
  return { pickup, start, crowd, breeze, cascade, tyre, slow: freehub(7, 5), fast: freehub(20, 15), pads, grab, metal, chips, blades, impact, skid, flyby, bird }
}

function buildMix(ctx, bank = makeLibrary(ctx)) {
  const loops = [], voices = new Map()

  function filter(type, hz, q = .65) {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = q
    return node
  }

  const bus = filter('highpass', 32)
  const master = ctx.createGain()
  master.gain.value = 0
  const safety = ctx.createWaveShaper()
  const curve = new Float32Array(8193)
  for (let i = 0; i < curve.length; i++) {
    const x = 2 * i / (curve.length - 1) - 1, a = Math.abs(x)
    curve[i] = a < .48 ? x : Math.sign(x) * (.48 + .45 * Math.tanh((a - .48) / .45))
  }
  safety.curve = curve
  bus.connect(safety).connect(master).connect(ctx.destination)

  // Two dark, asymmetric cliff reflections. Only transients feed them.
  const reflected = filter('lowpass', 3300)
  for (const [seconds, level, side] of [[.107, .14, -.63], [.197, .088, .71]]) {
    const delay = ctx.createDelay(.21), amp = ctx.createGain(), pan = ctx.createStereoPanner()
    delay.delayTime.value = seconds
    amp.gain.value = level
    pan.pan.value = side
    reflected.connect(delay).connect(amp).connect(pan).connect(bus)
  }

  function loop(buffer, low, high, offset = 0) {
    const src = ctx.createBufferSource(), level = ctx.createGain(), pos = ctx.createStereoPanner()
    const lp = filter('lowpass', high)
    src.buffer = buffer
    src.loop = true
    level.gain.value = 0
    src.connect(filter('highpass', low)).connect(lp).connect(pos).connect(level).connect(bus)
    src.start(ctx.currentTime, offset)
    loops.push(src)
    let levelTarget = 0, rateTarget = 1, panTarget = 0, filterTarget = high
    return (t, gain, rate, pan = 0, cutoff = high, tau = .065) => {
      // Don't grow the Web Audio automation timeline for unchanged controls.
      if (Math.abs(gain - levelTarget) > .0003 || (!gain && levelTarget)) {
        level.gain.setTargetAtTime(gain, t, tau)
        levelTarget = gain
      }
      if (Math.abs(rate - rateTarget) > .001) {
        src.playbackRate.setTargetAtTime(rate, t, .069)
        rateTarget = rate
      }
      if (Math.abs(pan - panTarget) > .001) {
        pos.pan.setTargetAtTime(pan, t, .1)
        panTarget = pan
      }
      if (Math.abs(cutoff - filterTarget) > 2) {
        lp.frequency.setTargetAtTime(cutoff, t, .093)
        filterTarget = cutoff
      }
    }
  }

  function play(buffer, gain, pan = 0, rate = 1, delay = 0, echo = false) {
    if (gain < .0001 || voices.size >= 32) return
    const src = ctx.createBufferSource(), amp = ctx.createGain(), pos = ctx.createStereoPanner()
    const at = ctx.currentTime + delay
    src.buffer = buffer
    src.playbackRate.value = rate
    amp.gain.value = gain
    pos.pan.value = pan
    src.connect(amp).connect(pos).connect(bus)
    if (echo) pos.connect(reflected)
    voices.set(src, amp)
    src.onended = () => {
      voices.delete(src)
      src.disconnect()
      amp.disconnect()
      pos.disconnect()
    }
    src.start(at)
  }
  function releaseVoices() {
    const t = ctx.currentTime
    for (const [src, amp] of voices) {
      amp.gain.setTargetAtTime(0, t, .002)
      src.stop(t + .012)
    }
  }

  return {
    ...rideMix(ctx,bank,loop,play,releaseVoices),
    gate(open) {
      const t = ctx.currentTime
      master.gain.setTargetAtTime(open ? .9 : 0, t, open ? .035 : .011)
      if (!open) releaseVoices()
    },
    stop() {
      for (const [src, amp] of voices) {
        src.onended = null
        src.stop()
        src.disconnect()
        amp.disconnect()
      }
      voices.clear()
      for (const src of loops) {
        src.stop()
        src.disconnect()
      }
      loops.length = 0
      master.disconnect()
    },
  }
}

// Share the original riding cues, surface response and scheduling with
// platforms that provide audio buffers but not a full Web Audio graph.
export function rideMix(ctx,bank,loop,play,releaseVoices) {
  const random = randomStream(0xbce5d8a1)
  const cooldown = new Map()
  let nextMix = 0, nextRock = 0, nextChain = 0, nextBird = 0, nextBrush = 0, braking = false
  const wind = loop(bank.breeze, 105, 4900)
  const buffeting = loop(bank.breeze, 39, 170, 2.34)
  const surf = loop(bank.cascade, 94, 1200, 1.27)
  const falls = loop(bank.cascade, 82, 6500)
  const tyres = loop(bank.tyre, 61, 5200)
  const hubSlow = loop(bank.slow, 560, 6200)
  const hubFast = loop(bank.fast, 560, 6400)
  const neighbour=loop(bank.fast,340,3750,1.49)
  const brakes = loop(bank.pads, 370, 6700)
  const scrub = loop(bank.skid, 140, 5200)
  const weather = loop(bank.cascade, 680, 7400, .64)
  // Rolling rate, tyre level, low-pass frequency and loose chip response.
  const tread = {
    dirt:[1,1,1850,.85],grass:[.86,.98,1480,.24],gravel:[1.09,1.21,2740,1.66],
    mud:[.69,1.16,920,.36],wood:[.64,1.22,1240,.05],stone:[1.36,.79,2440,.34],
    snow:[.83,.89,1550,.16],ice:[1.29,.7,3800,.09],sand:[.71,.91,1600,.19]
  }
  let nextTie=0

  const pick = () => bank.chips[Math.floor(random() * bank.chips.length)]
  const vary = () => .92 + random() * .16

  function reset() {
    releaseVoices()
    cooldown.clear()
    nextMix = nextRock = nextChain = nextBrush = 0
    nextTie=0
    nextBird = ctx.currentTime + 3.7 + random() * 5
    braking = false
  }

  function event(name, intensity = 1) {
    if (name === 'reset') return reset()
    const t = ctx.currentTime
    if ((cooldown.get(name) ?? -1) > t || !(intensity > 0)) return
    cooldown.set(name, t + (name === 'land' || name === 'hit' ? .105 : .18))
    const a = clamp(intensity, 0, 1.5)
    switch (name) {
      case 'count':case 'go':
        play(bank.start,.31,0,name==='go'?1.78:1)
        break
      case 'supply':case 'coin':
        play(bank.pickup,name==='coin'?.15:.27,.04,name==='coin'?1:.72)
        break
      case 'pass':case 'cut':
        play(bank.flyby,.35,-.63,1.35)
        break
      case 'splitRace':
        play(bank.start,.18,.32,1.4)
        break
      case 'burst':
        play(bank.metal,.37,.14,1.23)
        play(bank.flyby,.56,-.27,.82,.04,true)
        play(bank.flyby,.42,.49,1,.33,true)
        break
      case 'pump':
        play(bank.impact,.17*a,.03,.85)
        play(bank.flyby,.19*a,-.15,1.22,.08)
        break
      case 'shortcut':
        play(bank.flyby,.51,-.67,1.32,0,true)
        play(bank.flyby,.43,.62,1.85,.115,true)
        break
      case 'outer':
        play(bank.flyby,.36,.45,1.16)
        break
      case 'jump':
        play(bank.metal, .17 * a, -.14, vary() * .83)
        play(bank.skid, .12 * a, .02, vary() * 1.28)
        play(bank.flyby, .17 * a, .1, vary() * 1.17, .013, true)
        break
      case 'land':
        play(bank.impact, .57 * a, 0, vary(), 0, true)
        play(bank.skid, .16 * a, -.09, 1.28, .014)
        play(bank.metal, .25 * a, .14, vary() * .87, .043)
        play(pick(), .16 * a, -.33, vary(), .089)
        break
      case 'hit':
        play(bank.impact, .57 * a, -.08, vary() * 1.43, 0, true)
        play(bank.metal, .47 * a, .16, vary() * .71, .015, true)
        play(pick(), .32 * a, -.44, vary() * .67, .04)
        play(bank.skid, .26 * a, -.17, vary(), .071)
        break
      case 'fall':
        play(bank.flyby, .52 * a, -.1, .82, 0, true)
        play(bank.skid, .66 * a, .14, .68, .086)
        play(bank.metal, .32 * a, -.43, .69, .14)
        play(bank.impact, .46 * a, .04, .79, .31, true)
        play(pick(), .2 * a, .51, .64, .51)
        break
      case 'gate':
        play(bank.flyby, .42 * a, random() < .5 ? -.61 : .61, vary() * 1.65, 0, true)
        break
      case 'finish':
        play(bank.crowd,.51,0,1.15)
        play(bank.flyby, .55 * a, -.47, 1.27, 0, true)
        play(bank.flyby, .45 * a, .53, .86, .153, true)
        play(bank.impact, .33 * a, 0, .69, .34, true)
        break
    }
  }

  function update(p) {
    const t = ctx.currentTime
    if (t < nextMix) return
    nextMix = t + .021 // audio automation interpolates between control samples
    const { speed = 0, time = t, s = 0, steer = 0, air = 0, vy = 0, water = 0 } = p
    const pedal = clamp(p.pedal || 0), brake = clamp(p.brake || 0), rough = clamp(p.rough || 0)
    const v = clamp(speed / 27, 0, 1.24), rolling = smooth(speed / 3.6)
    const grounded = 1 - smooth((air - .018) / .16), contact = grounded * rolling
    const turn = clamp(steer, -1, 1), flow = clamp(p.wind ?? .5), vertical = clamp(Math.abs(vy) / 11)
    const nearness = clamp(Math.abs(water))
    const gap=p.neighbour
    const adjacent=gap?clamp(1-Math.abs(gap.gap)/12):0
    neighbour(t,.21*adjacent*rolling,clamp(.52+v*.62,.61,1.36),clamp((gap?.lateral||0)*.6,-1,1),1500+adjacent*2500)
    const gust = 1 + .21 * Math.sin(time * 2.4 + s * .01) + .12 * Math.sin(time * 6.2)
    const rush = (.021 + (p.sprint||0)*.15 + .021 * flow + .37 * v ** 1.35 + .033 * vertical) * gust
    wind(t, rush * (.8 + .2 * grounded), .68 + .59 * v, -.16 * turn, 1100 + 1840 * v * gust)
    const pressure = (.66 + .39 * flow) * (.51 + .49 * grounded)
    buffeting(t, rush * pressure, .55 + .56 * v, -.24 * turn, 115 + 94 * v)
    const rain=p.weather==='rain',powder=p.weather==='snow'
    const ambient=p.region===1?.044:p.region===2?.012:p.region===3?.024:.071 + .039 * Math.sin(time * .72) + .023 * smooth(s / 1600)
    surf(t,ambient,.71,-.31,p.region===1?2150:1120)
    weather(t,rain?.157:powder?.057:0,rain?1.44:.69,.23,rain?7500:3200)
    falls(t, .42 * nearness ** .82, 1.07, .83 * clamp(water, -1, 1), 930 + 3800 * nearness, .17)

    const pace = clamp(speed / 16, .21, 1.81)
    const friction = .062 + .127 * v + .17 * rough + .037 * Math.abs(turn)
    const [rate,level,cutoff,chips]=tread[p.surface]||tread.dirt
    tyres(t, contact * friction * level, pace*rate, .074 * turn, cutoff+2000*rough, .029)
    scrub(t,contact*clamp(p.skid||0)*.44,.62+.57*v,.38*turn,1900+2200*v,.039)
    if(contact>.34&&p.surface==='wood'&&t>=nextTie){
      play(bank.impact,.075+.064*v,turn*.22,1.55+.1*random())
      nextTie=t+1.47/Math.max(4,speed)
    }
    const coast = rolling * (1 - .91 * pedal) * (1 - .51 * brake) * (.09 + .099 * (1 - v))
    const fast = smooth((speed - 9.5) / 4)
    hubSlow(t, coast * Math.sqrt(1 - fast), clamp(speed / 7, .14, 2))
    hubFast(t, coast * Math.sqrt(fast), clamp(speed / 20, .45, 1.64))
    brakes(t, contact * brake * (.14 + .16 * v), .55 + .78 * v, -.1, 1900 + 2200 * brake, .028)
    if (!braking && brake > .23 && contact > .6) {
      braking = true
      play(bank.metal, .108 + .067 * brake, -.18, 1.36)
      play(bank.grab, .15 * brake * rolling, -.25, vary() * (.68 + .36 * v), .013)
      play(bank.skid, (.067 + .17 * v) * brake, .15, 1.37)
    }
    if (brake < .1) braking = false

    // Schedule on the audio clock. Dropped graphics frames never cause a burst
    // of catch-up samples, nor do high refresh rates increase their density.
    if (contact > .34 && t >= nextRock) {
      const level = contact * (.028 + .086 * v + .13 * rough) * (.48 + .82 * random())
      const side = random() * 1.18 - .59
      play(pick(), level*chips, side, .67 + .76 * random())
      if (random() < .4 * rough) play(bank.metal, .74 * level, -side * .5, .62 + .35 * random(), .026)
      nextRock = t + (.31 + 1.23 * random()) / (.75 + speed * (.085 + .39 * rough))
    }
    if (contact * v > .21 && (rough > .42 || Math.abs(turn) > .53) && t >= nextBrush) {
      const side = Math.abs(turn) > .41 ? Math.sign(turn) : random() < .5 ? -1 : 1
      play(bank.blades, .069 + .091 * rough, side * .79, vary() * (.65 + .67 * v))
      nextBrush = t + .29 + 1.17 * random()
    }
    if (contact * pedal > .23 && t >= nextChain) {
      play(bank.metal, pedal * .073, .21, vary() * .94)
      nextChain = t + vary() / (1.7 + 1.2 * pedal)
    }
    if (t >= nextBird && !rain && !powder && p.region!==3 && p.weather!=='night') {
      const side = random() < .5 ? -.68 : .68
      const level = .023 + .011 * random()
      play(bank.bird, level, side, vary(), 0, true)
      if (random() < .52) play(bank.bird, level * .54, side * .69, vary() * .86, .83, true)
      nextBird = t + 12 + 13 * random()
    }
  }

  reset()
  return {update,event}
}

export function createAudio() {
  let ctx, bank, mixer, suspendTimer
  let muted = false, paused = false, disposed = false

  function gate() {
    if (!ctx || !mixer || disposed) return
    clearTimeout(suspendTimer)
    const open = !paused && !muted
    mixer.gate(open)
    if (open && ctx.state !== 'running') return ctx.resume().catch(() => {})
    if (!open) {
      suspendTimer = setTimeout(() => {
        if (!disposed && (paused || muted) && ctx.state === 'running') ctx.suspend().catch(() => {})
      }, 120)
    }
  }

  // Opening the first output can take hundreds of milliseconds. Keep that
  // work in the loading phase and never start a voice or connect the output
  // until the player explicitly begins. Skip muted and hidden pages.
  function prepare() {
    if (muted || disposed || ctx || globalThis.document?.hidden) return
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return
    try {
      ctx = new Audio({ latencyHint: 'interactive' })
      ctx.suspend().catch(() => {})
      bank = makeLibrary(ctx)
    } catch {
      // Some platforms require the constructor itself on a user gesture.
      ctx?.close().catch(() => {})
      ctx = bank = undefined
    }
  }
  // Resume synchronously in the input handler. Keep the lazy path for
  // muted-first launches and platforms that restrict pre-initialisation.
  async function unlock() {
    if (disposed) return false
    try {
      if (ctx?.state === 'closed') ctx = bank = mixer = undefined
      if (!mixer) {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!Audio) return false
        ctx ??= new Audio({ latencyHint: 'interactive' })
        const ready = ctx.resume().catch(() => {})
        mixer = buildMix(ctx, bank)
        bank = undefined
        await ready
      }
      await gate()
      return !disposed && (ctx.state === 'running' || muted || paused)
    } catch {
      // Audio is optional on restricted devices. The race must remain usable.
      ctx?.close().catch(() => {})
      mixer = bank = ctx = null
      return false
    }
  }

  return {
    prepare, unlock,
    setMuted(value) {
      if (muted === !!value) return
      muted = !!value
      gate()
    },
    pause(value) {
      if (paused === !!value) return
      paused = !!value
      gate()
    },
    update(p) {
      if (!paused && !muted) mixer?.update(p)
    },
    event(name, intensity) {
      if (name === 'reset' || (!paused && !muted)) mixer?.event(name, intensity)
    },
    dispose() {
      if (disposed) return
      disposed = true
      clearTimeout(suspendTimer)
      mixer?.stop()
      const closed = ctx?.close().catch(() => {})
      mixer = bank = ctx = null
      return closed
    },
  }
}
