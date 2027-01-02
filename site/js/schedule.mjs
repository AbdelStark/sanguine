// The draw schedule of RFC-0005 as data. The test `playground.schedule` compares it with what the module draws.

const family = (profile) => profile >> 8
const n = (profile) => [16, 24, 32][Math.floor(((profile & 255) - 1) / 4)]

/** The draws of an operation, in order: `{ purpose, len }`. */
export function draws(op, profile) {
  const of = (...purposes) => (len) => purposes.map((purpose) => ({ purpose, len }))
  switch (`${op} ${family(profile)}`) {
    case 'keygen 1': return of('MlKemD', 'MlKemZ')(32)
    case 'keygen 2': return of('MlDsaXi')(32)
    case 'keygen 3': return of('SlhSkSeed', 'SlhSkPrf', 'SlhPkSeed')(n(profile))
    case 'transfuse 1': return of('MlKemM')(32)
    case 'seal 2': return of('MlDsaRnd')(32)
    case 'seal 3': return of('SlhAddRnd')(n(profile))
    case 'keygen_vein 4': return of('ShrincsSeed')(48)
    case 'seal_vein 4': return []
    // After the counter is lost.
    case 'seal_vein_stateless 4': return of('ShrincsOptRand')(16)
  }
  throw new RangeError(`${op} does not draw for the profile ${profile}`)
}
