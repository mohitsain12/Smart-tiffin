// ============================
// Live Password Strength Checker
// ============================
const pwInput = document.getElementById("resetNewPassword");
if (pwInput) {
  pwInput.addEventListener("input", () => {
    const val = pwInput.value;
    toggle("rule-length", val.length >= 8);
    toggle("rule-upper", /[A-Z]/.test(val));
    toggle("rule-lower", /[a-z]/.test(val));
    toggle("rule-number", /\d/.test(val));
    toggle("rule-special", /[@$!%*?&#]/.test(val));
  });
}

function toggle(id, passed) {
  const el = document.getElementById(id);
  if (!el) return;
  if (passed) el.classList.add("valid");
  else el.classList.remove("valid");
}

function isPasswordValid(pw) {
  return pw.length >= 8 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /\d/.test(pw) &&
    /[@$!%*?&#]/.test(pw);
}

document.getElementById("resetForm").addEventListener("submit", async (e) => {
    e.preventDefault();
  
    const otp = document.getElementById("resetOtp").value;
    const newPassword = document.getElementById("resetNewPassword").value;
    const confirmPassword = document.getElementById("resetConfirmPassword").value;
    const email = localStorage.getItem("resetEmail");

    if (!email) {
        alert("Session expired. Please try forgot password again.");
        window.location.href = "forgot.html";
        return;
    }

    if (newPassword !== confirmPassword) {
        alert("Passwords do not match!");
        return;
    }

    if (!isPasswordValid(newPassword)) {
        alert("New password does not meet all requirements!");
        return;
    }
  
    try {
      const res = await fetch("http://localhost:5000/api/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, otp, newPassword }),
      });
  
      const result = await res.json();
  
      if (result.success) {
        alert("Password updated successfully");
        localStorage.removeItem("resetEmail");
        window.location.href = "login.html";
      } else {
        alert(result.message);
      }
  
    } catch (err) {
      console.error(err);
      alert("Server error");
    }
  });
