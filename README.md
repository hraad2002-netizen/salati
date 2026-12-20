# صلاتي

تطبيق ويب عربي: أوقات الصلاة (الجعفري)، تتبع الصلوات والاستمرار، نهج البلاغة، الأدعية والزيارات، التسبيح، التقويم الهجري، القضاء، الإحصائيات.

## التشغيل محلياً
cd public && python3 -m http.server 8000

## النشر على Firebase Hosting
npm i -g firebase-tools
firebase login
firebase init hosting   # اختر المشروع، المجلد: public، لا تستبدل index.html
firebase deploy

## ملاحظات
- المزامنة وحفظ الصورة تعتمدان على واجهات Claude، فلا تعملان خارجها. الباقي يعمل ببيانات المتصفح المحلية.
- مصادر النصوص: نهج البلاغة (طبعة محمد عبده عبر OpenITI)، الأدعية (مفاتيح الجنان، OpenShiaLib). راجع تراخيصها قبل النشر العلني.

## المجموعات (Firebase)
1. أنشئ مشروعاً في Firebase Console.
2. Build ← Authentication ← فعّل مزوّد **Google**، وأضف نطاق موقعك في Authorized domains.
3. Build ← Firestore Database ← أنشئ قاعدة بيانات.
4. إعدادات المشروع ← أضف تطبيق **ويب** وانسخ `firebaseConfig` إلى `public/firebase-config.js`.
5. انشر القواعد والموقع: `firebase deploy --only firestore:rules,hosting`

بنية البيانات: `groups/{gid}` (الاسم، الرمز، الأعضاء)، و`groups/{gid}/status/{uid}` (صلوات اليوم والأسبوع والاستمرار)، و`groups/{gid}/nudges/*` (التذكيرات)، و`codes/{code}` (رمز الانضمام). القواعد في `firestore.rules`.
