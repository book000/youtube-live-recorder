# youtube-live-recorder

Records YouTube live streams with `yt-dlp` and notifies Discord when a recording has finished. It runs with Docker Compose.

## Services

`docker-compose.yml` defines two services. `recorder` and `watch-new-movie` share the `./data` bind mount (`/data` in the containers).

- `recorder`: records the target channel or playlist. Settings come from `recorder.env`.
- `watch-new-movie`: checks `/data/` once per hour for new `.mp4` files and sends a notification to Discord directly. Settings come from `discord.env`. Notified files are tracked in `/data/notified.json`. While that file is missing (the first run), nothing is notified: the first scan records the `.mp4` files it finds as already notified and creates the file, so only recordings that appear after that scan are notified.

## Usage

1. Create `recorder.env` and `discord.env` next to `docker-compose.yml`.
2. Run `docker compose up -d`. When upgrading from a version that ran the `discord-deliver` service, rename `discord-deliver.env` to `discord.env` and replace its variables with the ones in the next section (the old file is not read), and add `--remove-orphans` to remove the leftover container.

Recordings are saved as `data/<TARGET>/<name>.mp4`, where `<name>` follows `OUTPUT_FILENAME_PATTERN` (default: the video title). While a recording is in progress, its files are kept in `data/<TARGET>/part/`.

## Configuration (`recorder.env`)

Either `CHANNEL` or `PLAYLIST` is required. If both are set, `PLAYLIST` is used.

- `TARGET` (required): A unique ID for the target. It is used as the name of the save directory.
- `CHANNEL` (optional): The ID of the channel to record. The channel's `/live` page is watched.
- `PLAYLIST` (optional): The ID of the playlist to record.
- `TITLE_FILTER` (optional): Passed to `yt-dlp --match-title`: only videos whose title matches this regular expression (case-insensitive search) are downloaded. The value is passed to `yt-dlp` as a single argument, so it may contain whitespace and glob characters.
- `OUTPUT_FILENAME_PATTERN` (optional): The `yt-dlp` output template for the file name, for example `%(title)s-%(id)s.%(ext)s` to avoid overwriting recordings with the same title. Defaults to `%(title)s.%(ext)s`.

On the first start (when `data/recorded/<TARGET>` does not exist), the video IDs that yt-dlp lists for the target URL are added to that download archive and are not downloaded. For `PLAYLIST` this is every video currently in the playlist; for `CHANNEL` the watched URL is the channel's `/live` page, so only the stream that is live at that moment is archived. If the channel is not live, an empty archive is created and nothing is archived.

## Configuration (`discord.env`)

`watch-new-movie` sends notifications through either a Webhook or a Bot. If both are configured, the Webhook is used. Empty or whitespace-only values count as unset.

- Webhook: `DISCORD_WEBHOOK_URL`
- Bot: `DISCORD_TOKEN` and `DISCORD_CHANNEL_ID` (both are required)

If neither is configured, or only one of the Bot variables is set, `watch-new-movie` exits with code 1 and an error that names the missing variables. This is checked on every run, including the first one.

## Warning / Disclaimer

The developer is not responsible for any problems caused by the user using this project.

## License

The license for this project is [MIT License](LICENSE).
