// Run with `orca plugin test .` (Node). The panel's reading of the worker's subagent list.
import { assert, test } from 'orca/testing'
import { isSubagentId, parseSubagents, subagentCharId, subagentLabel, subagentTag } from './subagents'

test('a subagent id is namespaced by its agent, so it never clashes with an agent or crew', () => {
  const id = subagentCharId('term-1', 'ab12')
  assert.equal(isSubagentId(id), true)
  assert.equal(isSubagentId('term-1'), false)
  assert.equal(isSubagentId('crew-1'), false)
})

test('the label is the type in capitals, at most nine letters, with a fallback', () => {
  assert.equal(subagentLabel('Explore'), 'EXPLORE')
  assert.equal(subagentLabel('general-purpose'), 'GENERALPU')
  assert.equal(subagentLabel('!!!'), 'SUB')
})

test('the list is read defensively: malformed entries are dropped, not drawn', () => {
  assert.deepEqual(parseSubagents(undefined), [])
  assert.deepEqual(parseSubagents('nope'), [])
  const out = parseSubagents([
    { key: 'term-1', id: 'ab12', type: 'Explore', startedAt: 1000 },
    { key: '', id: 'x', type: 'Explore', startedAt: 1 },
    { key: 'term-2', id: '', type: 'Explore', startedAt: 1 },
    null,
    { key: 'term-3', id: 'cd34', startedAt: 'soon' }
  ])
  assert.equal(out.length, 2)
  assert.equal(out[0].type, 'Explore')
  assert.equal(out[1].type, 'subagent')
  assert.equal(out[1].startedAt, 0)
})

test('the tag is an ensign in the Star Trek themes, and a sub everywhere else', () => {
  assert.equal(subagentTag('EXPLORE', 'tos'), 'ENS EXPLORE')
  assert.equal(subagentTag('EXPLORE', 'tng'), 'ENS EXPLORE')
  assert.equal(subagentTag('EXPLORE', undefined), 'SUB EXPLORE')
  assert.equal(subagentTag('PLAN', 'xmas'), 'SUB PLAN')
})
