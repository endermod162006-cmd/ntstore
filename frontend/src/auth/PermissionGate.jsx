import { useAuth } from './AuthProvider'

export function PermissionGate({ permission, anyOf, allOf, children, fallback = null }) {
  const auth = useAuth()
  const allowed = permission
    ? auth.hasPermission(permission)
    : anyOf?.length
      ? auth.hasAnyPermission(anyOf)
      : allOf?.length
        ? auth.hasAllPermissions(allOf)
        : false

  return allowed ? children : fallback
}
