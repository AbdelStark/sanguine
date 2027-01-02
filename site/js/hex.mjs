// Bytes as text, and the check of a seed field (RFC-0020, "Controls and examples").

export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/** Returns `{ bytes }`, or `{ problem }` with the message for the field. White space is ignored. */
export function parseSeed(text, length) {
  const digits = text.replace(/\s+/g, '')
  if (/[^0-9a-f]/i.test(digits)) return { problem: 'Use hexadecimal digits 0-9 and a-f only.' }
  if (digits.length % 2) return { problem: 'A byte needs two digits.' }
  if (digits.length / 2 !== length) return { problem: `This draw needs ${length} bytes; you entered ${digits.length / 2}.` }
  return { bytes: Uint8Array.from(digits.match(/../g) ?? [], (pair) => parseInt(pair, 16)) }
}

/** The bytes 00, 01, 02 and so on. */
export const demonstrationSeed = (length) => Uint8Array.from({ length }, (_, i) => i & 255)
