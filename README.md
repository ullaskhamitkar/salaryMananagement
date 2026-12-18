
# Shine Solutions – Employee Management System

A responsive web-based Employee Management System built for Shine Solutions to manage employee profiles, daily attendance, and monthly payroll in one place.

## Overview

The Shine Solutions Employee Management System helps administrators maintain employee records, monitor attendance, calculate salaries, and manage payroll history through a simple and secure dashboard.

The application is designed to work across desktops, laptops, tablets, and mobile devices.

## Features

### 1. Dashboard
- View total registered employees.
- View monthly payroll summary.
- Track total present days.
- Quick navigation to management modules.

### 2. Employee Management
- Add new employee profiles.
- Edit existing employee information.
- Delete employee records.
- Store employee name, phone number, address, and monthly salary.
- Maintain emergency contact details.
- Upload employee photographs.
- Upload employee identity documents.
- Search employees by name or phone number.

### 3. Attendance Management
- Record daily employee attendance.
- Attendance statuses:
  - Present
  - Absent
  - Half Day
  - Leave
- Add optional attendance remarks.
- Update existing attendance records.
- View attendance history.
- Automatically calculate attendance totals.

### 4. Payroll Management
- Search employees by name or phone number.
- Automatically retrieve monthly salary details.
- Calculate salary based on present days.
- Include overtime payments.
- Calculate PF and insurance deductions.
- Include additional salary adjustments.
- Save monthly payroll records.
- View month-wise payroll history.

### 5. Authentication and Security
- Administrator login using Supabase Authentication.
- Cloud database integration.
- Row Level Security (RLS) for database access.
- Private document storage using Supabase Storage.
- Signed URLs for accessing private employee documents.

### 6. Responsive Design
- Desktop and laptop support.
- Tablet and iPad support.
- Android and iPhone support.
- Desktop sidebar navigation.
- Mobile hamburger navigation.

## Technology Stack

| Technology | Purpose |
|---|---|
| HTML5 | Website structure |
| CSS3 | Styling and responsive design |
| JavaScript | Application functionality |
| Supabase | Backend and cloud database |
| Supabase Authentication | Administrator login |
| Supabase Storage | Employee photos and documents |
| GitHub Pages | Website hosting |

## Project Structure

```text
Shine-Solutions/
│
├── index.html
├── styles.css
├── app.js
├── logo.jpg
└── README.md
```

## Database Modules

The application uses the following database tables:

### Employees
Stores employee profile information, salary details, contact information, and document paths.

### Attendance Records
Stores daily employee attendance, status, and remarks.

### Payroll Records
Stores monthly salary calculations, present days, deductions, overtime, adjustments, and net payable amounts.

## Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
```

### 2. Open the Project

Open the project folder in Visual Studio Code.

### 3. Configure Supabase

Create a Supabase project and configure:

- Database tables
- Authentication
- Row Level Security policies
- Private storage buckets

Add your Supabase project URL and publishable key in `app.js`.

**Important:** Never expose your Supabase secret or service-role key in frontend code.

### 4. Run Locally

Open `index.html` using a local development server, such as the VS Code Live Server extension.

### 5. Deploy Using GitHub Pages

1. Open your GitHub repository.
2. Navigate to Settings.
3. Select Pages.
4. Choose Deploy from a branch.
5. Select the `main` branch and root folder.
6. Save the settings.

GitHub Pages will publish your website.

## Salary Calculation

The system calculates earned salary using:

```text
Earned Salary = (Monthly Salary / 30) × Present Days
```

Net payable salary:

```text
Net Payable =
Earned Salary
+ Overtime
+ Other Adjustments
- PF Deduction
- Insurance Deduction
```

Attendance conversion:

| Attendance Status | Payroll Days |
|---|---:|
| Present | 1 |
| Half Day | 0.5 |
| Absent | 0 |
| Leave | 0 |

## Future Enhancements

- Downloadable salary slips.
- PDF payroll reports.
- Advanced employee analytics.
- Attendance reports by date range.
- Multiple administrator roles.
- Employee self-service portal.
- Automated payroll notifications.

## Project Information

**Project Name:** Shine Solutions – Employee Management System

**Category:** Web Application

**Frontend:** HTML, CSS, JavaScript

**Backend:** Supabase

**Hosting:** GitHub Pages

**Purpose:** Employee information, attendance, and payroll management.

---

Developed for **Shine Solutions**.
