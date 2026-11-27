import { describe, expect, it } from 'vitest'
import { sanitizeUserInput, validateLocationQuery } from '../utils/sanitize'

describe('sanitizeUserInput', () => {
  it('neutralizes XSS payloads, script/style tags, and HTML brackets', () => {
    const xss = '<script>fetch("https://evil.test")</script><img src=x onerror=alert(1)>Safe text'
    const sanitized = sanitizeUserInput(xss)
    expect(sanitized).not.toContain('<')
    expect(sanitized).not.toContain('>')
    expect(sanitized).not.toContain('fetch("https://evil.test")')
    expect(sanitized).toContain('Safe text')
  })

  it('strips control characters, zero-width characters, and excess whitespace', () => {
    const noisy = '  Hello\u0000\u0007\u200B\n\t   Winter\r\nSmog   '
    expect(sanitizeUserInput(noisy)).toBe('Hello Winter Smog')
  })

  it('enforces maximum length bounds safely', () => {
    const oversized = 'a'.repeat(1200)
    expect(sanitizeUserInput(oversized)).toHaveLength(500)
    expect(sanitizeUserInput(oversized, 40)).toHaveLength(40)
    expect(sanitizeUserInput('abc', 0)).toBe('')
  })
})

describe('validateLocationQuery', () => {
  it('accepts valid international and multi-word place names', () => {
    expect(validateLocationQuery('New Delhi, India')).toEqual({
      valid: true,
      sanitized: 'New Delhi, India',
    })
    expect(validateLocationQuery("St. John's")).toEqual({
      valid: true,
      sanitized: "St. John's",
    })
    expect(validateLocationQuery('São Paulo')).toEqual({
      valid: true,
      sanitized: 'São Paulo',
    })
  })

  it('rejects XSS tags, URLs, numeric strings, and SQL/code characters', () => {
    expect(validateLocationQuery('<script>alert(1)</script>').valid).toBe(false)
    expect(validateLocationQuery('<b>Delhi</b>').valid).toBe(false)
    expect(validateLocationQuery('https://evil.test').valid).toBe(false)
    expect(validateLocationQuery('Delhi; DROP TABLE').valid).toBe(false)
    expect(validateLocationQuery('12345').valid).toBe(false)
    expect(validateLocationQuery('a').valid).toBe(false)
  })
})
