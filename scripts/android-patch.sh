#!/usr/bin/env bash
# يضيف صلاحيات التنبيهات الدقيقة إلى مانيفست أندرويد المُولَّد
set -euo pipefail
M=android/app/src/main/AndroidManifest.xml
PERMS='    <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>\n    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"/>\n    <uses-permission android:name="android.permission.USE_EXACT_ALARM"/>\n    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED"/>\n    <uses-permission android:name="android.permission.VIBRATE"/>\n'
grep -q POST_NOTIFICATIONS "$M" || sed -i "s#</manifest>#${PERMS}</manifest>#" "$M"
grep -c "uses-permission" "$M"

# تضمين مكتبة Google Sign-In داخل التطبيق (بدونها ينهار التطبيق عند التشغيل)
V=android/variables.gradle
grep -q rgcfaIncludeGoogle "$V" || sed -i '0,/^ext {/s//ext {\n    rgcfaIncludeGoogle = true/' "$V"
grep -n rgcfaIncludeGoogle "$V"

# توقيع ثابت صريح (نفس البصمة المسجلة في Firebase) بدل مفتاح عشوائي في كل بناء
G=android/app/build.gradle
if ! grep -q "keystore/debug.keystore" "$G"; then
  sed -i '0,/^android {/s//android {\n    signingConfigs {\n        debug {\n            storeFile file("..\/..\/keystore\/debug.keystore")\n            storeType "pkcs12"\n            storePassword "android"\n            keyAlias "androiddebugkey"\n            keyPassword "android"\n        }\n    }/' "$G"
fi
sed -n 1,16p "$G"

# صوت الأذان: يُنسخ إن وُجد الملف adhan/adhan.mp3 في المستودع
if [ -f adhan/adhan.mp3 ]; then mkdir -p android/app/src/main/res/raw && cp adhan/adhan.mp3 android/app/src/main/res/raw/adhan.mp3 && echo "adhan bundled"; else echo "no adhan.mp3"; fi

# أيقونة التطبيق: تُنسخ الأيقونات الجاهزة وتُحذف أيقونة أندرويد التكيفية الافتراضية
if [ -d android-res ]; then
  cp -r android-res/mipmap-* android/app/src/main/res/
  rm -rf android/app/src/main/res/mipmap-anydpi-v26
  echo "icon installed"
fi
