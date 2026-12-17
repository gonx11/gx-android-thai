#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
res=android-rich/app/src/main/res
test -f "$res/values/strings.xml"
# Generate density-specific launcher assets only in the Thai release tree.
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
sed '/id="tile"/d;s/translate(128 364.8) scale(.512)/translate(232 404.67) scale(.373333)/' assets/gx/gx.svg >"$tmp/front.svg"
sed 's/fill="url(#ink)"/fill="#ffffff"/' "$tmp/front.svg" >"$tmp/mono.svg"
render(){
  ffmpeg -nostdin -hide_banner -loglevel error -threads 1 -i "$1" -vf "scale=$2:$2:flags=lanczos,format=rgba" -filter_threads 1 -threads 1 -frames:v 1 -y "$3"
}
render assets/gx/mascot.webp 384 assets/gx/gx.png
# Keep the face and lettering inside the launcher mask.
ffmpeg -nostdin -hide_banner -loglevel error -threads 1 -i assets/gx/mascot.webp -vf "scale=600:600:flags=lanczos,pad=1024:1024:212:212:color=0x001e6b" -filter_threads 1 -threads 1 -frames:v 1 -y "$tmp/adaptive.png"
ffmpeg -nostdin -hide_banner -loglevel error -threads 1 -i assets/gx/mascot.webp -vf "format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(hypot(X-W/2,Y-H/2),W/2),255,0)'" -filter_threads 1 -threads 1 -frames:v 1 -y "$tmp/circle.png"
for spec in mdpi:48:108 hdpi:72:162 xhdpi:96:216 xxhdpi:144:324 xxxhdpi:192:432;do
  IFS=: read -r density icon foreground <<<"$spec"
  dir="$res/mipmap-$density"
  render assets/gx/mascot.webp "$icon" "$dir/shortcut_icon.png"
  render "$tmp/circle.png" "$icon" "$dir/shortcut_icon_round.png"
  render "$tmp/adaptive.png" "$foreground" "$dir/shortcut_icon_foreground.png"
  for kind in icon round foreground monochrome; do
    case "$kind" in
      icon) dest=ic_launcher; from=shortcut_icon ;;
      round) dest=ic_launcher_round; from=shortcut_icon_round ;;
      foreground) dest=ic_launcher_foreground; from=shortcut_icon_foreground ;;
      monochrome) dest=ic_launcher_monochrome; from=mono; render "$tmp/mono.svg" "$foreground" "$tmp/mono.png";;
    esac
    input="$dir/$from.png"
    if [[ $from == mono ]];then input="$tmp/mono.png";fi
    ffmpeg -nostdin -hide_banner -loglevel error -threads 1 -i "$input" -c:v libwebp -lossless 1 -threads 1 -y "$dir/$dest.webp"
  done
done
sed -i -E 's#(<string name="app_name">)[^<]*#\1GX#' "$res/values/strings.xml"
sed -i -E 's|(<color name="(iconBackground\|shortcut_icon_background_color\|splashscreen_background)">)[^<]*|\1#001e6b|' "$res/values/colors.xml"
cat >"$res/drawable/splashscreen_logo.xml" <<'XML'
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@mipmap/ic_launcher_foreground" android:gravity="center"/>
</layer-list>
XML
# Generate 320x180 Android TV Leanback banner
mkdir -p "$res/drawable"
ffmpeg -nostdin -hide_banner -loglevel error -threads 1 -i assets/gx/mascot.webp -vf "scale=140:140:flags=lanczos,pad=320:180:90:20:color=0x001e6b" -filter_threads 1 -threads 1 -frames:v 1 -y "$res/drawable/tv_banner.png"
