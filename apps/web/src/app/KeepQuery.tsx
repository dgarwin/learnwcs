import { Navigate, useLocation } from 'react-router'

/** A redirect that keeps the query string (e.g. /map?focus=u_maya → /friends?focus=u_maya). */
export function KeepQuery({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={`${to}${search}`} replace />
}
