import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 公共会所品牌色
        club: {
          // 夜行列车包厢：夜蓝墨地面 + 黄铜台灯 + 酒红坐垫 + 印朱
          walnut: '#16222F',
          'walnut-light': '#1F2E3D',
          stone: '#3A4E63',
          'stone-dark': '#111C28',
          brass: '#D8A944',
          'brass-bright': '#F2CB6B',
          'brass-dim': '#966F2A',
          parchment: '#F0E7D4',
          'parchment-dim': '#A9B4C2',
          ink: '#0D151F',
          'ink-deep': '#080E15',
          candle: '#FFE9B8',
          shadow: '#050A11',
          vermilion: '#B4372B',
          'vermilion-bright': '#D6493B',
          glass: '#2E4A3D',
          'lamp-glow': 'rgba(216,169,68,0.28)',
        },
        // 斗地主 - 中式茶楼
        dou: {
          red: '#9c2a2a',
          'red-bright': '#c43838',
          teal: '#2d4a47',
          brown: '#5c3d2e',
          rice: '#f0e6d0',
          gold: '#b8860b',
        },
        // UNO - 美式派对
        uno: {
          red: '#e63946',
          yellow: '#ffd23f',
          blue: '#1d7ab8',
          green: '#2a9d4a',
          cream: '#f8f0e0',
          navy: '#1a2840',
        },
        // 阿瓦隆 - 中世纪
        avalon: {
          moon: '#3b5998',
          'moon-light': '#5b7bb8',
          gilt: '#c5a44a',
          wine: '#6b1a2a',
          'black-iron': '#2a2828',
          stone: '#6a6560',
        },
        // 谁是卧底 - 现代观察室
        spy: {
          'wood-dark': '#2a2520',
          'warm-white': '#e8e0d0',
          'acoustic': '#3d3833',
          'spot': '#f0e8d0',
          'dim': '#1a1614',
        },
        // 骗子酒馆 - 阴暗潮湿
        liar: {
          'wet-brick': '#2e2520',
          'worn-wood': '#3a2d22',
          'lamp': '#c4933a',
          'lamp-dim': '#8a6526',
          'mist': '#1a1510',
          'rust': '#5a3a28',
        },
      },
      fontFamily: {
        display: ['"ZCOOL XiaoWei"', '"Songti SC"', '"SimSun"', 'serif'],
        serif: ['"Songti SC"', '"SimSun"', 'Georgia', 'serif'],
        sans: ['"PingFang SC"', '"Microsoft YaHei"', '"Noto Sans SC"', 'system-ui', 'sans-serif'],
        mono: ['"SF Mono"', '"Cascadia Mono"', 'Consolas', 'monospace'],
      },
      fontSize: {
        'room-code': ['2.4rem', { lineHeight: '1', letterSpacing: '0.34em', fontWeight: '400', fontFamily: '"ZCOOL XiaoWei", "Songti SC", serif' }],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'slide-right': 'slideRight 0.3s ease-out',
        'lantern-sway': 'lanternSway 3s ease-in-out infinite',
        'candle-flicker': 'candleFlicker 2s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'modal-enter': 'modalEnter 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
        'shake-x': 'shakeX 0.36s ease-in-out',
        'badge-pop': 'badgePop 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
        'badge-pulse': 'badgePulse 0.6s ease-out',
        'page-enter': 'pageEnter 0.36s cubic-bezier(0.16, 1, 0.3, 1)',
        'stagger-in': 'staggerIn 0.4s cubic-bezier(0.16, 1, 0.3, 1) both',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideRight: {
          '0%': { opacity: '0', transform: 'translateX(-20px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        lanternSway: {
          '0%, 100%': { transform: 'rotate(-1deg)' },
          '50%': { transform: 'rotate(1deg)' },
        },
        candleFlicker: {
          '0%, 100%': { opacity: '0.9' },
          '50%': { opacity: '1' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 20px rgba(184,149,74,0.3)' },
          '50%': { boxShadow: '0 0 40px rgba(184,149,74,0.6)' },
        },
        modalEnter: {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(12px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        shakeX: {
          '0%, 100%': { transform: 'translateX(0)' },
          '25%': { transform: 'translateX(-4px)' },
          '75%': { transform: 'translateX(4px)' },
        },
        badgePop: {
          '0%': { opacity: '0', transform: 'scale(0.5)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        badgePulse: {
          '0%': { boxShadow: '0 0 0 0 rgba(184,149,74,0.5)' },
          '100%': { boxShadow: '0 0 0 16px rgba(184,149,74,0)' },
        },
        pageEnter: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        staggerIn: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
}

export default config
