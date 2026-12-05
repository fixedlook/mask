/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        tv: {
          bg: '#131722',
          panel: '#1e222d',
          border: '#2a2e39',
          hover: '#2a2e39',
          active: '#363a45',
          text: '#d1d4dc',
          muted: '#787b86',
          dim: '#5d606b',
          blue: '#2962ff',
          blueHover: '#1e53e5',
          up: '#089981',
          upHover: '#06806b',
          down: '#f23645',
          downHover: '#d72b3a',
        }
      },
      fontFamily: {
        tv: ['-apple-system', 'BlinkMacSystemFont', 'Trebuchet MS', 'Roboto', 'Ubuntu', 'sans-serif'],
        mono: ['SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace']
      }
    },
  },
  plugins: [],
}
