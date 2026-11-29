import { useEffect, useState } from 'react'
import { h } from './h.js'
import { App } from './App.jsx'
import { api } from './api.js'
import { DigestIcon } from './ui/icons.jsx'

export const inject = ['slots']

const PANEL_ID = 'dsh-tech-digest'

/** Sidebar row: the glyph doubles as the unread indicator (a dot on its corner). */
function SidebarEntry({ size = 20 }) {
  const [unread, setUnread] = useState(false)

  useEffect(() => {
    let alive = true
    const load = () => {
      api
        .status()
        .then((status) => {
          if (alive) setUnread(Boolean(status?.unread))
        })
        .catch(() => {})
    }
    load()
    const timer = setInterval(load, 30000)
    const onRead = () => setUnread(false)
    window.addEventListener('dstd:read', onRead)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('dstd:read', onRead)
    }
  }, [])

  return h(DigestIcon, { size, unread })
}

/**
 * The sidebar entry and its main panel share one id, which is what the
 * sidebar's panel list uses to select the page. Both registrations are effects,
 * so collapsing the sidebar or unloading the plugin removes them.
 */
export function apply(ctx) {
  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 24,
            label: () => '技术速览',
          },
          SidebarEntry,
        ),
      ),
    'dsh-tech-digest: sidebar entry',
  )

  ctx.effect(
    () =>
      ctx.slots.inject('main', () =>
        ctx.slots.register(
          {
            name: 'main',
            key: PANEL_ID,
          },
          App,
        ),
      ),
    'dsh-tech-digest: main panel',
  )
}
