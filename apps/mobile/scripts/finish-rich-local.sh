#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_ENV=production NODE_OPTIONS="--max-old-space-size=5120" ANDROID_HOME="$HOME/Android/Sdk" LANG=C.UTF-8 LC_ALL=C.UTF-8 JAVA_TOOL_OPTIONS="-Duser.language=en -Duser.country=US"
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
./gradlew :app:assembleRelease -I rich.init.gradle --offline -PreactNativeArchitectures=arm64-v8a --max-workers=2
