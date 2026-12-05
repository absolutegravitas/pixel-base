// Run with `orca plugin test .` (Node). Settings are validated on the way in.
import { assert, test } from 'orca/testing'
import { DEFAULTS, sanitize } from './store'

test('anything unexpected falls back to the defaults', () => {
  assert.deepEqual(sanitize(null), DEFAULTS)
  assert.deepEqual(sanitize('x'), DEFAULTS)
  assert.deepEqual(sanitize({ crew: 'yes', chimes: 1, theme: 5 }), DEFAULTS)
})

test('opt-in features are off by default', () => {
  assert.equal(DEFAULTS.crew, false)
  assert.equal(DEFAULTS.chimes, false)
  assert.equal(DEFAULTS.radio, false)
})

test('known settings are kept, names are trimmed to 9 characters, bad rooms dropped', () => {
  const s = sanitize({ theme: 'night', crew: true, names: { a: '  Longername  ', b: '', c: 7 }, rooms: { a: 'server', b: 'attic' } })
  assert.equal(s.theme, 'night')
  assert.equal(s.crew, true)
  assert.deepEqual(s.names, { a: 'Longernam' })
  assert.deepEqual(s.rooms, { a: 'server' })
  assert.deepEqual(sanitize({ rooms: { a: 'bay' } }).rooms, { a: 'bay' })
})
