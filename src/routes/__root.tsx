/// <reference types="vite/client" />
import React from 'react'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import appCss from '~/index.css?url'
import { seo } from '~/utils/seo'
import { Chat } from '~/components/Chat'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ...seo({ title: "Patrick's List — Tempe, AZ" }),
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
    ],
  }),
  component: RootLayout,
})

function RootLayout() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
          <Outlet />
        </div>
        <Scripts />
        {/* Floating chat button + overlays (renders on every page) */}
        <Chat />
        {/* Portal target for Modal components */}
        <div id="modal-root" />
      </body>
    </html>
  )
}
