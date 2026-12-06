Act autonomously without asking for intermediate confirmations. Upgrade the ApexHealth Hospital Management System to support real-world upfront booking payments (Pre-Pay) alongside post-consultation charges (like eChannelling / Sri Lankan private hospitals), while keeping existing features intact:

1. **Database & Models (`backend/models/`):**
   - Update `Appointment.js` to include:
     - `bookingType`: enum `['ONLINE', 'WALK_IN']` (default `'ONLINE'`)
     - `paymentStatus`: enum `['PREPAID', 'PENDING_PAYMENT', 'PAID']` (default `'PENDING_PAYMENT'`)
     - `bookingFee`: Number (default `250`)
     - `consultationFee`: Number
     - `transactionRef`: String (e.g., `TXN-...`)
   - Update `Invoice.js` to support `invoiceType`: enum `['BOOKING_PREPAY', 'POST_CONSULTATION', 'CONSOLIDATED']` and `transactionRef` so upfront booking invoices and post-checkup additional service invoices are clearly distinguished without double-charging the consultation fee.

2. **Backend Booking & Consultation Logic (`backend/controllers/` & `backend/routes/`):**
   - In `POST /api/appointments`:
     - Accept `payNow` (boolean), `paymentMethod` (`'CARD'`, `'CASH'`, `'ONLINE'`), and simulated payment details (card last 4 digits if card).
     - Fetch the selected doctor's `consultationFee` and add a standard `bookingFee` of `250` (for `ONLINE` or when `payNow` is true).
     - If `payNow === true` (mandatory for `PATIENT` role online bookings, optional for `RECEPTIONIST` walk-ins who can choose "Collect Now" or "Pay After Checkup"):
       - Set appointment `paymentStatus = 'PREPAID'`, generate a unique `transactionRef` (e.g., `TXN-${Date.now()}`), and immediately create an `Invoice` with `status: 'PAID'`, `invoiceType: 'BOOKING_PREPAY'`, itemized with `Consultation Fee` and `Hospital Booking Fee`, and `balanceDue: 0`.
   - In the Doctor Consultation completion handler (when creating a Medical Record / marking an appointment `COMPLETED`):
     - Check `appointment.paymentStatus`:
       - If `appointment.paymentStatus === 'PREPAID'`, do **NOT** create a duplicate consultation fee invoice. Only generate an `UNPAID` `POST_CONSULTATION` invoice if extra charges/tests are added.
       - If `appointment.paymentStatus !== 'PREPAID'`, keep the existing behavior: auto-generate an `UNPAID` `CONSOLIDATED` invoice containing the doctor's `consultationFee`.

3. **Frontend Booking Checkout & Patient Search (`frontend/src/pages/Appointments.jsx` & `Billing.jsx`):**
   - Also ensure the "Book an appointment" modal has a searchable Patient dropdown (by name, MRN, or phone) for `RECEPTIONIST`/`ADMIN` roles instead of a raw ObjectId input.
   - Display a real-time **Fee Breakdown Box** inside the booking modal showing:
     - Doctor Consultation Fee (`Rs. X`)
     - Hospital / Booking Fee (`Rs. 250`)
     - Total Payable (`Rs. X + 250`)
   - For `PATIENT` users: Replace the direct "Confirm booking" button with **"Proceed to Payment"**, opening a clean **Payment Checkout Step/Modal** (supporting Card number, Expiry, CVV simulation with validation) that submits `payNow: true` upon payment confirmation and shows the Transaction Reference receipt.
   - For `RECEPTIONIST`/`ADMIN` users: Provide a toggle/radio option for **"Collect Payment Now (Counter Cash/Card)"** vs **"Pay After Checkup"**.
   - Show clear badges (`PREPAID` in green vs `PAY AT HOSPITAL` in amber) on Appointment cards and in `Billing.jsx` (showing `Booking Pre-Pay` vs `Post-Checkup` invoice labels and transaction references).

Implement all backend and frontend changes cleanly and verify there are no syntax or runtime errors.