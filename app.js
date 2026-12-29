
/* ==========================================
   SHINE SOLUTIONS - EMPLOYEE MANAGEMENT
   Supabase configuration
========================================== */

const SUPABASE_URL = "https://otqmfwfxoqtwbzyftznj.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_qyoyy9qnB48ECmIIATv3sw_N_tQ5d4m";

const PHOTO_BUCKET = "employee-photos";
const ID_BUCKET = "employee-ids";
const ATTENDANCE_TABLE = "attendance_records";
const OPERATOR_USERNAME = "ShineSolutionsOperator";
const OPERATOR_EMAIL = "shinesolutionsfortaj@gmail.com";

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
let currentRole = null;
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

     if (_event === "PASSWORD_RECOVERY") {
    setTimeout(handlePasswordRecovery, 0);
  }
  });
}


/* ==========================================
   LOGIN AND LOGOUT
========================================== */

async function setSignedIn(user) {
  currentUser = user;
  currentRole = null;

  $("loginView").classList.toggle("hidden", !!user);
  $("appView").classList.toggle("hidden", !user);

  if (!user) {
    employees = [];
    selectedPayrollEmployee = null;
    localStorage.removeItem("shineActivePage");
    return;
  }

  $("adminEmail").textContent = user.email || "Signed in";

  try {
    const { data: role, error } = await db.rpc("current_app_role");

    if (error) throw error;

    if (!["admin", "attendance_operator"].includes(role)) {
      throw new Error("Your account does not have an authorised role.");
    }

    currentRole = role;
    const adminChip = document.querySelector(".admin-chip");

if (adminChip) {
  adminChip.classList.toggle(
    "hidden",
    role === "attendance_operator"
  );
}

$("adminEmail").textContent =
  role === "admin" ? user.email : "";

    if (role === "attendance_operator") {
      const { data, error: directoryError } = await db.rpc(
        "get_attendance_employee_directory"
      );

      if (directoryError) throw directoryError;

      employees = data || [];
      navigate("attendance");

    } else {
      const savedPage = localStorage.getItem("shineActivePage");
      const pageToOpen = pageTitles[savedPage] ? savedPage : "dashboard";

      await loadEmployees();
      navigate(pageToOpen);
    }

  } catch (error) {
    console.error("Role verification failed:", error);
    showToast("Access verification failed. Please contact the administrator.");
    await db.auth.signOut();
  }
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  setError("loginError");

  if (!db) {
    setError("loginError", "Supabase is not configured.");
    return;
  }

  const enteredUsername = $("loginEmail").value.trim();

  const loginEmail =
    enteredUsername.toLowerCase() === OPERATOR_USERNAME.toLowerCase()
      ? OPERATOR_EMAIL
      : enteredUsername;

  const button = $("loginForm").querySelector('button[type="submit"]');
  setLoading(button, true, "Sign in →");

  try {
    const { error } = await db.auth.signInWithPassword({
      email: loginEmail,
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

// FORGOT PASSWORD: SEND RECOVERY EMAIL
$("forgotPasswordBtn").addEventListener("click", async () => {
  setError("loginError");
  $("resetMessage").textContent = "";

  const email = $("loginEmail").value.trim();

  if (!email) {
    setError("loginError", "Please enter your registered email address first.");
    $("loginEmail").focus();
    return;
  }

  const button = $("forgotPasswordBtn");
  button.disabled = true;
  button.textContent = "Sending...";

  try {
    const redirectTo =
      window.location.origin + window.location.pathname;

    const { error } = await db.auth.resetPasswordForEmail(email, {
      redirectTo
    });

    if (error) throw error;

    $("resetMessage").textContent =
      "If this email is registered, a password recovery link will be sent. Please check your inbox and spam folder.";

  } catch (error) {
    setError("loginError", error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Forgot Password?";
  }
});


// SET NEW PASSWORD AFTER OPENING RECOVERY LINK
async function handlePasswordRecovery() {
  const newPassword = window.prompt(
    "Enter your new password (minimum 8 characters):"
  );

  if (newPassword === null) return;

  if (newPassword.length < 8) {
    alert("Password must contain at least 8 characters. Please try again.");
    return;
  }

  const { error } = await db.auth.updateUser({
    password: newPassword
  });

  if (error) {
    alert("Could not update password: " + error.message);
    return;
  }

  alert("Password updated successfully. Please sign in again.");

  await db.auth.signOut();
}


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

  // Attendance operators can access only Attendance Management.
  if (currentRole === "attendance_operator" && page !== "attendance") {
    return;
  }

  localStorage.setItem("shineActivePage", page);

  document.querySelectorAll(".page").forEach(section => {
    section.classList.toggle("hidden", section.id !== `${page}Page`);
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    const isOperatorRestricted =
      currentRole === "attendance_operator" &&
      button.dataset.page !== "attendance";

    button.classList.toggle("hidden", isOperatorRestricted);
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

// ADD EMPLOYEE BUTTON EVENTS
document.getElementById("addEmployeeBtn").addEventListener("click", openNew);
document.getElementById("addEmployeeTop").addEventListener("click", openNew);

// CLOSE EMPLOYEE MODAL
document.getElementById("closeEmployeeDialog").addEventListener("click", () => {
  document.getElementById("employeeDialog").close();
});

document.getElementById("cancelEmployeeDialog").addEventListener("click", () => {
  document.getElementById("employeeDialog").close();
});



async function openEdit(id) {
  const employee = employees.find(item => item.id === id);
  if (!employee) return;

  $("employeeForm").reset();

  $("employeeId").value = employee.id;
  $("employeeDialogTitle").textContent = "Edit employee";
  $("saveEmployeeBtn").textContent = "Update employee";

  // Employment details
  $("employeeCode").value = employee.employee_code || "";
  $("dateOfJoining").value = employee.date_of_joining || "";
  $("designation").value = employee.designation || "";
  $("employeeSalary").value = employee.monthly_salary ?? "";
  $("projectCode").value = employee.project_code || "";
  $("projectName").value = employee.project_name || "";

  // Personal details
$("employeeName").value = employee.name || "";
$("fatherHusbandName").value = employee.father_husband_name || "";
$("dateOfBirth").value = employee.date_of_birth || "";
$("employeeGender").value = employee.gender || "";
$("bloodGroup").value = employee.blood_group || "";
$("employeePhone").value = employee.phone || "";
$("employeeLocation").value = employee.location || "";

  // Identification
  $("aadhaarNumber").value = employee.aadhaar_number || "";
  $("panNumber").value = employee.pan_number || "";

  // Bank details
  $("bankName").value = employee.bank_name || "";
  $("bankBranch").value = employee.bank_branch || "";
  $("bankAccountNumber").value = employee.bank_account_number || "";
  $("ifscCode").value = employee.ifsc_code || "";

  // Statutory details
  $("esiNumber").value = employee.esi_number || "";
  $("uanEpfNumber").value = employee.uan_epf_number || "";

  // Nominee
$("nomineeName").value = employee.nominee_name || "";
$("nomineeRelationship").value = employee.nominee_relationship || "";
$("nomineeAadhaarNumber").value = employee.nominee_aadhaar_number || "";

  // Emergency contact
  $("emergencyContact").value = employee.emergency_contact || "";
  $("emergencyPhone").value = employee.emergency_phone || "";
  $("emergencyRelationship").value = employee.emergency_relationship || "";

  setError("employeeError");
  $("employeeDialog").showModal();
}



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
  let uploadedNomineeAadhaar = null;

  try {
    const id = $("employeeId").value || crypto.randomUUID();

    const name = $("employeeName").value.trim();
    const phone = $("employeePhone").value.trim();
    const salary = Number($("employeeSalary").value);
    const nomineeAadhaar = $("nomineeAadhaarNumber").value.trim();

    if (!name || !phone || !Number.isFinite(salary) || salary < 0) {
      throw new Error("Please enter valid employee details.");
    }

    if (nomineeAadhaar && !/^\d{12}$/.test(nomineeAadhaar)) {
      throw new Error("Nominee Aadhaar number must contain exactly 12 digits.");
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

    uploadedNomineeAadhaar = await uploadFile(
      $("nomineeAadhaarFile").files[0],
      ID_BUCKET,
      id,
      10 * 1024 * 1024
    );

    const employee = {
  id,
  name,
  phone,
  monthly_salary: salary,

  // Employment details
  employee_code: $("employeeCode").value.trim(),
  date_of_joining: $("dateOfJoining").value || null,
  designation: $("designation").value.trim(),
  project_code: $("projectCode").value.trim(),
  project_name: $("projectName").value.trim(),

  // Personal details
  father_husband_name: $("fatherHusbandName").value.trim(),
  date_of_birth: $("dateOfBirth").value || null,
  gender: $("employeeGender").value,
  blood_group: $("bloodGroup").value,
  location: $("employeeLocation").value.trim(),

  // Identification
  aadhaar_number: $("aadhaarNumber").value.trim(),
  pan_number: $("panNumber").value.trim(),

  // Bank details
  bank_name: $("bankName").value.trim(),
  bank_branch: $("bankBranch").value.trim(),
  bank_account_number: $("bankAccountNumber").value.trim(),
  ifsc_code: $("ifscCode").value.trim(),

  // Statutory details
  esi_number: $("esiNumber").value.trim(),
  uan_epf_number: $("uanEpfNumber").value.trim(),

  // Nominee details
  nominee_name: $("nomineeName").value.trim(),
  nominee_relationship: $("nomineeRelationship").value.trim(),
  nominee_aadhaar_number: nomineeAadhaar || null,
  nominee_aadhaar_path:
    uploadedNomineeAadhaar || existing?.nominee_aadhaar_path || null,

  // Emergency contact
  emergency_contact: $("emergencyContact").value.trim(),
  emergency_phone: $("emergencyPhone").value.trim(),
  emergency_relationship: $("emergencyRelationship").value.trim(),

  // Uploaded files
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

    if (uploadedNomineeAadhaar && existing?.nominee_aadhaar_path) {
      await db.storage.from(ID_BUCKET).remove([existing.nominee_aadhaar_path]);
    }

    $("employeeDialog").close();

    await loadEmployees();
    showToast(existing ? "Employee updated successfully." : "Employee added successfully.");

  } catch (error) {
    // Clean up newly uploaded files if saving failed.
    if (uploadedPhoto) {
      await db.storage.from(PHOTO_BUCKET).remove([uploadedPhoto]);
    }

    if (uploadedID) {
      await db.storage.from(ID_BUCKET).remove([uploadedID]);
    }

    if (uploadedNomineeAadhaar) {
      await db.storage.from(ID_BUCKET).remove([uploadedNomineeAadhaar]);
    }

    setError("employeeError", error.message);

  } finally {
    button.disabled = false;
    button.textContent = $("employeeId").value ? "Update employee" : "Save employee";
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
const nomineeAadhaarPath = employee.nominee_aadhaar_path;

    if (photoPath) {
      await db.storage.from(PHOTO_BUCKET).remove([photoPath]);
    }

    if (idPath) {
      await db.storage.from(ID_BUCKET).remove([idPath]);
    }

    if (nomineeAadhaarPath) {
  await db.storage.from(ID_BUCKET).remove([nomineeAadhaarPath]);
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

  const isOperator = currentRole === "attendance_operator";
  const indiaToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const indiaTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(new Date());

  const [hour, minute] = indiaTime.split(":").map(Number);
  const currentMinutes = hour * 60 + minute;

  const withinTime = currentMinutes >= 480 && currentMinutes < 1140;

  if (isOperator) {
    $("attendanceDate").value = indiaToday;
    $("attendanceDate").disabled = true;
  } else {
    $("attendanceDate").disabled = false;
  }

  const date = isOperator
    ? indiaToday
    : ($("attendanceDate").value || indiaToday);

  $("attendanceDate").value = date;

  const canEdit = !isOperator || (date === indiaToday && withinTime);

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

  $("attendanceCount").textContent = `${filtered.length} employees`;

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
        <td colspan="5" class="empty">No employees found.</td>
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
            <select class="attendance-status-select"
              ${canEdit ? "" : "disabled"}
              aria-label="Attendance status for ${escapeHtml(employee.name)}">
              <option value="Present" ${status === "Present" ? "selected" : ""}>Present</option>
              <option value="Absent" ${status === "Absent" ? "selected" : ""}>Absent</option>
              <option value="Half Day" ${status === "Half Day" ? "selected" : ""}>Half Day</option>
              <option value="Leave" ${status === "Leave" ? "selected" : ""}>Leave</option>
            </select>
          </td>

          <td>
            <input class="attendance-remarks-input"
              type="text"
              maxlength="500"
              value="${escapeHtml(remarks)}"
              placeholder="Optional remarks"
              ${canEdit ? "" : "disabled"}>
          </td>

          <td>
            <button class="attendance-save-btn"
              type="button"
              ${canEdit ? "" : "disabled"}>
              ${record ? "Update" : "Save"}
            </button>
          </td>
        </tr>
      `;
    }).join("");
  }

  if (isOperator && !canEdit) {
showToast("Not permitted beyond working hours");  }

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

  if (currentRole === "attendance_operator") {
  const indiaToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const indiaTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(new Date());

  const [hour, minute] = indiaTime.split(":").map(Number);
  const currentMinutes = hour * 60 + minute;

  if (
    date !== indiaToday ||
    currentMinutes < 480 ||
    currentMinutes >= 1140
  ) {
    showToast("You can update attendance only for today between 8 AM and 7 PM IST.");
    return;
  }
}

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

if (currentRole === "admin") {
  loadDashboard();
}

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
    "payBasicSalary",
    "payVariableAllowance",
    "payConvenienceAllowance",
    "payOT",
    "payPF",
    "payPT",
    "payInsurance",
    "payESI",
    "payCanteen",
    "payLWF"
  ].forEach(id => {
    $(id).value = 0;
  });

  $("payDays").value = 30;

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

  // Default payroll values.
  $("payDays").value = 30;
  $("payBasicSalary").value = employee.monthly_salary || 0;

  [
    "payVariableAllowance",
    "payConvenienceAllowance",
    "payOT",
    "payPF",
    "payPT",
    "payInsurance",
    "payESI",
    "payCanteen",
    "payLWF"
  ].forEach(id => {
    $(id).value = 0;
  });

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

    $("payBasicSalary").value =
      record.basic_salary ?? record.monthly_salary ?? employee.monthly_salary ?? 0;

    $("payVariableAllowance").value =
      record.variable_daily_allowance ?? 0;

    $("payConvenienceAllowance").value =
      record.convenience_allowance ?? 0;

    $("payOT").value = record.overtime_pay ?? 0;
    $("payPF").value = record.pf_deduction ?? 0;
    $("payPT").value = record.professional_tax ?? 0;
    $("payInsurance").value = record.insurance_deduction ?? 0;
    $("payESI").value = record.esi_deduction ?? 0;
    $("payCanteen").value = record.canteen_deduction ?? 0;
    $("payLWF").value = record.lwf_deduction ?? 0;

  } else {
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
  const basicSalary = Number($("payBasicSalary").value || 0);
  const days = Math.min(30, Math.max(0, Number($("payDays").value || 0)));

  // Basic salary is calculated according to present days.
  const earnedBasic = (basicSalary / 30) * days;

  // Other earnings are manually entered.
  const variableAllowance = Number($("payVariableAllowance").value || 0);
  const convenienceAllowance = Number($("payConvenienceAllowance").value || 0);
  const overtime = Number($("payOT").value || 0);

  // Manually entered deductions.
  const pf = Number($("payPF").value || 0);
  const pt = Number($("payPT").value || 0);
  const insurance = Number($("payInsurance").value || 0);
  const esi = Number($("payESI").value || 0);
  const canteen = Number($("payCanteen").value || 0);
  const lwf = Number($("payLWF").value || 0);

  const earned =
    earnedBasic +
    variableAllowance +
    convenienceAllowance +
    overtime;

  const deductions =
    pf + pt + insurance + esi + canteen + lwf;

  const net = earned - deductions;

  $("earnedPreview").textContent = money(earned);
  $("netPreview").textContent = money(net);

  return {
    earned,
    net,
    earnedBasic,
    basicSalary,
    variableAllowance,
    convenienceAllowance,
    overtime,
    pf,
    pt,
    insurance,
    esi,
    canteen,
    lwf
  };
}

[
  "payDays",
  "payBasicSalary",
  "payVariableAllowance",
  "payConvenienceAllowance",
  "payOT",
  "payPF",
  "payPT",
  "payInsurance",
  "payESI",
  "payCanteen",
  "payLWF"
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
  const basicSalary = Number($("payBasicSalary").value);

  const variableAllowance = Number($("payVariableAllowance").value);
  const convenienceAllowance = Number($("payConvenienceAllowance").value);
  const overtime = Number($("payOT").value);

  const pf = Number($("payPF").value);
  const pt = Number($("payPT").value);
  const insurance = Number($("payInsurance").value);
  const esi = Number($("payESI").value);
  const canteen = Number($("payCanteen").value);
  const lwf = Number($("payLWF").value);

  if (!Number.isFinite(days) || days < 0 || days > 30) {
    setError("payrollError", "Present days must be between 0 and 30.");
    return;
  }

  const amounts = [
    basicSalary,
    variableAllowance,
    convenienceAllowance,
    overtime,
    pf,
    pt,
    insurance,
    esi,
    canteen,
    lwf
  ];

  if (!amounts.every(value => Number.isFinite(value) && value >= 0)) {
    setError("payrollError", "Please enter valid non-negative payroll amounts.");
    return;
  }

  const button = $("savePayrollBtn");
  setLoading(button, true, "Save monthly payroll");

  try {
    const calculation = updatePayrollCalculation();

    if (calculation.net < 0) {
      throw new Error(
        "Net payable cannot be negative. Please check deductions."
      );
    }

    const payroll = {
      employee_id: selectedPayrollEmployee.id,
      pay_month: $("payrollMonth").value || monthNow(),

      // Basic salary
      monthly_salary: basicSalary,
      basic_salary: basicSalary,
      present_days: days,

      // Earnings
      variable_daily_allowance: variableAllowance,
      convenience_allowance: convenienceAllowance,
      overtime_pay: overtime,
      earned_salary: calculation.earned,

      // Deductions
      pf_deduction: pf,
      professional_tax: pt,
      insurance_deduction: insurance,
      esi_deduction: esi,
      canteen_deduction: canteen,
      lwf_deduction: lwf,

      // Legacy adjustment field
      other_adjustment: 0,

      // Final amount
      net_payable: calculation.net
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

/* =========================================
   SHINE SOLUTIONS - SALARY SLIP PDF
========================================= */

// Convert the company logo into a format jsPDF can use.


async function getSalarySlipLogo() {
  return new Promise((resolve) => {
    const img = new Image();

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;

        const context = canvas.getContext("2d");
        context.drawImage(img, 0, 0);

        resolve(canvas.toDataURL("image/jpeg", 0.95));
      } catch (error) {
        console.error("Logo conversion failed:", error);
        resolve(null);
      }
    };

    img.onerror = () => {
      console.error("Logo loading failed:", img.src);
      resolve(null);
    };

    img.src = "./logo.jpg";
  });
}




// Generate the salary slip PDF.



async function generateSalarySlip(employee, record) {
  if (!window.jspdf?.jsPDF) {
    showToast("PDF library not loaded. Please refresh the page.");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF("landscape", "mm", "a4");
  const logo = await getSalarySlipLogo();

  const fmt = value => Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const monthLabel = new Date(`${record.pay_month}-01T00:00:00`)
    .toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric"
    });

  const salary = Number(record.basic_salary ?? record.monthly_salary ?? 0);
const earned = Number(record.earned_salary || 0);
const presentDays = Number(record.present_days || 0);

const variableAllowance = Number(record.variable_daily_allowance || 0);
const convenienceAllowance = Number(record.convenience_allowance || 0);
const overtime = Number(record.overtime_pay || 0);

const pf = Number(record.pf_deduction || 0);
const pt = Number(record.professional_tax || 0);
const insurance = Number(record.insurance_deduction || 0);
const esi = Number(record.esi_deduction || 0);
const canteen = Number(record.canteen_deduction || 0);
const lwf = Number(record.lwf_deduction || 0);

const totalEarnings = earned;

const totalDeductions =
  pf + pt + insurance + esi + canteen + lwf;

const calculatedNet = totalEarnings - totalDeductions;

  const netPay = Number.isFinite(Number(record.net_payable))
    ? Number(record.net_payable)
    : calculatedNet;

  const line = (x1, y1, x2, y2) => {
    doc.line(x1, y1, x2, y2);
  };

  const amountWords = value => {
    const ones = [
      "", "One", "Two", "Three", "Four", "Five", "Six",
      "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
      "Thirteen", "Fourteen", "Fifteen", "Sixteen",
      "Seventeen", "Eighteen", "Nineteen"
    ];

    const tens = [
      "", "", "Twenty", "Thirty", "Forty", "Fifty",
      "Sixty", "Seventy", "Eighty", "Ninety"
    ];

    function under1000(n) {
      let result = "";

      if (n >= 100) {
        result += ones[Math.floor(n / 100)] + " Hundred ";
        n %= 100;
      }

      if (n >= 20) {
        result += tens[Math.floor(n / 10)] + " ";
        n %= 10;
      }

      if (n > 0) result += ones[n] + " ";

      return result.trim();
    }

    let n = Math.round(Math.abs(value));
    if (!n) return "Zero Rupees Only";

    const units = [
      [10000000, "Crore"],
      [100000, "Lakh"],
      [1000, "Thousand"],
      [1, ""]
    ];

    const parts = [];

    for (const [divisor, label] of units) {
      const amount = Math.floor(n / divisor);

      if (amount > 0) {
        parts.push(under1000(amount) + (label ? " " + label : ""));
        n %= divisor;
      }
    }

    return parts.join(" ") + " Rupees Only";
  };

  
  // PAGE BORDER
  doc.setDrawColor(65);
  doc.setLineWidth(0.4);
  doc.rect(7, 7, 283, 196);

  // COMPANY HEADER
  if (logo) {
    doc.addImage(logo, "JPEG", 12, 11, 34, 25);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("SHINE SOLUTIONS", 150, 16, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("We Make the Change", 150, 22, { align: "center" });
  doc.text("Vijaya Talkies Road, Near Main Bazaar,", 150, 27, { align: "center" });
  doc.text("Hospet, Vijayanagara Dt., Karnataka - 583201", 150, 32, { align: "center" });
  doc.text("E-mail: shinesolutionshpt@gmail.com", 150, 37, { align: "center" });

  line(7, 42, 290, 42);

  // PAYSLIP MONTH
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(`Payslip for the month of ${monthLabel}`, 150, 50, { align: "center" });

  line(7, 55, 290, 55);

  // EMPLOYEE DETAILS
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  const leftDetails = [
    ["Employee Name", employee.name],
    ["Employee Code", employee.employee_code || employee.id],
    ["DOJ", employee.date_of_joining],
    ["Designation", employee.designation],
    ["Project Code", employee.project_code]
  ];

  const rightDetails = [
    ["Bank Name", employee.bank_name],
    ["Bank Account Number", employee.bank_account_number],
    ["UAN / EPF Number", employee.uan_epf_number],
    ["ESI Number", employee.esi_number],
    ["Project Name", employee.project_name]
  ];

  leftDetails.forEach(([label, value], i) => {
    const y = 63 + i * 6;
    doc.text(label, 12, y);
    doc.text(String(value || "-"), 75, y);
  });

  rightDetails.forEach(([label, value], i) => {
    const y = 63 + i * 6;
    doc.text(label, 151, y);
    doc.text(String(value || "-"), 218, y);
  });

  line(7, 94, 290, 94);
  line(148.5, 55, 148.5, 94);

  // PAYROLL DETAILS
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("PAYROLL DETAILS", 12, 101);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text("Present Days (out of 30)", 12, 110);
  doc.text(`${fmt(presentDays)} / 30`, 85, 110);

  // TABLE DIMENSIONS
  const left = 7;
  const middle = 148.5;
  const right = 290;
  const top = 115;
  const headerBottom = 127;
  const totalTop = 181;
  const netLine = 191;

  const rowY = [135, 143, 151, 159, 167, 175];

  doc.setLineWidth(0.3);
  doc.rect(left, top, right - left, netLine - top);
  line(middle, top, middle, netLine);
  line(left, headerBottom, middle, headerBottom);
  line(middle, headerBottom, right, headerBottom);

  // TABLE HEADERS
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);

  doc.text("Earnings", 12, 123);
  doc.text("Fixed (Rs.)", 108, 123, { align: "right" });
  doc.text("Actual (Rs.)", 143, 123, { align: "right" });

  doc.text("Deductions", 154, 123);
  doc.text("Actual (Rs.)", 284, 123, { align: "right" });

  // EARNINGS
  const earnings = [
    ["Basic Salary", salary, earned - variableAllowance - convenienceAllowance - overtime],
    ["Variable Daily Allowance", 0, variableAllowance],
    ["Convenience Allowance", 0, convenienceAllowance],
    ["Overtime Pay", 0, overtime]
  ];

  // DEDUCTIONS
  const deductions = [
    ["PF", pf],
    ["Professional Tax", pt],
    ["Insurance", insurance],
    ["ESI", esi],
    ["Canteen", canteen],
    ["LWF", lwf]
  ];

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  earnings.forEach(([label, fixed, actual], i) => {
    const y = rowY[i];
    doc.text(label, 12, y);
    doc.text(fmt(fixed), 108, y, { align: "right" });
    doc.text(fmt(actual), 143, y, { align: "right" });
  });

  deductions.forEach(([label, value], i) => {
    const y = rowY[i];
    doc.text(label, 154, y);
    doc.text(fmt(value), 284, y, { align: "right" });
  });

  // TOTALS — DISPLAYED ONLY ONCE
  line(left, totalTop, middle, totalTop);
  line(middle, totalTop, right, totalTop);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);

  doc.text("Total Earnings (Rs.)", 12, 187);
  doc.text(fmt(totalEarnings), 143, 187, { align: "right" });

  doc.text("Total Deductions (Rs.)", 154, 187);
  doc.text(fmt(totalDeductions), 284, 187, { align: "right" });

  // NET PAYABLE
  line(7, netLine, 290, netLine);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);

  doc.text("Net Payable Salary:", 12, 197);
  doc.text(`Rs. ${fmt(netPay)}`, 284, 197, { align: "right" });

  // AMOUNT IN WORDS
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  doc.text(
    `Net Pay in words: ${amountWords(netPay)}`,
    12, 201
  );


    const safeName = String(employee.name || "Employee")
    .replace(/[^a-z0-9]/gi, "_");

  const fileName = `Salary_Slip_${safeName}_${record.pay_month}.pdf`;

  const pdfBlob = doc.output("blob");
  const pdfUrl = URL.createObjectURL(pdfBlob);

  const downloadLink = document.createElement("a");
  downloadLink.href = pdfUrl;
  downloadLink.download = fileName;

  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();

  setTimeout(() => URL.revokeObjectURL(pdfUrl), 1000);
}





// Fetch a saved payroll record and generate its PDF.
async function downloadSalarySlip(employeeId, month) {
  if (!db || !currentUser) {
    showToast("Please log in first.");
    return;
  }

  const employee = employees.find(item => item.id === employeeId);

  if (!employee) {
    showToast("Employee details could not be found.");
    return;
  }

  const { data: record, error } = await db
    .from("payroll_records")
    .select("*")
    .eq("employee_id", employeeId)
    .eq("pay_month", month)
    .single();

  if (error || !record) {
    showToast("Saved payroll record not found. Please save payroll first.");
    return;
  }

  await generateSalarySlip(employee, record);
}


// Current payroll form PDF button.
document
  .getElementById("generateSalarySlipBtn")
  ?.addEventListener("click", async () => {
    const employeeId = document.getElementById("selectedEmployeeId")?.value;
    const month = document.getElementById("payrollMonth")?.value;

    if (!employeeId) {
      showToast("Please select an employee first.");
      return;
    }

    if (!month) {
      showToast("Please select the salary month.");
      return;
    }

    await downloadSalarySlip(employeeId, month);
  });


// Add a Download PDF button to each payroll history row.
// This replaces the earlier history loader while keeping its month filter.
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
        <td>
          <strong>${escapeHtml(employee?.name || "Deleted employee")}</strong>
        </td>
        <td>${money(record.monthly_salary)}</td>
        <td>${escapeHtml(record.present_days)}/30</td>
        <td>${money(record.earned_salary)}</td>
        <td class="net-cell">
          ${money(record.net_payable)}
          <button
            type="button"
            class="btn secondary salary-slip-history-btn"
            data-employee-id="${escapeHtml(record.employee_id)}"
            data-month="${escapeHtml(record.pay_month)}"
            style="margin-top:8px; padding:6px 10px; font-size:12px;"
          >
            Download PDF
          </button>
        </td>
      </tr>
    `;
  }).join("");
}


// Handle PDF downloads from payroll history.
$("payrollRows")?.addEventListener("click", async (event) => {
  const button = event.target.closest(".salary-slip-history-btn");

  if (!button) return;

  button.disabled = true;
  button.textContent = "Generating...";

  try {
    await downloadSalarySlip(
      button.dataset.employeeId,
      button.dataset.month
    );
  } finally {
    button.disabled = false;
    button.textContent = "Download PDF";
  }
});
