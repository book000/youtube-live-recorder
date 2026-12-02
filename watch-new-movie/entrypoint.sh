#!/bin/sh

while true; do
  pnpm build
  sleep 3600 # 1 hour
done
