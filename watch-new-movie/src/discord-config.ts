import type { DiscordOptions } from '@book000/node-utils'

/**
 * Reads a variable, treating missing, empty and whitespace-only values as unset.
 * @param env - Environment to read from
 * @param name - Variable name
 * @returns The trimmed value, or `undefined` when unset
 */
function readVariable(
  env: NodeJS.ProcessEnv,
  name: string,
): string | undefined {
  const value = env[name]?.trim()
  return value === '' ? undefined : value
}

/**
 * Selects the Discord delivery method from the environment. The Webhook
 * (`DISCORD_WEBHOOK_URL`) wins over the Bot (`DISCORD_TOKEN` and
 * `DISCORD_CHANNEL_ID`) when both are configured.
 * @param env - Environment to read from, normally `process.env`
 * @returns Options for the `Discord` class
 * @throws When neither method, or only part of the Bot pair, is configured.
 *   The message names variables only, never their values.
 */
export function resolveDiscordOptions(env: NodeJS.ProcessEnv): DiscordOptions {
  const webhookUrl = readVariable(env, 'DISCORD_WEBHOOK_URL')
  if (webhookUrl) {
    return { webhookUrl }
  }

  const token = readVariable(env, 'DISCORD_TOKEN')
  const channelId = readVariable(env, 'DISCORD_CHANNEL_ID')
  if (token && channelId) {
    return { token, channelId }
  }
  if (token) {
    throw new Error(
      'Incomplete Discord Bot configuration: DISCORD_CHANNEL_ID is not set',
    )
  }
  if (channelId) {
    throw new Error(
      'Incomplete Discord Bot configuration: DISCORD_TOKEN is not set',
    )
  }
  throw new Error(
    'Discord is not configured: set DISCORD_WEBHOOK_URL, or both DISCORD_TOKEN and DISCORD_CHANNEL_ID',
  )
}
