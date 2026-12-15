import { Building2, ShieldCheck, Store, UserRound } from 'lucide-react'
import { formatRoleBadge } from '../auth/permissions'

const BADGE_ICON = Object.freeze({
  owner: ShieldCheck,
  manager: Building2,
  staff: Store,
  customer: UserRound,
})

/**
 * Visible, accessible role and branch badge derived strictly from server-verified access context.
 */
export function RoleBadge({ role, branchName = '', needsBranchAssignment = false, compact = false, className = '' }) {
  const badge = formatRoleBadge({ role, branchName, needsBranchAssignment })
  if (!badge) return null

  const Icon = BADGE_ICON[badge.iconKey] || UserRound
  return (
    <span
      className={`role-badge role-badge--${badge.tone} ${compact ? 'is-compact' : ''} ${className}`.trim()}
      data-role={badge.role}
      title={`${badge.label} (${badge.scopeLabel})`}
      aria-label={`Vai trò: ${badge.label}`}
    >
      <Icon size={compact ? 14 : 15} className="role-badge__icon" aria-hidden="true" />
      <span className="role-badge__text">{badge.label}</span>
    </span>
  )
}
