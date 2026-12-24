import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { pageTitle } from '../data/routeMeta'

// Keeps the browser tab title in step with the current page.
export default function RouteMeta() {
  const { pathname } = useLocation()
  useEffect(() => { document.title = pageTitle(pathname) }, [pathname])
  return null
}
