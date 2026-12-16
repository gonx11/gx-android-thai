# GX Android ภาษาไทย รุ่น 29

สำรองจาก T3 Code Thai v2 สาขา `t3-thai-v2` บนฐาน pingdotgg/t3code ที่ `247dbcafd1b69a92664cde3e21d249b687e0a8b8` รวมงานในเครื่องที่ยังไม่ได้คอมมิต

- โค้ดล่าสุดเปิดจากสาขา main ได้ทันที รวมไฟล์ Android ที่ใช้สร้างรุ่นนี้
- ไฟล์ติดตั้งอยู่ที่ [Release 2.5.24-th-rich](https://github.com/gonx11/gx-android-thai/releases/tag/v2.5.24-th-rich) ใช้ SHA-256 ตรวจด้วย SHA256SUMS.txt
- โค้ดต้นทางส่วน workflow เก็บใน GX-workflows-disabled เพื่อป้องกันการรันตอนกู้คืน
- กุญแจเซ็นไฟล์จริงเก็บแยกต่างหาก ห้ามคอมมิต อุปกรณ์ที่ใช้รุ่นเดิมต้องใช้กุญแจเดิมสำหรับอัปเดต
- ไฟล์ข้อมูลจำลองบางไฟล์สำหรับทดสอบใบรับรองของต้นทางอยู่ในประวัติ Git เดิมที่เข้ารหัส
- ไม่รวม node_modules ผลลัพธ์ Gradle ชั่วคราว ฐานข้อมูลผู้ใช้ และข้อมูลเข้าสู่ระบบ

## กู้ข้อมูลเพิ่มเติม

ดาวน์โหลดไฟล์จาก Release ไปไว้ในไดเรกทอรีว่าง ตรวจสอบ checksum ก่อน ใช้ age และ zstd บน Linux เก็บ archive.agekey จากชุดกู้คืนไว้ที่ปลอดภัยและตั้งค่า RECOVERY ให้ชี้ไปยังไดเรกทอรีที่เก็บกุญแจ

```bash
sha256sum -c SHA256SUMS.txt
mkdir -p history releases original
age -d -i "$RECOVERY/archive.agekey" android-history.tar.zst.age | zstd -d --long=28 | tar -xf - -C history
age -d -i "$RECOVERY/archive.agekey" gx-releases.tar.zst.age | zstd -d | tar -xf - -C releases
age -d -i "$RECOVERY/archive.agekey" git-checkpoints.tar.zst.age | zstd -d | tar -xf - -C original
```

`history` เก็บ APK รุ่นก่อนหน้า และ `releases` เก็บชุดปล่อย แพตช์และผลทดสอบเดิม ห้ามรันสคริปต์ภายในโดยอัตโนมัติ

## คืนสถานะ working tree เดิมพร้อม checkpoint

ใช้โฟลเดอร์ original ที่แยกไว้ ห้ามแตกทับ .git ของ clone ที่ใช้งานอยู่ ตั้งค่า GX ให้ชี้ไปยัง clone ของคลังนี้

```bash
git -C original config core.repositoryformatversion 0
git -C original config core.bare false
git -C original checkout-index -a
rsync -a --exclude='/.git/' --exclude='/GX-RESTORE.md' --exclude='/GX-workflows-disabled/' "$GX/" original/
git -C original status --short
git -C original for-each-ref refs/t3 --format='%(refname)' | wc -l
```

## สร้าง APK

เตรียม Node และ pnpm ตาม package.json รวมถึง JDK และ Android SDK ตามโปรเจกต์ ติดตั้ง dependencies และเตรียม Gradle cache สำหรับโหมด offline ของสคริปต์เดิมก่อนสร้าง ห้ามเปลี่ยน signing key

```bash
cd original
install -m 600 "$RECOVERY/debug.keystore" apps/mobile/android/app/debug.keystore
cd apps/mobile
bash scripts/build-thai-rich.sh
```
