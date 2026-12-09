/**
 * 夜行列车车厢木刻线稿：五节车厢的窗内景。
 * 墨线 + 排线灰调 + 线内套色，全部代码绘制，不用位图照片。
 */

type SceneProps = { className?: string }

const INK = '#0A1219'

function Window({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 160 110" className="train-window-svg" role="img" aria-label={label}>
      <rect x="0" y="0" width="160" height="110" fill="#0E1620" />
      {children}
      {/* 车窗本身的铁框与铆钉 */}
      <rect x="3" y="3" width="154" height="104" fill="none" stroke={INK} strokeWidth="6" />
      <rect x="9" y="9" width="142" height="92" fill="none" stroke="#D8A944" strokeWidth="1.2" opacity="0.5" />
      <path d="M80 9 L80 101" stroke={INK} strokeWidth="4" />
      {[14, 40, 66, 92, 118, 144].map((x) => (
        <circle key={x} cx={x} cy={6} r="2" fill="#D8A944" opacity="0.7" />
      ))}
      {[14, 40, 66, 92, 118, 144].map((x) => (
        <circle key={x} cx={x} cy={104} r="2" fill="#D8A944" opacity="0.7" />
      ))}
    </svg>
  )
}

/** 斗地主 · 茶楼车厢：灯笼、方桌、茶壶 */
function DouScene() {
  return (
    <Window label="茶楼车厢：灯笼下的方桌与茶壶">
      <defs>
        <pattern id="hatch-dou" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0 L0 6" stroke="#3A4E63" strokeWidth="1" />
        </pattern>
      </defs>
      {/* 灯笼两盏 */}
      {[38, 118].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 10 L${x} 26`} stroke="#D8A944" strokeWidth="1.4" />
          <ellipse cx={x} cy={36} rx={i === 0 ? 13 : 11} ry="15" fill="#B4372B" opacity="0.85" />
          <ellipse cx={x} cy={36} rx={i === 0 ? 13 : 11} ry="15" fill="none" stroke={INK} strokeWidth="2.4" />
          <path d={`M${x - 12} 30 L${x + 12} 30 M${x - 11} 42 L${x + 11} 42`} stroke={INK} strokeWidth="1.6" />
          <path d={`M${x} 51 L${x} 56`} stroke="#D8A944" strokeWidth="1.6" />
        </g>
      ))}
      {/* 方桌 */}
      <path d="M34 74 L126 74 L118 96 L42 96 Z" fill="url(#hatch-dou)" stroke="#F0E7D4" strokeWidth="2" />
      <path d="M34 74 L126 74" stroke="#F0E7D4" strokeWidth="3.4" />
      <path d="M50 96 L56 104 M110 96 L104 104" stroke="#F0E7D4" strokeWidth="2" />
      {/* 茶壶 */}
      <path d="M72 62 q10 -8 20 0 q2 8 -4 11 L68 73 q-6 -3 -4 -11 Z" fill="#2E4A3D" stroke="#F0E7D4" strokeWidth="1.8" />
      <path d="M92 66 q8 2 6 8" stroke="#F0E7D4" strokeWidth="1.8" fill="none" />
      <path d="M68 64 q-6 2 -4 6" stroke="#F0E7D4" strokeWidth="1.8" fill="none" />
      <path d="M75 52 q3 -6 0 -10" stroke="#F0E7D4" strokeWidth="1.4" fill="none" />
      {/* 两只茶碗 */}
      {[96, 106].map((x) => (
        <path key={x} d={`M${x} 68 h9 l-2 5 h-5 Z`} fill="#F0E7D4" stroke="#F0E7D4" strokeWidth="1.2" />
      ))}
    </Window>
  )
}

/** UNO · 派对车厢：彩旗、圆凳、唱片机 */
function UnoScene() {
  return (
    <Window label="派对车厢：彩旗与转动的唱片机">
      <path d="M10 20 Q40 44 80 22 T150 26" stroke="#B4372B" strokeWidth="1.6" fill="none" />
      <path d="M10 24 Q40 48 80 26 T150 30" stroke="#D8A944" strokeWidth="1.6" fill="none" opacity="0.8" />
      {[24, 52, 80, 108, 136].map((x, i) => (
        <path key={x} d={`M${x} ${26 + (i % 2) * 4} l7 14 h-14 Z`} fill={['#B4372B', '#D8A944', '#2E4A3D', '#D8A944', '#B4372B'][i]} stroke={INK} strokeWidth="1.6" />
      ))}
      {/* 唱片机 */}
      <circle cx="80" cy="66" r="20" fill="#16222F" stroke="#F0E7D4" strokeWidth="2" />
      <circle cx="80" cy="66" r="12" fill="none" stroke="#D8A944" strokeWidth="1.2" />
      <circle cx="80" cy="66" r="4" fill="#B4372B" stroke={INK} strokeWidth="1.4" />
      <path d="M80 46 L80 40" stroke="#F0E7D4" strokeWidth="2" />
      {/* 圆凳两只 */}
      {[40, 118].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="88" rx="12" ry="5" fill="#B4372B" opacity="0.9" stroke={INK} strokeWidth="2" />
          <path d={`M${x - 6} 90 L${x - 4} 100 M${x + 6} 90 L${x + 4} 100`} stroke="#F0E7D4" strokeWidth="2" />
        </g>
      ))}
    </Window>
  )
}

/** 阿瓦隆 · 议事车厢：圆桌、烛台、旗帜 */
function AvalonScene() {
  return (
    <Window label="议事车厢：圆桌与烛火">
      <ellipse cx="80" cy="78" rx="42" ry="16" fill="#22303E" stroke="#F0E7D4" strokeWidth="2.2" />
      <ellipse cx="80" cy="74" rx="42" ry="16" fill="#16222F" stroke="#F0E7D4" strokeWidth="2.2" />
      {/* 烛火三支 */}
      {[58, 80, 102].map((x) => (
        <g key={x}>
          <rect x={x - 2} y="62" width="4" height="12" fill="#F0E7D4" />
          <path d={`M${x} 56 q4 4 0 8 q-4 -4 0 -8 Z`} fill="#FFE9B8" />
          <circle cx={x} cy="58" r="7" fill="#FFE9B8" opacity="0.18" />
        </g>
      ))}
      {/* 桌边五人剪影 */}
      {[40, 62, 80, 98, 120].map((x, i) => (
        <g key={x}>
          <circle cx={x} cy={i === 2 ? 58 : 56} r="5" fill="#0A1219" stroke="#D8A944" strokeWidth="1.4" />
          <path d={`M${x - 7} ${i === 2 ? 70 : 68} q7 -8 14 0 v10 h-14 Z`} fill="#0A1219" stroke="#D8A944" strokeWidth="1.2" />
        </g>
      ))}
      {/* 旗帜 */}
      <path d="M18 12 L18 34" stroke="#F0E7D4" strokeWidth="1.6" />
      <path d="M18 14 L38 19 L18 26 Z" fill="#6E2436" stroke="#F0E7D4" strokeWidth="1.4" />
      <path d="M142 12 L142 34" stroke="#F0E7D4" strokeWidth="1.6" />
      <path d="M142 14 L122 19 L142 26 Z" fill="#6E2436" stroke="#F0E7D4" strokeWidth="1.4" />
    </Window>
  )
}

/** 谁是卧底 · 观察车厢：单向玻璃、聚光灯、 tally 板 */
function SpyScene() {
  return (
    <Window label="观察车厢：单向玻璃后的聚光灯">
      <rect x="20" y="16" width="120" height="46" fill="#111C28" stroke="#F0E7D4" strokeWidth="2" />
      <path d="M20 16 L140 16" stroke="#F0E7D4" strokeWidth="3" />
      <path d="M80 16 L80 62" stroke="#F0E7D4" strokeWidth="1.6" opacity="0.7" />
      {/* 玻璃后的人影 */}
      <g opacity="0.85">
        <circle cx="56" cy="42" r="7" fill="#3A4E63" />
        <path d="M46 58 q10 -12 20 0 v6 h-20 Z" fill="#3A4E63" />
        <circle cx="104" cy="42" r="7" fill="#3A4E63" />
        <path d="M94 58 q10 -12 20 0 v6 h-20 Z" fill="#3A4E63" />
      </g>
      {/* 聚光灯锥 */}
      <path d="M80 4 L104 62 L56 62 Z" fill="#FFE9B8" opacity="0.14" />
      {/* tally 计数板 */}
      <g>
        <rect x="34" y="76" width="92" height="24" fill="#16222F" stroke="#F0E7D4" strokeWidth="1.8" />
        {[44, 60, 76, 92, 108].map((x, i) => (
          <path key={x} d={`M${x} 82 v14 M${x - 5} 82 L${x + 5} 96 M${x + 5} 82 L${x - 5} 96`} stroke={i === 4 ? '#B4372B' : '#D8A944'} strokeWidth="1.6" />
        ))}
      </g>
    </Window>
  )
}

/** 骗子酒馆 · 酒馆车厢：酒桶、油灯、杯盏 */
function LiarScene() {
  return (
    <Window label="酒馆车厢：油灯与酒桶">
      <defs>
        <pattern id="hatch-liar" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
          <path d="M0 0 L0 5" stroke="#3A4E63" strokeWidth="1" />
        </pattern>
      </defs>
      {/* 油灯 */}
      <g>
        <path d="M76 12 L84 12 L82 20 L78 20 Z" fill="#D8A944" />
        <circle cx="80" cy="9" r="4" fill="#FFE9B8" />
        <circle cx="80" cy="10" r="14" fill="#FFE9B8" opacity="0.12" />
      </g>
      {/* 酒桶两只 */}
      {[44, 106].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="44" rx="17" ry="7" fill="url(#hatch-liar)" stroke="#F0E7D4" strokeWidth="2" />
          <path d={`M${x - 17} 44 v40 q17 8 34 0 v-40`} fill="url(#hatch-liar)" stroke="#F0E7D4" strokeWidth="2" />
          <path d={`M${x - 17} 56 h34 M${x - 16} 70 h32`} stroke="#D8A944" strokeWidth="1.6" />
        </g>
      ))}
      {/* 吧台与杯盏 */}
      <path d="M20 84 L140 84 L136 96 L24 96 Z" fill="#22303E" stroke="#F0E7D4" strokeWidth="2" />
      {[66, 78].map((x) => (
        <path key={x} d={`M${x} 74 h10 l-2 8 h-6 Z`} fill="#B4372B" stroke="#F0E7D4" strokeWidth="1.4" />
      ))}
      <circle cx="96" cy="78" r="5" fill="#2E4A3D" stroke="#F0E7D4" strokeWidth="1.4" />
    </Window>
  )
}

const scenes = { dou: DouScene, uno: UnoScene, avalon: AvalonScene, spy: SpyScene, liar: LiarScene }

export function TrainWindow({ game, className }: { game: keyof typeof scenes } & SceneProps) {
  const Scene = scenes[game]
  return <Scene />
}