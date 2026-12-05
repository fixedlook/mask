export interface ChartSettings {
  // Appearance
  bg: string;
  gridColor: string;
  showHorizontalGrid: boolean;
  showVerticalGrid: boolean;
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
  bg: '#000000',
  gridColor: '#1e222d',
  showHorizontalGrid: false,
  showVerticalGrid: true,
  showWatermark: true,
  crosshair: 'cross',
  upColor: '#d1d4dc',
  downColor: '#d1d4dc',
  upWickColor: '#d1d4dc',
  downWickColor: '#d1d4dc',
  upBorderColor: '#d1d4dc',
  downBorderColor: '#d1d4dc',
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
  showVolume: false,
  volumeUp: 'rgba(8,153,129,0.28)',
  volumeDown: 'rgba(242,54,69,0.28)',
  wheelMode: 'scroll',
  invertWheel: false,
};

const KEY = 'nq-chart-settings-v4';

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
  { up: '#d1d4dc', down: '#d1d4dc' },
  { up: '#d1d4dc', down: '#787b86' },
  { up: '#089981', down: '#f23645' },
  { up: '#26a69a', down: '#ef5350' },
  { up: '#00bcd4', down: '#ff5252' },
  { up: '#2196f3', down: '#ff9800' },
  { up: '#4caf50', down: '#f44336' },
  { up: '#ffffff', down: '#ffffff' },
  { up: '#b2b5be', down: '#b2b5be' },
  { up: '#9c27b0', down: '#ffc107' },
];
