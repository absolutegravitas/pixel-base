// Run with `orca plugin test .` (Node). The theme songs' data (the sound itself needs a browser).
import { assert, test } from 'orca/testing'
import { SONGS, midiOf, parseTrack, songBeats, songFor } from './songs'

test('note names map to MIDI numbers', () => {
  assert.equal(midiOf('A4'), 69)
  assert.equal(midiOf('C4'), 60)
  assert.equal(midiOf('F#3'), 54)
  assert.equal(midiOf('Bb1'), 34)
  assert.equal(midiOf('H4'), null)
})

test('every song parses and all of its tracks are the same length (so the loop never drifts)', () => {
  for (const song of SONGS) {
    const beats = songBeats(song)
    assert.ok(beats >= 32, `${song.id} is long enough to be a tune`)
    for (const track of song.tracks) assert.equal(parseTrack(track).beats, beats, `${song.id} ${track.wave}`)
  }
})

test('songs are in a playable range and polyphonic', () => {
  for (const song of SONGS) {
    assert.ok(song.tracks.filter((t) => t.wave !== 'drums').length >= 3, `${song.id} has at least three voices`)
    for (const track of song.tracks) for (const e of parseTrack(track).events) if (e.freq) assert.ok(e.freq > 30 && e.freq < 4000, `${song.id} note ${e.freq}`)
  }
})

test('each themed mode has its song and other themes use the default loop', () => {
  for (const id of ['tos', 'tng', 'batman', 'xmas', 'wallstreet']) assert.ok(songFor(id), id)
  assert.equal(songFor('original'), null)
})
