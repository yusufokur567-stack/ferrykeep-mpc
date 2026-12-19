# تثبيت Ferrykeep MPC

[العودة إلى الدليل الرئيسي](../README.md)

## تثبيت إضافة Chrome

1. اختر **Code → Download ZIP** في GitHub، ثم فك ضغط الملف.
2. افتح `chrome://extensions` في Chrome وفعّل **وضع المطوّر**.
3. انقر على خيار تحميل إضافة غير مضغوطة، ثم اختر المجلد `extension`.
4. افتح محادثة في ChatGPT أو Claude أو Gemini. انقر على **Ferrykeep MPC** واختر الواجهة المقصودة، ثم راجع المسودة قبل إرسالها.

لا يحتاج الاستخدام المحلي إلى حساب أو خادم. تظهر واجهة الإضافة حاليًا باللغة التركية. يفتح **Proje kaydı** سجلات المشروع، ويفتح **Proje hafızası** ذاكرته، ويفتح **Ortak MCP hafızası** إعدادات النشر.

## اختياري: مشاركة ذاكرة المشروع

1. اتبع [دليل إعداد الخادم](../README.md#optional-shared-project-memory) لتشغيل خادم HTTPS خاص بك على Cloudflare Workers.
   شغّل `npm ci` من المجلد الجذري للمستودع. انسخ `wrangler.example.toml` إلى `wrangler.toml` واضبط اسم Worker وعنوان HTTPS الخاص به. أنشئ ملف الأسرار خارج المستودع حسب الدليل الرئيسي، ثم شغّل `npx wrangler login` و`npx wrangler deploy --strict --secrets-file /path/to/private/secrets.json`.
2. افتح المسار `/account` على خادمك وأنشئ حسابًا. احفظ مفتاح تسجيل الدخول ثم أنشئ مشروعًا واحفظ مفتاح نشره ومفتاح تفويض الموصل.
3. في إضافة Chrome، افتح **Proje hafızası → Ortak MCP hafızası**. أدخل عنوان HTTPS ومفتاح النشر، ثم انشر المشروع المحلي.
4. أضف موصل OAuth مخصصًا في ChatGPT أو Claude أو Gemini باستخدام العنوان `https://YOUR-HOST/mcp`. اختر التسجيل الديناميكي عند الطلب. أدخل مفتاح تفويض المشروع فقط في صفحة الموافقة الخاصة بـ Ferrykeep.
5. في محادثة جديدة، اطلب من المساعد قراءة القرار الحالي أو العثور على ملف محفوظ. يقتصر الإذن على قراءة المشروع المحدد.
