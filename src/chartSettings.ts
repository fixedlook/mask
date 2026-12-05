export interface ChartSettings {
  // Appearance
  bg: string;
  gridColor: string;
  showGrid: boolean;
  showWatermark: boolean;
  crosshair: 'cross' | 'dot' | 'none';
  // Candles
  upColor: string;
  downColor: string;
  upWickColor: string;
  downWickColor: string;
  upBorderColor: string;
  downBorderColor: string;
  showBody: boolean;
  showWicks: boolean;
  showBorders: boolean;
  hollowUp: boolean;
  // Scales
  autoscale: boolean;
  priceLabelSpacing: number;
  marginTopPct: number;
  marginBottomPct: number;
  showLastPriceLine: boolean;
  showPriceTag: boolean;
  // Status line / extras
  showLegend: boolean;
  showCountdown: boolean;
  showTimezone: boolean;
  showVolume: boolean;
  volumeUp: string;
  volumeDown: string;
  // Mouse
  wheelMode: 'scroll' | 'zoom';
  invertWheel: boolean;
}

export const TV_UP = '#089981';
export const TV_DOWN = '#f23645';

export const DEFAULT_SETTINGS: ChartSettings = {
  bg: '#131722',
  gridColor: '#1e222d',
  showGrid: true,
  showWatermark: true,
  crosshair: 'cross',
  upColor: TV_UP,
  downColor: TV_DOWN,
  upWickColor: TV_UP,
  downWickColor: TV_DOWN,
  upBorderColor: TV_UP,
  downBorderColor: TV_DOWN,
  showBody: true,
  showWicks: true,
  showBorders: false,
  hollowUp: false,
  autoscale: true,
  priceLabelSpacing: 40,
  marginTopPct: 8,
  marginBottomPct: 8,
  showLastPriceLine: true,
  showPriceTag: true,
  showLegend: true,
  showCountdown: true,
  showTimezone: true,
  showVolume: true,
  volumeUp: 'rgba(8,153,129,0.28)',
  volumeDown: 'rgba(242,54,69,0.28)',
  wheelMode: 'scroll',
  invertWheel: false,
};

const KEY = 'nq-chart-settings-v2';

export function loadSettings(): ChartSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<ChartSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: ChartSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore quota errors */
  }
}

export const BG_PRESETS = [
  '#131722',
  '#0f1014',
  '#1e222d',
  '#000000',
  '#ffffff',
  '#f0f3fa',
  '#2b2b43',
  '#1c2030',
];

export const CANDLE_PRESETS = [
  { up: '#089981', down: '#f23645' },
  { up: '#26a69a', down: '#ef5350' },
  { up: '#00bcd4', down: '#ff5252' },
  { up: '#2196f3', down: '#ff9800' },
  { up: '#4caf50', down: '#f44336' },
  { up: '#ffffff', down: '#ffffff' },
  { up: '#b2b5be', down: '#b2b5be' },
  { up: '#9c27b0', down: '#ffc107' },
];
