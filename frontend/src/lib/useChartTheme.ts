import { useMemo } from 'react'
import { useTheme } from '@/context/ThemeContext'

/**
 * Colors for Recharts, which takes plain values and cannot read the CSS theme.
 * Series colors (red, blue) read well on both backgrounds, so only the chrome changes.
 */
export function useChartTheme() {
  const { theme } = useTheme()
  return useMemo(() => {
    const light = theme === 'light'
    const tick = light ? '#475569' : '#94a3b8'
    return {
      grid: light ? '#e2e8f0' : '#1e293b',
      axisTick: { fill: tick, fontSize: 12 },
      axisTickSmall: { fill: tick, fontSize: 11 },
      tooltipContent: {
        backgroundColor: light ? '#ffffff' : '#0f172a',
        border: `1px solid ${light ? '#cbd5e1' : '#1e293b'}`,
        borderRadius: 8,
        color: light ? '#0f172a' : '#e2e8f0',
      },
      tooltipLabel: { color: tick },
      legend: { color: tick, fontSize: 12 },
      legendSmall: { color: tick, fontSize: 11 },
      missed: '#ef4444',
      recovered: '#3b82f6',
    }
  }, [theme])
}
