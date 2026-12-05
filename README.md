# 💪 FitTrack - Personal Health and Fitness Tracker

🇹🇷 [Türkçe sürüm](./README.tr.md)

A personal health and fitness tracking app developed for the CENG 475 course. Users log their workouts, diet and goals, and follow their progress with charts. Admins manage users and write personalized fitness advice.

## Features

- **Sign up / sign in:** Email and password registration, login and password reset (Supabase Auth).
- **Activity tracking:** Add, edit and delete workouts; calories burned (calculated automatically if left empty); CSV export.
- **Diet logging:** Weekly meal log, food database, custom foods, favorites, calorie and macro (protein/fat/carbs) values; CSV export.
- **Goals:** Create goals, update progress, overdue goal warnings.
- **Progress reports:** Weight, calorie and activity charts (Recharts) and weight logging.
- **Wearable devices:** Manage simulated Fitbit, Apple Watch, Garmin and Samsung Galaxy Watch devices. Sync generates random sample activities; it does not connect to real devices or their APIs.
- **Dashboard:** Daily summary, BMI, daily calorie need (Mifflin-St Jeor) and advice from the coach.
- **Admin panel:** Change user roles, manage activity logs and write personal advice for users.

## User roles

| Role | Permissions |
|---|---|
| `user` | Manages their own profile, activities, meals, goals, weight logs and simulated devices. |
| `admin` | Changes user roles, manages activity logs, adds/deletes advice. Only this role can open the admin panel. |

The role is stored in the `profiles.role` field. Page access is controlled by the `ProtectedRoute` component.

## Technologies

- React 19, React Router, Vite
- HTML, CSS, JavaScript
- Recharts (charts)
- Supabase (authentication and database)

## Setup and run

Requirements: [Node.js](https://nodejs.org) (current LTS) and a [Supabase](https://supabase.com) project.

1. Install dependencies in the project folder:

   ```bash
   npm install
   ```

2. Create a `.env.local` file in the project root and add your Supabase details (in the Supabase dashboard: **Project Settings → API**). Do not use quotes:

   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your_anon_or_publishable_key
   ```

   Do not use the `service_role` key and do not commit `.env.local` to GitHub (`.gitignore` already excludes it).

3. The Supabase project must contain these tables: `profiles`, `meals`, `foods`, `activities`, `goals`, `advice`, `devices`, `weight_logs`.

4. Start the app and open the address shown in the terminal (usually `http://localhost:5173`):

   ```bash
   npm run dev
   ```

Other commands: `npm run build` (production build), `npm run preview` (preview the build), `npm run lint` (code linting), `npm test` (run tests).

## Project structure

```text
src/
  main.jsx            App entry (ErrorBoundary, Router, AuthProvider)
  App.jsx             Page routes
  components/         Layout, ProtectedRoute, ErrorBoundary, AddFoodSheet
  context/            AuthContext (session, profile, role)
  pages/              Login, Register, Dashboard, Activities, Meals, Goals,
                      Progress, Strategy, Devices, Profile, Admin, password reset pages
  lib/                supabaseClient (Supabase connection)
  utils/              calculations (BMR, calorie, macro calculations), exportCsv
  data/               foodDatabase (built-in food list)
```

## How it works

1. `AuthProvider` listens to the session and loads the signed-in user's profile (including role) from the `profiles` table.
2. `ProtectedRoute` redirects users without a session to the login page, and non-admins away from the admin page to the dashboard.
3. Pages read and write data with the `supabase` client. User pages request their own records; the admin panel requests records across users and requires appropriate database permissions.
4. Forms are validated before saving; errors and successes are shown with alert boxes, and deletions are confirmed with a confirmation dialog.

## Health estimates

Calorie, energy expenditure and BMI values are estimates, not medical advice. Consult a doctor or dietitian for individual guidance. The app stores only birth year, so it cannot determine an exact age: adult calorie and macro targets, strategy recommendations and BMI are hidden when the user may be under 18, including throughout the year they turn 18 or if birth year is missing. Meal and activity logging remain available.

## Team

This project was developed by a team of 3. Add the team members' names here.
