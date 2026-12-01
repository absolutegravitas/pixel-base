// Run with `orca plugin test .` (Node). Looks as data and the look each kind of agent gets.
import { assert, test } from 'orca/testing'
import { LOOKS } from './character'
import { BUILTIN_LOOKS, SAME_JACKET, customLooks, parseLook, parseLooks, pickLook, setCustomLooks } from './looks'

const GOOD = { name: 'Tess', body: 'f', skin: '#e0b090', hair: '#223344', hairStyle: 'bob', jacket: '#118899', accent: '#ffffff', pants: '#222222', shoes: '#111111', accessory: 'glasses' }

test('a valid look is accepted and trimmed to what the art understands', () => {
  const look = parseLook({ ...GOOD, name: '  Tess the tester  ', extra: 'ignored' })
  assert.ok(look)
  assert.equal(look.name, 'Tess the tes')
  assert.equal('extra' in look, false)
})

test('invalid looks are refused, never repaired', () => {
  assert.equal(parseLook(null), null)
  assert.equal(parseLook({ ...GOOD, skin: 'red' }), null)
  assert.equal(parseLook({ ...GOOD, hairStyle: 'mohawk' }), null)
  assert.equal(parseLook({ ...GOOD, outfit: 'armour' }), null)
  assert.equal(parseLook({ ...GOOD, hat: '#12' }), null)
  assert.equal(parseLook({ ...GOOD, name: '' }), null)
  const r = parseLooks([GOOD, { nope: 1 }])
  assert.equal(r.ok, false)
})

test('custom looks live after the built-in ones and can be replaced', () => {
  assert.equal(BUILTIN_LOOKS, 14)
  const look = parseLook(GOOD)!
  setCustomLooks([look])
  assert.equal(LOOKS.length, 15)
  assert.equal(customLooks()[0].name, 'Tess')
  setCustomLooks([])
  assert.equal(LOOKS.length, 14)
})

test('each kind of agent gets its own look, the same one every time', () => {
  const none = new Set<number>()
  const claude = pickLook('claude', none)
  assert.equal(LOOKS[claude].name, 'Kai')
  assert.equal(LOOKS[pickLook('codex', none)].name, 'Nova')
  assert.equal(LOOKS[pickLook('antigravity', none)].name, 'Ivy')
  assert.equal(LOOKS[pickLook('omp', none)].name, 'Max')
  assert.equal(pickLook('claude', none), claude)
  const unknown = pickLook('some-new-agent', none)
  assert.equal(pickLook('SOME-new-agent', none), unknown)
})

test('a second agent of the same kind gets another look with a clearly different jacket', () => {
  const first = pickLook('claude', new Set())
  const second = pickLook('claude', new Set([first]))
  assert.notEqual(second, first)
  const [a, b] = [LOOKS[first].jacket, LOOKS[second].jacket].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) >= SAME_JACKET)
})

test('looks never repeat while free ones remain, and it still answers when all are taken', () => {
  const taken = new Set<number>()
  for (let i = 0; i < LOOKS.length; i++) {
    const pick = pickLook('claude', taken)
    assert.equal(taken.has(pick), false)
    taken.add(pick)
  }
  assert.equal(taken.size, LOOKS.length)
  assert.ok(pickLook('claude', taken) >= 0)
})
