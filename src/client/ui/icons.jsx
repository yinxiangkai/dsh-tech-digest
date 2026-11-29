import { h } from '../h.js'

function Svg({ size = 18, children, viewBox = '0 0 24 24', className }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      className,
      'aria-hidden': 'true',
    },
    children,
  )
}

export function DigestIcon({ size = 20, unread = false }) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      'aria-hidden': 'true',
    },
    h('path', {
      d: 'M6 4.75h9.2A2.8 2.8 0 0 1 18 7.55v11.7a2 2 0 0 1-2 2H7.8a2.8 2.8 0 0 1-2.8-2.8V6.75a2 2 0 0 1 1-2Z',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinejoin: 'round',
    }),
    h('path', { d: 'M8.6 9.2h6.2M8.6 12.6h6.2M8.6 16h3.6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
    unread
      ? h('circle', { cx: 18.6, cy: 5.4, r: 3.1, fill: 'var(--dsw-alias-brand-primary, currentColor)', stroke: 'var(--dsw-specific-sidebar-fill, var(--dsw-alias-bg-layer-1, #fff))', strokeWidth: 1.4 })
      : null,
  )
}

export function RefreshIcon({ size = 16 }) {
  return h(
    Svg,
    { size },
    h('path', { d: 'M20 11a8 8 0 1 0-2.3 6.4' }),
    h('path', { d: 'M20 4.5V11h-6.4' }),
  )
}

export function ExternalIcon({ size = 15 }) {
  return h(
    Svg,
    { size },
    h('path', { d: 'M14 4h6v6' }),
    h('path', { d: 'M20 4 11 13' }),
    h('path', { d: 'M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10' }),
  )
}

export function SaveIcon({ size = 15 }) {
  return h(
    Svg,
    { size },
    h('path', { d: 'M5 4h11l3 3v13H5z' }),
    h('path', { d: 'M8 4v5h7V4' }),
    h('path', { d: 'M8 14h8v6H8z' }),
  )
}

export function PlusIcon({ size = 16 }) {
  return h(Svg, { size }, h('path', { d: 'M12 5v14M5 12h14' }))
}

export function TrashIcon({ size = 15 }) {
  return h(
    Svg,
    { size },
    h('path', { d: 'M4 7h16' }),
    h('path', { d: 'M9 7V5h6v2' }),
    h('path', { d: 'M6.5 7 7.5 20h9L17.5 7' }),
    h('path', { d: 'M10 11v5M14 11v5' }),
  )
}

export function CheckIcon({ size = 16 }) {
  return h(Svg, { size }, h('path', { d: 'm5 12.5 4.5 4.5L19 7.5' }))
}

export function EditIcon({ size = 15 }) {
  return h(
    Svg,
    { size },
    h('path', { d: 'M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17z' }),
    h('path', { d: 'M13.5 6.5 17.5 10.5' }),
  )
}

export function ClockIcon({ size = 15 }) {
  return h(Svg, { size }, h('circle', { cx: 12, cy: 12, r: 8 }), h('path', { d: 'M12 7.5V12l3 2' }))
}

export function CopyIcon({ size = 15 }) {
  return h(
    Svg,
    { size },
    h('rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }),
    h('path', { d: 'M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3' }),
  )
}

export function AlertIcon({ size = 16 }) {
  return h(
    Svg,
    { size },
    h('path', { d: 'M12 4 21 20H3z' }),
    h('path', { d: 'M12 9.5v4.5' }),
    h('path', { d: 'M12 17.2v.1' }),
  )
}

export function ChevronIcon({ size = 15, open = false }) {
  return h(Svg, { size, className: open ? 'dstd-chevron is-open' : 'dstd-chevron' }, h('path', { d: 'm7 10 5 5 5-5' }))
}

export function SparkIcon({ size = 16 }) {
  return h(
    Svg,
    { size },
    h('path', { d: 'M12 3.5 13.8 9l5.5 1.8-5.5 1.8L12 18l-1.8-5.4L4.7 10.8 10.2 9z' }),
  )
}
