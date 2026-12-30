# IITH CGPA Report Card (Chrome extension)

Unofficial Chrome extension for IIT Hyderabad students. Reads your grades from the Pulse portal and makes a report card with CGPA, SGPA per semester and course counts. Reads the grades table on your IITH grades page and makes a CGPA / SGPA report card.

Everything stays in your browser. Nothing is sent anywhere.

## Install (one time)
1. Clone this repository (or) Download zip file.
2. Open `chrome://extensions` in Chrome (works in Edge/Brave too).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `iith-cgpa-report-card` folder.
5. Pin the orange **GPA** icon to the toolbar (puzzle-piece icon → pin).

## Use
1. Log in to the IITH portal and open the page that shows your grades. Show all semesters if the page lets you.
2. Click the **GPA** toolbar icon.
3. A new tab opens with your report card: CGPA, SGPA for each semester, running CGPA, and every course.
4. **Print / save as PDF** gives you a clean one-page report card.

## What it counts
- IITH grade points: A+ 10, A 10, A- 9, B 8, B- 7, C 6, C- 5, D 4, FR/FS/F 0.
- Not counted: S/U, AU, I, W and other ungraded results, courses still waiting for a grade, courses marked *Additional* or *Audit*, and earlier attempts of a repeated course (only the latest graded attempt counts).
- You can untick any course, change a grade to see "what if", or edit the grade points under **Grade points used**.

## If it says "No grades table found"
- Make sure the grades are on screen before you click (some pages load them after a moment).
- Or select the grades table on the page, copy it, and use **Paste them instead** on the report page.
