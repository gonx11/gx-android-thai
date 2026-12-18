# HANDOVER — GX Android Thai (T3 Code Thai MCP + Rich Generative UI)

## 1. สถานะล่าสุด

- **Repository:** `https://github.com/gonx11/gx-android-thai`
- **Base Release:** `v2.5.24-th-rich` (`versionCode 29`, commit `b9fd36934079d5ad5a32df3de24624ff02193a08`)
- **Active Branch:** `fix/gx-stability-home-stick`
- **Target Version:** `2.5.25-th-rich` (`versionCode 30`, `applicationId: com.t3tools.t3code`)
- **Workspace on `gon`:** `/home/gon/gon-server/home/projects/gx-android-thai`
- **Signing Key:** ใช้ `debug.keystore` เดิมจาก `/home/gon/.local/share/gx-android-recovery/v29/debug.keystore` (gitignored, ห้าม commit)

## 2. อุปกรณ์ทดสอบหลัก (Android Home Stick)

- **ADB Serial:** `10.195.230.216:5555` (Wi-Fi ADB)
- **Model:** `Dongle G 4K` (SEI Robotics)
- **Android / SDK:** Android 14 (SDK 34)
- **CPU ABI:** `armeabi-v7a,armeabi` (32-bit ARM)
- **Characteristics:** `tv,nosdcard` (Android TV)
- **RAM:** 1,965,504 kB (~1.9 GB total, ~810 MB available)
- **Storage:** 4.4 GB total, 3.0 GB available
- **Display:** Physical `1920x1080` (320 dpi), Override `720x1280` (280 dpi)

## 3. บั๊กที่ตรวจพบและแก้ไขแล้ว (7 รายการ)

1. **[Critical] ABI Mismatch (`arm64-v8a` only vs Home Stick `armeabi-v7a`):**
   - แก้ `apps/mobile/scripts/build-thai-rich.sh` และ `bundle-thai-rich.sh` ให้รองรับ Dual ABI `armeabi-v7a,arm64-v8a` (`GX_RN_ARCHS`) พร้อมขยับเป็น `2.5.25-th-rich` (`versionCode 30`)
2. **[Critical] Android TV Manifest & Leanback Compatibility:**
   - แก้ `apps/mobile/android/app/src/main/AndroidManifest.xml` เพิ่ม `<uses-feature>` (`touchscreen`, `leanback`, `camera`, `microphone` แบบ `required="false"`), เพิ่ม `LEANBACK_LAUNCHER` และ `android:banner="@drawable/tv_banner"`
   - แก้ `apps/mobile/scripts/brand-gx.sh` ให้สร้าง TV Banner `320x180` (`drawable/tv_banner.png`)
3. **[Critical] Forced Portrait Lock on 1080p TV (`MainActivity.kt`):**
   - `smallestScreenWidthDp` บน 1080p@320dpi เท่ากับ 540dp (< 600dp) ทำให้แอปถูกบังคับแนวตั้งบนทีวี
   - เพิ่ม `isTelevision()` ตรวจ `UI_MODE_TYPE_TELEVISION` / `FEATURE_LEANBACK` ใช้ `SCREEN_ORIENTATION_UNSPECIFIED` บน TV โดยคงพฤติกรรมเดิมบนโทรศัพท์และแท็บเล็ต
4. **[Critical] HTTP Tunnel WebSocket Reconnection & Send Resilience (`nativeWebSocket.ts`):**
   - เพิ่ม abortable Exponential Backoff พร้อม Jitter (`computeBackoffWithJitterMs` + `waitBackoff`)
   - เพิ่ม retry สำหรับ transient gateway 5xx (`502/503/504/522/524`) ใน `enqueueSend` โดยไม่ retry stalled 20s timeout เพื่อป้องกันข้อความซ้ำ
5. **[High] Hardcoded `com.android.chrome` ใน `GxBrowserPackage.java`:**
   - เพิ่ม fallback ไปยัง System Default Browser เมื่อเกิด `ActivityNotFoundException` บน Home Stick / TV ที่ไม่มี Chrome
6. **[High] Missing D-Pad Focus Ring (`RowPressable.tsx`, `RichCardView.tsx`):**
   - เพิ่ม `focusable`, `onFocus`/`onBlur` และกรอบโฟกัสสี `#54eaca` บน `RowPressable` และปุ่มลิงก์ใน `RichCardView` เพื่อควบคุมด้วยรีโมตทีวีได้ชัดเจน
7. **[Medium] `OnPreDrawListener` Leak ใน `MainActivity.kt`:**
   - เก็บ reference ของ listener เพียงตัวเดียวและถอดออกใน `onDestroy()`

## 4. ผลการตรวจสอบก่อน Build

- `pnpm --filter @t3tools/mobile typecheck` (`effect-tsgo tsrs --noEmit`): **PASS (0 errors)**
- Unit Tests (`vp test run` 8 ไฟล์หลัก: WebSocket, Recovery, RichCards, RichCardView, MCP Logic, Mobile Return, Gon Desktop, Slash Skills): **8/8 files, 64/64 tests PASS**

## 5. วิธี Build และติดตั้งบน Home Stick

```bash
cd /home/gon/gon-server/home/projects/gx-android-thai
install -m 600 /home/gon/.local/share/gx-android-recovery/v29/debug.keystore apps/mobile/android/app/debug.keystore
cd apps/mobile
bash scripts/build-thai-rich.sh
adb -s 10.195.230.216:5555 install -r android-rich/app/build/outputs/apk/release/app-release.apk
```

## 6. ไฟล์ตรวจสอบและงานที่ยังต้องทำต่อ

- ไฟล์ Log Build: `/tmp/gx-build.log`
- ไฟล์สคริปต์และผลทดสอบ Home Stick E2E: `/tmp/gx-home-stick-e2e.sh` และ `/tmp/gx-home-stick-test-report.txt`
- งานที่เหลือหลัง Build + E2E ผ่าน: ทดสอบความเสถียรระยะยาว 60 นาทีบน Home Stick จริง (เปิด/ปิดซ้ำ, ส่งข้อความต่อเนื่อง, Streaming, Rich UI, MCP/Skills/Plugins, Background/Network recovery), ตรวจ SHA-256 และ Push/PR/Release ขึ้น GitHub เมื่อได้รับการยืนยัน

---

## 7. Verified Build & Home Stick E2E Results (2026-12-17)

### Build Artifact (Universal Dual-ABI)

- **APK File**: `/tmp/GX-Thai-MCP-2.5.25-Rich-Universal.apk` (built from `apps/mobile/android-rich/app/build/outputs/apk/release/app-release.apk`)
- **Version**: `2.5.25-th-rich` (`versionCode: 30`, `minSdk: 24`, `targetSdk: 36`)
- **Application ID**: `com.t3tools.t3code` (unchanged)
- **File Size**: `159,806,720` bytes (~152.4 MB)
- **SHA-256**: `70e328bfb9ed042ba6c8495dfa8fe205081f05921a7740ee2426bf70b141c896`
- **Included Native ABIs**: `armeabi-v7a` (32-bit Home Stick) + `arm64-v8a` (64-bit phones/tablets)
- **Signature Verification (`apksigner verify --verbose --print-certs`)**: `Verifies` (APK Signature Scheme v2, 1 signer, existing keystore cert SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`)
- **Gradle Result**: `BUILD SUCCESSFUL in 18m 31s` (`1226 actionable tasks: 69 executed, 1157 up-to-date`; `lintVital` skipped on 7.5 GiB build host to avoid OOM)

### Pre-Build Automated Checks

- `pnpm --filter @t3tools/mobile typecheck`: **PASS** (0 errors)
- `pnpm vp test run` (8 core test files covering WebSocket recovery, RichCardView, MCP settings, mobile return, desktop, slash skill search): **PASS** (8/8 files, 64/64 tests)

### Home Stick On-Device Verification (`10.195.230.216:5555` — SEI Robotics `Dongle G 4K`, Android 14 / SDK 34, `armeabi-v7a`, 2 GB RAM)

- **Install (`adb -s 10.195.230.216:5555 install -r`)**: `Performing Streamed Install` → `Success`
- **Cold Launch**: `Status: ok`, `TotalTime: 9086ms`
- **Warm Launch**: `Status: ok`, `TotalTime: 143ms`
- **Hot Resume (Background → Foreground)**: `Status: ok`, `TotalTime: 114ms`
- **Crash Buffer (`logcat -d -b crash`)**: **0 crashes**; `*:E` filtered for `t3code|ReactNativeJS|AndroidRuntime|FATAL`: **0 errors**
- **Memory (`dumpsys meminfo com.t3tools.t3code`)**:
  - Cold launch: `TOTAL PSS: 188,689 KB` (~184 MB), `Private Dirty: 108,960 KB`
  - Post-Settings & Resume: `TOTAL PSS: 212,692 KB` (~208 MB), `Private Dirty: 63,684 KB`, `TOTAL RSS: 286,808 KB`
- **Graphics (`dumpsys gfxinfo com.t3tools.t3code`)**: `50th percentile: 20ms`, `50th GPU: 4ms`, `99th GPU: 8ms` (initial cold-start frames included JS init)
- **D-Pad & TV UI (`uiautomator dump` + `input keyevent 19/20/21/22/23/4`)**:
  - Main screen renders Thai UI cleanly (`GX`, `ค้นหาการสนทนา`, `เพิ่มสภาพแวดล้อม`, tabs `แชท`, `Pulls`, `การใช้งาน`, `ตั้งค่า`)
  - Settings screen renders all Thai rows (`สภาพแวดล้อม`, `ทั่วไป`, `รูปลักษณ์`, `แถวเธรด`, `แชท`, `แถบนำทาง`, `คีย์บอร์ด`, `เสียง`, `ผู้ให้บริการ`, `MCP และปลั๊กอิน`) with `focusable=true` for D-Pad remote navigation
- **Evidence Files on Host `gon`**: `/tmp/gx-home-stick-test-report.txt`, `/tmp/home-stick-launch.png`, `/tmp/home-stick-dpad.png`, `/tmp/home-stick-settings.png`, `/tmp/gx-window.xml`, `/tmp/gx-settings.xml`

### Pending (Awaiting User Approval)

1. **60-minute continuous stability soak test** on Home Stick (`10.195.230.216:5555`) + live server environment pairing (currently `สภาพแวดล้อม: 0` on fresh Home Stick install, so live WebSocket sync & live MCP/CapCut server round-trip require adding the user's server environment).
2. **GitHub Push / PR / Release `v2.5.25-th-rich`**: Branch `fix/gx-stability-home-stick` is committed locally only; awaiting explicit user approval before `git push` or `gh release create`.

---

## 8. Verified Micro-interactions (`/Skills/12`) & Build `v2.5.26-th-rich` (`versionCode 31`, 2026-12-18)

### Micro-interactions Applied (`/notion/Skills/12`)

- **Shared Helpers**: `apps/mobile/src/lib/microInteractions.logic.ts`, `apps/mobile/src/lib/microInteractions.ts`, and `apps/mobile/src/lib/microInteractions.logic.test.ts` (D-Pad `#54eaca` focus ring style, async double-tap in-flight guard, hold-to-confirm progress clamp, badge bump predicate, lazy `triggerHapticSafe`).
- **Verified Copy Feedback**: `apps/mobile/src/lib/copyTextWithHaptic.ts` + `apps/mobile/src/features/threads/CopyTextButton.tsx` (await clipboard write before haptic, in-flight guard, TalkBack announcement, checkmark scale animation with `ReduceMotion.System`, D-Pad focus ring).
- **Core UI Controls**: `RowPressable.tsx`, `Button.tsx`, `Button.android.tsx`, `Chip.tsx`, `SecretRevealButton.tsx`, `NativeSwitch.android.tsx`, `NumberField.android.tsx` (press feedback, focus rings, double-tap guards, TalkBack `adjustable` increment/decrement actions).
- **New UI Primitives**: `Skeleton.tsx` (`SkeletonBlock`, `SkeletonRowList`), `AnimatedCountBadge.tsx`, and `HoldToConfirmButton.tsx` (900ms hold progress + accessible dialog fallback).
- **MCP & Plugins Screen**: `SettingsMcpRouteScreen.tsx`, `mcp-settings.logic.ts`, `SettingsProviderRow.tsx`, `GonDesktopButton.tsx` (pull-to-refresh + button fallback, skeleton loading, optimistic switch toggles with rollback, copy button, hold-to-confirm server removal, reversible Undo toast when no redacted secrets exist, inline field validation).
- **Rich Cards & Thread List**: `RichCardView.tsx`, `ThreadListSelectionBar.tsx`, `thread-list-v2-items.tsx` (image loading placeholders, D-Pad focus rings on cards/tables/charts, selection badge bump, `primarySwipeAction` accessibility action).

### Pre-Build Verification

- `pnpm --filter @t3tools/mobile typecheck`: **PASS** (0 errors)
- `pnpm vp lint`: **PASS** (0 warnings / 0 errors across 21 new/core files; 0 issues in edited sections of remaining 3 files)
- `pnpm vp test run` (10 unit & React test files): **PASS** (10/10 files, 68/68 tests)
- `reactCompilerCoverage.test.ts` (all modified & new source files): **PASS**

### Build Artifact & On-Device Smoke Verification

- **APK File**: `/tmp/GX-Thai-MCP-2.5.26-Rich-Universal.apk` (`159,843,224` bytes)
- **Version**: `2.5.26-th-rich` (`versionCode: 31`, `minSdk: 24`, `targetSdk: 36`)
- **SHA-256**: `d0968f5dea96c0cab087202b8afadf71cb7abab8ba90341289e0afa891fa1e31`
- **Included ABIs**: `armeabi-v7a` + `arm64-v8a`
- **Signature (`apksigner verify`)**: `Verifies` (v2 scheme, cert SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`)
- **Gradle Result**: `BUILD SUCCESSFUL in 1h 14m 21s`
- **Device Test (`24075RP89G`, USB ADB `210017af7d85`)**: `adb install -r` `Success` (`2.5.24-th-rich` `29` → `2.5.26-th-rich` `31`), Cold Launch `5363ms`, `PID 14968`, 0 crashes / 0 fatal JS errors.

---

## 9. ตำแหน่งเก็บกุญแจเซ็นแอปและการกู้คืน (Signing Keys & Recovery Vault)

> **หมายเหตุสำหรับเอเจนต์/ผู้พัฒนาที่จะเข้ามาทำต่อ:** โฟลเดอร์โปรเจกต์บนเครื่อง `/home/gon/gon-server/home/projects/gx-android-thai` ถูกลบทำความสะอาดหลังปล่อยรุ่น `v2.5.26-th-rich` แล้ว ให้ clone จาก `https://github.com/gonx11/gx-android-thai` (สาขา `main`) ใหม่เมื่อต้องการทำงานต่อ

1. **Private Vault Repo (กู้คืนลงเครื่องได้):** `https://github.com/gonx11/gx-android-keys` (Private)
   - ไฟล์เข้ารหัส: `gx-android-v29-keys.tar.gz.cms` (บรรจุ `v29/debug.keystore`, `v29/archive.agekey`, `v29/KEYS-SHA256SUMS.txt`, `v29/METADATA.txt`)
   - เข้ารหัสด้วย OpenSSL CMS (`AES-256-GCM` + `RSA-OAEP/SHA-256`) สำหรับผู้รับ `CN=GON Workspace Recovery 2026-12-15` (`RECIPIENT.pem`)
   - Ciphertext SHA-256: `48ee258dac0ddf8b3a1953a2e113daadd771f34a5941c15ab2fb47018e77013b`
   - ใช้ร่วมกับไฟล์ Private Recovery Key (`GON_WORKSPACE_RECOVERY_2026-12-15.pem`) ที่ผู้ใช้นำเก็บไว้นอก GitHub:

   ```bash
   sha256sum -c SHA256SUMS.txt
   (
     umask 077
     mkdir -p ~/.local/share/gx-android-recovery
     openssl cms -decrypt -binary -inform DER \
       -inkey /path/to/GON_WORKSPACE_RECOVERY_2026-12-15.pem \
       -in gx-android-v29-keys.tar.gz.cms \
       | tar -xzf - -C ~/.local/share/gx-android-recovery
     cd ~/.local/share/gx-android-recovery && sha256sum -c v29/KEYS-SHA256SUMS.txt
   )
   ```

2. **GitHub Actions Secrets (ใช้ใน CI ของ `gonx11/gx-android-thai`):**
   - `GX_ANDROID_KEYSTORE_B64` (base64 ของ `debug.keystore`)
   - `GX_ARCHIVE_AGEKEY` (คีย์จาก `archive.agekey`)

3. **ตำแหน่งสำรองบนเครื่องหลัก (ถ้ายังไม่ได้ลบ):**
   - `/home/gon/.local/share/gx-android-recovery/v29/debug.keystore`
   - `/home/gon/.local/share/gx-android-recovery/v29/archive.agekey`

---

## 10. T3 Connect / Google Sign-In & 2,000 MB Limit — Release `v2.5.28-th-rich` (`versionCode 33`, 2026-12-18)

- **T3 Connect / Clerk Public Config (`build-thai-rich.sh` & `bundle-thai-rich.sh`):**
  - ตั้งค่า `T3CODE_CLERK_PUBLISHABLE_KEY=pk_live_Y2xlcmsudDMuY29kZXMk`, `T3CODE_CLERK_JWT_TEMPLATE=t3-relay`, `T3CODE_CLERK_CLI_OAUTH_CLIENT_ID=hzxSgY2cH10sDU2r`, และ `T3CODE_RELAY_URL=https://relay.t3.codes` พร้อม `unset EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID EXPO_PUBLIC_CLERK_GOOGLE_ANDROID_CLIENT_ID` เพื่อให้ Google Sign-In ทำงานผ่าน Browser/Custom Tabs (`clerk://com.t3tools.t3code.callback`) ได้บน APK ที่เซ็นด้วย `debug.keystore`
- **Auth & First-Launch UI Improvements:**
  - `CloudAuthProvider.tsx` + `cloudAccountService.ts`: ใช้ `@clerk/expo/resource-cache` (`__experimental_resourceCache`) และกัน `client_DUMMY_ID` เมื่อเปิดแอปแบบออฟไลน์
  - `SettingsAuthRouteScreen.tsx`: ปิดหน้า Auth อัตโนมัติทันทีหลังล็อกอินหรือออกจากระบบสำเร็จ (`shownSignedIn`)
  - `HomeRouteScreen.tsx` & `HomeScreen.tsx`: แสดงปุ่มเข้าสู่ระบบ T3 Connect / Google (`Sign in to T3 Connect`) บนหน้าแรกเมื่อยังไม่มีการเชื่อมต่อ
  - `ConnectionsNewRouteScreen.tsx`: ย้าย `T3ConnectSection` ขึ้นมาด้านบนสุดของหน้า Add environment
- **Attachment Size Limit (`v2.5.27-th-rich` → `v2.5.28-th-rich`):** `PROVIDER_SEND_TURN_MAX_FILE_BYTES = 2000 * 1024 * 1024` (2,000 MB)
- **Verification & Device Test (`SM-S721B`, USB ADB `R5CX9223GYL`, Android 17 / SDK 37):**
  - `pnpm --filter @t3tools/mobile typecheck`, `vp lint` (0 warnings/errors), `vp test run` (3/3 files, 10/10 tests), `reactCompilerCoverage.test.ts`: **PASS**
  - Embedded `assets/app.config` verified inside APK (`clerk` + `relay` present), Dual-ABI (`armeabi-v7a`, `arm64-v8a`), `apksigner verify`: **Verifies**, SHA-256: `9eed2fa3e0329f3e12b69f032c038ed07b7ef43529c1d18793501ceb6c089370`
  - Samsung `R5CX9223GYL`: ถอนการติดตั้งตัวทางการ Play Store `2.6.2` (`866`) → ติดตั้ง `2.5.28-th-rich` (`33`) สำเร็จ, Cold Launch `1507ms`, 0 crashes, และทดสอบล็อกอิน Clerk Google Sign-In (`Gon Amol` + `T3 Connect` profile) สำเร็จจริงบนเครื่อง
