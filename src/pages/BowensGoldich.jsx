import { Navigate, useLocation } from 'react-router-dom'

// Old route for the Goldich tool; it now lives at /earthandspace/weathering.
export default function BowensGoldich() {
  const { search } = useLocation()
  return <Navigate to={'/earthandspace/weathering' + search} replace />
}
