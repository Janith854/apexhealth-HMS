# ApexHealth Frontend

React single-page application built with Vite, Tailwind CSS, React Router, Axios, Recharts, and Lucide.

## Setup

From this directory:

```sh
npm install
npm run dev
```

The frontend expects the backend API at `http://localhost:5000/api`. Start the backend and configure its MongoDB connection before signing in. The Axios client attaches the saved bearer token to API requests and clears the local session when the server responds with `401`.

## Available scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run lint` | Run ESLint |
| `npm run build` | Create the production build in `dist/` |
| `npm run preview` | Preview the production build |

## Pages

- `/login` and `/register`: account access.
- `/dashboard`: role-specific counts and appointment charts.
- `/patients`: searchable patient directory and permitted patient-profile management.
- `/doctors`: doctor directory; administrators can manage departments and doctor profiles.
- `/appointments`: booking, availability, cancellation, and rescheduling.
- `/medical-records`: doctors can complete consultations and prescribe medicines; doctors and patients can review medical history and print prescriptions.
- `/invoices`: patients can review their invoices; receptionists can add items and record payments; administrators can void eligible unpaid invoices. Invoice details can be printed.

Page access and available actions are restricted by account role and enforced by the backend as well as the frontend.
