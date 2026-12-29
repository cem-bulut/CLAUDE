#!/bin/bash
# Yarışma render kuyruğu: aynı anda en çok 2 render (bellek sınırı). Üç kamerayı alıp yan yana birleştirir.
#   tools/yarisma/render.sh films/yarisma_07.js /çıktı/klasör/deneme3            → deneme3_1..3.png ve deneme3.png (üçlü)
#   tools/yarisma/render.sh films/yarisma_07.js /çıktı/klasör/hizli --kare 2      → yalnız 2. kamera (hızlı deneme)
#   tools/yarisma/render.sh films/yarisma_07.js /çıktı/yakin --kare 1 --kirp 0.3,0.2,0.4,0.4  → kırpılıp 2× büyütülmüş _k1.png
#   --info: ışıkların gerçek konum/yön/gücü ve lambanın sınır kutusu günlüğe (…_N.log) yazılır
#   Ek render seçenekleri sona: ör. --width 1920 --height 1080 (varsayılan 1280×720)
set -u
F="$1"; OUT="$2"; shift 2
KARELER="1 2 3"
KIRP=""
EK=()
while [ $# -gt 0 ]; do
  case "$1" in --kare) KARELER="$2"; shift 2 ;; --kirp) KIRP="$2"; shift 2 ;; *) EK+=("$1"); shift ;; esac
done
[[ " ${EK[*]-} " == *" --width "* ]] || EK+=(--width 1280 --height 720)
cd "$(dirname "$0")/../.."
L=/tmp/yarisma_kilit; mkdir -p "$L" "$(dirname "$OUT")"
T0=$(date +%s)
while true; do
  for s in 1 2; do
    exec 9>"$L/$s"
    if flock -n 9; then
      echo "Kuyrukta bekleme: $(( $(date +%s) - T0 )) sn"
      ok=0
      for k in $KARELER; do
        timeout 600 node tools/render.mjs "$F" --frame $k -o "${OUT}_$k.png" "${EK[@]}" > "${OUT}_$k.log" 2>&1 || ok=1
        grep -iE "hata|error|\[Biçim\]" "${OUT}_$k.log" | grep -v google | sort -u | head -8
      done
      exec 9>&-
      if [ -n "$KIRP" ]; then
        IFS=, read -r kx ky kw kh <<< "$KIRP"
        for k in $KARELER; do [ -f "${OUT}_$k.png" ] && ffmpeg -v error -y -i "${OUT}_$k.png" -vf "crop=iw*$kw:ih*$kh:iw*$kx:ih*$ky,scale=iw*2:ih*2:flags=lanczos" "${OUT}_k$k.png" && echo "Kırpıldı: ${OUT}_k$k.png"; done
      fi
      grep -h "^ışık\|^nesneler" "${OUT}"_*.log 2>/dev/null | sort -u
      if [ "$KARELER" = "1 2 3" ] && [ -f "${OUT}_1.png" ] && [ -f "${OUT}_2.png" ] && [ -f "${OUT}_3.png" ]; then
        ffmpeg -v error -y -i "${OUT}_1.png" -i "${OUT}_2.png" -i "${OUT}_3.png" -filter_complex "[0][1][2]hstack=inputs=3" "${OUT}.png" && echo "Hazır: ${OUT}.png"
      else
        for k in $KARELER; do [ -f "${OUT}_$k.png" ] && echo "Hazır: ${OUT}_$k.png"; done
      fi
      exit $ok
    fi
    exec 9>&-
  done
  sleep 4
done
