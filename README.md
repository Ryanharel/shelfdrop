# ShelfDrop AI — מערכת Vision AI להפיכת תמונות מדף לקטלוג חנות

אפליקציית Web היברידית שמקבלת תמונות מדפים, מזהה וחותכת כל מוצר בנפרד באמצעות **YOLO-World (Open-Vocabulary Object Detection)**, מאחדת כפילויות, קוראת מותגים ותוויות מחיר (**RapidOCR** או **Gemini Vision**), מחפשת אוטומטית ברשת תמונות קטלוג ומידע (**Open Beauty Facts + DuckDuckGo**), ומייצאת ישירות ל-**Shopify CSV**, **WooCommerce CSV**, **Excel**, ול**חנות חברתית ודפי מוצר לשיתוף מהיר**.

## הפעלה מהירה (Windows PowerShell)

```powershell
cd C:\Users\Yair\.gemini\antigravity\scratch\shelf-to-store
.\start.ps1
```

ולאחר מכן פתחו בדפדפן:
- `http://127.0.0.1:8000`

## שדרוג לזיהוי היברידי עם Gemini Vision
אפשר להזין מפתח `GEMINI_API_KEY` ישירות דרך כפתור **הגדרות / Gemini API** בפינה השמאלית העליונה של האפליקציה, או להוסיף קובץ `backend/.env`:
```env
GEMINI_API_KEY=your_key_here
```

## מבנה הפרויקט
- `backend/app/detector.py` — זיהוי אובייקטים מרובה-רזולוציות (`YOLO-World`), מיון לפי שורות מדף, איחוד כפילויות וחיתוך תמונות סטודיו
- `backend/app/vision_ai.py` — OCR מקומי (`RapidOCR`) לקריאת אריזות ותוויות מחיר + שדרוג היברידי ל-`Gemini Vision`
- `backend/app/enricher.py` — חיפוש מוצרים ותמונות קטלוג ברשת + יצירת פוסטים לטיקטוק ואינסטגרם
- `backend/app/exporter.py` — ייצוא קבצי `Shopify CSV`, `WooCommerce CSV`, ו-`Excel CSV`
- `frontend/` — ממשק `React + TypeScript + Tailwind` בעברית RTL
