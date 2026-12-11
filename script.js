
/* ==========================================================
   HEALTHMATE - STUDENT HEALTH PASSPORT
   HCL JIGSAW | GRADE 6 PROJECT

   FILE: script.js
   PURPOSE: Complete website functionality

   NOTE:
   Records are stored locally in this browser.
   localStorage is not encrypted and is not
   secure storage of real medical information.
   ========================================================== */

"use strict";

/* ==========================================================
   1. APPLICATION SETTINGS
   ========================================================== */

const APP_CONFIG = {
    appName: "HealthMate",
    dataFile: "students.json",
    storageKey: "healthmate_demo_students_v1",
    seedExpansionKey: "healthmate_seed_50_migrated_v1",
    selectedStudentKey: "healthmate_selected_student",
    toastDuration: 4000,
    recentStudentsLimit: 6
};

/* ==========================================================
   2. APPLICATION DATA
   ========================================================== */

let students = [];
let selectedStudentId = null;
let toastTimer = null;
let currentViewMode = "card"; // "card" or "table"
let activeHealthFilter = "all"; // "all", "allergies", "conditions", "overdue", "bmi-attention", "vision"
let currentSortMode = "name-asc";
const selectedStudentIds = new Set();

const pages = {
    dashboard: {
        id: "dashboardPage",
        name: "Dashboard"
    },
    students: {
        id: "studentsPage",
        name: "All Students"
    },
    passport: {
        id: "passportPage",
        name: "Health Passport"
    },
    update: {
        id: "updatePage",
        name: "Update Records"
    }
};

/* ==========================================================
   3. HELPER FUNCTIONS
   ========================================================== */

// Find an HTML element by its ID.
function getElement(id) {
    return document.getElementById(id);
}

// Put text safely inside an HTML element.
function setText(id, value) {
    const element = getElement(id);

    if (element) {
        element.textContent = value ?? "--";
    }
}

// Get the current date as YYYY-MM-DD.
function getTodayDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// Check whether a date is valid.
function isValidDate(dateString) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateString))) {
        return false;
    }

    const [year, month, day] = dateString.split("-").map(Number);
    const date = new Date(year, month - 1, day);

    return (
        date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day
    );
}

// Display a date in an easy-to-read format.
function formatDate(dateString) {
    if (!isValidDate(dateString)) {
        return "Not Reviewed";
    }

    const [year, month, day] = dateString.split("-").map(Number);

    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

// Calculate the next review date (one year later).
function calculateNextReview(dateString) {
    if (!isValidDate(dateString)) {
        return "";
    }

    const [year, month, day] = dateString.split("-").map(Number);

    const nextYear = year + 1;

    // Adjust February 29 if the next year is not a leap year.
    const lastDayOfMonth = new Date(nextYear, month, 0).getDate();
    const adjustedDay = Math.min(day, lastDayOfMonth);

    return (
        `${nextYear}-` +
        `${String(month).padStart(2, "0")}-` +
        `${String(adjustedDay).padStart(2, "0")}`
    );
}

// Find one student by ID.
function findStudent(studentId) {
    return students.find(student => student.id === studentId);
}

// Return a clean text value.
function cleanText(value, fallback = "None") {
    if (typeof value !== "string") {
        return fallback;
    }

    const cleaned = value.trim();

    return cleaned || fallback;
}

// Calculate BMI and health category from height and weight
function calculateBMI(heightStr, weightStr) {
    if (!heightStr || !weightStr) {
        return null;
    }

    const hMatch = String(heightStr).match(/([\d.]+)/);
    const wMatch = String(weightStr).match(/([\d.]+)/);

    if (!hMatch || !wMatch) {
        return null;
    }

    const hCm = parseFloat(hMatch[1]);
    const wKg = parseFloat(wMatch[1]);

    if (isNaN(hCm) || isNaN(wKg) || hCm <= 0 || wKg <= 0) {
        return null;
    }

    const hM = hCm / 100;
    const bmiVal = wKg / (hM * hM);
    const bmi = bmiVal.toFixed(1);

    let category = "Normal";
    if (bmiVal < 16) {
        category = "Underweight";
    } else if (bmiVal < 18.5) {
        category = "Mild Thinness";
    } else if (bmiVal < 23) {
        category = "Normal";
    } else if (bmiVal < 27) {
        category = "Overweight";
    } else {
        category = "Obese";
    }

    return `${bmi} (${category})`;
}

// Calculate student age from Date of Birth
function calculateAge(dobString) {
    if (!isValidDate(dobString)) {
        return "";
    }

    const [year, month, day] = dobString.split("-").map(Number);
    const today = new Date();

    let age = today.getFullYear() - year;
    const monthDiff = today.getMonth() - (month - 1);

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
        age--;
    }

    return age >= 0 ? `${age} yrs` : "";
}

// Quick health filter helpers
function hasAllergies(student) {
    const val = cleanText(student.allergies).toLowerCase();
    return !["none", "no", "no allergies", "unknown", "not known"].includes(val);
}

function hasConditions(student) {
    const val = cleanText(student.medicalConditions).toLowerCase();
    return !["none", "no", "unknown", "not known"].includes(val);
}

function isReviewDue(student) {
    const today = getTodayDate();
    const nextReview = calculateNextReview(student.lastUpdated);
    return !nextReview || nextReview <= today;
}

function hasBmiAttention(student) {
    const bmiStr = calculateBMI(student.height, student.weight);
    if (!bmiStr) return false;
    return bmiStr.includes("Underweight") || bmiStr.includes("Overweight") || bmiStr.includes("Obese") || bmiStr.includes("Mild Thinness");
}

function hasVisionNeeds(student) {
    const val = cleanText(student.vision).toLowerCase();
    return val.includes("glasses") || val.includes("6/9") || val.includes("6/12") || val.includes("abnormal") || val.includes("needs");
}

/* ==========================================================
   4. TOAST NOTIFICATIONS
   ========================================================== */

function showToast(title, message, type = "success") {
    const toast = getElement("toastNotification");

    if (!toast) {
        return;
    }

    clearTimeout(toastTimer);

    setText("toastTitle", title);
    setText("toastMessage", message);

    toast.classList.toggle("error", type === "error");

    const icon = toast.querySelector(".toast-icon i");

    if (icon) {
        icon.className =
            type === "error"
                ? "fa-solid fa-circle-exclamation"
                : "fa-solid fa-circle-check";
    }

    toast.hidden = false;

    toastTimer = setTimeout(() => {
        toast.hidden = true;
    }, APP_CONFIG.toastDuration);
}

function closeToast() {
    const toast = getElement("toastNotification");

    if (toast) {
        toast.hidden = true;
    }

    clearTimeout(toastTimer);
}

/* ==========================================================
   5. LOAD STUDENT RECORDS
   ========================================================== */

function mergeSeedExpansion(currentRecords, seedRecords) {
    const existingIds = new Set(currentRecords.map(student => student.id));
    const additions = seedRecords.filter(student => {
        const idNumber = Number.parseInt(String(student.id).replace("STU-", ""), 10);
        return idNumber >= 1011 && !existingIds.has(student.id);
    });

    return currentRecords.concat(additions);
}

async function loadStudents() {
    try {
        let saved = null;
        try {
            const raw = localStorage.getItem(APP_CONFIG.storageKey);
            if (raw !== null) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) saved = parsed;
            }
        } catch (error) { console.warn("Saved records unavailable.", error); }
        if (saved !== null) {
            students = saved;
            // Enrich older saved records and append the expanded school-wide seed once.
            try {
                const needsStarterEnrichment = students.some(s => s.id && s.id.startsWith("STU-10") && (!s.height || s.height === "Not recorded" || !s.dateOfBirth));
                let seedExpansionComplete = false;

                try {
                    seedExpansionComplete = localStorage.getItem(APP_CONFIG.seedExpansionKey) === "1";
                } catch (error) {
                    console.warn("Seed migration marker unavailable.", error);
                }

                const hasOriginalSeedRecord = students.some(student => {
                    const idNumber = Number.parseInt(String(student.id).replace("STU-", ""), 10);
                    return idNumber >= 1001 && idNumber <= 1010;
                });
                const needsSeedExpansion = students.length > 0 && hasOriginalSeedRecord && !seedExpansionComplete;

                if ((needsStarterEnrichment || needsSeedExpansion) && typeof fetch !== "undefined") {
                    const response = await fetch(APP_CONFIG.dataFile);
                    if (response && response.ok) {
                        const defaults = await response.json();
                        if (Array.isArray(defaults)) {
                            let expandedSeed = false;

                            if (needsStarterEnrichment) {
                                const defaultMap = new Map(defaults.map(d => [d.id, d]));
                                students = students.map(s => {
                                    const def = defaultMap.get(s.id);
                                    if (def) {
                                        return {
                                            ...def,
                                            ...s,
                                            height: (s.height && s.height !== "Not recorded" && s.height !== "Not Available") ? s.height : (def.height || ""),
                                            weight: (s.weight && s.weight !== "Not recorded" && s.weight !== "Not Available") ? s.weight : (def.weight || ""),
                                            dateOfBirth: (s.dateOfBirth && s.dateOfBirth !== "Not Available") ? s.dateOfBirth : (def.dateOfBirth || ""),
                                            vision: (s.vision && s.vision !== "Not Available") ? s.vision : (def.vision || ""),
                                            dentalHealth: (s.dentalHealth && s.dentalHealth !== "Not Available") ? s.dentalHealth : (def.dentalHealth || ""),
                                            vitalsHistory: (Array.isArray(s.vitalsHistory) && s.vitalsHistory.length > 0 && s.vitalsHistory[0].height !== "Not recorded")
                                                ? s.vitalsHistory
                                                : (def.vitalsHistory || [])
                                        };
                                    }
                                    return s;
                                });
                            }

                            if (needsSeedExpansion) {
                                students = mergeSeedExpansion(students, defaults);
                                expandedSeed = true;
                            }

                            const savedSuccessfully = saveStudentsToStorage();

                            if (expandedSeed && savedSuccessfully) {
                                localStorage.setItem(APP_CONFIG.seedExpansionKey, "1");
                            }
                        }
                    }
                }
            } catch (migErr) {
                console.warn("Starter records migration check:", migErr);
            }
        } else {
            const response = await fetch(APP_CONFIG.dataFile);
            if (!response.ok) throw new Error("Could not load students.json");
            students = await response.json();
            if (!Array.isArray(students)) throw new Error("Student data must be an array.");
            try { localStorage.setItem(APP_CONFIG.seedExpansionKey, "1"); } catch { /* Optional migration marker. */ }
        }

        // Clean old starter-record suffixes for returning browsers and ensure vitals history.
        students = students.map(student => ({
            ...student,
            medications: typeof student.medications === "string" ? student.medications.replace(/ \(Demo\)$/i, "") : student.medications,
            guardianName: typeof student.guardianName === "string" ? student.guardianName.replace(/ \(Fictional\)$/i, "") : student.guardianName,
            vitalsHistory: Array.isArray(student.vitalsHistory) && student.vitalsHistory.length > 0 ? student.vitalsHistory : [{
                date: isValidDate(student.lastUpdated) ? student.lastUpdated : getTodayDate(),
                height: student.height || "Not recorded",
                weight: student.weight || "Not recorded",
                bmi: calculateBMI(student.height, student.weight) || "Not calculated",
                notes: "Baseline Assessment"
            }]
        }));

        // Restore previously selected student.
        try { selectedStudentId = sessionStorage.getItem(APP_CONFIG.selectedStudentKey); } catch { selectedStudentId = null; }

        if (!findStudent(selectedStudentId)) {
            selectedStudentId = students[0]?.id || null;
        }

        refreshApplication();

        if (students.length === 0) {
            showToast(
                "No Students Yet",
                "Use Add New Student to create your first health passport.",
                "error"
            );
        }

    } catch (error) {
        console.error("Student loading error:", error);

        students = [];
        selectedStudentId = null;

        refreshApplication();

        showToast(
            "Unable to Load Records",
            "Check students.json and open the project using Live Server.",
            "error"
        );
    }
}

/* ==========================================================
   6. SAVE RECORDS
   ========================================================== */

function saveStudentsToStorage() {
    try {
        localStorage.setItem(
            APP_CONFIG.storageKey,
            JSON.stringify(students)
        );

        return true;

    } catch (error) {
        console.error("Unable to save records:", error);

        showToast(
            "Save Failed",
            "Browser storage is unavailable.",
            "error"
        );

        return false;
    }
}

/* ==========================================================
   7. PAGE NAVIGATION
   ========================================================== */

function navigateTo(pageName) {
    if (!pages[pageName]) {
        return;
    }

    // Hide every page.
    document.querySelectorAll(".page-section").forEach(page => {
        page.classList.remove("active");
        page.hidden = true;
    });

    // Show selected page.
    const activePage = getElement(pages[pageName].id);

    if (activePage) {
        activePage.hidden = false;
        activePage.classList.add("active");
    }

    // Update sidebar navigation.
    document.querySelectorAll(".nav-item").forEach(button => {
        const isActive = button.dataset.page === pageName;

        button.classList.toggle("active", isActive);

        if (isActive) {
            button.setAttribute("aria-current", "page");
        } else {
            button.removeAttribute("aria-current");
        }
    });

    setText("currentPageName", pages[pageName].name);

    // Refresh content for the selected screen.
    if (pageName === "students") {
        renderStudents();
    }

    if (pageName === "passport") {
        renderPassport();
    }

    if (pageName === "update") {
        populateUpdateForm();
    }

    closeSidebar();

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

/* ==========================================================
   8. MOBILE SIDEBAR
   ========================================================== */

function toggleSidebar() {
    const sidebar = getElement("sidebar");
    const button = getElement("menuToggle");

    if (!sidebar) {
        return;
    }

    const isOpen = sidebar.classList.toggle("open");

    if (button) {
        button.setAttribute("aria-expanded", String(isOpen));
    }
}

function closeSidebar() {
    getElement("sidebar")?.classList.remove("open");

    getElement("menuToggle")?.setAttribute(
        "aria-expanded",
        "false"
    );
}

/* ==========================================================
   9. DASHBOARD STATISTICS
   ========================================================== */

function updateDashboardStatistics() {
    const totalStudents = students.length;

    const allergyCount = students.filter(student => hasAllergies(student)).length;

    const reviewDueCount = students.filter(student => isReviewDue(student)).length;

    setText("totalStudents", totalStudents);
    setText("totalPassports", totalStudents);
    setText("allergyCount", allergyCount);
    setText("reviewDueCount", reviewDueCount);

    renderAnalyticsCharts();
}

function renderAnalyticsCharts() {
    const total = students.length;
    setText("analyticsTotalRecords", `${total} Records`);

    // 1. Blood Group Distribution
    const bgContainer = getElement("bloodGroupAnalytics");
    if (bgContainer) {
        bgContainer.replaceChildren();
        if (total === 0) {
            bgContainer.innerHTML = '<p class="text-muted" style="font-size:12px;">No student records available.</p>';
        } else {
            const counts = {};
            students.forEach(s => {
                const bg = s.bloodGroup || "Unknown";
                counts[bg] = (counts[bg] || 0) + 1;
            });

            const sortedBgs = Object.entries(counts).sort((a, b) => b[1] - a[1]);
            const colors = ["fill-red", "fill-blue", "fill-green", "fill-amber", "fill-purple", "fill-teal"];

            sortedBgs.slice(0, 5).forEach(([bg, count], idx) => {
                const pct = Math.round((count / total) * 100);
                const item = document.createElement("div");
                item.className = "analytics-bar-item";
                item.innerHTML = `
                    <div class="bar-item-info">
                        <span>${bg} (${count} students)</span>
                        <span>${pct}%</span>
                    </div>
                    <div class="bar-track">
                        <div class="bar-fill ${colors[idx % colors.length]}" style="width: ${pct}%"></div>
                    </div>
                `;
                bgContainer.appendChild(item);
            });
        }
    }

    // 2. BMI & Body Composition Distribution
    const bmiContainer = getElement("bmiAnalytics");
    if (bmiContainer) {
        bmiContainer.replaceChildren();
        if (total === 0) {
            bmiContainer.innerHTML = '<p class="text-muted" style="font-size:12px;">No student records available.</p>';
        } else {
            let normal = 0, under = 0, over = 0;
            students.forEach(s => {
                const bmi = calculateBMI(s.height, s.weight);
                if (!bmi) return;
                if (bmi.includes("Normal")) normal++;
                else if (bmi.includes("Underweight") || bmi.includes("Thinness")) under++;
                else over++;
            });

            const categories = [
                { label: "Normal / Healthy Weight", count: normal, color: "fill-green" },
                { label: "Mild Thinness / Underweight", count: under, color: "fill-amber" },
                { label: "Overweight / Needs Attention", count: over, color: "fill-red" }
            ];

            categories.forEach(cat => {
                const pct = total > 0 ? Math.round((cat.count / total) * 100) : 0;
                const item = document.createElement("div");
                item.className = "analytics-bar-item";
                item.innerHTML = `
                    <div class="bar-item-info">
                        <span>${cat.label} (${cat.count})</span>
                        <span>${pct}%</span>
                    </div>
                    <div class="bar-track">
                        <div class="bar-fill ${cat.color}" style="width: ${pct}%"></div>
                    </div>
                `;
                bmiContainer.appendChild(item);
            });
        }
    }

    // 3. Health Status & Compliance
    const statusContainer = getElement("healthStatusAnalytics");
    if (statusContainer) {
        statusContainer.replaceChildren();
        if (total === 0) {
            statusContainer.innerHTML = '<p class="text-muted" style="font-size:12px;">No student records available.</p>';
            setText("analyticsReviewCompliance", "--");
        } else {
            const dueCount = students.filter(s => isReviewDue(s)).length;
            const upToDate = total - dueCount;
            const compliancePct = Math.round((upToDate / total) * 100);

            setText("analyticsReviewCompliance", `${compliancePct}% Compliant`);

            const meter = document.createElement("div");
            meter.className = "compliance-meter-box";
            meter.innerHTML = `
                <div class="compliance-circle" style="border-color: ${compliancePct >= 70 ? '#16a34a' : '#d97706'}">
                    ${compliancePct}%
                    <span>Up to Date</span>
                </div>
                <div style="font-size:11px; display:flex; flex-direction:column; gap:4px;">
                    <div><strong>${upToDate} of ${total}</strong> records reviewed recently</div>
                    <div style="color:var(--text-muted);">${dueCount} records currently due for review</div>
                </div>
            `;
            statusContainer.appendChild(meter);

            const allergiesCount = students.filter(s => hasAllergies(s)).length;
            const conditionsCount = students.filter(s => hasConditions(s)).length;

            const extra = document.createElement("div");
            if (extra.style) extra.style.cssText = "display:flex; justify-content:space-between; font-size:11px; margin-top:8px;";
            extra.innerHTML = `
                <span><i class="fa-solid fa-triangle-exclamation" style="color:#d97706"></i> ${allergiesCount} with allergies</span>
                <span><i class="fa-solid fa-heart-pulse" style="color:#0284c7"></i> ${conditionsCount} with conditions</span>
            `;
            statusContainer.appendChild(extra);
        }
    }
}

/* ==========================================================
   10. CREATE STUDENT CARDS
   ========================================================== */

function createStudentCard(student, index) {
    const card = document.createElement("article");
    card.className = "student-card";

    if (selectedStudentIds.has(student.id)) {
        card.classList.add("selected");
    }

    // Selection checkbox
    const selectWrapper = document.createElement("div");
    selectWrapper.className = "card-select-wrapper";

    const selectCheck = document.createElement("input");
    selectCheck.type = "checkbox";
    selectCheck.className = "student-card-checkbox";
    selectCheck.checked = selectedStudentIds.has(student.id);
    selectCheck.setAttribute("aria-label", `Select ${student.name}`);
    selectCheck.addEventListener("click", e => e.stopPropagation());
    selectCheck.addEventListener("change", e => {
        toggleStudentSelection(student.id, e.target.checked);
    });

    selectWrapper.appendChild(selectCheck);
    card.appendChild(selectWrapper);

    // Student information header.
    const top = document.createElement("div");
    top.className = "student-card-top";

    const avatar = document.createElement("div");

    const avatarColors = ["", "green", "purple", "orange"];

    avatar.className =
        `student-card-avatar ${avatarColors[index % 4]}`;

    const avatarIcon = document.createElement("i");
    avatarIcon.className = "fa-solid fa-user-graduate";

    avatar.appendChild(avatarIcon);

    const info = document.createElement("div");
    info.className = "student-card-info";

    const name = document.createElement("h4");
    name.textContent = student.name;

    const subtitle = document.createElement("p");
    subtitle.textContent = `Student ID: ${student.id}`;

    info.append(name, subtitle);
    top.append(avatar, info);

    // Student information chips.
    const details = document.createElement("div");
    details.className = "student-card-details";

    const classChip = document.createElement("span");
    classChip.className = "student-chip";

    const classIcon = document.createElement("i");
    classIcon.className = "fa-solid fa-school";

    const classText = document.createElement("span");
    classText.textContent = student.class;

    classChip.append(classIcon, classText);

    const bloodChip = document.createElement("span");
    bloodChip.className = "student-chip";

    const bloodIcon = document.createElement("i");
    bloodIcon.className = "fa-solid fa-droplet";

    const bloodText = document.createElement("span");
    bloodText.textContent =
        cleanText(student.bloodGroup, "Unknown");

    bloodChip.append(bloodIcon, bloodText);

    details.append(classChip, bloodChip);

    if (student.height) {
        const heightChip = document.createElement("span");
        heightChip.className = "student-chip";

        const heightIcon = document.createElement("i");
        heightIcon.className = "fa-solid fa-ruler-vertical";

        const heightText = document.createElement("span");
        heightText.textContent = cleanText(student.height);

        heightChip.append(heightIcon, heightText);
        details.append(heightChip);
    }

    if (student.weight) {
        const weightChip = document.createElement("span");
        weightChip.className = "student-chip";

        const weightIcon = document.createElement("i");
        weightIcon.className = "fa-solid fa-weight-scale";

        const weightText = document.createElement("span");
        weightText.textContent = cleanText(student.weight);

        weightChip.append(weightIcon, weightText);
        details.append(weightChip);
    }

    // View passport button.
    const bottom = document.createElement("div");
    bottom.className = "student-card-bottom";

    const viewButton = document.createElement("button");

    viewButton.type = "button";
    viewButton.className = "btn btn-outline";

    viewButton.textContent = "View Health Passport";

    viewButton.setAttribute(
        "aria-label",
        `View health passport for ${student.name}`
    );

    viewButton.addEventListener("click", () => {
        selectStudent(student.id);
        navigateTo("passport");
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-danger";
    deleteButton.textContent = "Delete";
    deleteButton.setAttribute("aria-label", `Delete ${student.name}`);
    deleteButton.addEventListener("click", () => requestDeleteStudent(student.id));
    bottom.append(viewButton, deleteButton);

    card.append(top, details, bottom);

    return card;
}

/* ==========================================================
   11. RECENT STUDENTS ON DASHBOARD
   ========================================================== */

function renderRecentStudents() {
    const container = getElement("recentStudentsGrid");

    if (!container) {
        return;
    }

    container.replaceChildren();

    const recentStudents = students.slice(
        0,
        APP_CONFIG.recentStudentsLimit
    );

    recentStudents.forEach((student, index) => {
        container.appendChild(
            createStudentCard(student, index)
        );
    });
}

/* ==========================================================
   12. STUDENT SEARCH AND FILTER
   ========================================================== */

function renderStudents() {
    const container = getElement("studentsGrid");
    const emptyState = getElement("emptySearchState");

    if (!container) {
        return;
    }

    const searchText = (
        getElement("studentSearch")?.value || ""
    ).trim().toLowerCase();

    const selectedClass =
        getElement("classFilter")?.value || "all";

    const grade = getElement("gradeFilter")?.value || "all";
    const section = getElement("sectionFilter")?.value || "all";

    // 1. Base filter by search text, class, grade, section
    const baseFiltered = students.filter(student => {
        const nameMatches = student.name
            .toLowerCase()
            .includes(searchText);

        const idMatches = student.id
            .toLowerCase()
            .includes(searchText);

        const matchesSearch = nameMatches || idMatches;

        const matchesClass =
            selectedClass === "all" ||
            student.class === selectedClass;

        const parts = classParts(student);
        return matchesSearch && matchesClass && (grade === "all" || grade === parts.grade) && (section === "all" || section === parts.section);
    });

    // 2. Update quick health filter counts
    setText("chipCountAll", baseFiltered.length);
    setText("chipCountAllergies", baseFiltered.filter(hasAllergies).length);
    setText("chipCountConditions", baseFiltered.filter(hasConditions).length);
    setText("chipCountOverdue", baseFiltered.filter(isReviewDue).length);
    setText("chipCountBmi", baseFiltered.filter(hasBmiAttention).length);
    setText("chipCountVision", baseFiltered.filter(hasVisionNeeds).length);

    // 3. Apply active health filter chip
    let finalFiltered = baseFiltered.filter(student => {
        if (activeHealthFilter === "allergies") return hasAllergies(student);
        if (activeHealthFilter === "conditions") return hasConditions(student);
        if (activeHealthFilter === "overdue") return isReviewDue(student);
        if (activeHealthFilter === "bmi-attention") return hasBmiAttention(student);
        if (activeHealthFilter === "vision") return hasVisionNeeds(student);
        return true;
    });

    // 4. Apply sorting
    const sortSelect = getElement("sortStudentsSelect");
    const sortMode = sortSelect?.value || currentSortMode;
    finalFiltered = sortStudents(finalFiltered, sortMode);

    // 5. Render Card View
    container.replaceChildren();
    finalFiltered.forEach((student, index) => {
        container.appendChild(
            createStudentCard(student, index)
        );
    });

    // 6. Render Spreadsheet Table View
    renderStudentsTable(finalFiltered);

    // 7. Toggle visibility according to current view mode
    const tableContainer = getElement("studentsTableContainer");
    if (tableContainer) {
        tableContainer.hidden = currentViewMode !== "table";
    }
    container.hidden = currentViewMode === "table";

    // 8. Result counts and empty state
    setText(
        "studentResultCount",
        `${finalFiltered.length} student(s) found`
    );

    setText("batchTotalFilteredCount", finalFiltered.length);
    updateBatchActionBar();

    if (emptyState) {
        emptyState.hidden = finalFiltered.length > 0;
    }
}

function clearStudentSearch() {
    getElement("gradeFilter").value = "all";
    getElement("sectionFilter").value = "all";
    const search = getElement("studentSearch");
    const filter = getElement("classFilter");
    const sort = getElement("sortStudentsSelect");

    if (search) search.value = "";
    if (filter) filter.value = "all";
    if (sort) sort.value = "name-asc";

    activeHealthFilter = "all";
    document.querySelectorAll(".chip-filter").forEach(b => {
        b.classList.toggle("active", b.dataset.filter === "all");
    });

    renderStudents();
}

function sortStudents(list, mode) {
    const copy = [...list];
    switch (mode) {
        case "name-desc":
            return copy.sort((a, b) => b.name.localeCompare(a.name));
        case "id-asc":
            return copy.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
        case "class-asc":
            return copy.sort((a, b) => a.class.localeCompare(b.class, undefined, { numeric: true }));
        case "review-due":
            return copy.sort((a, b) => {
                const da = a.lastUpdated || "9999";
                const db = b.lastUpdated || "9999";
                return da.localeCompare(db);
            });
        case "bmi-desc":
            return copy.sort((a, b) => {
                const bmib = parseFloat(calculateBMI(b.height, b.weight)) || 0;
                const bmia = parseFloat(calculateBMI(a.height, a.weight)) || 0;
                return bmib - bmia;
            });
        case "bmi-asc":
            return copy.sort((a, b) => {
                const bmib = parseFloat(calculateBMI(b.height, b.weight)) || 0;
                const bmia = parseFloat(calculateBMI(a.height, a.weight)) || 0;
                return bmia - bmib;
            });
        case "height-desc":
            return copy.sort((a, b) => {
                const ha = parseFloat(String(a.height).match(/[\d.]+/)?.[0]) || 0;
                const hb = parseFloat(String(b.height).match(/[\d.]+/)?.[0]) || 0;
                return hb - ha;
            });
        case "weight-desc":
            return copy.sort((a, b) => {
                const wa = parseFloat(String(a.weight).match(/[\d.]+/)?.[0]) || 0;
                const wb = parseFloat(String(b.weight).match(/[\d.]+/)?.[0]) || 0;
                return wb - wa;
            });
        case "name-asc":
        default:
            return copy.sort((a, b) => a.name.localeCompare(b.name));
    }
}

function setViewMode(mode) {
    currentViewMode = mode;
    const cardBtn = getElement("cardViewBtn");
    const tableBtn = getElement("tableViewBtn");
    if (cardBtn) cardBtn.classList.toggle("active", mode === "card");
    if (tableBtn) tableBtn.classList.toggle("active", mode === "table");

    const grid = getElement("studentsGrid");
    const table = getElement("studentsTableContainer");
    if (grid) grid.hidden = mode === "table";
    if (table) table.hidden = mode !== "table";
}

function renderStudentsTable(list) {
    const tbody = getElement("studentsTableBody");
    if (!tbody) return;
    tbody.replaceChildren();

    const selectAllCheck = getElement("selectAllCheckbox");
    if (selectAllCheck) {
        selectAllCheck.checked = list.length > 0 && list.every(s => selectedStudentIds.has(s.id));
    }

    list.forEach(student => {
        const row = document.createElement("tr");
        if (selectedStudentIds.has(student.id)) row.classList.add("selected");

        const isChecked = selectedStudentIds.has(student.id);
        const bmiStr = calculateBMI(student.height, student.weight) || "--";
        const hasAllergy = hasAllergies(student);
        const hasCond = hasConditions(student);

        row.innerHTML = `
            <td class="col-checkbox">
                <input type="checkbox" class="student-table-checkbox" data-id="${student.id}" ${isChecked ? "checked" : ""} aria-label="Select ${student.name}">
            </td>
            <td>
                <strong>${student.name}</strong>
                <div style="font-size:10px; color:var(--text-light);">${student.id}</div>
            </td>
            <td><span class="student-chip">${student.class}</span></td>
            <td><span class="student-chip"><i class="fa-solid fa-droplet text-red"></i> ${cleanText(student.bloodGroup, "Unknown")}</span></td>
            <td>
                <div>${cleanText(student.height, "--")}</div>
                <div style="font-size:10px; color:var(--text-muted);">${cleanText(student.weight, "--")}</div>
            </td>
            <td>
                <span class="student-chip" style="font-size:10px;">${bmiStr}</span>
            </td>
            <td>
                <div style="font-size:11px;">${hasAllergy ? `<span style="color:#d97706; font-weight:800;">${student.allergies}</span>` : 'None'}</div>
                <div style="font-size:10px; color:var(--text-muted);">${hasCond ? student.medicalConditions : ''}</div>
            </td>
            <td>
                <div>${cleanText(student.guardianName, "--")}</div>
                <div style="font-size:10px; color:var(--text-muted);">${cleanText(student.emergencyContact, "--")}</div>
            </td>
            <td class="col-actions">
                <div class="table-actions-cell">
                    <button type="button" class="btn btn-outline table-view-passport" data-id="${student.id}">Passport</button>
                    <button type="button" class="btn btn-danger table-delete-btn" data-id="${student.id}">Delete</button>
                </div>
            </td>
        `;

        const chk = row.querySelector(".student-table-checkbox");
        if (chk) {
            chk.addEventListener("change", e => {
                toggleStudentSelection(student.id, e.target.checked);
            });
        }

        const viewBtn = row.querySelector(".table-view-passport");
        if (viewBtn) {
            viewBtn.addEventListener("click", () => {
                selectStudent(student.id);
                navigateTo("passport");
            });
        }

        const delBtn = row.querySelector(".table-delete-btn");
        if (delBtn) {
            delBtn.addEventListener("click", () => {
                requestDeleteStudent(student.id);
            });
        }

        tbody.appendChild(row);
    });
}

function toggleStudentSelection(studentId, isSelected) {
    if (isSelected) {
        selectedStudentIds.add(studentId);
    } else {
        selectedStudentIds.delete(studentId);
    }
    updateBatchActionBar();

    // Sync checkboxes in both cards and table
    document.querySelectorAll(`input[data-id="${studentId}"]`).forEach(input => {
        input.checked = isSelected;
    });

    document.querySelectorAll(".student-card").forEach(card => {
        const chk = card.querySelector(".student-card-checkbox");
        if (chk && chk.dataset.id === studentId) {
            card.classList.toggle("selected", isSelected);
        }
    });

    document.querySelectorAll("#studentsTableBody tr").forEach(row => {
        const chk = row.querySelector(".student-table-checkbox");
        if (chk && chk.dataset.id === studentId) {
            row.classList.toggle("selected", isSelected);
        }
    });
}

function updateBatchActionBar() {
    const bar = getElement("batchActionBar");
    if (!bar) return;

    const count = selectedStudentIds.size;
    setText("batchSelectedCount", count);
    bar.hidden = count === 0;
}

function selectAllFilteredStudents() {
    const searchText = (getElement("studentSearch")?.value || "").trim().toLowerCase();
    const selectedClass = getElement("classFilter")?.value || "all";
    const grade = getElement("gradeFilter")?.value || "all";
    const section = getElement("sectionFilter")?.value || "all";

    const filtered = students.filter(student => {
        const nameMatches = student.name.toLowerCase().includes(searchText);
        const idMatches = student.id.toLowerCase().includes(searchText);
        const matchesClass = selectedClass === "all" || student.class === selectedClass;
        const parts = classParts(student);
        const matchesGrade = grade === "all" || grade === parts.grade;
        const matchesSection = section === "all" || section === parts.section;
        return (nameMatches || idMatches) && matchesClass && matchesGrade && matchesSection;
    });

    filtered.forEach(s => selectedStudentIds.add(s.id));
    renderStudents();
    updateBatchActionBar();
}

function deselectAllStudents() {
    selectedStudentIds.clear();
    renderStudents();
    updateBatchActionBar();
}

function batchExportSelected() {
    if (selectedStudentIds.size === 0) {
        showToast("No Students Selected", "Select students using checkboxes to export.", "error");
        return;
    }
    const selectedList = students.filter(s => selectedStudentIds.has(s.id));
    exportStudentsToExcel(selectedList);
}

/* ==========================================================
   QR CODE GENERATOR & EMERGENCY ACCESS
   ========================================================== */

function generateQRCodeMatrix(text) {
    const EXP = new Uint8Array(512);
    const LOG = new Uint8Array(256);
    let v = 1;
    for (let i = 0; i < 255; i++) {
        EXP[i] = v;
        LOG[v] = i;
        v = (v << 1) ^ (v >= 128 ? 0x11d : 0);
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

    const VERSIONS = [
        null,
        { v: 1, size: 21, total: 26, ec: 7, data: 19 },
        { v: 2, size: 25, total: 44, ec: 10, data: 34, align: [6, 18] },
        { v: 3, size: 29, total: 70, ec: 15, data: 55, align: [6, 22] },
        { v: 4, size: 33, total: 100, ec: 20, data: 80, align: [6, 26] },
        { v: 5, size: 37, total: 134, ec: 26, data: 108, align: [6, 30] },
        { v: 6, size: 41, total: 172, ec: 36, data: 136, align: [6, 34] },
        { v: 7, size: 45, total: 196, ec: 40, data: 156, align: [6, 22, 38] },
        { v: 8, size: 49, total: 242, ec: 48, data: 194, align: [6, 24, 42] }
    ];

    const utf8Bytes = encodeQrUtf8(text);

    let spec = null;
    for (let i = 1; i < VERSIONS.length; i++) {
        if (VERSIONS[i].data >= utf8Bytes.length + 3) {
            spec = VERSIONS[i];
            break;
        }
    }
    if (!spec) spec = VERSIONS[VERSIONS.length - 1];

    const bits = [];
    const pushBits = (val, count) => {
        for (let i = count - 1; i >= 0; i--) {
            bits.push((val >> i) & 1);
        }
    };

    pushBits(4, 4);
    pushBits(utf8Bytes.length, 8);
    for (const b of utf8Bytes) {
        pushBits(b, 8);
    }
    const maxBits = spec.data * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) {
        bits.push(0);
    }
    while (bits.length % 8 !== 0) {
        bits.push(0);
    }
    const pad = [0xec, 0x11];
    let padIdx = 0;
    while (bits.length < maxBits) {
        pushBits(pad[padIdx % 2], 8);
        padIdx++;
    }

    const dataWords = [];
    for (let i = 0; i < bits.length; i += 8) {
        let word = 0;
        for (let j = 0; j < 8; j++) {
            word = (word << 1) | bits[i + j];
        }
        dataWords.push(word);
    }

    let poly = [1];
    for (let i = 0; i < spec.ec; i++) {
        const next = new Array(poly.length + 1).fill(0);
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= gfMul(poly[j], EXP[i]);
            next[j + 1] ^= poly[j];
        }
        poly = next;
    }

    const ecWords = new Array(spec.ec).fill(0);
    for (let i = 0; i < dataWords.length; i++) {
        const factor = dataWords[i] ^ ecWords[0];
        ecWords.shift();
        ecWords.push(0);
        for (let j = 0; j < spec.ec; j++) {
            // The polynomial above is built constant-term first, while
            // synthetic division consumes coefficients from highest degree.
            ecWords[j] ^= gfMul(poly[spec.ec - 1 - j], factor);
        }
    }

    const allCodewords = dataWords.concat(ecWords);
    const size = spec.size;
    const matrix = Array.from({ length: size }, () => new Array(size).fill(null));
    const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

    function placeFinder(r0, c0) {
        for (let r = -1; r <= 7; r++) {
            for (let c = -1; c <= 7; c++) {
                const row = r0 + r;
                const col = c0 + c;
                if (row >= 0 && row < size && col >= 0 && col < size) {
                    let val = 0;
                    if (r >= 0 && r <= 6 && c >= 0 && c <= 6) {
                        if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) {
                            val = 1;
                        }
                    }
                    matrix[row][col] = val;
                    reserved[row][col] = true;
                }
            }
        }
    }

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
        if (!reserved[6][i]) {
            matrix[6][i] = i % 2 === 0 ? 1 : 0;
            reserved[6][i] = true;
        }
        if (!reserved[i][6]) {
            matrix[i][6] = i % 2 === 0 ? 1 : 0;
            reserved[i][6] = true;
        }
    }

    if (spec.align) {
        for (const r of spec.align) {
            for (const c of spec.align) {
                if (reserved[r][c]) continue;
                for (let dr = -2; dr <= 2; dr++) {
                    for (let dc = -2; dc <= 2; dc++) {
                        const isBorder = Math.abs(dr) === 2 || Math.abs(dc) === 2;
                        const isCenter = dr === 0 && dc === 0;
                        matrix[r + dr][c + dc] = isBorder || isCenter ? 1 : 0;
                        reserved[r + dr][c + dc] = true;
                    }
                }
            }
        }
    }

    matrix[size - 8][8] = 1;
    reserved[size - 8][8] = true;

    for (let i = 0; i < 9; i++) {
        if (i < size) {
            reserved[8][i] = true;
            reserved[i][8] = true;
        }
    }
    for (let i = size - 8; i < size; i++) {
        reserved[8][i] = true;
        reserved[i][8] = true;
    }

    let bitIdx = 0;
    const totalDataBits = allCodewords.length * 8;
    const getBit = (idx) => (idx < totalDataBits ? (allCodewords[idx >> 3] >> (7 - (idx & 7))) & 1 : 0);

    let right = size - 1;
    let upward = true;

    while (right > 0) {
        if (right === 6) right--;
        for (let vertical = 0; vertical < size; vertical++) {
            const r = upward ? size - 1 - vertical : vertical;
            for (let c = right; c > right - 2; c--) {
                if (!reserved[r][c]) {
                    const rawBit = getBit(bitIdx++);
                    const mask = (r + c) % 2 === 0 ? 1 : 0;
                    matrix[r][c] = rawBit ^ mask;
                }
            }
        }
        upward = !upward;
        right -= 2;
    }

    // Error-correction level L with mask 0 (0x77C4), least-significant bit first.
    // QR format information is placed in this order around the finder patterns.
    const formatBits = [0, 0, 1, 0, 0, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1];
    for (let i = 0; i <= 5; i++) matrix[i][8] = formatBits[i];
    matrix[7][8] = formatBits[6];
    matrix[8][8] = formatBits[7];
    matrix[8][7] = formatBits[8];
    for (let i = 9; i < 15; i++) matrix[8][14 - i] = formatBits[i];

    for (let i = 0; i < 8; i++) matrix[size - 1 - i][8] = formatBits[i];
    for (let i = 8; i < 15; i++) matrix[8][size - 15 + i] = formatBits[i];
    matrix[size - 8][8] = 1;

    return { size, matrix };
}

function encodeQrUtf8(text) {
    const bytes = [];

    for (const symbol of String(text)) {
        const code = symbol.codePointAt(0);

        if (code < 0x80) {
            bytes.push(code);
        } else if (code < 0x800) {
            bytes.push(
                0xc0 | (code >> 6),
                0x80 | (code & 0x3f)
            );
        } else if (code < 0x10000) {
            bytes.push(
                0xe0 | (code >> 12),
                0x80 | ((code >> 6) & 0x3f),
                0x80 | (code & 0x3f)
            );
        } else {
            bytes.push(
                0xf0 | (code >> 18),
                0x80 | ((code >> 12) & 0x3f),
                0x80 | ((code >> 6) & 0x3f),
                0x80 | (code & 0x3f)
            );
        }
    }

    return bytes;
}

function cleanQrField(value) {
    return String(value ?? "")
        .replace(/[|\r\n]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function limitQrField(value, maxBytes) {
    let result = "";

    for (const symbol of cleanQrField(value)) {
        if (encodeQrUtf8(result + symbol).length > maxBytes) {
            break;
        }

        result += symbol;
    }

    return result;
}

function buildEmergencyQrData(student) {
    // Version 5-L holds this payload in one standards-compliant RS block.
    // Keeping the payload at 104 bytes prevents the encoder from selecting
    // later versions that require interleaved error-correction blocks.
    const maxPayloadBytes = 104;
    let payload = "HM1";

    const addRequired = (key, value, maxBytes) => {
        payload += `|${key}=${limitQrField(value, maxBytes) || "-"}`;
    };

    const addOptional = (key, value, maxBytes) => {
        const cleaned = cleanQrField(value);

        if (!cleaned || cleaned.toLowerCase() === "none") {
            return;
        }

        const prefix = `|${key}=`;
        const room = maxPayloadBytes - encodeQrUtf8(payload + prefix).length;

        if (room <= 0) {
            return;
        }

        const fitted = limitQrField(cleaned, Math.min(maxBytes, room));

        if (fitted) {
            payload += prefix + fitted;
        }
    };

    addRequired("N", student.name, 24);
    addRequired("I", student.id, 18);
    addRequired("C", student.class, 14);
    addRequired("B", student.bloodGroup, 5);
    addRequired("T", student.emergencyContact, 20);
    addOptional("A", student.allergies, 22);
    addOptional("D", student.medicalConditions, 22);
    addOptional("M", student.medications, 22);

    return payload;
}

function generateQRCodeSVG(text, padding = 4) {
    const { size, matrix } = generateQRCodeMatrix(text);
    const totalSize = size + padding * 2;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalSize} ${totalSize}" class="qr-svg" role="img" aria-label="QR Code">\n`;
    svg += `  <rect width="${totalSize}" height="${totalSize}" fill="#ffffff"/>\n`;
    svg += `  <path fill="#172033" d="`;
    let path = '';
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (matrix[r][c] === 1) {
                path += `M${c + padding},${r + padding}h1v1h-1z `;
            }
        }
    }
    svg += `${path.trim()}"/>\n</svg>`;
    return svg;
}

function renderEmergencyQRCode(student) {
    const qrBox = getElement("passportQrBox");
    if (!qrBox) return;
    if (!student) {
        qrBox.replaceChildren();
        return;
    }
    const qrData = buildEmergencyQrData(student);
    qrBox.innerHTML = generateQRCodeSVG(qrData, 4);
}

function openEmergencyQrModal() {
    const student = findStudent(selectedStudentId);
    if (!student) {
        showToast("No Student Selected", "Select a student to view emergency QR code.", "error");
        return;
    }

    const largeQrBox = getElement("largeQrBox");
    const summaryBox = getElement("emergencyQrSummary");
    const title = getElement("emergencyQrTitle");
    const dialog = getElement("emergencyQrDialog");

    if (title) {
        title.textContent = `${student.name} - Emergency Health Card`;
    }

    const qrData = buildEmergencyQrData(student);

    if (largeQrBox) {
        largeQrBox.innerHTML = generateQRCodeSVG(qrData, 4);
    }

    if (summaryBox) {
        const studentBmi = calculateBMI(student.height, student.weight);
        summaryBox.innerHTML = `
            <div class="emergency-summary-card">
                <div class="summary-header">
                    <h4>${student.name}</h4>
                    <span class="summary-badge">${student.class}</span>
                </div>
                <div class="summary-row">
                    <span>Student ID:</span>
                    <strong>${student.id}</strong>
                </div>
                <div class="summary-row">
                    <span>Blood Group:</span>
                    <strong style="color:var(--danger, #dc2626); font-size:15px;">${cleanText(student.bloodGroup, "Unknown")}</strong>
                </div>
                <div class="summary-row">
                    <span>Allergies:</span>
                    <strong style="color:var(--amber, #d97706);">${cleanText(student.allergies)}</strong>
                </div>
                <div class="summary-row">
                    <span>Medical Conditions:</span>
                    <strong>${cleanText(student.medicalConditions)}</strong>
                </div>
                <div class="summary-row">
                    <span>Current Medications:</span>
                    <strong>${cleanText(student.medications)}</strong>
                </div>
                <div class="summary-row">
                    <span>Vitals (Height / Weight):</span>
                    <strong>${cleanText(student.height, "N/A")} / ${cleanText(student.weight, "N/A")} (${studentBmi || "N/A"})</strong>
                </div>
                <div class="summary-row">
                    <span>Emergency Contact:</span>
                    <strong>${cleanText(student.guardianName, "Guardian")}: ${cleanText(student.emergencyContact)}</strong>
                </div>
            </div>
        `;
    }

    if (dialog && typeof dialog.showModal === "function") {
        dialog.showModal();
    }
}

function closeEmergencyQrModal() {
    const dialog = getElement("emergencyQrDialog");
    if (dialog && typeof dialog.close === "function") {
        dialog.close();
    }
}

function printEmergencyQrCard() {
    if (typeof window !== "undefined" && window.print) {
        window.print();
    }
}

function renderVitalsTimeline(student) {
    const timeline = getElement("passportVitalsTimeline");
    const deltaEl = getElement("vitalsGrowthDelta");
    if (!timeline) return;

    if (!student || !Array.isArray(student.vitalsHistory) || student.vitalsHistory.length === 0) {
        timeline.innerHTML = '<p class="text-muted" style="padding:1rem 0; font-size:13px;">No prior vitals checkup history logged for this student.</p>';
        if (deltaEl) deltaEl.textContent = "Baseline Tracker";
        return;
    }

    const history = [...student.vitalsHistory].sort((a, b) => (a.date || "").localeCompare(b.date || ""));

    if (deltaEl) {
        if (history.length > 1) {
            const first = history[0];
            const last = history[history.length - 1];
            const h1 = parseFloat(first.height);
            const h2 = parseFloat(last.height);
            const w1 = parseFloat(first.weight);
            const w2 = parseFloat(last.weight);

            let deltaParts = [];
            if (!isNaN(h1) && !isNaN(h2)) {
                const diffH = (h2 - h1).toFixed(1);
                deltaParts.push(`${diffH >= 0 ? "+" : ""}${diffH} cm`);
            }
            if (!isNaN(w1) && !isNaN(w2)) {
                const diffW = (w2 - w1).toFixed(1);
                deltaParts.push(`${diffW >= 0 ? "+" : ""}${diffW} kg`);
            }
            deltaEl.textContent = deltaParts.length > 0 ? `Net Growth: ${deltaParts.join(", ")}` : `${history.length} Checkups Logged`;
        } else {
            deltaEl.textContent = "Initial Baseline Entry";
        }
    }

    timeline.replaceChildren();
    const reversed = [...history].reverse();
    reversed.forEach((entry, idx) => {
        const card = document.createElement("div");
        card.className = "vitals-entry-card";
        const bmiVal = entry.bmi || calculateBMI(entry.height, entry.weight) || "N/A";
        card.innerHTML = `
            <div class="vitals-entry-header">
                <span class="vitals-entry-date"><i class="fa-regular fa-calendar-check"></i> ${formatDate(entry.date)}</span>
                <span class="vitals-entry-badge">${idx === 0 ? "Latest Record" : `Checkup #${history.length - idx}`}</span>
            </div>
            <div class="vitals-entry-metrics">
                <div class="vitals-metric-pill">
                    <i class="fa-solid fa-ruler-vertical"></i>
                    <span>Height: <strong>${entry.height || "N/A"}</strong></span>
                </div>
                <div class="vitals-metric-pill">
                    <i class="fa-solid fa-weight-scale"></i>
                    <span>Weight: <strong>${entry.weight || "N/A"}</strong></span>
                </div>
                <div class="vitals-metric-pill">
                    <i class="fa-solid fa-calculator"></i>
                    <span>BMI: <strong>${bmiVal}</strong></span>
                </div>
            </div>
            ${entry.notes ? `<p class="vitals-entry-notes"><i class="fa-regular fa-clipboard"></i> ${entry.notes}</p>` : ""}
        `;
        timeline.appendChild(card);
    });
}

function batchPrintSelected() {
    if (selectedStudentIds.size === 0) {
        showToast("No Students Selected", "Select students using checkboxes to print.", "error");
        return;
    }

    const wrapper = getElement("batchPrintWrapper");
    if (!wrapper) return;
    wrapper.replaceChildren();

    const selectedList = students.filter(s => selectedStudentIds.has(s.id));
    selectedList.forEach(student => {
        const page = document.createElement("div");
        page.className = "batch-print-page";

        const card = document.createElement("article");
        card.className = "health-passport-card";
        card.innerHTML = `
            <div class="passport-top-bar">
                <div class="passport-brand">
                    <i class="fa-solid fa-heart-pulse"></i>
                    <div>
                        <h3>HealthMate</h3>
                        <p>Digital Student Health Passport</p>
                    </div>
                </div>
                <span class="passport-badge"><i class="fa-solid fa-shield-heart"></i> Student Health Card</span>
            </div>
            <div class="passport-student-header">
                <div class="student-avatar-large"><i class="fa-solid fa-user-graduate"></i></div>
                <div class="passport-student-info">
                    <span>STUDENT HEALTH RECORD</span>
                    <h3>${student.name}</h3>
                    <div class="student-meta">
                        <span>ID: <strong>${student.id}</strong></span>
                        <span>Class: <strong>${student.class}</strong></span>
                    </div>
                </div>
                <div class="passport-emergency-qr">
                    <div class="qr-code-box" style="width:104px;height:104px;">
                        ${generateQRCodeSVG(buildEmergencyQrData(student))}
                    </div>
                    <div class="qr-caption"><span>Emergency ID</span></div>
                </div>
            </div>
            <div class="passport-body">
                <div class="health-details-grid">
                    <div class="health-detail-item">
                        <div class="detail-icon blood-icon"><i class="fa-solid fa-droplet"></i></div>
                        <div class="detail-content"><span>Blood Group</span><strong>${cleanText(student.bloodGroup, "Unknown")}</strong></div>
                    </div>
                    <div class="health-detail-item">
                        <div class="detail-icon allergy-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>
                        <div class="detail-content"><span>Allergies</span><strong>${cleanText(student.allergies)}</strong></div>
                    </div>
                    <div class="health-detail-item">
                        <div class="detail-icon condition-icon"><i class="fa-solid fa-heart-pulse"></i></div>
                        <div class="detail-content"><span>Medical Conditions</span><strong>${cleanText(student.medicalConditions)}</strong></div>
                    </div>
                    <div class="health-detail-item">
                        <div class="detail-icon medication-icon"><i class="fa-solid fa-capsules"></i></div>
                        <div class="detail-content"><span>Current Medications</span><strong>${cleanText(student.medications)}</strong></div>
                    </div>
                    <div class="health-detail-item">
                        <div class="detail-icon height-icon"><i class="fa-solid fa-ruler-vertical"></i></div>
                        <div class="detail-content"><span>Height</span><strong>${cleanText(student.height, "Not Available")}</strong></div>
                    </div>
                    <div class="health-detail-item">
                        <div class="detail-icon weight-icon"><i class="fa-solid fa-weight-scale"></i></div>
                        <div class="detail-content"><span>Weight</span><strong>${cleanText(student.weight, "Not Available")}</strong></div>
                    </div>
                    <div class="health-detail-item">
                        <div class="detail-icon dob-icon"><i class="fa-solid fa-cake-candles"></i></div>
                        <div class="detail-content"><span>Date of Birth</span><strong>${student.dateOfBirth ? formatDate(student.dateOfBirth) : "Not Available"}</strong></div>
                    </div>
                    <div class="health-detail-item">
                        <div class="detail-icon vision-icon"><i class="fa-solid fa-eye"></i></div>
                        <div class="detail-content"><span>Vision</span><strong>${cleanText(student.vision, "Not Available")}</strong></div>
                    </div>
                    <div class="health-detail-item">
                        <div class="detail-icon dental-icon"><i class="fa-solid fa-tooth"></i></div>
                        <div class="detail-content"><span>Dental Health</span><strong>${cleanText(student.dentalHealth, "Not Available")}</strong></div>
                    </div>
                    <div class="health-detail-item">
                        <div class="detail-icon bmi-icon"><i class="fa-solid fa-calculator"></i></div>
                        <div class="detail-content"><span>BMI & Category</span><strong>${calculateBMI(student.height, student.weight) || "Not Available"}</strong></div>
                    </div>
                </div>
                <div class="emergency-contact-box">
                    <div class="emergency-contact-icon"><i class="fa-solid fa-phone-volume"></i></div>
                    <div class="emergency-contact-info">
                        <span>Emergency Contact</span>
                        <h4>${cleanText(student.guardianName, "Not Available")}</h4>
                        <p>${cleanText(student.emergencyContact, "Not Available")}</p>
                    </div>
                </div>
            </div>
            <div class="passport-review-info">
                <div><span>Last Reviewed: <strong>${formatDate(student.lastUpdated)}</strong></span></div>
                <div><span>Next Review: <strong>${calculateNextReview(student.lastUpdated) ? formatDate(calculateNextReview(student.lastUpdated)) : "Not Scheduled"}</strong></span></div>
            </div>
        `;
        page.appendChild(card);
        wrapper.appendChild(page);
    });

    if (typeof document !== "undefined" && document.body) {
        document.body.classList.add("batch-printing");
    }
    if (typeof window !== "undefined" && window.print) {
        window.print();
    }
    setTimeout(() => {
        if (typeof document !== "undefined" && document.body) {
            document.body.classList.remove("batch-printing");
        }
        wrapper.replaceChildren();
    }, 1000);
}

/* ==========================================================
   13. STUDENT SELECTION
   ========================================================== */

function selectStudent(studentId) {
    const student = findStudent(studentId);

    if (!student) {
        return;
    }

    selectedStudentId = student.id;

    try {
        sessionStorage.setItem(
            APP_CONFIG.selectedStudentKey,
            student.id
        );
    } catch (error) {
        console.warn("Session storage unavailable.");
    }

    const passportSelect = getElement(
        "passportStudentSelect"
    );

    const updateSelect = getElement(
        "updateStudentSelect"
    );

    if (passportSelect) {
        passportSelect.value = student.id;
    }

    if (updateSelect) {
        updateSelect.value = student.id;
    }
}

/* ==========================================================
   14. POPULATE STUDENT DROPDOWNS
   ========================================================== */

function populateStudentDropdowns() {
    const dropdownIds = [
        "passportStudentSelect",
        "updateStudentSelect"
    ];

    dropdownIds.forEach(dropdownId => {
        const select = getElement(dropdownId);

        if (!select) {
            return;
        }

        select.replaceChildren();

        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Select a student";

        select.appendChild(placeholder);

        students.forEach(student => {
            const option = document.createElement("option");

            option.value = student.id;
            option.textContent =
                `${student.name} (${student.id})`;

            select.appendChild(option);
        });

        select.value = selectedStudentId || "";
    });
}

/* ==========================================================
   15. DISPLAY DIGITAL HEALTH PASSPORT
   ========================================================== */

function renderPassport() {
    const student = findStudent(selectedStudentId);
    getElement("deletePassportBtn").disabled = !student;

    const passportSelect = getElement(
        "passportStudentSelect"
    );

    if (passportSelect) {
        passportSelect.value = student?.id || "";
    }

    if (!student) {
        setText("passportStudentName", "Select a Student");
        setText("passportStudentId", "--");
        setText("passportStudentClass", "--");
        setText("passportBloodGroup", "--");
        setText("passportAllergies", "--");
        setText("passportConditions", "--");
        setText("passportMedications", "--");
        setText("passportHeight", "--");
        setText("passportWeight", "--");
        setText("passportDOB", "--");
        setText("passportVision", "--");
        setText("passportDental", "--");
        setText("passportBMI", "--");
        setText("passportGuardianName", "--");
        setText("passportEmergencyContact", "--");
        setText("passportLastUpdated", "--");
        setText("passportNextReview", "--");

        getElement("printPassportBtn").disabled = true;
        getElement("editPassportBtn").disabled = true;

        const crisisBanner = getElement("passportCrisisBanner");
        if (crisisBanner) {
            crisisBanner.hidden = true;
            if (crisisBanner.setAttribute) crisisBanner.setAttribute("hidden", "");
        }
        const qrBox = getElement("passportQrBox");
        if (qrBox) qrBox.replaceChildren();
        const timeline = getElement("passportVitalsTimeline");
        if (timeline) timeline.replaceChildren();

        return;
    }

    getElement("printPassportBtn").disabled = false;
    getElement("editPassportBtn").disabled = false;

    // Student identity.
    setText("passportStudentName", student.name);
    setText("passportStudentId", student.id);
    setText("passportStudentClass", student.class);

    // Health details.
    setText(
        "passportBloodGroup",
        cleanText(student.bloodGroup, "Unknown")
    );

    setText(
        "passportAllergies",
        cleanText(student.allergies)
    );

    setText(
        "passportConditions",
        cleanText(student.medicalConditions)
    );

    setText(
        "passportMedications",
        cleanText(student.medications)
    );

    setText(
        "passportHeight",
        cleanText(student.height, "Not Available")
    );

    setText(
        "passportWeight",
        cleanText(student.weight, "Not Available")
    );

    const studentAge = calculateAge(student.dateOfBirth);
    setText(
        "passportDOB",
        student.dateOfBirth
            ? `${formatDate(student.dateOfBirth)}${studentAge ? ` (${studentAge})` : ""}`
            : "Not Available"
    );

    setText(
        "passportVision",
        cleanText(student.vision, "Not Available")
    );

    setText(
        "passportDental",
        cleanText(student.dentalHealth, "Not Available")
    );

    const studentBmi = calculateBMI(student.height, student.weight);
    setText(
        "passportBMI",
        studentBmi || "Not Available"
    );

    setText(
        "passportGuardianName",
        cleanText(student.guardianName, "Not Available")
    );

    setText(
        "passportEmergencyContact",
        cleanText(student.emergencyContact, "Not Available")
    );

    // Annual health review dates.
    setText(
        "passportLastUpdated",
        formatDate(student.lastUpdated)
    );

    const nextReview = calculateNextReview(
        student.lastUpdated
    );

    setText(
        "passportNextReview",
        nextReview ? formatDate(nextReview) : "Not Scheduled"
    );

    // Emergency QR Code widget
    renderEmergencyQRCode(student);

    // Crisis / Alert Banner
    const crisisBanner = getElement("passportCrisisBanner");
    const crisisTitle = getElement("passportCrisisTitle");
    const crisisDesc = getElement("passportCrisisDescription");

    if (crisisBanner) {
        const hasAlert = hasAllergies(student) || hasConditions(student);
        if (hasAlert) {
            crisisBanner.hidden = false;
            if (crisisBanner.removeAttribute) crisisBanner.removeAttribute("hidden");
            if (crisisTitle) {
                crisisTitle.textContent = hasAllergies(student) && hasConditions(student)
                    ? "Critical Health Notice: Active Allergies & Medical Conditions"
                    : (hasAllergies(student) ? `Allergy Alert: ${student.allergies}` : `Medical Condition Alert: ${student.medicalConditions}`);
            }
            if (crisisDesc) {
                crisisDesc.textContent = `Caution required. Follow protocol for ${student.allergies !== "None" ? `allergies (${student.allergies})` : ""}${student.allergies !== "None" && student.medicalConditions !== "None" ? " and " : ""}${student.medicalConditions !== "None" ? `conditions (${student.medicalConditions})` : ""}. Emergency Contact: ${student.guardianName || "Guardian"} (${student.emergencyContact}).`;
            }
        } else {
            crisisBanner.hidden = true;
            if (crisisBanner.setAttribute) crisisBanner.setAttribute("hidden", "");
        }
    }

    // Growth & Vitals History Timeline
    renderVitalsTimeline(student);
}

/* ==========================================================
   16. POPULATE NURSE UPDATE FORM
   ========================================================== */

function populateUpdateForm() {
    const form = getElement("healthUpdateForm");

    if (!form) {
        return;
    }

    const student = findStudent(selectedStudentId);

    const studentSelect = getElement(
        "updateStudentSelect"
    );

    if (studentSelect) {
        studentSelect.value = student?.id || "";
    }

    const formFields = [
        "updateStudentName",
        "updateStudentGrade",
        "updateStudentSection",
        "updateBloodGroup",
        "updateAllergies",
        "updateConditions",
        "updateMedications",
        "updateHeight",
        "updateWeight",
        "updateDOB",
        "updateVision",
        "updateDental",
        "updateGuardianName",
        "updateEmergencyContact",
        "updateReviewDate",
        "nextReviewDisplay",
        "updateCheckupNote"
    ];

    if (!student) {
        formFields.forEach(id => {
            const element = getElement(id);

            if (element) {
                element.value = "";
            }
        });

        return;
    }

    getElement("updateStudentName").value = student.name;
    getElement("updateStudentGrade").value = classParts(student).grade;
    getElement("updateStudentSection").value = classParts(student).section;

    getElement("updateBloodGroup").value =
        student.bloodGroup || "Unknown";

    getElement("updateAllergies").value =
        student.allergies || "";

    getElement("updateConditions").value =
        student.medicalConditions || "";

    getElement("updateMedications").value =
        student.medications || "";

    getElement("updateHeight").value =
        student.height || "";

    getElement("updateWeight").value =
        student.weight || "";

    getElement("updateDOB").value =
        isValidDate(student.dateOfBirth)
            ? student.dateOfBirth
            : "";

    getElement("updateVision").value =
        student.vision || "";

    getElement("updateDental").value =
        student.dentalHealth || "";

    getElement("updateGuardianName").value =
        student.guardianName || "";

    getElement("updateEmergencyContact").value =
        student.emergencyContact || "";

    getElement("updateReviewDate").value =
        isValidDate(student.lastUpdated)
            ? student.lastUpdated
            : getTodayDate();

    if (getElement("updateCheckupNote")) {
        getElement("updateCheckupNote").value = "";
    }

    updateNextReviewDisplay();
}

/* ==========================================================
   17. AUTOMATIC NEXT REVIEW DATE
   ========================================================== */

function updateNextReviewDisplay() {
    const reviewDate = getElement("updateReviewDate").value;

    const nextReview = calculateNextReview(reviewDate);

    const nextReviewField = getElement("nextReviewDisplay");

    nextReviewField.value = nextReview
        ? formatDate(nextReview)
        : "";
}

/* ==========================================================
   18. UPDATE AND SAVE HEALTH RECORD
   ========================================================== */

function handleHealthUpdate(event) {
    event.preventDefault();

    const student = findStudent(selectedStudentId);

    if (!student) {
        showToast(
            "Select a Student",
            "Please select a student before saving.",
            "error"
        );

        return;
    }

    const bloodGroup =
        getElement("updateBloodGroup").value;

    const allergies =
        getElement("updateAllergies").value.trim();

    const conditions =
        getElement("updateConditions").value.trim();

    const medications =
        getElement("updateMedications").value.trim();

    const guardianName =
        getElement("updateGuardianName").value.trim();

    const emergencyContact =
        getElement("updateEmergencyContact").value.trim();

    const reviewDate =
        getElement("updateReviewDate").value;

    // Validate required information.
    if (
        !bloodGroup ||
        !guardianName ||
        !emergencyContact ||
        !isValidDate(reviewDate)
    ) {
        showToast(
            "Missing Information",
            "Please complete all required fields.",
            "error"
        );

        return;
    }

    if (reviewDate > getTodayDate()) {
        showToast(
            "Invalid Review Date",
            "The review date cannot be in the future.",
            "error"
        );

        return;
    }

    const studentClass = readClassFields("update");
    if (!studentClass) { showToast("Missing Class", "Enter a grade and section.", "error"); return; }
    if (!isValidContact(emergencyContact)) { showToast("Invalid Contact", "Enter a contact number with 7-15 digits.", "error"); return; }

    // Keep a backup in case saving fails.
    const backup = { ...student };

    // Update the selected student.
    student.class = studentClass;
    student.grade = getElement("updateStudentGrade").value.trim();
    student.section = getElement("updateStudentSection").value.trim();
    student.bloodGroup = bloodGroup;
    student.allergies = allergies || "None";
    student.medicalConditions = conditions || "None";
    student.medications = medications || "None";

    student.height = getElement("updateHeight")?.value?.trim() || "";
    student.weight = getElement("updateWeight")?.value?.trim() || "";
    student.dateOfBirth = getElement("updateDOB")?.value || "";
    student.vision = getElement("updateVision")?.value?.trim() || "";
    student.dentalHealth = getElement("updateDental")?.value?.trim() || "";

    student.guardianName = guardianName;
    student.emergencyContact = emergencyContact;
    student.lastUpdated = reviewDate;

    // Track Growth & Vitals History entry
    const checkupNote = getElement("updateCheckupNote")?.value?.trim();
    if (student.height || student.weight || checkupNote) {
        if (!Array.isArray(student.vitalsHistory)) {
            student.vitalsHistory = [];
        }
        const newBmi = calculateBMI(student.height, student.weight);
        const latestEntry = student.vitalsHistory[student.vitalsHistory.length - 1];
        const shouldAdd = !latestEntry ||
            latestEntry.date !== reviewDate ||
            latestEntry.height !== student.height ||
            latestEntry.weight !== student.weight ||
            Boolean(checkupNote);

        if (shouldAdd) {
            student.vitalsHistory.push({
                date: reviewDate,
                height: student.height,
                weight: student.weight,
                bmi: newBmi || "N/A",
                notes: checkupNote || "Annual Health Review"
            });
        }
    }

    // Save changes in this browser.
    const saved = saveStudentsToStorage();

    if (!saved) {
        Object.assign(student, backup);
        return;
    }

    // Refresh everything.
    refreshApplication();

    showToast(
        "Record Updated!",
        `${student.name}'s health record was saved.`
    );

    navigateTo("passport");
}

/* ==========================================================
   19. CANCEL UPDATE
   ========================================================== */

function cancelHealthUpdate() {
    populateUpdateForm();
    navigateTo("passport");
}

/* ==========================================================
   20. PRINT HEALTH PASSPORT
   ========================================================== */

function printHealthPassport() {
    const student = findStudent(selectedStudentId);

    if (!student) {
        showToast(
            "No Student Selected",
            "Please select a student first.",
            "error"
        );

        return;
    }

    renderPassport();

    window.print();
}

/* ==========================================================
   21. UPDATE HEADER DATE
   ========================================================== */

function updateHeaderDate() {
    const dateContainer = getElement("currentDate");

    if (!dateContainer) {
        return;
    }

    const today = new Date();

    const formattedDate = today.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });

    const span = dateContainer.querySelector("span");

    if (span) {
        span.textContent = formattedDate;
    }
}

/* ==========================================================
   22. REFRESH APPLICATION CONTENT
   ========================================================== */

function refreshApplication() {
    refreshClassOptions();
    updateDashboardStatistics();

    renderRecentStudents();

    renderStudents();

    populateStudentDropdowns();

    renderPassport();

    populateUpdateForm();
}

/* ==========================================================
   23. REGISTER BUTTON EVENTS
   ========================================================== */

function registerEventListeners() {
    getElement("deletePassportBtn").addEventListener("click", () => requestDeleteStudent(selectedStudentId));
    getElement("confirmDeleteBtn").addEventListener("click", confirmDeleteStudent);
    ["gradeFilter", "sectionFilter"].forEach(id => getElement(id).addEventListener("change", renderStudents));
    // Sidebar navigation buttons.
    document.querySelectorAll(".nav-item").forEach(button => {
        button.addEventListener("click", () => {
            navigateTo(button.dataset.page);
        });
    });

    // Mobile sidebar.
    getElement("menuToggle").addEventListener(
        "click",
        toggleSidebar
    );

    // Dashboard buttons.
    getElement("exploreStudentsBtn").addEventListener(
        "click",
        () => navigateTo("students")
    );

    getElement("viewAllStudentsBtn").addEventListener(
        "click",
        () => navigateTo("students")
    );

    getElement("quickSearchBtn").addEventListener(
        "click",
        () => {
            navigateTo("students");
            getElement("studentSearch").focus();
        }
    );

    getElement("quickPassportBtn").addEventListener(
        "click",
        () => navigateTo("passport")
    );

    getElement("quickUpdateBtn").addEventListener(
        "click",
        () => navigateTo("update")
    );

    // Student search and filters.
    getElement("studentSearch").addEventListener(
        "input",
        renderStudents
    );

    getElement("classFilter").addEventListener(
        "change",
        renderStudents
    );

    getElement("clearSearchBtn").addEventListener(
        "click",
        clearStudentSearch
    );

    // Student sorting
    getElement("sortStudentsSelect")?.addEventListener("change", event => {
        currentSortMode = event.target.value;
        renderStudents();
    });

    // View switcher (Card vs Table)
    getElement("cardViewBtn")?.addEventListener("click", () => setViewMode("card"));
    getElement("tableViewBtn")?.addEventListener("click", () => setViewMode("table"));

    // Quick Health Filter Chips
    const chipFilters = [
        { id: "chipFilterAll", filter: "all" },
        { id: "chipFilterAllergies", filter: "allergies" },
        { id: "chipFilterConditions", filter: "conditions" },
        { id: "chipFilterOverdue", filter: "overdue" },
        { id: "chipFilterBmi", filter: "bmi-attention" },
        { id: "chipFilterVision", filter: "vision" }
    ];
    chipFilters.forEach(({ id, filter }) => {
        const chip = getElement(id);
        if (chip) {
            chip.addEventListener("click", () => {
                chipFilters.forEach(c => getElement(c.id)?.classList?.remove("active"));
                chip.classList.add("active");
                activeHealthFilter = filter;
                renderStudents();
            });
        }
    });

    // Table view select-all checkbox
    getElement("selectAllCheckbox")?.addEventListener("change", event => {
        if (event.target.checked) {
            selectAllFilteredStudents();
        } else {
            deselectAllStudents();
        }
    });

    // Batch Action Bar
    getElement("batchSelectAllBtn")?.addEventListener("click", selectAllFilteredStudents);
    getElement("batchDeselectBtn")?.addEventListener("click", deselectAllStudents);
    getElement("batchExportBtn")?.addEventListener("click", batchExportSelected);
    getElement("batchPrintBtn")?.addEventListener("click", batchPrintSelected);

    // Bulk CSV / Excel Import
    getElement("importExcelBtn")?.addEventListener("click", () => {
        const fileInput = getElement("importFileInput");
        if (fileInput && typeof fileInput.click === "function") {
            fileInput.click();
        }
    });
    getElement("importFileInput")?.addEventListener("change", handleBulkCSVImport);

    // Emergency Access QR Modal
    getElement("passportQrBox")?.addEventListener("click", openEmergencyQrModal);
    getElement("passportQrBox")?.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openEmergencyQrModal();
        }
    });
    getElement("closeEmergencyQrBtn")?.addEventListener("click", closeEmergencyQrModal);
    getElement("doneEmergencyQrBtn")?.addEventListener("click", closeEmergencyQrModal);
    getElement("printQrCardBtn")?.addEventListener("click", printEmergencyQrCard);

    // Export to Excel.
    getElement("exportExcelBtn").addEventListener(
        "click",
        () => exportStudentsToExcel()
    );

    // Passport student selection.
    getElement("passportStudentSelect").addEventListener(
        "change",
        event => {
            selectStudent(event.target.value);
            renderPassport();
        }
    );

    // Back to student directory.
    getElement("backToStudentsBtn").addEventListener(
        "click",
        () => navigateTo("students")
    );

    // Edit passport.
    getElement("editPassportBtn").addEventListener(
        "click",
        () => navigateTo("update")
    );

    // Print passport.
    getElement("printPassportBtn").addEventListener(
        "click",
        printHealthPassport
    );

    // Nurse form student selection.
    getElement("updateStudentSelect").addEventListener(
        "change",
        event => {
            selectStudent(event.target.value);
            populateUpdateForm();
        }
    );

    // Annual review calculation.
    getElement("updateReviewDate").addEventListener(
        "change",
        updateNextReviewDisplay
    );

    // Save health record.
    getElement("healthUpdateForm").addEventListener(
        "submit",
        handleHealthUpdate
    );

    // Cancel editing.
    getElement("cancelUpdateBtn").addEventListener(
        "click",
        cancelHealthUpdate
    );

    // Close toast notification.
    getElement("toastCloseBtn").addEventListener(
        "click",
        closeToast
    );

    // Close sidebar when Escape is pressed.
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeSidebar();
            closeToast();
        }
    });

    // Close mobile sidebar when clicking outside.
    document.addEventListener("click", event => {
        const sidebar = getElement("sidebar");
        const toggle = getElement("menuToggle");

        if (
            sidebar.classList.contains("open") &&
            !sidebar.contains(event.target) &&
            !toggle.contains(event.target)
        ) {
            closeSidebar();
        }
    });
}

/* ==========================================================
   24. EXPORT STUDENT HEALTH RECORDS TO EXCEL
   ========================================================== */

function formatCSVCell(value) {
    const text = value === null || value === undefined ? "" : String(value);
    if (text.includes(",") || text.includes('"') || text.includes("\n") || text.includes("\r")) {
        return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
}

function exportStudentsToExcel(customList = null) {
    if (students.length === 0) {
        showToast(
            "No Students to Export",
            "There are currently no student records to export.",
            "error"
        );
        return;
    }

    let exportList;
    if (customList && Array.isArray(customList) && customList.length > 0) {
        exportList = customList;
    } else {
        // Export currently filtered students if filters applied, else all
        const searchText = (
            getElement("studentSearch")?.value || ""
        ).trim().toLowerCase();

        const selectedClass =
            getElement("classFilter")?.value || "all";

        const grade = getElement("gradeFilter")?.value || "all";
        const section = getElement("sectionFilter")?.value || "all";

        const filteredStudents = students.filter(student => {
            const nameMatches = student.name
                .toLowerCase()
                .includes(searchText);

            const idMatches = student.id
                .toLowerCase()
                .includes(searchText);

            const matchesSearch = nameMatches || idMatches;

            const matchesClass =
                selectedClass === "all" ||
                student.class === selectedClass;

            const parts = classParts(student);
            return matchesSearch && matchesClass && (grade === "all" || grade === parts.grade) && (section === "all" || section === parts.section);
        });

        exportList = filteredStudents.length > 0 ? filteredStudents : students;
    }

    // Excel column headers
    const headers = [
        "Student ID",
        "Full Name",
        "Class",
        "Grade",
        "Section",
        "Date of Birth",
        "Age",
        "Height",
        "Weight",
        "BMI & Category",
        "Blood Group",
        "Vision",
        "Dental Health",
        "Allergies",
        "Medical Conditions",
        "Current Medications",
        "Parent / Guardian Name",
        "Emergency Contact",
        "Last Reviewed",
        "Next Review Due"
    ];

    // Build data rows
    const rows = exportList.map(student => {
        const parts = classParts(student);
        const nextReview = calculateNextReview(student.lastUpdated);
        const age = calculateAge(student.dateOfBirth);
        const bmi = calculateBMI(student.height, student.weight);

        return [
            student.id,
            student.name,
            student.class,
            parts.grade,
            parts.section,
            student.dateOfBirth ? formatDate(student.dateOfBirth) : "Not Available",
            age || "Not Available",
            cleanText(student.height, "Not Available"),
            cleanText(student.weight, "Not Available"),
            bmi || "Not Available",
            cleanText(student.bloodGroup, "Unknown"),
            cleanText(student.vision, "Not Available"),
            cleanText(student.dentalHealth, "Not Available"),
            cleanText(student.allergies),
            cleanText(student.medicalConditions),
            cleanText(student.medications),
            cleanText(student.guardianName, "Not Available"),
            cleanText(student.emergencyContact, "Not Available"),
            formatDate(student.lastUpdated),
            nextReview ? formatDate(nextReview) : "Not Scheduled"
        ];
    });

    // Generate CSV content with UTF-8 BOM so Excel opens with proper character encoding
    const BOM = "\uFEFF";
    const headerRow = headers.map(formatCSVCell).join(",");
    const dataRows = rows.map(row => row.map(formatCSVCell).join(",")).join("\r\n");
    const csvContent = BOM + headerRow + "\r\n" + dataRows;

    // Trigger browser download
    const today = getTodayDate();
    const filename = `HealthMate_Student_Records_${today}.csv`;

    if (typeof Blob !== "undefined" && typeof URL !== "undefined") {
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.style.display = "none";

        if (document.body && document.body.appendChild) {
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } else {
            link.click();
        }

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    showToast(
        "Export Successful!",
        `${exportList.length} student health record(s) exported to Excel.`
    );
}

/* ==========================================================
   24b. BULK CSV / EXCEL IMPORT
   ========================================================== */

function parseFlexibleDate(dateStr) {
    if (!dateStr || typeof dateStr !== "string") return "";
    const clean = dateStr.trim();
    if (!clean || /^(not available|not recorded|n\/a|none|null|undefined|--)$/i.test(clean)) {
        return "";
    }

    // 1. If already ISO YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
        return isValidDate(clean) ? clean : "";
    }

    // 2. Format: "15 Jun 2026", "12 Sept 2014", "12 Sep 2014", "5 August 2025"
    const monthNames = {
        jan: "01", january: "01",
        feb: "02", february: "02",
        mar: "03", march: "03",
        apr: "04", april: "04",
        may: "05",
        jun: "06", june: "06",
        jul: "07", july: "07",
        aug: "08", august: "08",
        sep: "09", sept: "09", september: "09",
        oct: "10", october: "10",
        nov: "11", november: "11",
        dec: "12", december: "12"
    };

    const textMatch = clean.match(/^(\d{1,2})[\s\-\/]+([a-zA-Z]+)[\s\-\/]+(\d{4})$/);
    if (textMatch) {
        const day = textMatch[1].padStart(2, "0");
        const monthKey = textMatch[2].toLowerCase();
        const month = monthNames[monthKey];
        const year = textMatch[3];
        if (month) {
            const iso = `${year}-${month}-${day}`;
            if (isValidDate(iso)) return iso;
        }
    }

    // 3. Format: "YYYY/MM/DD" or "YYYY.MM.DD"
    const ymdMatch = clean.match(/^(\d{4})[\/\.](\d{1,2})[\/\.](\d{1,2})$/);
    if (ymdMatch) {
        const iso = `${ymdMatch[1]}-${ymdMatch[2].padStart(2, "0")}-${ymdMatch[3].padStart(2, "0")}`;
        if (isValidDate(iso)) return iso;
    }

    // 4. Format: "DD/MM/YYYY" or "DD-MM-YYYY" or "MM/DD/YYYY"
    const dmyMatch = clean.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
    if (dmyMatch) {
        let first = parseInt(dmyMatch[1], 10);
        let second = parseInt(dmyMatch[2], 10);
        const year = dmyMatch[3];

        let day, month;
        if (first > 12) {
            day = String(first).padStart(2, "0");
            month = String(second).padStart(2, "0");
        } else if (second > 12) {
            month = String(first).padStart(2, "0");
            day = String(second).padStart(2, "0");
        } else {
            day = String(first).padStart(2, "0");
            month = String(second).padStart(2, "0");
        }
        const iso = `${year}-${month}-${day}`;
        if (isValidDate(iso)) return iso;
    }

    return "";
}

function cleanImportText(val) {
    if (val === null || val === undefined) return "";
    const str = String(val).trim();
    if (/^(not available|not recorded|n\/a|none|null|undefined|--)$/i.test(str)) {
        return "";
    }
    return str;
}

function formatImportMeasurement(val, unit) {
    const cleaned = cleanImportText(val);
    if (!cleaned) return "";
    if (new RegExp(unit, "i").test(cleaned)) {
        return cleaned;
    }
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num > 0) {
        return `${num} ${unit}`;
    }
    return cleaned;
}

function formatImportBloodGroup(val) {
    const cleaned = cleanImportText(val);
    if (!cleaned || /^(unknown|na|not available)$/i.test(cleaned)) return "Unknown";
    const bg = cleaned.toUpperCase().replace(/\s+/g, "");
    if (/^(A|B|AB|O)[\+\-]$/.test(bg)) return bg;
    return cleaned;
}

function parseCSV(text) {
    if (!text || typeof text !== "string") return [];
    text = text.replace(/^\uFEFF/, "");
    const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length === 0) return [];

    let delimiter = ",";
    const firstLine = lines[0];
    const commaCount = (firstLine.match(/,/g) || []).length;
    const semicolonCount = (firstLine.match(/;/g) || []).length;
    const tabCount = (firstLine.match(/\t/g) || []).length;

    if (semicolonCount > commaCount && semicolonCount >= tabCount) delimiter = ";";
    else if (tabCount > commaCount && tabCount > semicolonCount) delimiter = "\t";

    const parseLine = (line) => {
        const result = [];
        let cur = "";
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQuotes && line[i + 1] === '"') {
                    cur += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch === delimiter && !inQuotes) {
                result.push(cur.trim());
                cur = "";
            } else {
                cur += ch;
            }
        }
        result.push(cur.trim());
        return result;
    };

    const rawHeaders = parseLine(lines[0]);
    const headers = rawHeaders.map(h => 
        h.replace(/^["']|["']$/g, "")
         .toLowerCase()
         .replace(/[\s_\/\\&\-\(\)\.]+/g, "")
    );
    const records = [];

    for (let i = 1; i < lines.length; i++) {
        const values = parseLine(lines[i]);
        if (values.length === 0 || (values.length === 1 && !values[0])) continue;
        const record = {};
        headers.forEach((h, idx) => {
            record[h] = values[idx] !== undefined ? values[idx].replace(/^["']|["']$/g, "").trim() : "";
        });
        records.push(record);
    }
    return records;
}

function handleBulkCSVImport(event) {
    const file = event.target?.files?.[0];
    if (!file) return;

    if (typeof FileReader === "undefined") {
        showToast("Import Unsupported", "File reading is not supported in this environment.", "error");
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const text = e.target?.result;
            if (!text || typeof text !== "string") {
                showToast("Import Failed", "Empty or unreadable file.", "error");
                return;
            }
            const rows = parseCSV(text);
            if (!rows || rows.length === 0) {
                showToast("Import Failed", "No valid records found in the selected file.", "error");
                return;
            }

            let newCount = 0;
            let updatedCount = 0;

            rows.forEach(row => {
                const name = cleanImportText(row.fullname || row.name || row.studentname || row.studentfullname || row.student || row.childname || row.pupilname);
                if (!name) return;

                let id = cleanImportText(row.studentid || row.id || row.rollno || row.rollnumber || row.admissionno || row.admissionnumber || row.stuid);
                if (!id) {
                    id = generateStudentId();
                }

                let grade = cleanImportText(row.grade || row.standard || row.std || row.classgrade);
                let section = cleanImportText(row.section || row.sec || row.div || row.division);
                let studentClass = cleanImportText(row.class || row.gradeclass || row.standardsection || row.classsection);

                if (!studentClass) {
                    if (grade) {
                        studentClass = section ? `${grade}-${section}` : `${grade}-A`;
                    } else {
                        studentClass = "6-A";
                    }
                }
                const parts = classParts({ class: studentClass });
                if (!grade) grade = parts.grade;
                if (!section) section = parts.section;

                const bloodGroup = formatImportBloodGroup(row.bloodgroup || row.blood || row.bloodtype || row.bg);
                const allergies = cleanImportText(row.allergies || row.allergy || row.knownallergies) || "None";
                const medicalConditions = cleanImportText(row.medicalconditions || row.conditions || row.condition || row.medicalhistory || row.illness || row.illnesses || row.diagnosis) || "None";
                const medications = cleanImportText(row.currentmedications || row.medications || row.medication || row.meds || row.currentmeds) || "None";
                const height = formatImportMeasurement(row.height || row.heightcm || row.ht, "cm");
                const weight = formatImportMeasurement(row.weight || row.weightkg || row.wt, "kg");
                const dateOfBirth = parseFlexibleDate(row.dateofbirth || row.dob || row.birthdate || row.birth);
                const vision = cleanImportText(row.vision || row.eyesight || row.eye || row.sight);
                const dentalHealth = cleanImportText(row.dentalhealth || row.dental || row.teeth || row.teethhealth);
                const guardianName = cleanImportText(row.parentguardianname || row.guardianname || row.guardian || row.parentname || row.parent || row.fathername || row.mothername) || "Parent/Guardian";
                const emergencyContact = cleanImportText(row.emergencycontact || row.contact || row.phone || row.phonenumber || row.mobile || row.emergencyphone || row.cell) || "00000-00000";
                const rawReviewDate = row.lastreviewed || row.lastupdated || row.lastcheckupdate || row.reviewdate || row.checkupdate || row.date;
                const reviewDate = parseFlexibleDate(rawReviewDate) || getTodayDate();

                const hasNumericHeight = Boolean(height && !isNaN(parseFloat(height)));
                const hasNumericWeight = Boolean(weight && !isNaN(parseFloat(weight)));

                const vitalsEntry = (hasNumericHeight || hasNumericWeight) ? [{
                    date: reviewDate,
                    height: height,
                    weight: weight,
                    bmi: calculateBMI(height, weight) || "N/A",
                    notes: "Bulk Imported Record"
                }] : [];

                const existingIndex = students.findIndex(s => s.id === id);
                if (existingIndex >= 0) {
                    const prev = students[existingIndex];
                    students[existingIndex] = {
                        ...prev,
                        id: id,
                        name: name,
                        class: studentClass,
                        grade: grade,
                        section: section,
                        bloodGroup: bloodGroup !== "Unknown" ? bloodGroup : (prev.bloodGroup || "Unknown"),
                        allergies: allergies !== "None" ? allergies : (prev.allergies || "None"),
                        medicalConditions: medicalConditions !== "None" ? medicalConditions : (prev.medicalConditions || "None"),
                        medications: medications !== "None" ? medications : (prev.medications || "None"),
                        height: height || prev.height || "",
                        weight: weight || prev.weight || "",
                        dateOfBirth: dateOfBirth || prev.dateOfBirth || "",
                        vision: vision || prev.vision || "",
                        dentalHealth: dentalHealth || prev.dentalHealth || "",
                        guardianName: guardianName !== "Parent/Guardian" ? guardianName : (prev.guardianName || "Parent/Guardian"),
                        emergencyContact: emergencyContact !== "00000-00000" ? emergencyContact : (prev.emergencyContact || "00000-00000"),
                        lastUpdated: reviewDate || prev.lastUpdated || getTodayDate(),
                        vitalsHistory: (hasNumericHeight || hasNumericWeight)
                            ? (Array.isArray(prev.vitalsHistory) && prev.vitalsHistory.length > 0
                                ? (prev.vitalsHistory.some(v => v.date === reviewDate && v.height === height && v.weight === weight)
                                    ? prev.vitalsHistory
                                    : [...prev.vitalsHistory, vitalsEntry[0]])
                                : vitalsEntry)
                            : (Array.isArray(prev.vitalsHistory) ? prev.vitalsHistory : [])
                    };
                    updatedCount++;
                } else {
                    students.push({
                        id: id,
                        name: name,
                        class: studentClass,
                        grade: grade,
                        section: section,
                        bloodGroup: bloodGroup,
                        allergies: allergies,
                        medicalConditions: medicalConditions,
                        medications: medications,
                        height: height,
                        weight: weight,
                        dateOfBirth: dateOfBirth,
                        vision: vision,
                        dentalHealth: dentalHealth,
                        guardianName: guardianName,
                        emergencyContact: emergencyContact,
                        lastUpdated: reviewDate,
                        vitalsHistory: vitalsEntry
                    });
                    newCount++;
                }
            });

            if (newCount + updatedCount > 0) {
                saveStudentsToStorage();
                refreshApplication();
                showToast(
                    "Bulk Import Successful",
                    `Imported ${newCount + updatedCount} student records (${newCount} new, ${updatedCount} updated).`
                );
            } else {
                showToast("Import Notice", "No student rows were recognized. Please ensure headers include Name, Class, Blood Group, etc.", "error");
            }
        } catch (err) {
            console.error("Bulk CSV import error:", err);
            showToast("Import Error", "Failed to parse CSV file. Please verify file formatting.", "error");
        } finally {
            if (event.target) event.target.value = "";
        }
    };
    reader.readAsText(file);
}

/* ==========================================================
   25. START APPLICATION
   ========================================================== */

async function initializeApplication() {
    console.log("====================================");
    console.log("HealthMate - Student Health Passport");
    console.log("HealthMate School-wide Project");
    console.log("====================================");

    // Connect buttons and forms.
    registerEventListeners();

    // Display today's date.
    updateHeaderDate();

    // Set the initial page.
    navigateTo("dashboard");

    // Load student data.
    await loadStudents();

    console.log("HealthMate application initialized.");
    console.log(`Loaded ${students.length} student records.`);
}

// Run when the HTML page is ready.
document.addEventListener(
    "DOMContentLoaded",
    initializeApplication
);


/* ==========================================================
   HEALTHMATE - ADD NEW STUDENT FUNCTIONALITY
   HCL JIGSAW | GRADE 6

   Add this code at the END of your existing script.js.

   IMPORTANT:
   This feature stores student records in the current browser.
   Data is saved in this browser using localStorage.
   ========================================================== */


/* ==========================================================
   1. REGISTER THE NEW APPLICATION PAGE
   ========================================================== */

pages.addStudent = {
    id: "addStudentPage",
    name: "Add New Student"
};


/* ==========================================================
   2. GENERATE A UNIQUE STUDENT ID
   ========================================================== */

function generateStudentId() {

    // Find the largest existing student number.
    let highestNumber = 1000;

    students.forEach(student => {

        const match = /^STU-(\d+)$/i.exec(student.id);

        if (match) {

            const number = Number(match[1]);

            if (number > highestNumber) {
                highestNumber = number;
            }

        }

    });

    // Create the next available ID.
    return `STU-${highestNumber + 1}`;

}


/* ==========================================================
   3. OPEN THE ADD NEW STUDENT FORM
   ========================================================== */

function openAddStudentPage() {

    const form = getElement("addStudentForm");

    // Clear previous form values.
    form.reset();

    // Automatically suggest a Student ID.
    getElement("newStudentId").value =
        generateStudentId();

    // Set today's date as the default review date.
    getElement("newReviewDate").value =
        getTodayDate();

    // Prevent selecting a future review date.
    getElement("newReviewDate").max =
        getTodayDate();

    // Calculate next annual review.
    updateNewStudentReviewDate();

    // Open the new registration page.
    navigateTo("addStudent");

}


/* ==========================================================
   4. CALCULATE NEXT ANNUAL REVIEW
   ========================================================== */

function updateNewStudentReviewDate() {

    const reviewDate =
        getElement("newReviewDate").value;

    const nextReview =
        calculateNextReview(reviewDate);

    const display =
        getElement("newNextReviewDisplay");

    display.value = nextReview
        ? formatDate(nextReview)
        : "";

}


/* ==========================================================
   5. VALIDATE STUDENT ID
   ========================================================== */

function isDuplicateStudentId(studentId) {

    return students.some(student =>
        student.id.toUpperCase() ===
        studentId.toUpperCase()
    );

}


/* ==========================================================
   6. CREATE AND SAVE A NEW STUDENT
   ========================================================== */

function handleAddNewStudent(event) {

    // Stop the form from reloading the page.
    event.preventDefault();

    // Get student information.
    const studentName =
        getElement("newStudentName").value.trim();

    const studentId =
        getElement("newStudentId").value
            .trim()
            .toUpperCase();

    const studentClass =
        readClassFields("new");

    // Get health information.
    const bloodGroup =
        getElement("newBloodGroup").value;

    const allergies =
        getElement("newAllergies").value.trim();

    const medicalConditions =
        getElement("newConditions").value.trim();

    const medications =
        getElement("newMedications").value.trim();

    const height =
        getElement("newHeight")?.value?.trim() || "";

    const weight =
        getElement("newWeight")?.value?.trim() || "";

    const dateOfBirth =
        getElement("newDOB")?.value || "";

    const vision =
        getElement("newVision")?.value?.trim() || "";

    const dentalHealth =
        getElement("newDental")?.value?.trim() || "";

    // Get emergency contact information.
    const guardianName =
        getElement("newGuardianName").value.trim();

    const emergencyContact =
        getElement("newEmergencyContact").value.trim();

    // Get review date.
    const reviewDate =
        getElement("newReviewDate").value;


    /* ------------------------------------------------------
       VALIDATION 1 - REQUIRED FIELDS
       ------------------------------------------------------ */

    if (
        !studentName ||
        !studentId ||
        !studentClass ||
        !bloodGroup ||
        !guardianName ||
        !emergencyContact ||
        !reviewDate
    ) {

        showToast(
            "Missing Information",
            "Please complete all required fields.",
            "error"
        );

        return;

    }


    /* ------------------------------------------------------
       VALIDATION 2 - STUDENT ID FORMAT
       ------------------------------------------------------ */

    if (!/^[A-Z0-9-]+$/.test(studentId)) {

        showToast(
            "Invalid Student ID",
            "Use letters, numbers, and hyphens only.",
            "error"
        );

        return;

    }


    /* ------------------------------------------------------
       VALIDATION 3 - DUPLICATE ID
       ------------------------------------------------------ */

    if (isDuplicateStudentId(studentId)) {

        showToast(
            "Student Already Exists",
            "This Student ID is already registered.",
            "error"
        );

        getElement("newStudentId").focus();

        return;

    }


    /* ------------------------------------------------------
       VALIDATION 4 - REVIEW DATE
       ------------------------------------------------------ */

    if (
        !isValidDate(reviewDate) ||
        reviewDate > getTodayDate()
    ) {

        showToast(
            "Invalid Review Date",
            "Please choose a valid date that is not in the future.",
            "error"
        );

        return;

    }


    /* ------------------------------------------------------
       VALIDATION 5 - CONTACT FORMAT
       ------------------------------------------------------ */

    // Validate phone characters and a reasonable number of digits.
    if (!isValidContact(emergencyContact)) {

        showToast(
            "Invalid Contact",
            "Enter a contact number with 7-15 digits; spaces, +, parentheses and hyphens are allowed.",
            "error"
        );

        getElement("newEmergencyContact").focus();

        return;

    }


    /* ------------------------------------------------------
       CREATE STUDENT OBJECT
       ------------------------------------------------------ */

    const newStudent = {

        id: studentId,

        name: studentName,

        class: studentClass,
        grade: getElement("newStudentGrade").value.trim(),
        section: getElement("newStudentSection").value.trim(),

        bloodGroup: bloodGroup,

        allergies: allergies || "None",

        medicalConditions:
            medicalConditions || "None",

        medications: medications || "None",

        height: height,
        weight: weight,
        dateOfBirth: dateOfBirth,
        vision: vision,
        dentalHealth: dentalHealth,

        guardianName: guardianName,

        emergencyContact: emergencyContact,

        lastUpdated: reviewDate,

        vitalsHistory: (height || weight) ? [{
            date: reviewDate,
            height: height,
            weight: weight,
            bmi: calculateBMI(height, weight) || "N/A",
            notes: "Initial Registration Assessment"
        }] : []

    };


    /* ------------------------------------------------------
       ADD STUDENT TO APPLICATION
       ------------------------------------------------------ */

    students.push(newStudent);


    /* ------------------------------------------------------
       SAVE STUDENT DATA
       ------------------------------------------------------ */

    const savedSuccessfully =
        saveStudentsToStorage();

    if (!savedSuccessfully) {

        // Undo the new record if storage fails.
        students.pop();

        return;

    }


    /* ------------------------------------------------------
       UPDATE WEBSITE
       ------------------------------------------------------ */

    refreshApplication();

    // Select the newly created student.
    selectStudent(newStudent.id);

    // Reset the form.
    getElement("addStudentForm").reset();

    // Show the newly created health passport.
    navigateTo("passport");


    /* ------------------------------------------------------
       SUCCESS MESSAGE
       ------------------------------------------------------ */

    showToast(
        "Student Added Successfully!",
        `${newStudent.name}'s health passport has been created.`
    );

    console.log(
        "New student added:",
        newStudent.id
    );

}


/* ==========================================================
   7. CANCEL NEW STUDENT REGISTRATION
   ========================================================== */

function cancelAddStudent() {

    // Clear all fields.
    getElement("addStudentForm").reset();

    // Return to the Student Directory.
    navigateTo("students");

}


/* ==========================================================
   8. REGISTER NEW FEATURE EVENT LISTENERS
   ========================================================== */

function registerAddStudentEvents() {

    /* Open Add Student form */

    getElement("addNewStudentBtn").addEventListener(
        "click",
        openAddStudentPage
    );


    /* Go back to Student Directory */

    getElement("backFromAddStudentBtn").addEventListener(
        "click",
        cancelAddStudent
    );


    /* Cancel registration */

    getElement("cancelAddStudentBtn").addEventListener(
        "click",
        cancelAddStudent
    );


    /* Update annual review date */

    getElement("newReviewDate").addEventListener(
        "change",
        updateNewStudentReviewDate
    );


    /* Save the new student */

    getElement("addStudentForm").addEventListener(
        "submit",
        handleAddNewStudent
    );

}


/* ==========================================================
   9. INITIALIZE THE NEW FEATURE
   ========================================================== */

document.addEventListener(
    "DOMContentLoaded",
    registerAddStudentEvents
);

/* ==========================================================
   END OF ADD NEW STUDENT FEATURE
   ========================================================== */

// School-wide class support. Legacy class values remain readable without rewriting saved records.
function classParts(student) {
    if (student.grade && student.section) return { grade: student.grade, section: student.section };
    const value = String(student.class || "");
    const split = value.lastIndexOf("-");
    return split < 0 ? { grade: value, section: "" } : { grade: value.slice(0, split), section: value.slice(split + 1) };
}
function readClassFields(prefix) {
    const grade = getElement(`${prefix}StudentGrade`).value.trim();
    const section = getElement(`${prefix}StudentSection`).value.trim();
    return grade && section ? `${grade}-${section}` : "";
}
function refreshClassOptions() {
    const parts = students.map(classParts);
    const grades = ["Nursery", "LKG", "UKG", ...Array.from({length: 12}, (_, i) => String(i + 1))];
    const unique = values => [...new Set(values.filter(Boolean))].sort((a,b) => a.localeCompare(b, undefined, {numeric: true}));
    const orderedGrades = values => unique(values).sort((a, b) => {
        const aIndex = grades.indexOf(a);
        const bIndex = grades.indexOf(b);
        if (aIndex === -1 && bIndex === -1) return a.localeCompare(b, undefined, { numeric: true });
        if (aIndex === -1) return 1;
        if (bIndex === -1) return -1;
        return aIndex - bIndex;
    });
    function fill(id, values, label) {
        const element = getElement(id);
        const previous = element.value;
        element.replaceChildren();
        if (label) element.add(new Option(label, "all"));
        values.forEach(value => { const option = document.createElement("option"); option.value = value; option.textContent = value; element.append(option); });
        if (label) element.value = values.includes(previous) ? previous : "all";
    }
    fill("gradeSuggestions", [...new Set([...grades, ...parts.map(p => p.grade)])]);
    fill("sectionSuggestions", unique(["A", "B", "C", "D", ...parts.map(p => p.section)]));
    fill("gradeFilter", orderedGrades(parts.map(p => p.grade)), "All Grades");
    fill("sectionFilter", unique(parts.map(p => p.section)), "All Sections");
    fill("classFilter", unique(students.map(s => s.class)), "All Classes");
}
let pendingDeleteId = null;
function requestDeleteStudent(id) {
    const student = findStudent(id);
    if (!student) return;
    pendingDeleteId = id;
    setText("deleteDialogDescription", `${student.name} | ${student.id} | ${student.class}`);
    getElement("deleteStudentDialog").showModal();
}
function confirmDeleteStudent() {
    const student = findStudent(pendingDeleteId);
    if (!student) return;
    const previous = students;
    students = students.filter(record => record.id !== pendingDeleteId);
    if (!saveStudentsToStorage()) { students = previous; return; }
    if (selectedStudentId === pendingDeleteId) selectedStudentId = students[0]?.id || null;
    try {
        if (selectedStudentId) sessionStorage.setItem(APP_CONFIG.selectedStudentKey, selectedStudentId);
        else sessionStorage.removeItem(APP_CONFIG.selectedStudentKey);
    } catch { /* Records are saved even if session storage is unavailable. */ }
    pendingDeleteId = null;
    getElement("deleteStudentDialog").close();
    refreshApplication();
    navigateTo("students");
    getElement("addNewStudentBtn").focus();
    showToast("Student Deleted", `${student.name}'s health passport was removed.`);
}

function isValidContact(value) {
    const digits = value.replace(/\D/g, "");
    return /^[+\d\s().-]+$/.test(value) && digits.length >= 7 && digits.length <= 15;
}
