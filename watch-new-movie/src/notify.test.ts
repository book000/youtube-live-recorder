import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, it, mock } from 'node:test'
import { notifyNewMovies, type Send } from './notify.js'

let data: string

/** A send function that always succeeds. */
function succeed(): Promise<void> {
  return Promise.resolve()
}

/** Creates an empty file under the temporary data directory. */
function addFile(name: string): void {
  const file = path.join(data, name)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, '')
}

/** Writes notified.json, which ends the first-run state. */
function setNotified(keys: string[]): void {
  fs.writeFileSync(path.join(data, 'notified.json'), JSON.stringify(keys))
}

/** Reads notified.json as a sorted list. */
function readNotified(): string[] {
  const keys = JSON.parse(
    fs.readFileSync(path.join(data, 'notified.json'), 'utf8'),
  ) as string[]
  return keys.toSorted((a, b) => a.localeCompare(b))
}

/** Returns the file name field of each sent Embed, sorted. */
function sentFiles(calls: { arguments: Parameters<Send> }[]): string[] {
  return calls
    .map(
      (call) =>
        call.arguments[0].embeds[0].fields?.[1].value.replaceAll('`', '') ?? '',
    )
    .toSorted((a, b) => a.localeCompare(b))
}

void describe('notifyNewMovies', () => {
  beforeEach(() => {
    data = fs.mkdtempSync(path.join(os.tmpdir(), 'notify-'))
    mock.method(console, 'log', () => null)
    mock.method(console, 'error', () => null)
  })

  afterEach(() => {
    mock.restoreAll()
    fs.rmSync(data, { recursive: true, force: true })
  })

  void it('notifies only finished MP4 files directly under each directory', async () => {
    setNotified([])
    for (const name of [
      'a/movie.mp4',
      'a/movie.f140.mp4',
      'a/movie.f248.mp4',
      'a/movie.f299.mp4',
      'a/movie.webm',
      'a/part/unfinished.mp4',
      'root.mp4',
    ]) {
      addFile(name)
    }
    const send = mock.fn<Send>(succeed)

    await notifyNewMovies(data, send)

    assert.deepEqual(sentFiles(send.mock.calls), ['movie.mp4'])
    assert.deepEqual(readNotified(), ['a/movie.mp4'])
  })

  void it('sends a green Embed with the directory and file', async () => {
    setNotified([])
    addFile('a/movie.mp4')
    const send = mock.fn<Send>(succeed)

    await notifyNewMovies(data, send)

    assert.deepEqual(send.mock.calls[0].arguments[0], {
      embeds: [
        {
          title: 'Downloaded movie - youtube-live-recorder',
          color: 0x00_ff_00,
          fields: [
            { name: 'Directory', value: '`a`', inline: true },
            { name: 'File', value: '`movie.mp4`', inline: true },
          ],
        },
      ],
    })
  })

  void it('records existing movies without sending on the first run', async () => {
    addFile('a/movie.mp4')
    const send = mock.fn<Send>(succeed)

    await notifyNewMovies(data, send)

    assert.equal(send.mock.callCount(), 0)
    assert.deepEqual(readNotified(), ['a/movie.mp4'])
  })

  void it('creates notified.json on the first run even with no movies', async () => {
    await notifyNewMovies(data, mock.fn<Send>(succeed))

    assert.deepEqual(readNotified(), [])
  })

  void it('skips movies that were already notified', async () => {
    setNotified(['a/old.mp4'])
    addFile('a/old.mp4')
    addFile('a/new.mp4')
    const send = mock.fn<Send>(succeed)

    await notifyNewMovies(data, send)

    assert.deepEqual(sentFiles(send.mock.calls), ['new.mp4'])
    assert.deepEqual(readNotified(), ['a/new.mp4', 'a/old.mp4'])
  })

  void it('does not record a failed movie and still notifies the others', async () => {
    setNotified([])
    addFile('a/bad.mp4')
    addFile('a/good.mp4')
    const send = mock.fn<Send>((message) =>
      message.embeds[0].fields?.[1].value === '`bad.mp4`'
        ? Promise.reject(new Error('boom'))
        : Promise.resolve(),
    )

    await assert.rejects(notifyNewMovies(data, send), {
      message: 'Failed to notify 1 movie(s): a/bad.mp4',
    })
    assert.equal(send.mock.callCount(), 2)
    assert.deepEqual(readNotified(), ['a/good.mp4'])
  })

  void it('lists at most 5 failed movies in the error', async () => {
    setNotified([])
    for (let i = 1; i <= 7; i++) {
      addFile(`a/${i}.mp4`)
    }
    const send = mock.fn<Send>(() => Promise.reject(new Error('boom')))

    await assert.rejects(notifyNewMovies(data, send), {
      message:
        /^Failed to notify 7 movie\(s\): (a\/\d\.mp4, ){4}a\/\d\.mp4 and 2 more$/,
    })
  })
})
