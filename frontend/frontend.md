Act autonomously without asking for intermediate confirmations. Create a modern, responsive landing page at `frontend/src/pages/LandingPage.jsx` and set it as the root (`/`) route in `App.jsx`, so visitors see the public hospital landing page first while keeping `/login`, `/register`, and protected dashboard/appointment routes intact.

Import the medical crew image already saved inside `frontend/src/assets/` (automatically resolve the exact filename/extension in `frontend/src/assets/`).

### Visual Theme & Brand Palette (Matching ApexHealth Dashboard):
- **Primary Brand Color:** Medical Teal (`teal-600` / `#0D9488`, `teal-700`) for icons, active links, badges, and highlights.
- **Hero Background:** Deep Ocean Slate to Medical Teal gradient (`bg-gradient-to-br from-slate-900 via-teal-900 to-teal-700`) with a subtle decorative dot-grid overlay so white typography and the doctors photo stand out sharply.
- **Page & Card Surfaces:** Clean crisp white (`#FFFFFF`) alternating with soft slate (`bg-slate-50`), subtle `border-slate-200/80` borders, and soft shadows (`shadow-sm` / `shadow-xl`) matching the existing dashboard aesthetic.
- **Primary CTA Accent:** Warm Coral Rose (`bg-rose-500 hover:bg-rose-600 text-white`) for main "Book An Appointment" buttons so they pop clearly against both white and teal surfaces.
- **Typography & Smooth Scroll:** Enable `html { scroll-behavior: smooth; }` in `index.css`. Use bold, clean sans-serif headings (`font-extrabold tracking-tight`) with a crisp white outline-stroke/accent highlight on the second line of the hero headline.

### Page Sections & Live Backend Integration:
1. **Sticky Header (`Navbar`):**
   - Persistent `sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-100 shadow-sm`.
   - Left: **ApexHealth** logo + brand mark.
   - Center: Smooth-scroll links (`Home`, `Departments`, `How It Works`, `Our Doctors`, `Contact`) with a responsive mobile menu drawer.
   - Right: Auth-aware actions — shows `Login` (if logged out) or `Dashboard` (if logged in), plus the coral-rose `Book An Appointment ›` button.
2. **Hero Section (`#home`):**
   - 2-column split layout.
   - Left: Headline *"Your Health Is Our Priority."* (with *"Our Priority."* styled in crisp outline-stroke / bright teal accent), concise hospital subheading, and primary `Book An Appointment ›` button (redirects logged-in users to `/appointments` and guests to `/login`).
   - Right: Imported `heroDoctors` image anchored cleanly at the bottom with natural drop shadow and decorative dot pattern behind it.
3. **Overlapping Floating Feature Bar:**
   - White elevated card (`-mt-12 relative z-20 rounded-2xl shadow-xl border border-slate-100`) bridging the Hero and Departments sections with 3 core pillars: **24/7 Emergency Care**, **Verified Specialists**, and **Instant Online Pre-Pay**.
4. **Medical Departments (`#departments`):**
   - Fetch live departments from `GET /api/departments` (with graceful fallback/loading skeleton).
   - Render interactive cards with medical icons (`lucide-react`), department description, and click-to-book navigation.
5. **How It Works (`#how-it-works`):**
   - Clean 3-step visual workflow showcasing ApexHealth's eChannelling-style experience:
     1. *Select Specialist & Time Slot*
     2. *Secure Upfront Pre-Pay Checkout*
     3. *Instant Digital Receipt & Consultation*
6. **Meet Our Specialists (`#doctors`):**
   - Fetch live doctor profiles from `GET /api/doctors`.
   - Display responsive doctor cards showing name, department/specialization, consultation fee (`Rs. ...`), availability summary, and a **Book Now** button that takes the user into the booking flow.
7. **Why Choose ApexHealth (Trust & Amenities):**
   - Clean grid highlighting Digital Medical Records (Auto-MRN), Automated Consolidated Billing, Specialized Diagnostics, and Role-Based Care Coordination.
8. **Contact & Footer (`#contact`):**
   - Hospital address, emergency hotline, email, quick navigation links, and copyright footer.

Ensure all imports, API base URLs, and auth context hooks match the existing codebase (`frontend/src/`), and verify the app compiles and renders cleanly without console or build errors.