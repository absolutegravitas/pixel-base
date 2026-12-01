// Run with `orca plugin test .` (Node). The radio's music data (the sound itself needs a browser).
import { assert, test } from 'orca/testing'
import { RADIO_CHORDS, RADIO_STEP, radioBar } from './audio'

test('every radio bar is one bass note plus eight arpeggio notes inside the bar', () => {
  for (const chord of RADIO_CHORDS) {
    const bar = radioBar(chord)
    assert.equal(bar.length, 9)
    for (const [freq, start, length] of bar) {
      assert.ok(freq > 50 && freq < 2000)
      assert.ok(start >= 0 && start + length <= RADIO_STEP * 8 + 1e-9)
    }
  }
})
