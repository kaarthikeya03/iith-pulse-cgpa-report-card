# IITH CGPA Report Card (Chrome extension)

Unofficial Chrome extension for IIT Hyderabad students. Reads your grades from the Pulse portal and makes a report card with your CGPA, SGPA for each semester and course counts.

Everything stays in your browser. Nothing is sent anywhere.

> Not affiliated with or endorsed by IIT Hyderabad. Always check against your official grade card.

## Install (one time)
1. Clone this repository (or) Download the zip file.
2. Open `chrome://extensions` in Chrome (works in Edge/Brave too).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `iith-cgpa-report-card` folder.
5. Pin the orange **GPA** icon to the toolbar (puzzle-piece icon → pin).

## Use
1. Log in to the IITH portal and open the page that shows your grades. Show all semesters if the page lets you.
2. Click the **GPA** toolbar icon.
3. A new tab opens with your report card: CGPA, SGPA for each semester, running CGPA, and every course.
4. **Print / save as PDF** gives you a clean one-page report card.

## The report card
- **Header:** title, the date your grades were read, and boxes for your **name** and **roll number**. These are saved and appear on the PDF.
- **Summary boxes** at the top:
  - **CGPA**: large, to 2 decimals, with the exact value below.
  - **CGPA credits**: credits counted in your CGPA.
  - **Credits completed**: credits from courses you've passed.
  - **Courses**: courses completed and over how many semesters, plus how many from previous semesters are still ungraded (shown in orange if any).
  - **Registered this semester** (blue box): this semester's ungraded courses, their credits, and how many you've included in your CGPA.
- **Semester summary table:** credits, SGPA and CGPA after each semester.
- **Course tables**, one per semester with its SGPA:
  - code, name, type, credits, grade and grade points for every course
  - a tick box to leave a course out of your CGPA
  - a grade dropdown and editable credits for "what if" checks; changed rows are highlighted
  - labels on courses: **registered** (no grade yet), **result pending** (ungraded course from an older semester), **not in CGPA** (S/U, AU, Additional…). Courses that don't count are greyed out, with a short note explaining why.
- **Buttons:** fill all ungraded courses with one grade, **Clear grades I picked**, **Print / save as PDF**, **Download CSV**, **Undo all my changes**.
- **Grade points used:** a panel at the bottom where you can see or change the grade points (**Restore IITH defaults** resets them).
- **PDF / print layout:** a clean A4 page. The three number boxes sit in one row with Courses and Registered this semester side by side below them, the buttons and dropdowns are hidden, and grades you picked yourself are marked with `*`.
- Works on narrow screens too: the boxes stack on a phone-sized window.

## Registered courses that aren't graded yet
- Registered courses with no grade show a **pick grade** dropdown. Pick a grade and the course is counted in your CGPA right away. Clear it and it drops out again.
- If your current courses are on a separate page (e.g. "Registered courses"), open that page and click the **GPA** icon again. They're added to your grades instead of replacing them.
- **Fill all ungraded courses with…** sets one grade for all of them at once.
- The grades you pick are saved. They stay when you re-scan the portal, and once the real grade appears on the portal, that grade is used instead.
- If you're retaking a course you failed (FR), the grade you pick replaces the FR.
- "This semester" is the semester that's mostly ungraded. An ungraded course in an older semester (e.g. an "I") is marked **result pending** and counted separately in the Courses box. You can still pick a grade for it.
- Courses with a grade that doesn't count (S/U, AU, Additional, a grade not in the scale) are marked **not in CGPA**. Passed ones (S, Additional with a pass grade) still count as completed.

## What it counts
- IITH grade points: A+ 10, A 10, A- 9, B 8, B- 7, C 6, C- 5, D 4, FR/FS/F 0.
- Not counted: S/U, AU, I, W and other ungraded results, courses still waiting for a grade, courses marked *Additional* or *Audit*, and earlier attempts of a repeated course (only the latest graded attempt counts).
- You can untick any course, change a grade to see "what if", or edit the grade points under **Grade points used**.

## If it says "No grades table found"
- Make sure the grades are on screen before you click (some pages load them after a moment).
