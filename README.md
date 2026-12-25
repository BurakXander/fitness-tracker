# 💪 FitTrack - Personal Health and Fitness Tracker

🇹🇷 [Türkçe sürüm](./README.tr.md)

A personal health and fitness tracking app developed for the CENG 475 course. Users log their workouts, diet and goals, and follow their progress with charts. Coaches follow users and write advice; admins manage users and activity logs.

## Features

- **Sign up / sign in:** Email and password registration, login and password reset (Supabase Auth).
- **Activity tracking:** Add, edit and delete workouts; speed/incline, set/rep and intensity calorie estimation; **live workout mode** (interactive set checklist and automatic rest timer); workout templates; CSV export.
- **Diet logging:** Weekly meal log, 180+ food database, custom foods, favorites, previous-day meal copy, calorie and macro (protein/fat/carbs) values; CSV export.
- **Goals:** Create goals, update progress, automatic progress suggestions from logged workouts and weight entries, overdue goal warnings.
- **Progress & analytics:** Weight (trend line), energy and activity charts (our own SVG components); **Strength & Personal Records (PR / estimated 1RM)** and muscle-group set volume; **Weekly Health Report (PDF / print)**.
- **Wearable devices:** Real workout import from Apple Health (`.xml`), Strava/Garmin/Apple Watch (`.gpx`, `.tcx`) and Fitbit/generic (`.csv`) files with elevation profile preview and duplicate detection, alongside quick device simulation.
- **Dashboard:** Daily/weekly nutrition summary, 4-card insights grid, **28-day habit streak heatmap**, BMI and coach advice.
- **Coach panel:** Follow users' workouts, spot inactive users and write personal advice.
- **Admin panel:** Change user roles, manage users and activity logs, and write personal advice.
- **PWA support:** Installable as an app on mobile and desktop browsers.

Wearable CSV imports require a duration in minutes or `HH:MM:SS` (up to 600 minutes).
Potential duplicate workouts are deselected for review, but can be selected manually.
Live workouts preserve set details and group consecutive identical sets; older
live-workout summaries cannot recover the original per-set values and may still
need correction. Deleting the last weight entry keeps the separately editable
profile weight.

## User roles

| Role | Permissions |
|---|---|
| `user` | Manages their own profile, activities, meals, goals, weight logs and simulated devices. |
| `coach` | Views users and their workouts, writes advice and deletes only their own advice. Cannot change roles or delete users/activities. |
| `admin` | Changes user roles, manages activity logs, adds/deletes advice. Only this role can open the admin panel. |

The role is stored in the `profiles.role` field. Page access is controlled by the `ProtectedRoute` component.

## Technologies

- React 19, React Router, Vite
- HTML, CSS, JavaScript
- Hand-written SVG charts (no chart library)
- Supabase (authentication and database)

## Setup and run

Requirements: [Node.js](https://nodejs.org) (current LTS) and a [Supabase](https://supabase.com) project.

1. Install dependencies in the project folder:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in your Supabase details (in the Supabase dashboard: **Project Settings → API**). Do not use quotes:

   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your_anon_or_publishable_key
   ```

   Do not use the `service_role` key and do not commit `.env.local` to GitHub (`.gitignore` already excludes it).

3. **Only when setting up a brand-new Supabase project**, run `supabase/schema.sql` in the Supabase **SQL Editor** (skip this step if you already have the tables set up). It creates all 8 tables (`profiles`, `meals`, `foods`, `activities`, `goals`, `advice`, `devices`, `weight_logs`), RLS policies, the user-signup trigger and the `admin_delete_user` RPC function.

4. Start the app and open the address shown in the terminal (usually `http://localhost:5173`):

   ```bash
   npm run dev
   ```

Other commands: `npm run build` (production build), `npm run preview` (preview the build), `npm run lint` (code linting), `npm test` (run tests).

### Fast deployment with Docker or Vercel

- **Docker:** Define `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` and run `docker compose up --build` to serve the app at `http://localhost:8080`.
- **Vercel:** Connect the repository and add the same two environment variables (`vercel.json` handles SPA rewrites).

## Project structure

```text
src/
  main.jsx            App entry (ErrorBoundary, Router, AuthProvider)
  App.jsx             Page routes
  components/
    Layout, ProtectedRoute, ErrorBoundary, AuthBrand, PasswordInput   Shared shell and sign-in screen parts
    NutritionCard, InsightsGrid, StreakCard, CheckinCard              Dashboard and strategy cards
    AddFoodSheet, LiveWorkoutSheet                                    Add-food and live workout panels
    StrengthTab, WeeklyReportTab                                      Tabs of the Progress page
    WearableImportCard                                                Watch file import (GPX/TCX/XML/CSV)
    AdviceForm, ClientCard                                            Coach and admin panel parts
    charts/                                                           ChartFrame, LineChart, BarChart, useElementSize
  context/            AuthContext (session, profile, role)
  pages/              Login, Register, Dashboard, Activities, Meals, Goals,
                      Progress, Strategy, Devices, Profile, Coach, Admin, password reset pages
  lib/                supabaseClient (Supabase connection)
  utils/              Plain JavaScript logic (tests in *.test.js files)
    calculations        BMR, calorie, macro and check-in calculations
    activityCalc        Calories burned in activities
    workoutAnalytics    Records, muscle groups, goal progress
    streakAnalytics     Habit streak
    wearableParser      Watch file parsing
    chartMath           Chart scales and SVG paths
    exportCsv           CSV download
  data/               foodDatabase (built-in food list)
```

## How it works

1. `AuthProvider` listens to the session and loads the signed-in user's profile (including role) from the `profiles` table.
2. `ProtectedRoute` redirects users without a session to the login page, and users without the right role away from the coach and admin pages to the dashboard.
3. Pages read and write data with the `supabase` client. User pages request their own records; the coach and admin panels request records across users and require appropriate database permissions.
4. Forms are validated before saving; errors and successes are shown with alert boxes, and deletions are confirmed with a confirmation dialog.

## Health estimates

Calorie, energy expenditure and BMI values are estimates, not medical advice. Consult a doctor or dietitian for individual guidance. The app stores only birth year, so it cannot determine an exact age: adult calorie and macro targets, strategy recommendations and BMI are hidden when the user may be under 18, including throughout the year they turn 18 or if birth year is missing. Meal and activity logging remain available.

## Team

- Burak Efe Güngör
- Ahmet Berk Çitil
- Ramazan Cici
