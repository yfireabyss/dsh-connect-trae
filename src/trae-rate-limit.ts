/**
 * Shared classifier for Trae's `4011 / access_rejected` rate-limit refusal.
 *
 * Trae's newer gateway answers `4011` (and `access_rejected [U002]`) with an
 * HTTP 401 or 403 status. Those statuses normally mean "the stored token was
 * rejected", so the account pool would map them to `credential-rejected` and
 * exclude the account forever. The plugin itself documents `4011` as a
 * temporary SOLO-channel throttle (`src/solo-bridge.ts`), not a bad login.
 *
 * Both the status-only classifiers and the body-aware classifiers must consult
 * this one rule so that a `4011` refusal is always `429 / soft_rate` →
 * `rate-limited` (with cooldown) regardless of which HTTP status carried it.
 *
 * @module dsh-connect-trae/trae-rate-limit
 */

import type { TraeUpstreamErrorKind } from './upstream.ts'

/** True when the upstream body reports the `4011` throttle or `access_rejected`. */
export function isTraeRateLimitBody(body: string): boolean {
  return /"code"\s*:\s*4011\b/u.test(body)
    || /\bcode\s*[:=]\s*'?4011'?\b/iu.test(body)
    || /access_rejected/iu.test(body)
}

/**
 * Classify a non-2xx gateway answer, giving the `4011` rate limit precedence
 * over the generic HTTP 401/403 authentication rule.
 *
 * `base` is the status-only classification for this transport; callers pass
 * `null` (or omit) when the transport has no status-only classifier.
 */
export function classifyTraeGatewayFailure(
  status: number,
  body: string,
  base: ((status: number) => TraeUpstreamErrorKind) | null = null,
): { status: number; kind: TraeUpstreamErrorKind } {
  if (isTraeRateLimitBody(body)) return { status: 429, kind: 'soft_rate' }
  if (base !== null) return { status, kind: base(status) }
  if (status === 401 || status === 403) return { status, kind: 'authentication' }
  if (status === 402) return { status, kind: 'hard_credit' }
  if (status === 429) return { status, kind: 'soft_rate' }
  if (status === 404) return { status, kind: 'not_found' }
  if (status >= 500) return { status, kind: 'server' }
  return { status, kind: 'client' }
}
