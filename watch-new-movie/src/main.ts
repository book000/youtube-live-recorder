import { Discord } from '@book000/node-utils'
import { resolveDiscordOptions } from './discord-config.js'
import { notifyNewMovies } from './notify.js'

/**
 * Resolves the Discord configuration, then notifies unnotified movies.
 * @throws Error when the Discord configuration is invalid or at least one
 *   notification failed
 */
async function main() {
  const discord = new Discord(resolveDiscordOptions(process.env))
  await notifyNewMovies('/data/', async (message) => {
    await discord.sendMessage(message)
  })
}

;(async () => {
  await main().catch(async (error: unknown) => {
    console.error(error)
    process.exitCode = 1
    try {
      await new Discord(resolveDiscordOptions(process.env)).sendMessage({
        embeds: [
          {
            title: `Error`,
            description: (error as Error).message,
            color: 0xff_00_00,
            fields: [
              {
                name: 'Stacktrace',
                value: (error as Error).stack ?? '',
              },
            ],
          },
        ],
      })
    } catch {
      // Best effort: the original error is already logged.
    }
  })
})()
