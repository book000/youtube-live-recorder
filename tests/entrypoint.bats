#!/usr/bin/env bats
# Tests the recorder loop with stub yt-dlp and sleep commands (no network).

bats_require_minimum_version 1.5.0
# Fail instead of hanging if the loop is no longer ended by the sleep stub.
export BATS_TEST_TIMEOUT=10

setup() {
  SCRIPT="${BATS_TEST_DIRNAME}/../entrypoint.sh"
  export DATA_DIR="${BATS_TEST_TMPDIR}/data"
  export CALLS="${BATS_TEST_TMPDIR}/calls"
  export TARGET=target CHANNEL=channel
  unset URL PLAYLIST TITLE_FILTER OUTPUT_FILENAME_PATTERN STUB_IDS STUB_FILES STUB_LIST_STATUS

  mkdir -p "${BATS_TEST_TMPDIR}/bin" "${DATA_DIR}"
  # Logs every call as <arg><arg>..., writes STUB_IDS for the bootstrap listing
  # and creates STUB_FILES in the output directory for a download.
  cat >"${BATS_TEST_TMPDIR}/bin/yt-dlp" <<'STUB'
#!/bin/bash
printf '<%s>' "$@" >>"${CALLS}"
echo >>"${CALLS}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --print-to-file)
      for id in ${STUB_IDS:-}; do echo "${id}" >>"$3"; done
      exit "${STUB_LIST_STATUS:-0}"
      ;;
    -o) for file in ${STUB_FILES:-}; do touch "$(dirname "$2")/${file}"; done ;;
  esac
  shift
done
STUB
  # Ends the endless loop after its first iteration.
  cat >"${BATS_TEST_TMPDIR}/bin/sleep" <<'STUB'
#!/bin/bash
kill "${PPID}"
STUB
  chmod +x "${BATS_TEST_TMPDIR}"/bin/*
  PATH="${BATS_TEST_TMPDIR}/bin:${PATH}"
  # The bootstrap writes ids.txt to the working directory.
  cd "${BATS_TEST_TMPDIR}"
}

download_call() {
  grep -F '<--live-from-start>' "${CALLS}"
}

@test "exits 1 without TARGET" {
  unset TARGET
  run bash "${SCRIPT}"
  [ "${status}" -eq 1 ]
  [ "${output}" = "TARGET variable is not set" ]
}

@test "exits 1 without CHANNEL and PLAYLIST" {
  unset CHANNEL
  run bash "${SCRIPT}"
  [ "${status}" -eq 1 ]
  [ "${output}" = "Please provide a URL to a channel or playlist" ]
}

@test "watches the channel's live page" {
  run bash "${SCRIPT}"
  download_call | grep -F '<https://www.youtube.com/channel/channel/live>'
}

@test "PLAYLIST wins over CHANNEL" {
  export PLAYLIST=list
  run bash "${SCRIPT}"
  download_call | grep -F '<https://www.youtube.com/playlist?list=list>'
}

@test "archives the listed IDs when the archive is missing" {
  export STUB_IDS="id1 id2"
  run bash "${SCRIPT}"
  [ "$(cat "${DATA_DIR}/recorded/target")" = $'youtube id1\nyoutube id2' ]
}

@test "creates an empty archive when the listing fails" {
  export STUB_LIST_STATUS=1
  run bash "${SCRIPT}"
  [ -f "${DATA_DIR}/recorded/target" ]
  [ ! -s "${DATA_DIR}/recorded/target" ]
}

@test "leaves an existing archive untouched" {
  mkdir -p "${DATA_DIR}/recorded"
  echo "youtube old" >"${DATA_DIR}/recorded/target"
  export STUB_IDS="id1"
  run bash "${SCRIPT}"
  [ "$(cat "${DATA_DIR}/recorded/target")" = "youtube old" ]
  download_call
  run ! grep -F '<--flat-playlist>' "${CALLS}"
}

@test "passes TITLE_FILTER with spaces as one argument" {
  export TITLE_FILTER="foo bar *"
  run bash "${SCRIPT}"
  download_call | grep -F '<--match-title><foo bar *>'
}

@test "omits --match-title without TITLE_FILTER" {
  run bash "${SCRIPT}"
  download_call
  run ! grep -F '<--match-title>' "${CALLS}"
}

@test "uses OUTPUT_FILENAME_PATTERN below part/" {
  export OUTPUT_FILENAME_PATTERN='%(id)s.%(ext)s'
  run bash "${SCRIPT}"
  download_call | grep -F "<-o><${DATA_DIR}/target/part/%(id)s.%(ext)s>"
}

@test "moves finished MP4 files and keeps intermediates in part/" {
  export STUB_FILES="movie.mp4 movie.final.mp4 movie.f137.mp4 movie.mp4.part"
  run bash "${SCRIPT}"
  [ -f "${DATA_DIR}/target/movie.mp4" ]
  [ -f "${DATA_DIR}/target/movie.final.mp4" ]
  [ -f "${DATA_DIR}/target/part/movie.f137.mp4" ]
  [ -f "${DATA_DIR}/target/part/movie.mp4.part" ]
}
