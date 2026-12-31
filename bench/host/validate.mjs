// The check of a benchmark document against `bench/schema/sanguine.bench.v1.schema.json` (RFC-0019).
import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020.js'

const schema = JSON.parse(readFileSync(new URL('../schema/sanguine.bench.v1.schema.json', import.meta.url), 'utf8'))

// RFC 3339 with the letters in upper case, which is what `Date.prototype.toISOString` writes.
const dateTime = (text) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/.test(text) && !Number.isNaN(Date.parse(text))

// Strict mode refuses a keyword or a format that the validator does not know. Union types such as `["string", "null"]` and
// the constraints without a type inside `then` are valid in the draft, so those two rules of the package are off.
const check = new Ajv2020({ strict: true, strictTypes: false, allErrors: true, formats: { 'date-time': dateTime } }).compile(schema)

/** The violations of a document, one line each. An empty list means that it is valid. */
export function violations(document) {
  return check(document) ? [] : check.errors.map((e) => `${e.instancePath || '/'} ${e.message}`)
}
