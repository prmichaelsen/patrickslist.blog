/// <reference types="vite/client" />
import React from 'react'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import appCss from '~/index.css?url'
import { seo, SITE_ORIGIN } from '~/utils/seo'
import { Chat } from '~/components/Chat'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      // interactive-widget=resizes-content makes iOS resize the layout
      // viewport instead of overlaying the keyboard, so position:fixed
      // elements (the modal) track the visual viewport correctly.
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      ...seo({
        title:    "Patrick's List — Tempe, AZ",
        image:    `${SITE_ORIGIN}/og/home?v=1`,
        imageAlt: "Patrick's List — places near Priest & University, Tempe AZ",
        url:      `${SITE_ORIGIN}/`,
      }),
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      // Zine typefaces: Permanent Marker (display), Special Elite (body), Archivo Black (sans)
      { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Permanent+Marker&family=Special+Elite&family=Archivo+Black&display=swap' },
      // Favicon chain: SVG (auto dark/light), ICO fallback, Apple touch, manifest
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' },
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
        {/*
          id="page-root" — layout wrapper.
          --pl-panel-w is set by Chat.tsx to panelW when the desktop panel
          is docked, shifting the content left of the panel.
        */}
        <div
          id="page-root"
          style={{
            minHeight: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            paddingRight: 'var(--pl-panel-w, 0px)',
            // --pl-panel-transition-dur is set to '0s' by Chat.tsx while the
            // resize handle is being dragged so the content tracks instantly.
            transition: 'padding-right var(--pl-panel-transition-dur, 0.2s)',
          }}
        >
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
