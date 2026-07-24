// ============================
// Shared Dashboard Logic
// ============================

const API_DASH = "http://localhost:5000/api/dash";
const DASH_TOKEN = localStorage.getItem("token");
const DASH_USER = JSON.parse(localStorage.getItem("user") || "{}");

// Auth check
if ((!DASH_TOKEN || !DASH_USER.id) && !window.location.href.includes("login.html") && !window.location.href.includes("register.html")) {
    window.location.href = "login.html";
}

// Sidebar shared HTML (optional, but keep it consistent across pages manually for now)
// We use Lucide icons, so they must be initialized on each page: lucide.createIcons();

function handleLogout() {
    localStorage.clear();
    window.location.href = "../index.html";
}

async function fetchStats() {
    try {
        const res = await fetch(`${API_DASH}/stats`, {
            headers: { "x-auth-token": DASH_TOKEN }
        });
        return await res.json();
    } catch (err) {
        console.error("Stats fetch error", err);
        return { success: false };
    }
}

async function fetchNotifications() {
    try {
        const res = await fetch(`${API_DASH}/notifications`, {
            headers: { "x-auth-token": DASH_TOKEN }
        });
        return await res.json();
    } catch (err) {
        console.error("Notif fetch error", err);
        return { success: false };
    }
}

async function markNotifRead() {
    // Optional: implement marking as read
}
