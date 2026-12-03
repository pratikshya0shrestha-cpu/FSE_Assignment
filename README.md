# MoodBoard

## Description

A web application that lets users log their daily mood with a short note and view a colour-coded monthly mood calendar to understand their emotional patterns. Developed using HTML, CSS and JavaScript.

## Features

- **5-Level Mood Logging:** Log daily moods across Radiant, Good, Neutral, Stressed, and Low using colour-coded buttons and inline SVG icons, with an optional note up to 200 characters and a live character counter.
- **Date Selection & Editing:** Log moods for today or any past date (future dates are disabled), and view, edit, or delete existing entries in the side panel.
- **Interactive Monthly Calendar:** Sun–Sat grid handling varying month lengths and leap years, highlighting today's date, marking logged days with their mood colour and a note indicator dot, and providing Previous, Today, and Next month navigation.
- **Legend Mood Filter:** Click any mood in the legend to highlight matching days on the calendar and click again to clear the filter.
- **Emotional Pattern Insights:** Dynamically calculates total monthly entries, most frequent mood, current consecutive-day logging streak, a pure-CSS mood distribution bar and percentage breakdown, and a chronological Recent Notes Feed for the viewed month.
- **Persistence & Viva Utilities:** Saves entries by `YYYY-MM-DD` key and theme preference (`light` / `dark`) in `localStorage`, and includes Load Sample Data, Export as JSON, and Clear All Data (via an accessible `<dialog>` confirmation modal).

## Technologies Used

- HTML5 (semantic elements and native `<dialog>`)
- CSS3 (CSS custom properties, Grid, Flexbox, light/dark themes)
- JavaScript (ES6+ and `localStorage`, zero external libraries or CDNs)

## How to Run

1. Download or clone the repository.
2. Open `index.html` directly in any modern web browser.
3. No build step, server, or internet connection is required.

## Project Structure

- `index.html` — Semantic layout for the calendar, insights dashboard, side log panel, and confirmation modal.
- `style.css` — Light and dark themes, responsive layout, 5-level mood colour variables, and pure-CSS distribution bars.
- `script.js` — State management, `localStorage` persistence, calendar rendering, insights calculations, filtering, and modal handling.
- `README.md` — Project overview, features, and run instructions.

## Author

Pratikshya Shrestha
