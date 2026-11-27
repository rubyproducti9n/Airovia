/**
 * Input sanitization and location query validation utilities.
 * Keeps all functions pure and deterministic so untrusted user input
 * cannot inject markup, control characters, or malformed queries.
 */

const DEFAULT_MAX_INPUT_LENGTH = 500
const MAX_LOCATION_LENGTH = 80
const MIN_LOCATION_LENGTH = 2

/**
 * Valid place-name characters: Unicode letters, spaces, periods,
 * apostrophes (straight/curly), hyphens, and commas.
 */
const VALID_PLACE_NAME_PATTERN = /^[\p{L}\s.'’,-]+$/u
const AT_LEAST_TWO_LETTERS_PATTERN = /\p{L}.*\p{L}/u
const REPEATED_PUNCTUATION_PATTERN = /[.,'-]{3,}/

/**
 * Sanitizes free-form user text before passing it to prompts, APIs, or state.
 *
 * - Normalizes whitespace (tabs/newlines -> single space)
 * - Strips ASCII control characters and zero-width characters
 * - Strips `<script>` / `<style>` blocks and neutralizes `<` / `>` HTML brackets
 * - Trims leading/trailing whitespace and caps total length
 */
export function sanitizeUserInput(
  input: string,
  maxLength: number = DEFAULT_MAX_INPUT_LENGTH,
): string {
  const safeMax = Number.isFinite(maxLength) ? Math.max(0, Math.floor(maxLength)) : DEFAULT_MAX_INPUT_LENGTH
  if (safeMax === 0 || typeof input !== 'string') {
    return ''
  }

  const normalized = input
    .replace(/[\r\n\t]+/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/[<>]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()

  return normalized.slice(0, safeMax)
}

export interface LocationValidationResult {
  readonly valid: boolean
  readonly sanitized: string
  readonly error?: string
}

/**
 * Validates and normalizes a city or neighborhood search query.
 * Allows only realistic place names (letters, spaces, hyphens, apostrophes,
 * periods, and commas) and rejects URLs, numeric-only inputs, or code tokens.
 */
export function validateLocationQuery(query: string): LocationValidationResult {
  if (typeof query !== 'string') {
    return {
      valid: false,
      sanitized: '',
      error: 'Location query must be a string.',
    }
  }

  // Collapse whitespace on the raw input first so HTML brackets or control
  // characters cannot be silently stripped before validation rejects them.
  const trimmedRaw = query.replace(/\s+/g, ' ').trim()
  const sanitized = sanitizeUserInput(query, MAX_LOCATION_LENGTH)

  if (sanitized.length < MIN_LOCATION_LENGTH || trimmedRaw.length < MIN_LOCATION_LENGTH) {
    return {
      valid: false,
      sanitized,
      error: 'Enter at least 2 characters for a city or place name.',
    }
  }

  if (
    trimmedRaw.length > MAX_LOCATION_LENGTH ||
    !VALID_PLACE_NAME_PATTERN.test(trimmedRaw) ||
    !AT_LEAST_TWO_LETTERS_PATTERN.test(trimmedRaw) ||
    REPEATED_PUNCTUATION_PATTERN.test(trimmedRaw)
  ) {
    return {
      valid: false,
      sanitized,
      error: 'Place names may only contain letters, spaces, commas, periods, hyphens, and apostrophes.',
    }
  }

  return {
    valid: true,
    sanitized,
  }
}
