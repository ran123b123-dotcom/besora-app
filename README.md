# BESORA – בשורה מהיקום

אפליקציית Capacitor 7 בקובץ אחד: `www/index.html`. שש שפות: עברית, אנגלית, רוסית, ערבית, ספרדית וצרפתית.

- `www/` האפליקציה, דף הפרטיות והתנאים
- `native/` הווידג'ט (iOS ו־Android) וסקריפטים שמכינים את פרויקט הנייטיב בזמן הבנייה
- `i18n/` קובצי השפות. אחרי שינוי מריצים `python3 i18n/build.py`
- `tests/` בדיקות. מריצים `cd tests && npm install && npm test`
- `server/` שרת BESORA+ ב־Netlify
- `codemagic.yaml` בנייה לאייפון ולאנדרואיד

ההוראות המלאות: `SETUP-1.3.md`.
