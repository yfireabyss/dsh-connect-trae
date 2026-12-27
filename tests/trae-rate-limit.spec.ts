import { describe, expect, it } from 'vitest'
import { classifyTraeGatewayFailure, isTraeRateLimitBody } from '../src/trae-rate-limit.ts'
import { classifyProbeResult } from '../src/model-probe.ts'
import { POOL_OUTCOME_BY_KIND } from '../src/index.ts'

describe('4011 / access_rejected 优先于 HTTP 401 判定', () => {
  const bodies = [
    '{"code":4011,"message":"access_rejected [U002]"}',
    '{"code": "4011", "message": "access_rejected [U002]"}',
    'access_rejected [U002]',
  ]

  it('识别所有实测形态的 4011 / access_rejected 错误体', () => {
    for (const body of bodies) expect(isTraeRateLimitBody(body)).toBe(true)
    expect(isTraeRateLimitBody('{"code":1001,"message":"not able to authenticate you"}')).toBe(false)
    expect(isTraeRateLimitBody('{"code":4001,"message":"param is invalid"}')).toBe(false)
  })

  it('HTTP 401 / 403 携带 4011 时归为 429 soft_rate，真实凭据失效仍归 authentication', () => {
    for (const status of [401, 403]) {
      for (const body of bodies) {
        expect(classifyTraeGatewayFailure(status, body)).toEqual({ status: 429, kind: 'soft_rate' })
        expect(classifyProbeResult({ ok: false, status, kind: 'authentication', message: body }, false))
          .toMatchObject({ verdict: 'rate_limited' })
      }
      expect(classifyTraeGatewayFailure(status, '{"code":1001,"message":"invalid token"}'))
        .toEqual({ status, kind: 'authentication' })
    }
  })

  it('soft_rate 在账号池里是带冷却的 rate-limited，而不是永久 credential-rejected', () => {
    expect(POOL_OUTCOME_BY_KIND.soft_rate).toBe('rate-limited')
    expect(POOL_OUTCOME_BY_KIND.authentication).toBe('credential-rejected')
  })
})
