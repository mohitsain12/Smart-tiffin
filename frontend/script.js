const API = "http://localhost:5000";

// REGISTER → SEND OTP
const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async function (e) {
        e.preventDefault();

        const email = document.getElementById("email").value;

        const res = await fetch(`${API}/send-otp`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ email })
        });

        const data = await res.json();

        if (data.success) {
            localStorage.setItem("userEmail", email);
            alert("OTP sent to your email");
            window.location.href = "otp.html";
        } else {
            alert("Error sending OTP");
        }
    });
}

// VERIFY OTP
const otpForm = document.getElementById("otpForm");

if (otpForm) {
    otpForm.addEventListener("submit", async function (e) {
        e.preventDefault();

        const otp = document.getElementById("otp").value;
        const email = localStorage.getItem("userEmail");

        const res = await fetch(`${API}/verify-otp`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ email, otp })
        });

        const data = await res.json();

        if (data.success) {
            alert("Email Verified");
            window.location.href = "login.html";
        } else {
            alert("Invalid OTP");
        }
    });
}