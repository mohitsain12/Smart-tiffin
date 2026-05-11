document.getElementById("forgotForm").addEventListener("submit", async (e) => {
    e.preventDefault();
  
    const email = document.getElementById("forgotEmail").value;
  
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
