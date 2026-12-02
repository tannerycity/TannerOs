#!/bin/bash
# Tanner LIVE: manda las camaras del DVR a YouTube (Mac). Doble clic para empezar.
cd "$(dirname "$0")" && node transmite.mjs "$@"
