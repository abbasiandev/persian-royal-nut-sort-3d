# Google Play Competitive Intelligence & Feature Teardown Report
**Generated from real-time scraping of 19 top games in the Nut & Screw Sort category.**

---

## ۱. جدول عملکرد و آمار بازی‌های بررسی‌شده (Market Leaderboard)

| عنوان بازی (Title) | شناسه پکیج (Package ID) | تعداد نصب (Installs) | امتیاز (Score) | تعداد آرا |
| :--- | :--- | :--- | :--- | :--- |
| **Nuts Bolt Sort - Screw 3D** | `game.nuts.nutsort.watersort.color.puzzles` | 1,000,000+ | **5.0 ⭐** | 36,170 |
| **Nuts Color Sort: Sorting Games** | `nuts.sort.nut.bolts.color.sorting.screw.puzzle.games` | 1,000,000+ | **4.9 ⭐** | 59,754 |
| **Nut Sort Puzzle - Color Sort** | `nuts.sort.bolts.nut.color.game.free.screw.puzzle` | 10,000,000+ | **4.9 ⭐** | 120,108 |
| **Screw Sort Puzzle: Pin Jam 3D** | `screw.puzzle.match3.brain.puzz` | 10,000,000+ | **4.8 ⭐** | 141,314 |
| **Nut Sort Puzzle: Color Sorting** | `com.FelicityGames.NutSortColorSortingPuzzle` | 100,000+ | **4.8 ⭐** | 9,972 |
| **Nut Puzzle - Nut Sort Games** | `color.bolts.sorting.nuts.sort` | 1,000,000+ | **4.8 ⭐** | 39,492 |
| **Screw Bolts 3D** | `screw.puzzle.sort.nuts.bolts.unscrew.pin.jam.out.unlock.color` | 1,000,000+ | **4.7 ⭐** | 16,059 |
| **Screwzle 3D: Screw Puzzle** | `com.ig.secret.screw` | 1,000,000+ | **4.7 ⭐** | 42,414 |
| **Screw Out 3D: Nut Sort Jam** | `net.happywit.screw.out.jam` | 5,000,000+ | **4.7 ⭐** | 265,246 |
| **Water Sort Puzzle** | `com.gma.water.sort.puzzle` | 100,000,000+ | **4.6 ⭐** | 1,344,484 |
| **Screw Color: Nut Sort** | `com.screw.color.nut.sort6` | 100,000+ | **4.5 ⭐** | 8,139 |
| **Screwdom 3D** | `com.ig.screwdom` | 10,000,000+ | **4.5 ⭐** | 357,517 |
| **Nut Sort Blast: Color Puzzle** | `com.tatemgames.nutsort` | 100,000+ | **4.5 ⭐** | 2,648 |
| **Screw World 3D - Bolt Puzzle** | `games.screw.world` | 10,000+ | **4.3 ⭐** | 262 |
| **Screw Sort Puzzle 3D** | `com.nvg.screw.sort3d.puzzle` | 1,000+ | **3.8 ⭐** | 20 |
| **Nut Bolt Color Sort** | `com.geda.color.nutbolt` | 10,000+ | **3.8 ⭐** | 39 |
| **Nut Sort: Color Puzzle** | `com.jjt.nutsort` | 1,000+ | **N/A** | 0 |
| **Screwbie: Screw Puzzle 3D** | `com.krates.screwbie` | 50+ | **N/A** | 0 |
| **Nut Sort: Color Puzzle** | `com.kunhargames.nutsort` | 500+ | **N/A** | 0 |

---

## ۲. تحلیل بزرگ‌ترین شکایات و نقاط ضعف بازی‌ها (User Pain Points & Gaps)

تحلیل عمیق نظرات منفی نشان می‌دهد که عمده نارضایتی‌های کاربران به دلایل زیر است:

1. **تبلیغات اجباری و تهاجمی (399 بار تکرار)**:
   - کاربران از نمایش تبلیغات ۵ تا ۳۰ ثانیه‌ای پس از هر ۲ حرکت یا هر مرحله به‌شدت عصبانی هستند.
   - *راهکار ما*: بازی کاملاً بدون وقفه تبلیغاتی، متمرکز بر لذت پیوسته گیم‌پلی.

2. **مراحل دست‌کاری‌شده و غیرقابل‌حل بدون بوستر (196 بار تکرار)**:
   - بازی‌های تجاری عمداً مراحلی طراحی می‌کنند که بازیکن را مجبور به پرداخت درون‌برنامه‌ای برای خرید پیچ اضافه کند.
   - *راهکار ما*: تضمین ۱۰۰٪ حل‌پذیری با حل‌کننده قطعی A*/BFS و اثبات ریاضی مسیر برنده.

3. **مراحل تکراری و بی‌روح (77 بار تکرار)**:
   - بازیکنان شکایت دارند که پس از مرحله ۵۰، مراحل دقیقاً تکرار می‌شوند و هیچ تنوعی ندارند.
   - *راهکار ما*: **موتور تولید مراحل بی‌نهایت پویا (Procedural Infinite Levels)** با لایه‌های معماهای جدید و تنوع بی‌مرز.

4. **کنترل‌های سفت و کند (31 بار تکرار)**:
   - لمس ناپایدار، افت فریم در گوشی‌های مختلف و انتقال خسته‌کننده تک‌به‌تک مهره‌ها.
   - *راهکار ما*: جابجایی دسته‌ای (Batch Moves) با انیمیشن روان ۶۰ تا ۱۲۰ فریم بر ثانیه در رزولوشن 4K رتینا.

---

## ۳. ترندهای پیروز و عوامل جذابیت (Winning Trends)

تحلیل نظرات ۵ ستاره عوامل زیر را مهم‌ترین محرک‌های لذت بازیکنان معرفی می‌کند:
1. **افکت صوتی و آرامش ASMR (85 اشاره مثبت)**: صدای کلیک و صدای پیچش فلز بیشترین حس رضایت حسی را ایجاد می‌کند.
2. **رنگ‌بندی درخشان و جلوه بصری پاکیزه (133 اشاره)**: تمایز رنگ‌ها و درخشش متریال‌های سه‌بعدی.
3. **به چالش کشیدن ذهن و پازل منطقی (172 اشاره)**.

---

## ۴. دستورالعمل ارتقای کیفی بازی «مهره‌چین سلطنتی پارسی»
بر اساس این داده‌ها، بازی به سطح کیفی نهایی زیر ارتقا می‌یابد:
- **بالاترین کیفیت رزولوشن (Retina 4K / High DPI)** با بافت‌های PBR، شیدر انعکاس فلزی آنیزوتروپیک و نورپردازی استودیویی پرتوهای خورشید.
- **موتور تولید مراحل بی‌نهایت (Infinite Levels)** از مرحله ۱ تا مرحله ۱۰۰۰+ با هوش ریاضی حل‌کننده.
- **صداگذاری سه‌بعدی ASMR و لرزش لمسی (Haptic)** برای هر چرخش و فرود مهره.
