import type { Point } from './city/geometry'
import type { View } from './city/view'

export type District = {
  key: 'central' | 'neon' | 'north' | 'harbor' | 'bay' | 'old'
  name: string
  english: string
  color: string
  anchor: Point
  portrait?: Point
  view: View
  description: string
  stops: { name: string; view: View }[]
}

function at(x: number, y: number, z: number, radius: number, tilt: number, bearing = 0): View {
  return { x, y, z, radius, tilt, bearing }
}

export const districts: District[] = [
  {
    key: 'central',
    name: 'シティセンター',
    english: 'City Center',
    color: '#fff127',
    anchor: [4, 226, 65],
    view: at(10, 206, -53, 1030, 28, -9),
    description: '巨大企業の本社が空を覆う都市の中枢。ビルの谷間を空中回廊が結んでいる。',
    stops: [
      { name: 'ゼニス・タワー', view: at(-70, 340, -105, 533, 19, 10) },
      { name: 'アストラ・スパイア', view: at(157, 282, -210, 527, 25, 57) },
    ],
  },
  {
    key: 'neon',
    name: 'ネオン横丁',
    english: 'Neon Alley',
    color: '#ff42b3',
    anchor: [-677, 94, 225],
    portrait: [-321, 62, 293],
    view: at(-460, 102, 142, 839, 30, -4),
    description: '眠らない歓楽街。ひしめく雑居ビルの壁面に、夜通し巨大な広告が映し出される。',
    stops: [
      { name: 'ミラージュ・ビジョン', view: at(-412, 144, 210, 432, 21, 15) },
      { name: 'ホテル幻', view: at(-641, 100, 303, 386, 21, -15) },
    ],
  },
  {
    key: 'north',
    name: 'ノースヒルズ',
    english: 'North Hills',
    color: '#b999ff',
    anchor: [-737, 137, -624],
    view: at(-799, 145, -730, 1032, 27, -29),
    description: '北部の高層街。街の通信網を支える電波塔が、青紫の光を放つ。',
    stops: [
      { name: '北部通信塔', view: at(-797, 333, -745, 442, 19, -20) },
      { name: '北環状ジャンクション', view: at(-673, 62, -1000, 556, 53, 147) },
    ],
  },
  {
    key: 'harbor',
    name: '東部工業区',
    english: 'East Works',
    color: '#ff923d',
    anchor: [815, 101, -372],
    view: at(810, 63, -207, 932, 34, 7),
    description: '運河沿いに工場と貨物埠頭が並ぶ工業地帯。対岸からも製錬所の炉火が見える。',
    stops: [
      { name: '京浜製錬所', view: at(908, 90, -390, 473, 23, 14) },
      { name: '第七貨物埠頭', view: at(771, 55, -69, 530, 23, -28) },
    ],
  },
  {
    key: 'bay',
    name: 'ベイフロント',
    english: 'Bayfront',
    color: '#32edff',
    anchor: [479, 81, 448],
    portrait: [321, 56, 469],
    view: at(524, 56, 477, 960, 33, 23),
    description: '水辺を彩るエンターテインメント地区。観覧車の向こうには都心の摩天楼が広がる。',
    stops: [
      { name: 'ルナ・ホイール', view: at(391, 89, 634, 446, 18, -11) },
      { name: 'オービット・アリーナ', view: at(779, 54, 311, 456, 34, 29) },
    ],
  },
  {
    key: 'old',
    name: '旧市街',
    english: 'Old Town',
    color: '#53f8ae',
    anchor: [-202, 104, 642],
    view: at(-207, 54, 733, 757, 33, -14),
    description: '再開発を免れた南岸の一角。朱色の鳥居と五重塔が、折り重なる高架の間に残る。',
    stops: [
      { name: '赤月五重塔', view: at(-235, 57, 742, 283, 22, 2) },
      { name: '青海大橋', view: at(-289, 52, 536, 544, 25, -31) },
    ],
  },
]
