document.getElementById("forgotForm").addEventListener("submit", async (e) => {
    e.preventDefault();
  
    const email = document.getElementById("forgotEmail").value;
  
    // Basic email validation
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(email) || email.toLowerCase().endsWith(".com.com")) {
      alert("Please enter a valid email address.");
      return;
    }
  
    try {
      const res = await fetch("http://localhost:5000/api/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });
  
      const result = await res.json();
  
      if (result.success) {
        alert("OTP sent to your email!");
        localStorage.setItem("resetEmail", email);
        window.location.href = "reset.html";
      } else {
        alert(result.message);
      }
  
    } catch (err) {
      console.error(err);
      alert("Server error");
    }
  });
