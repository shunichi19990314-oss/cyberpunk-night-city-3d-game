import { useEffect, useRef, useState } from 'react'
import {
  CarFront,
  ChevronRight,
  ChevronsRight,
  Crosshair,
  HeartPulse,
  Keyboard,
  MapPin,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { start, type Game, type Status } from './game'
import { cityAudio } from './audio'

const actions = [
  ['W A S D', '移動 / 運転'],
  ['マウス', '視点操作'],
  ['SPACE', 'ジャンプ'],
  ['SHIFT', 'ダッシュ'],
  ['左クリック', '射撃（長押しで連射）'],
  ['R', 'リロード'],
  ['E', '乗車 / 降車'],
  ['F', '建物に入る / 会話 / 退出'],
  ['ESC / P', '一時停止'],
]
const tasks = [
  '黄色のマーカーに向かう',
  '次の中継地点に到達する',
  '敵の部隊を倒す',
  '脱出地点に到達する',
  '全ミッションクリア',
]

function ShotEffects({ effects, simple }: Pick<Status, 'effects' | 'simple'>) {
  if (!effects.length) return null
  return (
    <svg className="shot-effects" width="100%" height="100%" aria-hidden="true">
      {effects.map(({ time, x, y, mx, my, hit, color, age, damage, kill, smoke, explosion, size }) => (
        <g key={time} color={color}>
          {age < 0.09 && (
            <line x1={`${simple ? 61 : mx}%`} y1={`${simple ? 72 : my}%`} x2={`${x}%`} y2={`${y}%`}
              stroke="#ffec99" strokeWidth="2" opacity={1 - age / 0.09} />
          )}
          {hit && <svg x={`${x}%`} y={`${y}%`} overflow="visible">
            {smoke && <g opacity={0.72 * (1 - age / 1.4)} fill="#505665">
              {[0, 1, 2].map(i => <circle key={i} cx={Math.sin(i * 4 + age) * size * 0.11}
                cy={-age * size * (0.35 + i * 0.24)} r={size * (0.12 + age * 0.19)} />)}
            </g>}
            {explosion && age < 0.5 && <g opacity={1 - age * 2} className="blast">
              <circle fill="#ff6426" r={size * (0.55 + age)} />
              <circle fill="#fff4a6" r={size * (0.38 + age * 0.3)} />
            </g>}
            {age < 0.32 && <g opacity={1 - age / 0.32} stroke="currentColor" strokeWidth="2">
              <circle fill="white" r={Math.min(7, size * 0.065)} />
              {[0, 1, 2, 3, 4, 5, 6].map(i => <line key={i} transform={`rotate(${i * 51 + time * 70})`}
                x1={age * (70 + i * 9)} x2={age * (70 + i * 9) + 6 + i % 3 * 3} />)}
            </g>}
            {damage > 0 && age < 0.75 && (
              <text x={18 + age * 26} y={-15 - age * 85} opacity={Math.min(1, (0.75 - age) * 3)}
                fill={kill ? '#ffea49' : 'white'} fontSize={kill ? 31 : 23}>{damage}</text>
            )}
          </svg>}
        </g>
      ))}
    </svg>
  )
}

function Hud({ h }: { h: Status }) {
  return (
    <div className={'hud ' + (h.damage ? 'damage' : '')}>
      <div className="mission">
        <small>◆　{h.mission === 4 ? 'FREE ROAM' : `MISSION 0${h.mission + 1} / 04`}</small>
        <strong>{tasks[h.mission]}</strong>
        <span>{h.mission === 4 ? '自由探索モード' : h.progress}</span>
      </div>
      <div className="vitals">
        <div>
          <HeartPulse />
          {h.hp} <small>/ 100</small>
        </div>
        <meter min="0" max="100" value={h.hp} />
      </div>
      <div className="ammo">
        <small>{h.driving ? 'VX-7  //  DRIVE' : 'M-18  //  PISTOL'}</small>
        {h.driving ? (
          <>
            {h.speed} <small>KM/H</small>
          </>
        ) : h.reload ? (
          <b>RELOADING</b>
        ) : (
          <>
            {h.ammo} <small>/ 18</small>
          </>
        )}
      </div>
      {h.simple && !h.driving && <div className={'pistol ' + (h.shot ? 'fired' : '')} />}
      <ShotEffects effects={h.effects} simple={h.simple} />
      {!h.driving && <div className={'aim ' + (h.kill ? 'hit kill' : h.hit ? 'hit' : '')}>+</div>}
      {h.markers.map((m, i) => (
        <div key={i} style={{ left: m.left + '%', top: m.top + '%' }} className={'marker ' + m.kind}>
          {m.edge ||
            (m.kind === 'goal' ? (
              <i />
            ) : m.kind === 'car' ? (
              <CarFront />
            ) : (
              <meter min="0" max="100" value={m.hp} />
            ))}
          {m.text}
          {h.simple && !m.edge && m.kind !== 'goal' && (
            <div
              className="proxy"
              style={{ height: m.scale + 'vh', width: m.scale! * (m.kind === 'car' ? 1.3 : 0.42) + 'vh' }}
            />
          )}
        </div>
      ))}
      {h.notice && <div className="notice">{h.notice}</div>}
      {h.prompt && <div className="prompt">{h.prompt}</div>}
      <div className="tips">
        {(h.driving
          ? [
              ['W S', '加速 / 後退'],
              ['A D', '操舵'],
              ['E', '降車'],
              ['P', '停止'],
            ]
          : [
              ['WASD', '移動'],
              ['マウス', '視点'],
              ['Space', 'ジャンプ'],
              ['Shift', 'ダッシュ'],
              ['左クリック', '射撃'],
              ['R', '装填'],
              ['E', '乗降'],
              ['F', '調べる'],
              ['P', '停止'],
            ]
        ).map(([k, t]) => (
          <span key={k}>
            <kbd>{k}</kbd> {t}
          </span>
        ))}
      </div>
    </div>
  )
}
export default function App() {
  const [page, setPage] = useState<'home' | 'loading' | 'playing' | 'paused' | 'dead' | 'error'>('home'),
    [help, setHelp] = useState(false),
    [audio, setAudio] = useState(true),
    [full, setFull] = useState(false),
    [hud, setHud] = useState<Status>()
  const canvas = useRef<HTMLCanvasElement>(null),
    map = useRef<HTMLCanvasElement>(null),
    engine = useRef<Game | undefined>(undefined),
    request = useRef<AbortController | undefined>(undefined),
    music = useRef<(() => void) | undefined>(undefined),
    fx = useRef<AudioContext | undefined>(undefined)
  const playAudio = () => {
    if (!music.current && window.AudioContext) {
      music.current = cityAudio()
      fx.current = new AudioContext()
    }
  }
  const mute = () => {
    music.current?.()
    music.current = undefined
    void fx.current?.close()
    fx.current = undefined
  }
  const tone = (hz: number, len: number) => {
    const a = fx.current
    if (!a) return
    const osc = a.createOscillator(),
      g = a.createGain(),
      t = a.currentTime
    osc.frequency.value = hz
    osc.type = hz < 200 ? 'sawtooth' : 'sine'
    osc.frequency.exponentialRampToValueAtTime(hz * 0.3, t + len)
    g.gain.value = 0.1
    g.gain.exponentialRampToValueAtTime(0.001, t + len)
    osc.connect(g).connect(a.destination)
    osc.start()
    osc.stop(t + len)
  }
  const pause = () => {
    engine.current?.stop()
    setPage('paused')
  }
  const home = () => {
    request.current?.abort()
    engine.current = undefined
    setPage('home')
    setHud(undefined)
  }
  const launch = async () => {
    request.current?.abort()
    setPage('loading')
    setHud(undefined)
    if (audio) playAudio()
    tone(550, 0.25)
    const abort = (request.current = new AbortController())
    try {
      const game = await start(
        canvas.current!,
        map.current!,
        abort.signal,
        (h) => {
          setHud(h)
          if (!h.hp) setPage('dead')
        },
        pause,
        tone,
      )
      if (game) {
        engine.current = game
        setPage('playing')
        game.run()
      }
    } catch (err) {
      if (!abort.signal.aborted) {
        console.error(err)
        setPage('error')
      }
    }
  }
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      request.current?.abort()
      mute()
    }
  }, [])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHelp(false)
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  const playing = page === 'playing',
    isHome = page === 'home'
  return (
    <main>
      <canvas className="city" ref={canvas} style={{ visibility: playing ? 'visible' : 'hidden' }} />
      <div className="radar" hidden={!playing}>
        <canvas width="300" height="300" ref={map} />
        <span>{hud?.area}</span>
      </div>
      {playing && hud && <Hud h={hud} />}
      {playing && (
        <button className="pause" aria-label="一時停止" onClick={pause}>
          <Pause size={15} />
        </button>
      )}
      {!playing && (
        <div className={'screen ' + (!isHome ? 'dim' : '')}>
          <header>
            <div className="status">
              <i /> SYSTEM ONLINE <span />
            </div>
            <div className="tools">
              <button
                title={audio ? 'サウンドをオフ' : 'サウンドをオン'}
                aria-label="サウンド"
                onClick={() => {
                  if (audio) mute()
                  else playAudio()
                  setAudio(!audio)
                }}
              >
                {audio ? <Volume2 /> : <VolumeX />}
              </button>
              <button
                title="全画面表示"
                aria-label="全画面表示"
                onClick={() => {
                  if (full) void document.exitFullscreen()
                  else document.documentElement.requestFullscreen?.().catch(() => {})
                }}
              >
                {full ? <Minimize /> : <Maximize />}
              </button>
            </div>
          </header>
          {isHome ? (
            <section className="title">
              <h1>
                <img src="/wordmark.svg" alt="Cyberpunk" />
                <span>NIGHT CITY 3D</span>
              </h1>
              <nav>
                <button className="primary" onClick={launch}>
                  <Play fill="currentColor" />
                  ゲームスタート
                  <ChevronsRight />
                </button>
                <button className="secondary" onClick={() => setHelp(true)}>
                  <Keyboard />
                  操作方法
                  <ChevronRight />
                </button>
              </nav>
            </section>
          ) : (
            <section className="panel">
              <Crosshair />
              <h2>
                {
                  {
                    paused: '一時停止',
                    loading: '都市に接続中',
                    dead: '戦闘不能',
                    error: '都市の読み込みに失敗',
                    playing: '',
                  }[page]
                }
              </h2>
              {page === 'loading' ? (
                <div className="loader" />
              ) : (
                <nav>
                  {page === 'paused' ? (
                    <>
                      <button
                        className="primary"
                        onClick={() => {
                          setPage('playing')
                          engine.current?.run()
                        }}
                      >
                        <Play />
                        再開
                      </button>
                      <button className="secondary" onClick={() => setHelp(true)}>
                        <Keyboard />
                        操作方法
                      </button>
                    </>
                  ) : (
                    <button className="primary" onClick={launch}>
                      <RotateCcw />
                      再挑戦
                    </button>
                  )}
                  <button className="secondary" onClick={home}>
                    タイトルへ戻る
                  </button>
                </nav>
              )}
            </section>
          )}
          <footer>
            <div>
              <b />
              VER. 1.0.0
            </div>
            <div>
              <MapPin /> NIGHT CITY <em>//</em> 2077
            </div>
          </footer>
        </div>
      )}
      {help && (
        <div className="overlay" onClick={() => setHelp(false)}>
          <section role="dialog" aria-label="操作方法" onClick={(e) => e.stopPropagation()}>
            <button className="close" aria-label="閉じる" onClick={() => setHelp(false)}>
              <X />
            </button>
            <small>CONTROLS</small>
            <h2>操作方法</h2>
            {actions.map(([k, t]) => (
              <div className="row" key={k}>
                <kbd>{k}</kbd>
                {t}
              </div>
            ))}
            <p>
              黄色の目的地をたどり、シアンの車両マークがある車に近づくと乗車できます。視点が動かないときは画面をクリックしてください。
            </p>
          </section>
        </div>
      )}
    </main>
  )
}
