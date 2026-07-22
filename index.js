document.addEventListener("DOMContentLoaded", () => {
    // Resolve UMD constructor mapping
    const NepaliDateClass = typeof NepaliDate === 'function' 
        ? NepaliDate 
        : (NepaliDate.default || NepaliDate.NepaliDate || NepaliDate);

    if (!NepaliDateClass) {
        console.error("NepaliDate library not found!");
        return;
    }

    // Nepali Month Names
    const MONTHS_NP = ["बैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कात्तिक", "मंसिर", "पुस", "माघ", "फागुन", "चैत"];
    const MONTHS_EN = ["Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"];

    // App State
    let today = new NepaliDateClass();
    let selectedDate = new NepaliDateClass();
    let currentViewDate = new NepaliDateClass(selectedDate.getYear(), selectedDate.getMonth(), 1);
    let tasks = [];

    // DOM Elements
    const monthSelect = document.getElementById("monthSelect");
    const yearSelect = document.getElementById("yearSelect");
    const prevMonthBtn = document.getElementById("prevMonthBtn");
    const nextMonthBtn = document.getElementById("nextMonthBtn");
    const todayBtn = document.getElementById("todayBtn");
    const daysGrid = document.getElementById("daysGrid");
    
    const selectedBsDate = document.getElementById("selectedBsDate");
    const selectedAdDate = document.getElementById("selectedAdDate");
    const btnAddTask = document.getElementById("btnAddTask");
    const activeTaskList = document.getElementById("activeTaskList");
    const completedTaskList = document.getElementById("completedTaskList");

    // Modal Elements
    const taskModal = document.getElementById("taskModal");
    const modalTitleText = document.getElementById("modalTitleText");
    const taskForm = document.getElementById("taskForm");
    const btnCloseModal = document.getElementById("btnCloseModal");
    const btnCancelTask = document.getElementById("btnCancelTask");
    const taskTitle = document.getElementById("taskTitle");
    const taskDescription = document.getElementById("taskDescription");
    const taskReminderCheck = document.getElementById("taskReminderCheck");
    const reminderTimeContainer = document.getElementById("reminderTimeContainer");
    const taskReminderTime = document.getElementById("taskReminderTime");

    // Initialize Dropdowns
    function initDropdowns() {
        // Populate Months
        MONTHS_EN.forEach((m, idx) => {
            const opt = document.createElement("option");
            opt.value = idx;
            opt.textContent = `${MONTHS_NP[idx]} (${m})`;
            monthSelect.appendChild(opt);
        });

        // Populate Years (2000 BS to 2090 BS)
        for (let y = 2000; y <= 2090; y++) {
            const opt = document.createElement("option");
            opt.value = y;
            opt.textContent = `${y} BS`;
            yearSelect.appendChild(opt);
        }

        updateSelectors();
    }

    // Update Dropdown Values to match currentViewDate
    function updateSelectors() {
        monthSelect.value = currentViewDate.getMonth();
        yearSelect.value = currentViewDate.getYear();
    }

    // Safe Month Navigation
    function changeMonth(delta) {
        let y = currentViewDate.getYear();
        let m = currentViewDate.getMonth();
        m += delta;
        if (m > 11) {
            y += 1;
            m = 0;
        } else if (m < 0) {
            y -= 1;
            m = 11;
        }

        if (y >= 2000 && y <= 2090) {
            currentViewDate = new NepaliDateClass(y, m, 1);
            updateSelectors();
            renderCalendar();
        }
    }

    // Get number of days in a Nepali month
    function getDaysInMonth(year, monthIndex) {
        const map = NepaliDate.dateConfigMap || NepaliDateClass.dateConfigMap;
        if (map && map[year]) {
            const keys = ["Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Aswin", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"];
            const monthKey = keys[monthIndex];
            return map[year][monthKey];
        }
        return 30; // fallback
    }

    // Date formatter helper: returns YYYY-MM-DD format for BS
    function formatBsDate(y, m, d) {
        let mm = String(m + 1).padStart(2, '0');
        let dd = String(d).padStart(2, '0');
        return `${y}-${mm}-${dd}`;
    }

    // Fetch all tasks from SQLite API
    async function fetchTasks() {
        try {
            const res = await fetch("/api/tasks");
            if (res.ok) {
                tasks = await res.json();
                renderCalendar();
                renderTasks();
            }
        } catch (err) {
            console.error("Error fetching tasks:", err);
        }
    }

    // Render Calendar Grid
    function renderCalendar() {
        daysGrid.innerHTML = "";

        const year = currentViewDate.getYear();
        const month = currentViewDate.getMonth();
        const daysInMonth = getDaysInMonth(year, month);

        // Find weekday of 1st day of month
        const firstDay = new NepaliDateClass(year, month, 1);
        const startDayOfWeek = firstDay.getDay(); // 0 (Sun) to 6 (Sat)

        // Render previous month empty offset cells
        let prevYear = year;
        let prevMonth = month - 1;
        if (prevMonth < 0) {
            prevMonth = 11;
            prevYear -= 1;
        }
        const prevMonthDays = getDaysInMonth(prevYear, prevMonth);
        const startDay = prevMonthDays - startDayOfWeek + 1;

        for (let i = startDayOfWeek - 1; i >= 0; i--) {
            const dayNum = prevMonthDays - i;
            const cell = createDayCell(prevYear, prevMonth, dayNum, true);
            daysGrid.appendChild(cell);
        }

        // Render current month cells
        for (let day = 1; day <= daysInMonth; day++) {
            const cell = createDayCell(year, month, day, false);
            daysGrid.appendChild(cell);
        }

        // Render next month offset cells to fill the grid (total 42 cells)
        const totalRendered = startDayOfWeek + daysInMonth;
        const remaining = 42 - totalRendered;
        let nextYear = year;
        let nextMonth = month + 1;
        if (nextMonth > 11) {
            nextMonth = 0;
            nextYear += 1;
        }

        for (let day = 1; day <= remaining; day++) {
            const cell = createDayCell(nextYear, nextMonth, day, true);
            daysGrid.appendChild(cell);
        }
    }

    // Helper to create a single Day Cell element
    function createDayCell(y, m, d, isOtherMonth) {
        const cell = document.createElement("div");
        cell.classList.add("day-cell");
        if (isOtherMonth) {
            cell.classList.add("other-month");
        }

        // Check if cell matches Today's date
        if (today.getYear() === y && today.getMonth() === m && today.getDate() === d) {
            cell.classList.add("today");
        }

        // Check if cell is Selected
        if (selectedDate.getYear() === y && selectedDate.getMonth() === m && selectedDate.getDate() === d) {
            cell.classList.add("selected");
        }

        // Convert to English Date
        const npDate = new NepaliDateClass(y, m, d);
        const adDate = npDate.toJsDate();
        const adDay = adDate.getDate();

        // Check for tasks on this date
        const formattedBsStr = formatBsDate(y, m, d);
        const dayTasks = tasks.filter(t => t.bs_date === formattedBsStr);
        const hasActiveTasks = dayTasks.some(t => t.completed === 0);
        const hasCompletedTasks = dayTasks.some(t => t.completed === 1);

        // Build HTML
        cell.innerHTML = `
            <span class="bs-num">${d}</span>
            <div class="day-indicators">
                ${hasActiveTasks ? '<span class="indicator-dot"></span>' : ''}
                ${(!hasActiveTasks && hasCompletedTasks) ? '<span class="indicator-dot completed-dot"></span>' : ''}
            </div>
        `;

        // Click Handler
        cell.addEventListener("click", () => {
            selectedDate = new NepaliDateClass(y, m, d);
            
            // If user clicks a date outside current view month, shift calendar view to it
            if (isOtherMonth) {
                currentViewDate = new NepaliDateClass(y, m, 1);
                updateSelectors();
            }
            
            renderCalendar();
            renderSelectedDateHeader();
            renderTasks();
        });

        return cell;
    }

    // Render header date text for the selected date
    function renderSelectedDateHeader() {
        const y = selectedDate.getYear();
        const m = selectedDate.getMonth();
        const d = selectedDate.getDate();
        
        // Nepali format representation
        const bsFormatted = `${d} ${MONTHS_EN[m]} ${y} BS`;
        selectedBsDate.textContent = bsFormatted;

        // Gregorian details
        const adDate = selectedDate.toJsDate();
        const adFormatted = adDate.toLocaleDateString("en-US", {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric"
        });
        selectedAdDate.textContent = adFormatted;
    }

    // Render tasks for the selected date inside the sidebar
    function renderTasks() {
        activeTaskList.innerHTML = "";
        completedTaskList.innerHTML = "";

        const y = selectedDate.getYear();
        const m = selectedDate.getMonth();
        const d = selectedDate.getDate();
        const selectedBsStr = formatBsDate(y, m, d);

        // Filter tasks
        const dayTasks = tasks.filter(t => t.bs_date === selectedBsStr);
        const activeTasks = dayTasks.filter(t => t.completed === 0);
        const completedTasks = dayTasks.filter(t => t.completed === 1);

        // Render Active Tasks
        if (activeTasks.length === 0) {
            activeTaskList.innerHTML = `
                <div class="empty-state">
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                    <p>No active tasks for today.</p>
                </div>
            `;
        } else {
            activeTasks.forEach(task => {
                const card = createTaskCard(task);
                activeTaskList.appendChild(card);
            });
        }

        // Render Completed Tasks
        const completedSection = document.querySelector(".completed-section");
        if (completedTasks.length === 0) {
            completedSection.style.display = "none";
        } else {
            completedSection.style.display = "block";
            completedTasks.forEach(task => {
                const card = createTaskCard(task);
                completedTaskList.appendChild(card);
            });
        }
    }

    // Helper to create task card element
    function createTaskCard(task) {
        const card = document.createElement("div");
        card.classList.add("task-item");
        if (task.completed) {
            card.classList.add("completed");
        }

        // Reminder label markup
        let reminderMarkup = "";
        if (task.reminder_time) {
            const isTriggered = task.reminder_triggered === 1;
            const badgeClass = isTriggered ? "task-reminder-badge triggered" : "task-reminder-badge";
            const alertText = isTriggered ? "Alerted" : task.reminder_time;
            const iconColor = isTriggered ? "currentColor" : "#f59e0b";
            
            reminderMarkup = `
                <div class="${badgeClass}">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${iconColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                        <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                    </svg>
                    <span>${alertText}</span>
                </div>
            `;
        }

        card.innerHTML = `
            <div class="checkbox-wrapper">
                <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} data-id="${task.id}">
            </div>
            <div class="task-content">
                <div class="task-title">${escapeHTML(task.title)}</div>
                ${task.description ? `<div class="task-desc">${escapeHTML(task.description).replace(/\n/g, '<br>')}</div>` : ''}
                ${task.reminder_time ? `<div class="task-meta">${reminderMarkup}</div>` : ''}
            </div>
            <button class="btn-delete-task" data-id="${task.id}" title="Delete Task">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    <line x1="10" y1="11" x2="10" y2="17"></line>
                    <line x1="14" y1="11" x2="14" y2="17"></line>
                </svg>
            </button>
        `;

        // Checkbox change listener
        const checkbox = card.querySelector(".task-checkbox");
        checkbox.addEventListener("change", async (e) => {
            const taskId = e.target.getAttribute("data-id");
            try {
                const res = await fetch(`/api/tasks/toggle/${taskId}`, { method: "PUT" });
                if (res.ok) {
                    fetchTasks();
                }
            } catch (err) {
                console.error("Error toggling task completion:", err);
            }
        });

        // Delete button listener
        const deleteBtn = card.querySelector(".btn-delete-task");
        deleteBtn.addEventListener("click", async (e) => {
            const taskId = deleteBtn.getAttribute("data-id");
            try {
                const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
                if (res.ok) {
                    fetchTasks();
                }
            } catch (err) {
                console.error("Error deleting task:", err);
            }
        });

        return card;
    }

    // Modal Control functions
    function openModal() {
        const formattedBs = `${selectedDate.getDate()} ${MONTHS_EN[selectedDate.getMonth()]} ${selectedDate.getYear()} BS`;
        modalTitleText.textContent = `New Task for ${formattedBs}`;
        
        // Reset form
        taskTitle.value = "";
        taskDescription.value = "";
        taskReminderCheck.checked = false;
        taskReminderTime.value = "";
        reminderTimeContainer.classList.remove("active");

        taskModal.classList.add("active");
        taskTitle.focus();
    }

    function closeModal() {
        taskModal.classList.remove("active");
    }

    // Event Listeners for Dropdowns and Controls
    monthSelect.addEventListener("change", (e) => {
        currentViewDate = new NepaliDateClass(currentViewDate.getYear(), parseInt(e.target.value), 1);
        renderCalendar();
    });

    yearSelect.addEventListener("change", (e) => {
        currentViewDate = new NepaliDateClass(parseInt(e.target.value), currentViewDate.getMonth(), 1);
        renderCalendar();
    });

    prevMonthBtn.addEventListener("click", () => changeMonth(-1));
    nextMonthBtn.addEventListener("click", () => changeMonth(1));

    todayBtn.addEventListener("click", () => {
        today = new NepaliDateClass();
        selectedDate = new NepaliDateClass();
        currentViewDate = new NepaliDateClass(today.getYear(), today.getMonth(), 1);
        updateSelectors();
        renderCalendar();
        renderSelectedDateHeader();
        renderTasks();
    });

    btnAddTask.addEventListener("click", openModal);
    btnCloseModal.addEventListener("click", closeModal);
    btnCancelTask.addEventListener("click", closeModal);
    
    // Close modal on click outside content window
    taskModal.addEventListener("click", (e) => {
        if (e.target === taskModal) {
            closeModal();
        }
    });

    // Toggle reminder input active class
    taskReminderCheck.addEventListener("change", (e) => {
        if (e.target.checked) {
            reminderTimeContainer.classList.add("active");
            // Set default time to current time plus 5 mins if empty
            if (!taskReminderTime.value) {
                const now = new Date();
                now.setMinutes(now.getMinutes() + 5);
                const hrs = String(now.getHours()).padStart(2, '0');
                const mins = String(now.getMinutes()).padStart(2, '0');
                taskReminderTime.value = `${hrs}:${mins}`;
            }
        } else {
            reminderTimeContainer.classList.remove("active");
        }
    });

    // Form Submit Handler
    taskForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const title = taskTitle.value.trim();
        const description = taskDescription.value.trim();
        const isReminderEnabled = taskReminderCheck.checked;
        const reminderTime = isReminderEnabled ? taskReminderTime.value : null;

        const y = selectedDate.getYear();
        const m = selectedDate.getMonth();
        const d = selectedDate.getDate();

        const bsDateStr = formatBsDate(y, m, d);

        // Convert to English Date string format
        const adDateObj = selectedDate.toJsDate();
        const adYear = adDateObj.getFullYear();
        const adMonth = String(adDateObj.getMonth() + 1).padStart(2, '0');
        const adDay = String(adDateObj.getDate()).padStart(2, '0');
        const adDateStr = `${adYear}-${adMonth}-${adDay}`;

        const payload = {
            title: title,
            description: description,
            bs_date: bsDateStr,
            ad_date: adDateStr,
            reminder_time: reminderTime
        };

        try {
            const res = await fetch("/api/tasks", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                closeModal();
                fetchTasks(); // Reload tasks to refresh calendar view and task list
            } else {
                alert("Failed to save task. Please try again.");
            }
        } catch (err) {
            console.error("Error creating task:", err);
            alert("Connection error. Could not save task.");
        }
    });

    // String Escaper helper for preventing XSS
    function escapeHTML(str) {
        if (!str) return "";
        return str
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    // Startup Initialization
    initDropdowns();
    renderSelectedDateHeader();
    fetchTasks();
    
    // Auto-refresh tasks state every 10 seconds to show triggered/completed updates from backend
    setInterval(fetchTasks, 10000);
});
