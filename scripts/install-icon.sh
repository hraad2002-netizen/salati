#!/usr/bin/env bash
set -euo pipefail
if [ -d android-res ]; then
  cp -r android-res/mipmap-* android/app/src/main/res/
  rm -rf android/app/src/main/res/mipmap-anydpi-v26
  echo "icon installed (after assets)"
fi
