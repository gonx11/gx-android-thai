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
