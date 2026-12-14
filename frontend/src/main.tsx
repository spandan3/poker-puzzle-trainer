import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/hanken-grotesk'
import '@fontsource/gloock'
import { App } from './app/App'
import './styles/global.css'

// The gallery (and its fixtures) is a separate chunk, only loaded on /?gallery.
const Gallery = lazy(() => import('./dev/Gallery'))

const showGallery = new URLSearchParams(window.location.search).has('gallery')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {showGallery ? (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
