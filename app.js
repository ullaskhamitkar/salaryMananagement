
/* ==========================================
   SHINE SOLUTIONS - EMPLOYEE MANAGEMENT
   Supabase configuration
========================================== */

const SUPABASE_URL = "https://otqmfwfxoqtwbzyftznj.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_qyoyy9qnB48ECmIIATv3sw_N_tQ5d4m";

const PHOTO_BUCKET = "employee-photos";
const ID_BUCKET = "employee-ids";
const ATTENDANCE_TABLE = "attendance_records";

const $ = id => document.getElementById(id);

const money = value => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR"
}).format(Number(value || 0));

const todayLocal = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
};

const monthNow = () => todayLocal().slice(0, 7);

let db = null;
let currentUser = null;
let employees = [];
let toastTimer = null;
let selectedPayrollEmployee = null;


/* ==========================================
   GENERAL HELPERS
========================================== */

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function setError(id, message = "") {
  const element = $(id);
  if (element) element.textContent = message;
}

function showToast(message) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 3000);
}

function setLoading(button, loading, text) {
  if (!button) return;

  button.disabled = loading;
  button.textContent = loading ? "Please wait..." : text;
}

function statusClass(status) {
  return {
    "Present": "status-present",
    "Absent": "status-absent",
    "Half Day": "status-half-day",
    "Leave": "status-leave"
  }[status] || "";
}


/* ==========================================
   SUPABASE INITIALIZATION
========================================== */

function configured() {
  return SUPABASE_URL.startsWith("https://") &&
    SUPABASE_ANON_KEY.startsWith("sb_publishable_");
}

async function init() {
  $("employeeDialog").addEventListener("cancel", event => {
    event.preventDefault();
    $("employeeDialog").close();
  });

  $("attendanceDate").value = todayLocal();
  $("payrollMonth").value = monthNow();
  $("historyMonth").value = monthNow();

  $("payDays").step = "0.5";

  if (!configured()) {
    setError("loginError", "Please check your Supabase project configuration.");
    return;
  }

  db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );

  const { data, error } = await db.auth.getSession();

  if (error) {
    setError("loginError", error.message);
    return;
  }

  setSignedIn(data.session?.user || null);

  db.auth.onAuthStateChange((_event, session) => {
    setSignedIn(session?.user || null);
  });
}


/* ==========================================
   LOGIN AND LOGOUT
========================================== */

function setSignedIn(user) {
  currentUser = user;

  $("loginView").classList.toggle("hidden", !!user);
  $("appView").classList.toggle("hidden", !user);

  if (user) {
    $("adminEmail").textContent = user.email || "";

    // Restore the last selected page after refresh.
    const savedPage = localStorage.getItem("shineActivePage");
    const pageToOpen = pageTitles[savedPage] ? savedPage : "dashboard";

    navigate(pageToOpen);
    loadEmployees();

  } else {
    employees = [];
    selectedPayrollEmployee = null;
  }
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  setError("loginError");

  if (!db) {
    setError("loginError", "Supabase is not configured.");
    return;
  }

  const button = $("loginForm").querySelector('button[type="submit"]');
  setLoading(button, true, "Sign in →");

  try {
    const { error } = await db.auth.signInWithPassword({
      email: $("loginEmail").value.trim(),
      password: $("loginPassword").value
    });

    if (error) throw error;

  } catch (error) {
    setError("loginError", error.message);

  } finally {
    setLoading(button, false, "Sign in →");
  }
});

$("logoutBtn").addEventListener("click", async () => {
  if (!db) return;

  const { error } = await db.auth.signOut();

  if (error) showToast(error.message);
});


/* ==========================================
   NAVIGATION
========================================== */

const pageTitles = {
  dashboard: "Dashboard",
  employees: "Employee Management",
  attendance: "Attendance Management",
  payroll: "Payroll Management"
};

function navigate(page) {
  if (!pageTitles[page]) return;

  // Remember the currently selected page.
  localStorage.setItem("shineActivePage", page);

  document.querySelectorAll(".page").forEach(section => {
    section.classList.toggle("hidden", section.id !== `${page}Page`);
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  $("pageTitle").textContent = pageTitles[page];

  $("addEmployeeTop").classList.toggle("hidden", page !== "employees");

  if (page === "employees") renderEmployees();

  if (page === "attendance") loadAttendance();

  if (page === "payroll") {
    fillEmployeeOptions();
    loadPayrollHistory();
  }

  if (page === "dashboard") loadDashboard();
}

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    navigate(button.dataset.page);
  });
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    navigate(button.dataset.go);
  });
});


/* ==========================================
   LOAD EMPLOYEES
========================================== */

async function loadEmployees() {
  if (!db || !currentUser) return;

  const { data, error } = await db
    .from("employees")
    .select("*")
    .order("name");

  if (error) {
    showToast("Could not load employees: " + error.message);
    return;
  }

  employees = data || [];

  fillEmployeeOptions();
  renderEmployees();
  loadDashboard();

  const visiblePage = document.querySelector(".page:not(.hidden)");

  if (visiblePage?.id === "attendancePage") {
    loadAttendance();
  }

  if (visiblePage?.id === "payrollPage") {
    loadPayrollHistory();
  }
}


/* ==========================================
   EMPLOYEE MANAGEMENT
========================================== */

async function renderEmployees() {
  const search = $("employeeSearch").value.trim().toLowerCase();

  const filtered = employees.filter(employee =>
    `${employee.name || ""} ${employee.phone || ""}`
      .toLowerCase().includes(search)
  );

  const rows = $("employeeRows");

  $("employeeCount").textContent =
    `${filtered.length} employees`;

  if (!filtered.length) {
    rows.innerHTML = `
      <tr>
        <td colspan="6" class="empty">
          No employees found. Add your first employee.
        </td>
      </tr>`;
    return;
  }

  rows.innerHTML = filtered.map(employee => `
    <tr>
      <td>
        <div class="person">
          <span class="photo-placeholder">
            ${escapeHtml((employee.name || "S").charAt(0).toUpperCase())}
          </span>
          <strong>${escapeHtml(employee.name)}</strong>
        </div>
      </td>

      <td>${escapeHtml(employee.phone || "—")}</td>
      <td>${escapeHtml(employee.location || "—")}</td>
      <td>${money(employee.monthly_salary)}</td>

      <td>
        ${employee.photo_path
          ? `<button class="text-btn view-photo-btn" data-id="${employee.id}">Photo</button>`
          : "—"}

        ${employee.id_document_path
          ? `<button class="text-btn view-id-btn" data-id="${employee.id}">View ID</button>`
          : ""}
      </td>

      <td>
        <div class="actions">
          <button class="text-btn edit-btn" data-id="${employee.id}">
            Edit
          </button>
          <button class="text-btn delete delete-btn" data-id="${employee.id}">
            Delete
          </button>
        </div>
      </td>
    </tr>
  `).join("");

  // Load private employee photographs.
  for (const employee of filtered) {
    if (!employee.photo_path) continue;

    const { data } = await db.storage
      .from(PHOTO_BUCKET)
      .createSignedUrl(employee.photo_path, 1800);

    if (!data?.signedUrl) continue;

    const row = [...rows.querySelectorAll("tr")].find(tr =>
      tr.querySelector(".edit-btn")?.dataset.id === employee.id
    );

    const placeholder = row?.querySelector(".photo-placeholder");

    if (placeholder) {
      const img = document.createElement("img");
      img.src = data.signedUrl;
      img.alt = "Employee photograph";
      img.className = "employee-photo";
      placeholder.replaceWith(img);
    }
  }
}

$("employeeSearch").addEventListener("input", renderEmployees);

/* ==========================================
   ADD AND EDIT EMPLOYEE
========================================== */

function openNew() {
  $("employeeForm").reset();

  $("employeeId").value = "";
  $("employeeDialogTitle").textContent = "Add employee";
  $("saveEmployeeBtn").textContent = "Save employee";

  setError("employeeError");

  $("employeeDialog").showModal();
}

async function openEdit(id) {
  const employee = employees.find(item => item.id === id);
  if (!employee) return;

  $("employeeForm").reset();

  $("employeeId").value = employee.id;
  $("employeeDialogTitle").textContent = "Edit employee";
  $("saveEmployeeBtn").textContent = "Update employee";

  $("employeeName").value = employee.name || "";
  $("employeePhone").value = employee.phone || "";
  $("employeeSalary").value = employee.monthly_salary ?? "";
  $("employeeLocation").value = employee.location || "";
  $("emergencyContact").value = employee.emergency_contact || "";
  $("emergencyPhone").value = employee.emergency_phone || "";

  setError("employeeError");
  $("employeeDialog").showModal();
}

$("addEmployeeBtn").addEventListener("click", openNew);
$("addEmployeeTop").addEventListener("click", openNew);

$("closeEmployeeDialog").addEventListener("click", () => {
  $("employeeDialog").close();
});

$("cancelEmployeeDialog").addEventListener("click", () => {
  $("employeeDialog").close();
});


/* ==========================================
   FILE UPLOADS
========================================== */

async function uploadFile(file, bucket, employeeId, maxBytes) {
  if (!file) return null;

  if (file.size > maxBytes) {
    throw new Error(
      `File ${file.name} exceeds the allowed size.`
    );
  }

  const allowed = bucket === PHOTO_BUCKET
    ? ["image/jpeg", "image/png", "image/webp"]
    : [
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/pdf"
      ];

  if (!allowed.includes(file.type)) {
    throw new Error("Unsupported file type.");
  }

  const extension = file.name.split(".").pop()
    .toLowerCase().replace(/[^a-z0-9]/g, "");

  const path =
    `${employeeId}/${crypto.randomUUID()}.${extension}`;

  const { error } = await db.storage
    .from(bucket)
    .upload(path, file, {
      upsert: false,
      contentType: file.type
    });

  if (error) throw error;

  return path;
}

async function openPrivateFile(bucket, path) {
  if (!path) {
    showToast("No document available.");
    return;
  }

  const { data, error } = await db.storage
    .from(bucket)
    .createSignedUrl(path, 300);

  if (error) {
    showToast(error.message);
    return;
  }

  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
}


/* ==========================================
   SAVE EMPLOYEE
========================================== */

async function saveEmployee(event) {
  event.preventDefault();
  setError("employeeError");

  const button = $("saveEmployeeBtn");
  setLoading(button, true, "Save employee");

  let uploadedPhoto = null;
  let uploadedID = null;

  try {
    const id = $("employeeId").value || crypto.randomUUID();

    const name = $("employeeName").value.trim();
    const phone = $("employeePhone").value.trim();
    const salary = Number($("employeeSalary").value);

    if (!name || !phone || !Number.isFinite(salary) || salary < 0) {
      throw new Error("Please enter valid employee details.");
    }

    const existing = employees.find(employee => employee.id === id);

    uploadedPhoto = await uploadFile(
      $("employeePhoto").files[0],
      PHOTO_BUCKET,
      id,
      5 * 1024 * 1024
    );

    uploadedID = await uploadFile(
      $("employeeIDFile").files[0],
      ID_BUCKET,
      id,
      10 * 1024 * 1024
    );

    const employee = {
      id,
      name,
      phone,
      monthly_salary: salary,
      location: $("employeeLocation").value.trim(),
      emergency_contact: $("emergencyContact").value.trim(),
      emergency_phone: $("emergencyPhone").value.trim(),
      photo_path: uploadedPhoto || existing?.photo_path || null,
      id_document_path: uploadedID || existing?.id_document_path || null
    };

    const { error } = await db
      .from("employees")
      .upsert(employee);

    if (error) throw error;

    // Remove replaced documents after employee update succeeds.
    if (uploadedPhoto && existing?.photo_path) {
      await db.storage.from(PHOTO_BUCKET).remove([existing.photo_path]);
    }

    if (uploadedID && existing?.id_document_path) {
      await db.storage.from(ID_BUCKET).remove([existing.id_document_path]);
    }

    $("employeeDialog").close();

    await loadEmployees();

    showToast(
      existing
        ? "Employee updated successfully."
        : "Employee added successfully."
    );

  } catch (error) {
    // Clean up newly uploaded files if saving the employee failed.
    if (uploadedPhoto) {
      await db.storage.from(PHOTO_BUCKET).remove([uploadedPhoto]);
    }

    if (uploadedID) {
      await db.storage.from(ID_BUCKET).remove([uploadedID]);
    }

    setError("employeeError", error.message);

  } finally {
    button.disabled = false;
    button.textContent = $("employeeId").value
      ? "Update employee"
      : "Save employee";
  }
}

$("employeeForm").addEventListener("submit", saveEmployee);


/* ==========================================
   EMPLOYEE TABLE ACTIONS
========================================== */

$("employeeRows").addEventListener("click", async event => {
  const edit = event.target.closest(".edit-btn");
  const del = event.target.closest(".delete-btn");
  const photo = event.target.closest(".view-photo-btn");
  const idDocument = event.target.closest(".view-id-btn");

  if (edit) openEdit(edit.dataset.id);

  if (del) deleteEmployee(del.dataset.id);

  if (photo) {
    const employee = employees.find(e => e.id === photo.dataset.id);
    if (employee) openPrivateFile(PHOTO_BUCKET, employee.photo_path);
  }

  if (idDocument) {
    const employee = employees.find(e => e.id === idDocument.dataset.id);
    if (employee) openPrivateFile(ID_BUCKET, employee.id_document_path);
  }
});


/* ==========================================
   DELETE EMPLOYEE
========================================== */

async function deleteEmployee(id) {
  const employee = employees.find(item => item.id === id);
  if (!employee) return;

  const confirmed = confirm(
    `Delete ${employee.name}?\n\nTheir payroll and attendance history will also be deleted.`
  );

  if (!confirmed) return;

  try {
    const { error } = await db
      .from("employees")
      .delete()
      .eq("id", id);

    if (error) throw error;

    const photoPath = employee.photo_path;
    const idPath = employee.id_document_path;

    if (photoPath) {
      await db.storage.from(PHOTO_BUCKET).remove([photoPath]);
    }

    if (idPath) {
      await db.storage.from(ID_BUCKET).remove([idPath]);
    }

    if (selectedPayrollEmployee?.id === id) {
      clearPayrollSelection();
    }

    await loadEmployees();

    showToast("Employee deleted successfully.");

  } catch (error) {
    showToast("Delete failed: " + error.message);
  }
}


/* ==========================================
   ATTENDANCE MANAGEMENT
========================================== */

async function loadAttendance() {
  if (!db || !currentUser) return;

  const date = $("attendanceDate").value || todayLocal();
  $("attendanceDate").value = date;

  const search = $("attendanceSearch").value.trim().toLowerCase();

  const { data, error } = await db
    .from(ATTENDANCE_TABLE)
    .select("*")
    .eq("attendance_date", date);

  if (error) {
    showToast("Attendance loading failed: " + error.message);
    return;
  }

  const records = data || [];

  const byEmployee = new Map(
    records.map(record => [record.employee_id, record])
  );

  const filtered = employees.filter(employee =>
    `${employee.name || ""} ${employee.phone || ""}`
      .toLowerCase().includes(search)
  );

  $("attendanceCount").textContent =
    `${filtered.length} employees`;

  $("attendancePresent").textContent =
    records.filter(record => record.status === "Present").length;

  $("attendanceAbsent").textContent =
    records.filter(record => record.status === "Absent").length;

  $("attendanceLeave").textContent =
    records.filter(record => record.status === "Leave").length;

  const rows = $("attendanceRows");

  if (!filtered.length) {
    rows.innerHTML = `
      <tr>
        <td colspan="5" class="empty">
          No employees found. Add employees first.
        </td>
      </tr>`;
  } else {
    rows.innerHTML = filtered.map(employee => {
      const record = byEmployee.get(employee.id);
      const status = record?.status || "Present";
      const remarks = record?.remarks || "";

      return `
        <tr data-employee-id="${employee.id}">
          <td><strong>${escapeHtml(employee.name)}</strong></td>
          <td>${escapeHtml(employee.phone || "—")}</td>

          <td>
            <div class="attendance-status">
              <select class="attendance-status-select"
                aria-label="Attendance status for ${escapeHtml(employee.name)}">
                <option value="Present" ${status === "Present" ? "selected" : ""}>Present</option>
                <option value="Absent" ${status === "Absent" ? "selected" : ""}>Absent</option>
                <option value="Half Day" ${status === "Half Day" ? "selected" : ""}>Half Day</option>
                <option value="Leave" ${status === "Leave" ? "selected" : ""}>Leave</option>
              </select>
            </div>
          </td>

          <td>
            <div class="attendance-remarks">
              <input class="attendance-remarks-input"
                type="text"
                maxlength="500"
                value="${escapeHtml(remarks)}"
                placeholder="Optional remarks">
            </div>
          </td>

          <td>
            <button class="attendance-save-btn" type="button">
              ${record ? "Update" : "Save"}
            </button>
          </td>
        </tr>
      `;
    }).join("");
  }

  await loadAttendanceHistory(date);
}

$("attendanceDate").addEventListener("change", loadAttendance);
$("attendanceSearch").addEventListener("input", loadAttendance);

$("attendanceRows").addEventListener("click", async event => {
  const button = event.target.closest(".attendance-save-btn");
  if (!button) return;

  const row = button.closest("tr");
  const employeeId = row.dataset.employeeId;
  const status = row.querySelector(".attendance-status-select").value;
  const remarks = row.querySelector(".attendance-remarks-input").value.trim();
  const date = $("attendanceDate").value;

  if (!employeeId || !date) {
    showToast("Select an employee and attendance date.");
    return;
  }

  setLoading(button, true, "Save");

  try {
    const attendance = {
      employee_id: employeeId,
      attendance_date: date,
      status,
      remarks
    };

    const { error } = await db
      .from(ATTENDANCE_TABLE)
      .upsert(attendance, {
        onConflict: "employee_id,attendance_date"
      });

    if (error) throw error;

    showToast("Attendance saved successfully.");

    await loadAttendance();
    loadDashboard();

  } catch (error) {
    showToast("Attendance save failed: " + error.message);
    button.disabled = false;
    button.textContent = "Save";
  }
});


/* ==========================================
   ATTENDANCE HISTORY
========================================== */

async function loadAttendanceHistory(selectedDate) {
  const { data, error } = await db
    .from(ATTENDANCE_TABLE)
    .select("*")
    .order("attendance_date", { ascending: false })
    .limit(200);

  const rows = $("attendanceHistoryRows");

  if (error) {
    rows.innerHTML = `
      <tr><td colspan="5" class="empty">
        Could not load attendance history.
      </td></tr>`;
    return;
  }

  const records = data || [];

  if (!records.length) {
    rows.innerHTML = `
      <tr><td colspan="5" class="empty">
        No attendance records found.
      </td></tr>`;
    return;
  }

  const employeeMap = new Map(
    employees.map(employee => [employee.id, employee])
  );

  rows.innerHTML = records.map(record => {
    const employee = employeeMap.get(record.employee_id);

    return `
      <tr>
        <td>${escapeHtml(record.attendance_date)}</td>
        <td>${escapeHtml(employee?.name || "Deleted employee")}</td>
        <td>${escapeHtml(employee?.phone || "—")}</td>
        <td>
          <span class="${statusClass(record.status)}">
            ${escapeHtml(record.status)}
          </span>
        </td>
        <td>${escapeHtml(record.remarks || "—")}</td>
      </tr>
    `;
  }).join("");
}

/* ==========================================
   PAYROLL MANAGEMENT
========================================== */

function fillEmployeeOptions() {
  const datalist = $("employeeOptions");

  datalist.innerHTML = employees.map(employee => `
    <option value="${escapeHtml(employee.name)} | ${escapeHtml(employee.phone || "")}"></option>
  `).join("");
}

function findPayrollEmployee(value) {
  const search = value.trim().toLowerCase();

  return employees.find(employee =>
    employee.name.toLowerCase() === search ||
    (employee.phone || "").toLowerCase() === search ||
    `${employee.name} | ${employee.phone || ""}`.toLowerCase() === search
  );
}

function clearPayrollSelection() {
  selectedPayrollEmployee = null;
  $("selectedEmployeeId").value = "";
  $("selectedEmployee").classList.add("hidden");

  [
    "payDays",
    "payPF",
    "payOT",
    "payInsurance",
    "payOther"
  ].forEach(id => {
    $(id).value = id === "payDays" ? 30 : 0;
  });

  updatePayrollCalculation();
}

async function selectPayrollEmployee(employee) {
  if (!employee) {
    clearPayrollSelection();
    return;
  }

  selectedPayrollEmployee = employee;

  $("selectedEmployeeId").value = employee.id;
  $("selectedEmployee").classList.remove("hidden");
  $("selectedName").textContent = employee.name;
  $("selectedPhone").textContent = employee.phone || "";
  $("selectedAvatar").textContent =
    employee.name.charAt(0).toUpperCase();
  $("paySalary").textContent = money(employee.monthly_salary);

  // Start with default values, then load saved payroll if present.
  $("payDays").value = 30;
  $("payPF").value = 0;
  $("payOT").value = 0;
  $("payInsurance").value = 0;
  $("payOther").value = 0;

  const month = $("payrollMonth").value || monthNow();

  const { data: record, error } = await db
    .from("payroll_records")
    .select("*")
    .eq("employee_id", employee.id)
    .eq("pay_month", month)
    .maybeSingle();

  if (error) {
    showToast("Could not load payroll: " + error.message);
  }

  if (record) {
    $("payDays").value = record.present_days ?? 30;
    $("payPF").value = record.pf_deduction ?? 0;
    $("payOT").value = record.overtime_pay ?? 0;
    $("payInsurance").value = record.insurance_deduction ?? 0;
    $("payOther").value = record.other_adjustment ?? 0;
  } else {
    // Use saved daily attendance if payroll has not yet been prepared.
    await populateDaysFromAttendance(employee.id, month);
  }

  updatePayrollCalculation();
}

async function populateDaysFromAttendance(employeeId, month) {
  const firstDate = `${month}-01`;

  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  const lastDate = `${month}-${String(lastDay).padStart(2, "0")}`;

  const { data, error } = await db
    .from(ATTENDANCE_TABLE)
    .select("status")
    .eq("employee_id", employeeId)
    .gte("attendance_date", firstDate)
    .lte("attendance_date", lastDate);

  if (error) {
    showToast("Could not read attendance for payroll.");
    return;
  }

  const days = (data || []).reduce((sum, record) => {
    if (record.status === "Present") return sum + 1;
    if (record.status === "Half Day") return sum + 0.5;
    return sum;
  }, 0);

  $("payDays").value = Math.min(30, days);
}

$("payrollSearch").addEventListener("input", async () => {
  const employee = findPayrollEmployee($("payrollSearch").value);

  if (employee) {
    await selectPayrollEmployee(employee);
  } else {
    clearPayrollSelection();
  }
});

$("payrollMonth").addEventListener("change", async () => {
  if (selectedPayrollEmployee) {
    await selectPayrollEmployee(selectedPayrollEmployee);
  }

  loadPayrollHistory();
});

$("historyMonth").addEventListener("change", loadPayrollHistory);


/* ==========================================
   PAYROLL CALCULATION
========================================== */

function updatePayrollCalculation() {
  const salary = Number(selectedPayrollEmployee?.monthly_salary || 0);
  const days = Math.min(30, Math.max(0, Number($("payDays").value || 0)));

  const earned = salary / 30 * days;

  const overtime = Number($("payOT").value || 0);
  const pf = Number($("payPF").value || 0);
  const insurance = Number($("payInsurance").value || 0);
  const other = Number($("payOther").value || 0);

  const net = earned + overtime + other - pf - insurance;

  $("earnedPreview").textContent = money(earned);
  $("netPreview").textContent = money(net);

  return { earned, net };
}

[
  "payDays",
  "payPF",
  "payOT",
  "payInsurance",
  "payOther"
].forEach(id => {
  $(id).addEventListener("input", updatePayrollCalculation);
});


/* ==========================================
   SAVE PAYROLL
========================================== */

$("savePayrollBtn").addEventListener("click", async () => {
  setError("payrollError");

  if (!selectedPayrollEmployee) {
    setError("payrollError", "Please select an employee first.");
    return;
  }

  const days = Number($("payDays").value);
  const pf = Number($("payPF").value);
  const overtime = Number($("payOT").value);
  const insurance = Number($("payInsurance").value);
  const other = Number($("payOther").value);

  if (!Number.isFinite(days) || days < 0 || days > 30) {
    setError("payrollError", "Present days must be between 0 and 30.");
    return;
  }

  if (![pf, overtime, insurance, other].every(Number.isFinite) ||
      pf < 0 || overtime < 0 || insurance < 0) {
    setError("payrollError", "Please enter valid payroll amounts.");
    return;
  }

  const button = $("savePayrollBtn");
  setLoading(button, true, "Save monthly payroll");

  try {
    const { earned, net } = updatePayrollCalculation();

    if (net < 0) {
      throw new Error("Net payable cannot be negative. Please check deductions.");
    }

    const payroll = {
      employee_id: selectedPayrollEmployee.id,
      pay_month: $("payrollMonth").value || monthNow(),
      monthly_salary: Number(selectedPayrollEmployee.monthly_salary),
      present_days: days,
      earned_salary: earned,
      pf_deduction: pf,
      overtime_pay: overtime,
      insurance_deduction: insurance,
      other_adjustment: other,
      net_payable: net
    };

    const { error } = await db
      .from("payroll_records")
      .upsert(payroll, {
        onConflict: "employee_id,pay_month"
      });

    if (error) throw error;

    showToast("Monthly payroll saved successfully.");

    await loadPayrollHistory();
    await loadDashboard();

  } catch (error) {
    setError("payrollError", error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Save monthly payroll";
  }
});


/* ==========================================
   PAYROLL HISTORY
========================================== */

async function loadPayrollHistory() {
  if (!db || !currentUser) return;

  const month = $("historyMonth").value || monthNow();

  const { data, error } = await db
    .from("payroll_records")
    .select("*")
    .eq("pay_month", month)
    .order("created_at", { ascending: false });

  const rows = $("payrollRows");

  if (error) {
    rows.innerHTML = `
      <tr><td colspan="5" class="empty">
        Could not load payroll history.
      </td></tr>`;
    return;
  }

  const records = data || [];

  if (!records.length) {
    rows.innerHTML = `
      <tr><td colspan="5" class="empty">
        No payroll records found for this month.
      </td></tr>`;
    return;
  }

  const employeeMap = new Map(
    employees.map(employee => [employee.id, employee])
  );

  rows.innerHTML = records.map(record => {
    const employee = employeeMap.get(record.employee_id);

    return `
      <tr>
        <td><strong>${escapeHtml(employee?.name || "Deleted employee")}</strong></td>
        <td>${money(record.monthly_salary)}</td>
        <td>${escapeHtml(record.present_days)}/30</td>
        <td>${money(record.earned_salary)}</td>
        <td class="net-cell">${money(record.net_payable)}</td>
      </tr>
    `;
  }).join("");
}


/* ==========================================
   DASHBOARD
========================================== */

async function loadDashboard() {
  if (!db || !currentUser) return;

  const month = monthNow();
  const firstDate = `${month}-01`;

  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  const lastDate = `${month}-${String(lastDay).padStart(2, "0")}`;

  $("statEmployees").textContent = employees.length;

  const { data: payroll, error: payrollError } = await db
    .from("payroll_records")
    .select("net_payable,present_days")
    .eq("pay_month", month);

  if (!payrollError) {
    $("statPayroll").textContent = money(
      (payroll || []).reduce(
        (sum, record) => sum + Number(record.net_payable || 0),
        0
      )
    );
  }

  // Use attendance records for actual present-day total.
  const { data: attendance, error: attendanceError } = await db
    .from(ATTENDANCE_TABLE)
    .select("status")
    .gte("attendance_date", firstDate)
    .lte("attendance_date", lastDate);

  if (!attendanceError) {
    const presentDays = (attendance || []).reduce((sum, record) => {
      if (record.status === "Present") return sum + 1;
      if (record.status === "Half Day") return sum + 0.5;
      return sum;
    }, 0);

    $("statDays").textContent = presentDays;
  }
}


/* ==========================================
   START APPLICATION
========================================== */

init();


/* ==========================================
   MOBILE HAMBURGER MENU
========================================== */

function closeMobileMenu() {
  const sidebar = document.querySelector(".sidebar");
  const menuButton = document.getElementById("mobileMenuBtn");

  if (!sidebar || !menuButton) return;

  sidebar.classList.remove("menu-open");

  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-label", "Open navigation menu");
}

function toggleMobileMenu() {
  const sidebar = document.querySelector(".sidebar");
  const menuButton = document.getElementById("mobileMenuBtn");

  if (!sidebar || !menuButton) return;

  const isOpen = sidebar.classList.toggle("menu-open");

  menuButton.setAttribute("aria-expanded", String(isOpen));

  menuButton.setAttribute(
    "aria-label",
    isOpen ? "Close navigation menu" : "Open navigation menu"
  );
}

// Hamburger button
const mobileMenuButton = document.getElementById("mobileMenuBtn");

if (mobileMenuButton) {
  mobileMenuButton.addEventListener("click", toggleMobileMenu);
}

// Close menu after selecting a navigation option
document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", closeMobileMenu);
});

// Close menu after selecting a dashboard shortcut
document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", closeMobileMenu);
});

// Close menu using Escape key
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeMobileMenu();
  }
});

// Reset menu when switching to desktop
window.addEventListener("resize", () => {
  if (window.innerWidth > 760) {
    closeMobileMenu();
  }
});
