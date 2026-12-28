# VEEVUX Staff Portal

A lightweight staff portal for **VEEVUX Digital Ventures Pvt Ltd**: attendance with breaks and lunch, leave reports, overtime, project status reports and shared notes. Works on phone and laptop and can be installed as an app.

## Screenshots
| Login | Staff (phone) | Admin attendance |
|---|---|---|
| ![Login](previews/1-login-staff.png) | ![Staff](previews/3-staff-mobile.png) | ![Admin](previews/4-admin-attendance-laptop.png) |

## Features
**Project Tracker**
- Admin task board with To Do, In Progress, In Review and Completed columns, project assignment, priorities, due dates and progress tracking
- Staff My Tasks workspace with status/progress updates, work notes, file attachments and task conversations with admin
- Shared team directory showing project participation and assigned task counts

**Staff**
- Morning Entry, Break (any number of times), Lunch, Day End - staff press each entry themselves; the server records the time
- Live Worked, Break and Lunch hours, and a yearly calendar (green = worked, red = leave / absent, blue = Sunday holiday)
- Leave: 18 per year, 1 Paid leave per month, plus Urgent, Extra and Sick leave (single date); 1-hour permission per month
- OT entries, End-of-Day report with attachment, up to 10 project status reports
- Updates posted by admin, personal profile (education, family, Aadhaar, PAN, certificates, photo), staff-to-staff messages and a personal to-do list

**Admin (2 admins, left-side menu)**
- Attendance with Present / Absent boxes and day-by-day hours for every staff member
- Leave, permission, OT, EOD and project reports; remove finished projects from the admin list (staff are not told)
- Staff Details (read-only view of what staff saved in their profile)
- Finance: office expenses (EB bill, rent, water bill, staff purchases ...) with yearly totals
- Add / edit / remove staff, set passwords, post updates; Settings: change own password, evening auto-close, Saturday holiday, leave rules

**General**
- Mobile-first layout, installable as an app (PWA); show / hide password eye on every password field
- Passwords stored hashed (bcrypt); admin login needs a 6-digit verification code shown on screen

## Tech stack
Node.js, Express, plain HTML / CSS / JavaScript, JSON file storage (`data/db.json`), bcryptjs, multer.

## Run locally
1. Install [Node.js](https://nodejs.org) (LTS).
2. `npm install`
3. Copy `seed-users.example.json` to `seed-users.json` and put your real admins and staff in it.
4. Optional: copy `.env.example` to `.env` to change the port.
5. `npm start` then open http://localhost:5577

The accounts in `seed-users.json` are created on the first start. Change passwords later in Admin > Staff / Settings.

## Project structure
```
server.js              API + login + attendance logic
public/                pages (login, staff, admin), styles, logo, PWA files
seed-users.example.json  sample users (copy to seed-users.json)
data/                  created at runtime (database + uploads) - not in git
```

## Security notes
- `.env`, `data/` and `seed-users.json` are in `.gitignore`; never commit them.
- Use strong admin passwords. Run behind HTTPS (e.g. staff.vux.in) in production.
- Staff profiles hold sensitive data (Aadhaar, PAN, bank). Keep the repository private, never upload `data/`, and use HTTPS in production.
- The admin verification code is shown on the same screen as the login, so it is a convenience check, not a separate device factor.

## License
Private / internal use - all rights reserved by VEEVUX Digital Ventures Pvt Ltd.
