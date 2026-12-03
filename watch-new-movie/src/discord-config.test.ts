import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveDiscordOptions } from './discord-config.js'

const WEBHOOK = 'https://example.invalid/api/webhooks/1/secret-webhook-value'
const TOKEN = 'secret-token-value'
const CHANNEL = '123456789'

void describe('resolveDiscordOptions', () => {
  void it('uses the Webhook when only DISCORD_WEBHOOK_URL is set', () => {
    assert.deepEqual(resolveDiscordOptions({ DISCORD_WEBHOOK_URL: WEBHOOK }), {
      webhookUrl: WEBHOOK,
    })
  })

  void it('uses the Bot when DISCORD_TOKEN and DISCORD_CHANNEL_ID are set', () => {
    assert.deepEqual(
      resolveDiscordOptions({
        DISCORD_TOKEN: TOKEN,
        DISCORD_CHANNEL_ID: CHANNEL,
      }),
      { token: TOKEN, channelId: CHANNEL },
    )
  })

  void it('prefers the Webhook when both methods are configured', () => {
    assert.deepEqual(
      resolveDiscordOptions({
        DISCORD_WEBHOOK_URL: WEBHOOK,
        DISCORD_TOKEN: TOKEN,
        DISCORD_CHANNEL_ID: CHANNEL,
      }),
      { webhookUrl: WEBHOOK },
    )
  })

  void it('throws when nothing is configured', () => {
    assert.throws(() => resolveDiscordOptions({}), {
      message:
        'Discord is not configured: set DISCORD_WEBHOOK_URL, or both DISCORD_TOKEN and DISCORD_CHANNEL_ID',
    })
  })

  void it('throws naming DISCORD_CHANNEL_ID when only the token is set', () => {
    assert.throws(() => resolveDiscordOptions({ DISCORD_TOKEN: TOKEN }), {
      message:
        'Incomplete Discord Bot configuration: DISCORD_CHANNEL_ID is not set',
    })
  })

  void it('throws naming DISCORD_TOKEN when only the channel ID is set', () => {
    assert.throws(
      () => resolveDiscordOptions({ DISCORD_CHANNEL_ID: CHANNEL }),
      {
        message:
          'Incomplete Discord Bot configuration: DISCORD_TOKEN is not set',
      },
    )
  })

  void it('treats empty and whitespace-only values as unset', () => {
    assert.throws(
      () =>
        resolveDiscordOptions({
          DISCORD_WEBHOOK_URL: '  ',
          DISCORD_TOKEN: '',
          DISCORD_CHANNEL_ID: '\t',
        }),
      {
        message:
          'Discord is not configured: set DISCORD_WEBHOOK_URL, or both DISCORD_TOKEN and DISCORD_CHANNEL_ID',
      },
    )
    assert.deepEqual(
      resolveDiscordOptions({
        DISCORD_WEBHOOK_URL: '',
        DISCORD_TOKEN: TOKEN,
        DISCORD_CHANNEL_ID: CHANNEL,
      }),
      { token: TOKEN, channelId: CHANNEL },
    )
  })

  void it('trims surrounding whitespace from used values', () => {
    assert.deepEqual(
      resolveDiscordOptions({ DISCORD_WEBHOOK_URL: ` ${WEBHOOK}\n` }),
      { webhookUrl: WEBHOOK },
    )
  })
})
