// A slow, locally generated drone with filtered wind and distant bell tones.
export function cityAudio() {
  const context = new AudioContext()
  const bus = context.createGain()
  bus.gain.value = 0
  bus.connect(context.destination)
  bus.gain.linearRampToValueAtTime(0.22, context.currentTime + 1.6)
  const send = (freq: number, amount: number) => {
    const voice = context.createOscillator()
    voice.frequency.value = freq
    const gain = context.createGain()
    gain.gain.value = amount
    voice.connect(gain).connect(bus)
    voice.start()
  }
  send(55, 0.24)
  send(82.38, 0.17)
  send(109.93, 0.13)
  send(110.32, 0.1)
  send(164.84, 0.06)
  send(246.76, 0.045)

  const wind = context.createBuffer(2, context.sampleRate * 9, context.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = wind.getChannelData(channel)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() - 0.5
  }
  const source = context.createBufferSource()
  source.buffer = wind
  source.loop = true
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 540
  source.connect(filter).connect(bus)
  source.start()

  let note = 0
  const timer = window.setInterval(() => {
    const bell = context.createOscillator()
    bell.frequency.value = [329.63, 493.88, 440, 261.63, 220, 0, 659.26, 293.66, 0, 392, 329.63, 0][note++ % 12]
    const gain = context.createGain(),
      t = context.currentTime
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.075, t + 0.39)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 6)
    bell.connect(gain).connect(bus)
    bell.start()
    bell.stop(t + 6)
  }, 2270)
  const visibility = () => {
    if (document.hidden) void context.suspend()
    else void context.resume()
  }
  document.addEventListener('visibilitychange', visibility)
  void context.resume()

  return () => {
    document.removeEventListener('visibilitychange', visibility)
    clearInterval(timer)
    bus.gain.cancelScheduledValues(context.currentTime)
    bus.gain.setTargetAtTime(0, context.currentTime, 0.085)
    window.setTimeout(() => void context.close(), 500)
  }
}
