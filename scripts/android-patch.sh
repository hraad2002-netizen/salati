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
