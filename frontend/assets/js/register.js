// ============================
// Live Password Strength Checker
// ============================
const pwInput = document.getElementById("password");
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

// ============================
// Phone Number Formatter
// ============================
const phoneInput = document.getElementById("phone");
if (phoneInput) {
  phoneInput.addEventListener("input", () => {
    // Strip non-digits
    phoneInput.value = phoneInput.value.replace(/\D/g, "").slice(0, 10);
  });
}

// ============================
// Client-Side Validators
// ============================
function isPasswordValid(pw) {
  return pw.length >= 8 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /\d/.test(pw) &&
    /[@$!%*?&#]/.test(pw);
}

function isPhoneValid(phone) {
  return /^[6-9]\d{9}$/.test(phone.replace(/\s|-/g, ""));
}

function isEmailValid(email) {
  const re = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!re.test(email)) return false;
  if (email.toLowerCase().endsWith(".com.com")) return false;
  return true;
}

// ============================
// Form Submit
// ============================
document.getElementById("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const formData = new FormData(e.target);

  const data = {
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    password: formData.get("password"),
    role: formData.get("role"),
  };

  // Client-side validation before sending to server
  if (!isPhoneValid(data.phone)) {
    alert("Please enter a valid 10-digit Indian mobile number (starts with 6-9).");
    return;
  }

  if (!isEmailValid(data.email)) {
    alert("Please enter a valid email address. (e.g. user@example.com)");
    return;
  }











  
  if (!isPasswordValid(data.password)) {
    alert("Password does not meet all requirements. Check the rules below the password field.");
    return;
  }

  // Check for half name (single word)
  if (data.name && data.name.trim().indexOf(' ') === -1) {
    alert("Notice: You have only entered a first name. We recommend providing your full name for better service, but your registration will still proceed.");
  }

  try {
    const res = await fetch("http://localhost:5000/api/send-otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    const result = await res.json();

    if (result.success) {
      alert("OTP sent to your email!");

      // Save email for OTP page
      localStorage.setItem("email", data.email);

      window.location.href = "otp.html";
    } else {
      alert(result.message);
    }

  } catch (err) {
    console.error(err);
    alert("Server error");
  }
});