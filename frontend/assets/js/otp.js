document.getElementById("otpForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const otp = document.getElementById("otp").value;
  const email = localStorage.getItem("email");

  try {
    const res = await fetch("http://localhost:5000/api/verify-otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, otp }),
    });

    const result = await res.json();

    if (result.success) {
      alert("Registration successful");

      window.location.href = "login.html";
    } else {
      alert(result.message);
    }

  } catch (err) {
    console.error(err);
    alert("Server error");
  }
});