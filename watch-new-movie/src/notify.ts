import fs from 'node:fs'
import path from 'node:path'
import type { Discord } from '@book000/node-utils'

/** Sends one Discord message. */
export type Send = (
  message: Extract<Parameters<Discord['sendMessage']>[0], { embeds: unknown }>,
) => Promise<void>

/** A recorded movie file found under `<dataDirectory>/<dirname>/`. */
interface Movie {
  dirname: string
  filename: string
}

/**
 * Lists MP4 files directly under each directory in the data directory,
 * skipping yt-dlp intermediate format files (`.f140`, `.f248`, `.f299`).
 * @param dataDirectory - Root directory of the recordings
 * @returns Movies found in the current scan, notified or not
 */
function getMovies(dataDirectory: string): Movie[] {
  const movies: Movie[] = []

  const dataDirectories = fs
    .readdirSync(dataDirectory)
    .filter((file) => fs.statSync(path.join(dataDirectory, file)).isDirectory())
  for (const dir of dataDirectories) {
    const files = fs
      .readdirSync(path.join(dataDirectory, dir))
      .filter((file) =>
        fs.statSync(path.join(dataDirectory, dir, file)).isFile(),
      )
      .filter((file) => !file.includes('.f140'))
      .filter((file) => !file.includes('.f248'))
      .filter((file) => !file.includes('.f299'))
      .filter((file) => file.endsWith('.mp4'))
    for (const file of files) {
      movies.push({
        dirname: dir,
        filename: file,
      })
    }
  }
  return movies
}

/**
 * Persists the notified keys atomically so a crash mid-write cannot leave a
 * truncated notified.json.
 * @param dataDirectory - Root directory of the recordings
 * @param notified - Keys (`dirname/filename`) of movies already notified
 */
function saveNotified(dataDirectory: string, notified: string[]): void {
  const file = path.join(dataDirectory, 'notified.json')
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(notified))
  fs.renameSync(`${file}.tmp`, file)
}

/**
 * Notifies Discord of each unnotified movie. A movie is recorded as notified
 * only after the notification succeeded, so failed movies are retried on the
 * next run. On the first run (no notified.json) nothing is sent and
 * every movie found is recorded as notified.
 * @param dataDirectory - Root directory of the recordings
 * @param send - Sends one Discord message
 * @throws Error when at least one notification failed
 */
export async function notifyNewMovies(
  dataDirectory: string,
  send: Send,
): Promise<void> {
  const movies = getMovies(dataDirectory)
  const notifiedFile = path.join(dataDirectory, 'notified.json')
  const notified: string[] = fs.existsSync(notifiedFile)
    ? JSON.parse(fs.readFileSync(notifiedFile).toString())
    : []
  // Detect the first run by the missing file: an empty list is a valid state.
  const init = !fs.existsSync(notifiedFile)
  const failed: string[] = []
  for (const movie of movies) {
    const key = movie.dirname + '/' + movie.filename
    if (notified.includes(key)) {
      continue
    }
    console.log(movie)

    if (init) {
      notified.push(key)
      continue
    }
    try {
      await send({
        embeds: [
          {
            title: `Downloaded movie - youtube-live-recorder`,
            color: 0x00_ff_00,
            fields: [
              {
                name: 'Directory',
                value: `\`${movie.dirname}\``,
                inline: true,
              },
              {
                name: 'File',
                value: `\`${movie.filename}\``,
                inline: true,
              },
            ],
          },
        ],
      })
    } catch (error) {
      console.error(
        `Failed to notify ${key}: ${error instanceof Error ? error.message : String(error)}`,
      )
      failed.push(key)
      continue
    }
    notified.push(key)
    saveNotified(dataDirectory, notified)
  }
  if (init) {
    saveNotified(dataDirectory, notified)
    return
  }
  if (failed.length === 0) {
    return
  }
  const shown = failed.slice(0, 5).join(', ')
  const rest = failed.length > 5 ? ` and ${failed.length - 5} more` : ''
  throw new Error(`Failed to notify ${failed.length} movie(s): ${shown}${rest}`)
}
