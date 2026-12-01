// Run with `orca plugin test .` (Node). The pixel font.
import { assert, test } from 'orca/testing'
import { hasGlyph, textWidth } from './gfx'

test('the font covers letters, digits and the punctuation names and workspaces use', () => {
  for (const ch of 'abcdefghijklmnopqrstuvwxyz0123456789 .,:_-/\'!?+#()&@*') assert.ok(hasGlyph(ch), `glyph for "${ch}"`)
})

test('text width is unchanged by the finer glyphs', () => {
  assert.equal(textWidth('AB'), 7)
  assert.equal(textWidth('PIXEL BASE'), 39)
})
