#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_ENV=production NODE_OPTIONS="--max-old-space-size=5120" ANDROID_HOME="$HOME/Android/Sdk" LANG=C.UTF-8 LC_ALL=C.UTF-8 JAVA_TOOL_OPTIONS="-Duser.language=en -Duser.country=US"
export T3CODE_CLERK_PUBLISHABLE_KEY="${T3CODE_CLERK_PUBLISHABLE_KEY:-pk_live_Y2xlcmsudDMuY29kZXMk}"
export T3CODE_CLERK_JWT_TEMPLATE="${T3CODE_CLERK_JWT_TEMPLATE:-t3-relay}"
export T3CODE_CLERK_CLI_OAUTH_CLIENT_ID="${T3CODE_CLERK_CLI_OAUTH_CLIENT_ID:-hzxSgY2cH10sDU2r}"
export T3CODE_RELAY_URL="${T3CODE_RELAY_URL:-https://relay.t3.codes}"
unset EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID EXPO_PUBLIC_CLERK_GOOGLE_ANDROID_CLIENT_ID
out="$PWD/android-rich/app/build/generated"
dest="$out/assets/react/release/index.android.bundle"
mkdir -p "$(dirname "$dest")" "$out/res/react/release"
cli="$(node -p "require.resolve('@expo/cli',{paths:[require.resolve('expo/package.json')]})")"
compiler="$(node -p "require.resolve('hermes-compiler/package.json',{paths:[require.resolve('react-native/package.json')]})")"
node "$cli" export:embed --platform android --dev false --entry-file "$PWD/index.ts" --bundle-output "$dest" --assets-dest "$out/res/react/release" --minify false --max-workers 1
test -s "$dest"
grep -aq 'T3ThaiRichCards/1.0' "$dest"
"$(dirname "$compiler")/hermesc/linux64-bin/hermesc" -O -emit-binary -out "$dest.hbc" "$dest"
test -s "$dest.hbc"
mv "$dest.hbc" "$dest"
cd android-rich
mkdir -p .rich-ready
cp app/build/generated/assets/react/release/index.android.bundle .rich-ready/
rsync -a app/build/generated/res/react/release/ .rich-ready/res/
cat >rich.init.gradle <<'GRADLE'
gradle.projectsEvaluated {
 def app = gradle.rootProject.findProject(':app')
 if (app != null && new File(gradle.rootProject.projectDir,'.rich-ready/index.android.bundle').isFile()) {
   def task = app.tasks.findByName('createBundleReleaseJsAndAssets')
   if(task != null){
     task.setActions([])
     task.inputs.dir(new File(gradle.rootProject.projectDir,'.rich-ready'))
     task.doLast {
       def ready = new File(app.rootProject.projectDir,'.rich-ready')
       app.copy { from new File(ready,'index.android.bundle'); into new File(app.projectDir,'build/generated/assets/react/release') }
       app.copy { from new File(ready,'res'); into new File(app.projectDir,'build/generated/res/react/release') }
     }
   }
 }
}
GRADLE
./gradlew :app:assembleRelease -I rich.init.gradle ${GX_GRADLE_OFFLINE:-} -PreactNativeArchitectures="${GX_RN_ARCHS:-armeabi-v7a,arm64-v8a}" --max-workers=2 --no-daemon -Dorg.gradle.daemon.registry.base="$PWD/.gradle/gx-daemon"
