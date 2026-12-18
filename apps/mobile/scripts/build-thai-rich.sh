#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export EXPO_PUBLIC_GX_BRAND=1
export T3CODE_CLERK_PUBLISHABLE_KEY="${T3CODE_CLERK_PUBLISHABLE_KEY:-pk_live_Y2xlcmsudDMuY29kZXMk}"
export T3CODE_CLERK_JWT_TEMPLATE="${T3CODE_CLERK_JWT_TEMPLATE:-t3-relay}"
export T3CODE_CLERK_CLI_OAUTH_CLIENT_ID="${T3CODE_CLERK_CLI_OAUTH_CLIENT_ID:-hzxSgY2cH10sDU2r}"
export T3CODE_RELAY_URL="${T3CODE_RELAY_URL:-https://relay.t3.codes}"
unset EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID EXPO_PUBLIC_CLERK_GOOGLE_ANDROID_CLIENT_ID
export ANDROID_HOME="$HOME/Android/Sdk" NODE_ENV=production LANG=C.UTF-8 LC_ALL=C.UTF-8 JAVA_TOOL_OPTIONS="-Duser.language=en -Duser.country=US"
rsync -a --exclude=build --exclude=.cxx --exclude=.gradle android/ android-rich/
cd android-rich
sed -i "s/com.gonamol.agyterminal/com.t3tools.t3code/;s/versionCode 5$/versionCode 33/;s/2.0.2-agy/2.5.28-th-rich/" app/build.gradle
bash ../scripts/brand-gx.sh
gxjava=app/src/main/java/com/t3tools/t3code
cp ../scripts/gx-android/{GxBrowserPackage,GxReturn}.java "$gxjava/"
sed -i '/PackageList(this).packages.apply {/a\          add(GxBrowserPackage())' "$gxjava/MainApplication.kt"
grep -q 'add(GxBrowserPackage())' "$gxjava/MainApplication.kt"
sed -i '/android:scheme="agyterm"/d' app/src/main/AndroidManifest.xml
if [[ $# == 0 ]]; then exec bash ../scripts/bundle-thai-rich.sh; fi
./gradlew "${1:-:app:assembleRelease}" ${GX_GRADLE_OFFLINE:-} -PreactNativeArchitectures="${GX_RN_ARCHS:-armeabi-v7a,arm64-v8a}" --max-workers=2
