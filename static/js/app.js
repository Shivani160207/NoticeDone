
const demoTasks = [
    {
        id: 1,
        title: "Prepare scholarship documents",
        description: "Academic certificates and income proof",
        priority: "Urgent",
        dueSoon: true,
        attention: true,
        completed: false
    },
    {
        id: 2,
        title: "Submit scholarship application",
        description: "Depends on document preparation",
        priority: "High",
        dueSoon: true,
        attention: true,
        completed: false
    },
    {
        id: 3,
        title: "Register for internship",
        description: "Resume and registration form required",
        priority: "High",
        dueSoon: true,
        attention: false,
        completed: false
    },
    {
        id: 4,
        title: "Prepare for semester examinations",
        description: "Review timetable and create study plan",
        priority: "Normal",
        dueSoon: false,
        attention: false,
        completed: false
    },
    {
        id: 5,
        title: "Collect academic certificates",
        description: "Shared application requirement",
        priority: "Normal",
        dueSoon: false,
        attention: false,
        completed: true
    }
];

let tasks = structuredClone(demoTasks);

try {
    const saved = JSON.parse(
        localStorage.getItem("noticedone-demo-tasks") || "{}"
    );

    tasks.forEach(task => {
        if (typeof saved[task.id] === "boolean") {
            task.completed = saved[task.id];
        }
    });
} catch (error) {
    console.warn("Could not load saved task states.", error);
}

function saveTasks() {
    try {
        const states = Object.fromEntries(
            tasks.map(task => [task.id, task.completed])
        );

        localStorage.setItem(
            "noticedone-demo-tasks",
            JSON.stringify(states)
        );
    } catch (error) {
        console.warn("Could not save task states.", error);
    }
}

function renderDashboard() {
    const list = document.getElementById("task-list");

    if (!list) return;

    list.innerHTML = tasks.map(task => `
        <div class="task-row ${task.completed ? "done" : ""}">
            <input
                type="checkbox"
                data-task-id="${task.id}"
                aria-label="Complete ${task.title}"
                ${task.completed ? "checked" : ""}
            >
            <div class="task-info">
                <h3>${task.title}</h3>
                <p>${task.description}</p>
            </div>
            <span class="priority ${task.priority.toLowerCase()}">
                ${task.completed ? "Done" : task.priority}
            </span>
        </div>
    `).join("");

    const completed = tasks.filter(t => t.completed).length;
    const pending = tasks.filter(t => !t.completed);
    const progress = Math.round(completed / tasks.length * 100);

    document.getElementById("total-count").textContent =
        tasks.length;

    document.getElementById("due-count").textContent =
        pending.filter(t => t.dueSoon).length;

    document.getElementById("attention-count").textContent =
        pending.filter(t => t.attention).length;

    document.getElementById("completed-count").textContent =
        completed;

    document.getElementById("progress-label").textContent =
        `${progress}%`;

    document.getElementById("progress-fill").style.width =
        `${progress}%`;

    list.querySelectorAll("[data-task-id]").forEach(input => {
        input.addEventListener("change", event => {
            const task = tasks.find(
                t => t.id === Number(event.target.dataset.taskId)
            );

            if (!task) return;

            task.completed = event.target.checked;

            saveTasks();
            renderDashboard();

            showToast(
                task.completed
                    ? "Obligation marked as completed."
                    : "Obligation reopened."
            );
        });
    });
}

let toastTimer;

function showToast(message) {
    const toast = document.getElementById("toast");

    if (!toast) return;

    toast.textContent = message;
    toast.hidden = false;

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.hidden = true;
    }, 3000);
}

document.addEventListener("DOMContentLoaded", () => {
    if (window.lucide) {
        lucide.createIcons();
    }

    renderDashboard();

    document.querySelectorAll("[data-module]").forEach(button => {
        button.addEventListener("click", () => {
            showToast(
                `${button.dataset.module} is coming in the next development phase.`
            );
        });
    });

    const menuToggle = document.getElementById("menu-toggle");
    const sidebar = document.getElementById("sidebar");

    menuToggle?.addEventListener("click", event => {
        event.stopPropagation();
        sidebar?.classList.toggle("open");
    });

    document.addEventListener("click", event => {
        if (
            sidebar?.classList.contains("open") &&
            !sidebar.contains(event.target) &&
            !menuToggle?.contains(event.target)
        ) {
            sidebar.classList.remove("open");
        }
    });
});
