#!/bin/bash
# Yarışma render kuyruğu: aynı anda en çok 2 render (bellek sınırı). Üç kareyi alıp yan yana birleştirir.
#   tools/yarisma/render.sh films/yarisma_07.js /çıktı/klasör/deneme3   → deneme3_1.png, _2.png, _3.png ve deneme3.png (üçlü)
#   Ek render seçenekleri 3. argümandan sonra: ör. --width 960 --height 540
set -u
F="$1"; OUT="$2"; shift 2
cd "$(dirname "$0")/../.."
L=/tmp/yarisma_kilit; mkdir -p "$L" "$(dirname "$OUT")"
while true; do
  for s in 1 2; do
    exec 9>"$L/$s"
    if flock -n 9; then
      ok=0
      for k in 1 2 3; do
        timeout 600 node tools/render.mjs "$F" --frame $k -o "${OUT}_$k.png" "$@" > "${OUT}_$k.log" 2>&1 || ok=1
        grep -iE "hata|error" "${OUT}_$k.log" | grep -v google | head -5
      done
      exec 9>&-
      if [ -f "${OUT}_1.png" ] && [ -f "${OUT}_2.png" ] && [ -f "${OUT}_3.png" ]; then
        ffmpeg -v error -y -i "${OUT}_1.png" -i "${OUT}_2.png" -i "${OUT}_3.png" -filter_complex "[0][1][2]hstack=inputs=3,scale=1920:-1" "${OUT}.png" && echo "Hazır: ${OUT}.png"
      fi
      exit $ok
    fi
    exec 9>&-
  done
  sleep 4
done
