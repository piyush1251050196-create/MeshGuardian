// TEMPORARY CLASSROOM DEMO LOGIN ONLY.
// This is a client-side gate, not secure authentication.
// Do not deploy publicly or use for real personal/safety operations.
// Replace with Firebase Authentication before production use.
const DEMO_ADMIN_EMAIL = "meshguardian@gmail.com";
const DEMO_ADMIN_PASSWORD = "Admin@123";

const loginView = document.getElementById("loginView");
const appView = document.getElementById("appView");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");

function showAdminApp() {
  loginView.classList.add("hidden");
  appView.classList.remove("hidden");
  if (window.loadAdminDashboard) window.loadAdminDashboard();
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const email = document.getElementById("email").value.trim().toLowerCase();
  const password = document.getElementById("password").value;
  if (email === DEMO_ADMIN_EMAIL && password === DEMO_ADMIN_PASSWORD) {
    sessionStorage.setItem("mg_demo_admin", "true");
    loginError.textContent = "";
    showAdminApp();
  } else {
    loginError.textContent = "Incorrect email or password.";
  }
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  sessionStorage.removeItem("mg_demo_admin");
  location.reload();
});

if (sessionStorage.getItem("mg_demo_admin") === "true") showAdminApp();
