// ============================
// Contact / Vendor Request Form
// ============================

const contactForm = document.getElementById("contactForm");

if (contactForm) {
    contactForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const vendorName = document.getElementById("vendorName").value.trim();
        const vendorEmail = document.getElementById("vendorEmail").value.trim();
        const vendorMessage = document.getElementById("vendorMessage").value.trim();

        if (!vendorName || !vendorEmail || !vendorMessage) {
            alert("Please fill all fields.");
            return;
        }

        try {
            const res = await fetch("http://localhost:5000/api/contact-request", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ vendorName, vendorEmail, vendorMessage })
            });
            const data = await res.json();

            if (data.success) {
                alert("✅ Request submitted successfully! Admin will review shortly.");
                contactForm.reset();
            } else {
                alert("❌ " + (data.message || "Failed to submit. Try again."));
            }
        } catch (err) {
            console.error(err);
            alert("Server error. Please try again later.");
        }
    });
}
