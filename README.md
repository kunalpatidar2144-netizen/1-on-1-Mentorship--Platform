# 1-on-1 Mentorship Platform

A real-time mentorship and pair-programming platform that connects a mentor and a student in a private coding room. Participants can collaborate on code, communicate through session chat, and use audio/video calling during a session.

> This repository contains the React frontend and Node.js/Express backend in one unified full-stack application.

## Screenshots

### Landing page
![Landing page](screenshots/01-landing-page.webp)

### Sign in and role selection
![Login and role selection](screenshots/02-login-role-selection.webp)

### Student dashboard
![Student dashboard overview](screenshots/04-student-dashboard.webp)

### Mentor dashboard
![Mentor dashboard](screenshots/05-mentor-dashboard.webp)

### Create a coding session
![Create session](screenshots/06-create-session.webp)

### Live session room
![Live session room](screenshots/07-live-session-room.webp)

## Features

- **Separate Mentor and Student experiences:** Role-based sign-in and protected workspaces.
- **Mentor session creation:** Create a 1-on-1 coding session and generate an invite link for a student.
- **Session joining:** Students can join using the invite link or session token.
- **Collaborative code editor:** Monaco Editor with Yjs-based real-time collaborative editing.
- **Live session chat:** Real-time messaging using Socket.IO.
- **Audio and video calling:** Peer-to-peer communication using WebRTC, with STUN/TURN ICE configuration.
- **Code snapshots:** Save and revisit code snapshots during a session.
- **Session history:** View previous sessions and their available details.
- **Profiles and dashboards:** Separate Mentor and Student dashboards and profile pages.
- **Theme support:** Light and dark appearance options.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | React, Vite, Tailwind CSS, shadcn/ui |
| Code editor | Monaco Editor, Yjs, y-monaco |
| Backend | Node.js, Express.js |
| Real-time communication | Socket.IO, WebRTC, WebSocket |
| Database and authentication | Supabase (PostgreSQL, Auth, Row Level Security) |
| Build tool | Vite |

## Architecture

The application uses a **single-repository, full-stack architecture**. The Express server is the runtime entry point. In development it mounts Vite in middleware mode, while production serves the built frontend from `dist/`.

```text
mentorship-platform/
├── public/                     # Static public assets
├── src/                        # React frontend
│   ├── components/             # Shared UI and room components
│   ├── context/                # Authentication and theme contexts
│   ├── hooks/                  # WebRTC, Yjs, chat and dashboard hooks
│   ├── lib/                    # API, Supabase and utility modules
│   ├── pages/                  # Application pages
│   ├── server/                 # Express routes and real-time server modules
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── socket/
│   │   └── yjs/
│   ├── App.jsx
│   └── main.jsx
├── supabase/
│   └── migrations/             # Database schema migrations
├── server.js                   # Express / HTTP / Socket.IO / Yjs entry point
├── index.html
├── package.json
├── vite.config.js
├── .env.example
├── .gitignore
└── README.md
```

## Getting started

### Prerequisites

- Node.js (use a current LTS release)
- npm
- A Supabase project
- TURN credentials for reliable WebRTC connectivity across restrictive networks (recommended for production)

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd <YOUR_REPOSITORY_FOLDER>
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a local `.env` file based on `.env.example` and provide the values for your own services. Never commit `.env` or real credentials to GitHub.

The application uses these configuration values (some are optional depending on the enabled feature and existing server configuration):

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
TURN_URL=
TURN_USERNAME=
TURN_CREDENTIAL=
# Optional; the server may use its configured STUN fallback when unset.
STUN_URL=
```

**Security notes:**
- `VITE_SUPABASE_ANON_KEY` is a browser-side publishable/anon key; protect data with correct Supabase RLS policies.
- `SUPABASE_SERVICE_ROLE_KEY`, `TURN_USERNAME`, and `TURN_CREDENTIAL` are server-side secrets. Do not expose them in frontend code or commit them.
- Use the exact variable names expected by the application. Check `.env.example` and the server configuration if the project changes.

### 4. Set up Supabase

1. Create a Supabase project.
2. Add the project URL and keys to your local environment configuration and deployment secrets.
3. Apply the SQL migrations in `supabase/migrations/` to the new project, in filename order, using the Supabase SQL Editor or your established migration workflow.
4. Confirm that the required authentication settings and Row Level Security policies are enabled.

Do not run these migrations against a production database that contains data unless you have reviewed and backed up that database first.

### 5. Start the application

```bash
npm run dev
```

Open the local URL printed by Vite/server in the terminal (the project is configured to use port `3000`). The `dev` script starts the Express server and mounts the Vite frontend in middleware mode.

## Available scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Starts the Express server with the Vite development middleware. |
| `npm run build` | Builds the frontend into `dist/`. |
| `npm start` | Starts the production server; serves `dist/` and the API/realtime endpoints. |
| `npm run preview` | Runs Vite's standalone preview; it does not provide the Express API, Socket.IO, or Yjs server routes. |
| `npm run lint` | Runs the project's configured syntax/type checks. |

For a production-style local run, build first and then start the server:

```bash
npm run build
npm start
```

## Real-time session overview

1. A Mentor signs in and creates a coding session.
2. The platform creates a session and provides an invite link/token.
3. A Student signs in and joins using the invitation.
4. The participants collaborate in the same session room using the shared Yjs document and Monaco editor.
5. Socket.IO supports session chat and WebRTC signaling; WebRTC carries audio/video media.
6. The Mentor can end the session. Session records and related history are managed by the application's session lifecycle and database policies.

## Important notes

- Camera and microphone access requires a secure context (HTTPS or localhost) and user permission in the browser.
- STUN/TURN settings affect connectivity for WebRTC calls. TURN is recommended for users behind restrictive NATs or firewalls.
- `npm run preview` is only a frontend preview; use `npm run dev` or the production server to test the integrated backend and real-time features.
- Never publish credentials, private invite tokens, user data, or service-role keys in screenshots, source files, or commit history.

## Contributing

1. Create a branch for your change.
2. Keep changes focused and test the affected feature.
3. Do not commit `.env`, `node_modules/`, or generated build output.
4. Open a pull request describing the change and the checks performed.

## License

No license has been specified yet. Add a `LICENSE` file before allowing reuse or redistribution under an open-source license.
