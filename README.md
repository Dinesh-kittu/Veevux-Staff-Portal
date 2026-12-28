# Veevux-Staff-Portal
Staff management portal for VEEVUX Digital Ventures with attendance, leave, OT, teams, project tasks and EOD reports. Built with Node.js, Express, HTML, CSS and JavaScript.

A mobile-friendly staff management web app for **VEEVUX Digital Ventures Pvt Ltd**.

## Features

### Staff
- Morning entry, breaks, lunch and day end
- Leave, permission and OT requests
- Team view, task board and work updates
- EOD reports, messages and profile

### Admin
- Attendance and leave monitoring
- Team creation and team-wise project assignment
- Staff account management
- Office expenses and company updates

## Tech Stack
- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Node.js, Express
- **Storage:** JSON file

## Getting Started

1. Install [Node.js](https://nodejs.org) (LTS).
2. Copy `seed-users.example.json` to `seed-users.json` and set your own logins.
3. Install and start:

```bash
npm install
npm start
```

4. Open http://localhost:5577

## Project Structure

```
veevux-portal/
├── public/                  # Web pages, styles and scripts
├── previews/                # Screenshots
├── server.js                # Backend server
├── package.json
├── seed-users.example.json
└── README.md
```

## Security Notes
- `data/`, `.env` and `seed-users.json` are not committed.
- The admin login code is shown on screen. Replace it before hosting online.
