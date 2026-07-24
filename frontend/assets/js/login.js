document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = document.getElementById("loginEmail").value;
  const password = document.getElementById("loginPassword").value;

  try {
    const res = await fetch("http://localhost:5000/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });

    const result = await res.json();

    if (result.success) {
      console.log("Login successful");

      // Save user
      localStorage.setItem("user", JSON.stringify(result.user));
      localStorage.setItem("token", result.token);

      const role = result.user.role;

      if (role === "admin") {
        window.location.href = "admin.html";
      } 
      else if (role === "vendor") {
        window.location.href = "vendor.html";
      } 
      else if (role === "rider") {
        window.location.href = "rider.html";
      } 
      else {
        window.location.href = "dashboard.html"; // user
      }

    } else {
      alert(result.message);
    }

  } catch (err) {
    console.error(err);
    alert("Server error");
  }
});