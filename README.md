# ApexHealth – Hospital Management System
Systerm-Architecture-Diagram

![systerm-Architecture-Diagram](docs/diagrams/systerm-Architecture-Diagram.png)

Database-Schema-Diagram

![Database Schema](docs/diagrams/Database-schema.png)

## Project Overview

ApexHealth is a MERN stack Hospital Management System designed to simplify hospital operations through a single web application.

It helps patients, doctors, receptionists, and administrators manage appointments, patient records, medical information, and billing. It also includes an AI-powered Symptom Checker to help patients find suitable hospital departments and doctors.

## Key Features

- Patient registration and management
- Doctor and department management
- Appointment booking and scheduling
- Medical records and prescriptions
- Invoice and payment management
- Role-based dashboards
- AI-powered Symptom Checker with text, voice, and image input
- Secure authentication and role-based access control
- Appointment availability checking and schedule conflict prevention

## Main System Functions

### 1. Authentication and User Management
- User registration and login
- JWT-based authentication
- Role-based access for Admin, Doctor, Receptionist, and Patient
- Password hashing and account management

### 2. Patient Management
- Register new patients
- Update patient information
- Search and view patient details
- Generate unique Medical Record Numbers (MRN)
- Deactivate patient accounts

### 3. Doctor and Department Management
- Manage doctor profiles
- Manage hospital departments
- Configure doctor availability
- Set consultation fees and appointment slot durations

### 4. Appointment Management
- Book appointments
- Check available appointment slots
- Reschedule and cancel appointments
- Prevent overlapping appointments
- Manage online prepaid and walk-in appointments

### 5. Medical Records Management
- Create and manage medical records
- Record complaints and diagnoses
- Add medical notes and follow-up dates
- Manage prescriptions
- Complete appointments after consultation

### 6. Invoice and Payment Management
- Generate invoices
- Add consultation and additional charges
- Record cash, card, and online payments
- Track paid amounts and outstanding balances
- Generate printable payment receipts

### 7. Dashboard and Analytics
- Display role-based dashboard information
- View appointment statistics
- Monitor patient and billing information
- Display operational charts and summaries

### 8. AI Symptom Checker
- Accept symptoms through text, voice, and image input
- Ask follow-up questions
- Suggest suitable hospital departments
- Recommend available doctors based on the suggested department

*AI suggestions are for guidance only and are not a medical diagnosis.*

## User Roles

- **Admin:** Manages staff, doctors, departments, patients, and hospital activities.
- **Doctor:** Manages assigned appointments, medical records, and prescriptions.
- **Receptionist:** Handles patient registration, appointments, and billing.
- **Patient:** Manages personal information, appointments, medical records, and invoices.

## Technology Stack

| Frontend | Backend | Database & AI |
|---|---|---|
| React 19 | Node.js | MongoDB |
| Vite | Express.js | Mongoose |
| Tailwind CSS | JWT | Google Gemini API |
| Axios | Zod | Web Speech API |

## API Endpoints

The backend provides RESTful APIs to handle communication between the frontend and the server.

| API Route | Purpose |
|---|---|
| `/api/auth` | User registration and authentication |
| `/api/patients` | Patient management |
| `/api/departments` | Department management |
| `/api/doctors` | Doctor management |
| `/api/appointments` | Appointment booking and scheduling |
| `/api/medical-records` | Medical records and prescriptions |
| `/api/invoices` | Invoice and payment management |
| `/api/dashboard/stats` | Dashboard statistics |
| `/api/ai/recommend-doctor` | AI-based doctor recommendations |



## Installation & Setup

### Prerequisites

- Node.js and npm
- MongoDB Atlas or a local MongoDB replica set
- Google Gemini API Key (for AI features)

### 1. Clone the Repository

```bash
git clone https://github.com/Janith854/apexhealth-HMS.git
cd apexhealth-HMS
```

### 2. Setup Backend

```bash
cd backend
npm install
```

Create a `.env` file using the provided `.env.example` and configure:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
CLIENT_ORIGIN=http://localhost:5173
GEMINI_API_KEY=your_gemini_api_key
```

Start the backend:

```bash
npm run dev
```

### 3. Setup Frontend

Open a new terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the frontend URL shown in the terminal:

```text
http://localhost:5173
```

## System Architecture

ApexHealth follows a client-server architecture.

- **Frontend:** React handles the user interface and user interactions.
- **Backend:** Node.js and Express handle API requests, authentication, and business logic.
- **Database:** MongoDB stores hospital and patient information.
- **AI Integration:** Google Gemini API powers the AI Symptom Checker.

**Application Flow:**

`React Frontend → Express REST API → Middleware → Controllers & Services → MongoDB`

The backend also communicates with the Gemini API for AI-related features.

## Project Diagrams

System architecture, database schema, and use case diagrams will be available in the `docs/diagrams/` directory.

Diagrams can be opened and edited using [draw.io](https://app.diagrams.net/).

## Testing

Backend tests can be executed using:

```bash
cd backend
npm test
```

## Author

**Janith Nirmal**

- GitHub: [Janith854](https://github.com/Janith854)
