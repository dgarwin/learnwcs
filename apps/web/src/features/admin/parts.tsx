import { Link } from 'react-router'

export function AdminOnly() {
  return (
    <div className="card stack" data-testid="admin-only">
      <p>This page is for the moderators.</p>
      <Link to="/" className="btn btn-block">Back home</Link>
    </div>
  )
}
