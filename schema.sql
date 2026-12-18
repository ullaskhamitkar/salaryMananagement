
-- =====================================================
-- SHINE SOLUTIONS - SALARY DESK DATABASE
-- Complete and updated Supabase schema
-- =====================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =====================================================
-- 1. EMPLOYEES TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    monthly_salary NUMERIC(12,2) NOT NULL
        CHECK (monthly_salary >= 0),
    photo_path TEXT,
    id_document_path TEXT,
    phone TEXT,
    location TEXT,
    emergency_contact TEXT,
    emergency_phone TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add missing columns to existing employee tables
ALTER TABLE public.employees
    ADD COLUMN IF NOT EXISTS phone TEXT,
    ADD COLUMN IF NOT EXISTS location TEXT,
    ADD COLUMN IF NOT EXISTS emergency_contact TEXT,
    ADD COLUMN IF NOT EXISTS emergency_phone TEXT;

ALTER TABLE public.employees
    ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- =====================================================
-- 2. MONTHLY PAYROLL TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.payroll_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    employee_id UUID NOT NULL
        REFERENCES public.employees(id)
        ON DELETE CASCADE,

    pay_month TEXT NOT NULL
        CHECK (pay_month ~ '^[0-9]{4}-[0-9]{2}$'),

    monthly_salary NUMERIC(12,2) NOT NULL,
    present_days NUMERIC(4,1) NOT NULL
        CHECK (present_days BETWEEN 0 AND 30),

    earned_salary NUMERIC(12,2) NOT NULL,
    pf_deduction NUMERIC(12,2) DEFAULT 0,
    overtime_pay NUMERIC(12,2) DEFAULT 0,
    insurance_deduction NUMERIC(12,2) DEFAULT 0,
    other_adjustment NUMERIC(12,2) DEFAULT 0,
    net_payable NUMERIC(12,2) NOT NULL,

    created_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(employee_id, pay_month)
);

-- Update existing payroll tables to support half-days
ALTER TABLE public.payroll_records
    ALTER COLUMN present_days TYPE NUMERIC(4,1)
    USING present_days::NUMERIC(4,1);

-- =====================================================
-- 3. DAILY ATTENDANCE TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    employee_id UUID NOT NULL
        REFERENCES public.employees(id)
        ON DELETE CASCADE,

    attendance_date DATE NOT NULL,

    status TEXT NOT NULL
        CHECK (status IN ('Present', 'Absent', 'Half Day', 'Leave')),

    remarks TEXT DEFAULT '',

    created_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(employee_id, attendance_date)
);

-- =====================================================
-- 4. ENABLE ROW LEVEL SECURITY
-- =====================================================

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 5. EMPLOYEE ACCESS POLICY
-- =====================================================

DROP POLICY IF EXISTS "admin manages employees"
ON public.employees;

CREATE POLICY "admin manages employees"
ON public.employees
FOR ALL TO authenticated
USING (true)
WITH CHECK (true);

-- =====================================================
-- 6. PAYROLL ACCESS POLICY
-- =====================================================

DROP POLICY IF EXISTS "admin manages payroll"
ON public.payroll_records;

CREATE POLICY "admin manages payroll"
ON public.payroll_records
FOR ALL TO authenticated
USING (true)
WITH CHECK (true);

-- =====================================================
-- 7. ATTENDANCE ACCESS POLICY
-- =====================================================

DROP POLICY IF EXISTS "Authenticated attendance access"
ON public.attendance_records;

CREATE POLICY "Authenticated attendance access"
ON public.attendance_records
FOR ALL TO authenticated
USING (true)
WITH CHECK (true);

-- =====================================================
-- 8. PRIVATE EMPLOYEE PHOTO STORAGE
-- =====================================================

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'employee-photos',
    'employee-photos',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- =====================================================
-- 9. PRIVATE EMPLOYEE ID STORAGE
-- =====================================================

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'employee-ids',
    'employee-ids',
    false,
    10485760,
    ARRAY[
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf'
    ]
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY[
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf'
    ];

-- =====================================================
-- 10. PHOTO STORAGE ACCESS POLICY
-- =====================================================

DROP POLICY IF EXISTS "admin accesses employee photos"
ON storage.objects;

CREATE POLICY "admin accesses employee photos"
ON storage.objects
FOR ALL TO authenticated
USING (bucket_id = 'employee-photos')
WITH CHECK (bucket_id = 'employee-photos');

-- =====================================================
-- 11. ID DOCUMENT STORAGE ACCESS POLICY
-- =====================================================

DROP POLICY IF EXISTS "admin accesses employee ids"
ON storage.objects;

CREATE POLICY "admin accesses employee ids"
ON storage.objects
FOR ALL TO authenticated
USING (bucket_id = 'employee-ids')
WITH CHECK (bucket_id = 'employee-ids');

-- =====================================================
-- END OF SALARY DESK DATABASE
-- =====================================================
