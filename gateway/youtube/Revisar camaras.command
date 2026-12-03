#!/bin/bash
# Tanner LIVE: revisa que el DVR entrega las camaras (Mac). No transmite.
cd "$(dirname "$0")" && node transmite.mjs --revisar
