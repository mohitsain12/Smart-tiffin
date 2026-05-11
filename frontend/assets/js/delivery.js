document.getElementById("applyDeliveryForm").addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = document.getElementById("riderName").value.trim();
    const email = document.getElementById("riderEmail").value.trim();
    const phone = document.getElementById("riderPhone").value.trim();
    const vehicle_type = document.getElementById("vehicleType").value;
    const vehicle_number = document.getElementById("vehicleNumber").value.trim();
    const driving_license = document.getElementById("drivingLicense").value.trim();

    if (!name || !email || !phone || !vehicle_type || !vehicle_number || !driving_license) {
        alert("All fields are required.");
        return;
    }

    try {
        const res = await fetch("http://localhost:5000/api/dash/delivery-apply", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, phone, vehicle_type, vehicle_number, driving_license })
        });
        const result = await res.json();
        
        if (result.success) {
            alert("Application submitted! Admin approval pending.");
            document.getElementById("applyDeliveryForm").reset();
        } else {
            alert(`Error: ${result.message}`);
        }
    } catch (err) {
        console.error(err);
        alert("Server error. Please try again later.");
    }
});
