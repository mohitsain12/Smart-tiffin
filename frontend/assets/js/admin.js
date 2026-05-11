const user = JSON.parse(localStorage.getItem('user'));
if (!user || user.role !== 'admin') window.location.href = "login.html";

function logout() {
    localStorage.removeItem('user');
    window.location.href = "login.html";
}

async function loadAdminStats() {
    try {
        const res = await fetch("http://localhost:5000/api/dash/admin-stats");
        if (!res.ok) return; // endpoint might not exist
        const data = await res.json();
        
        if(data.success) {
            const stats = data.stats;
            
            // Update Metric Cards
            if (document.getElementById('statUsers')) document.getElementById('statUsers').textContent = stats.users.toLocaleString();
            if (document.getElementById('statVendors')) document.getElementById('statVendors').textContent = stats.vendors.toLocaleString();
            if (document.getElementById('statPartners')) document.getElementById('statPartners').textContent = stats.partners.toLocaleString();

            // Populate Vendor Table
            const vendorTable = document.getElementById('adminVendorTable');
            if (vendorTable) {
                vendorTable.innerHTML = '';
                stats.vendorList.forEach(v => {
                    const status = v.is_verified ? 'active' : 'pending';
                    vendorTable.innerHTML += `
                        <tr>
                            <td style="font-weight:500;">${v.name}<br><span style="font-size:12px; color:var(--text-sec);">${v.email}</span></td>
                            <td style="color:var(--text-sec);">★ 4.5</td>
                            <td><span class="badge ${status}">${status}</span></td>
                        </tr>
                    `;
                });
            }
        }
    } catch(err) {
        console.error("Failed to load admin stats", err);
    }
}

async function loadFleet() {
    try {
        // Fetch active riders from existing endpoint (or a new one)
        const fleetRes = await fetch("http://localhost:5000/api/dash/delivery-partners");
        if (fleetRes.ok) {
            const fleetData = await fleetRes.json();
            const fleetTable = document.getElementById('adminFleetTable');
            if (fleetTable && fleetData.success) {
                fleetTable.innerHTML = '';
                if(fleetData.partners.length === 0) {
                    fleetTable.innerHTML = '<tr><td colspan="3" style="text-align:center;">No active riders.</td></tr>';
                } else {
                    fleetData.partners.forEach(f => {
                        fleetTable.innerHTML += `
                            <tr>
                                <td style="font-weight:500;">${f.name}</td>
                                <td style="color:var(--text-sec); font-size:13px;">Rider</td>
                                <td><span class="badge active">Active</span></td>
                            </tr>
                        `;
                    });
                }
            }
        }

        // Fetch delivery applications
        const appRes = await fetch("http://localhost:5000/api/dash/delivery-applications");
        if (appRes.ok) {
            const appData = await appRes.json();
            const appTable = document.getElementById('adminApplicationsTable');
            if (appTable && appData.success) {
                appTable.innerHTML = '';
                const pendingApps = appData.applications.filter(a => a.status === 'pending');
                if (pendingApps.length === 0) {
                    appTable.innerHTML = '<tr><td colspan="4" style="text-align:center;">No pending applications.</td></tr>';
                } else {
                    pendingApps.forEach(a => {
                        appTable.innerHTML += `
                            <tr>
                                <td style="font-weight:500;">${a.name}</td>
                                <td>
                                    <div style="font-size:13px; color:var(--text-sec);">${a.email}</div>
                                    <div style="font-size:13px;">${a.phone}</div>
                                </td>
                                <td>
                                    <div style="font-size:13px; font-weight:500;">${a.vehicle_type} (${a.vehicle_number})</div>
                                    <div style="font-size:12px; color:var(--text-sec);">DL: ${a.driving_license}</div>
                                </td>
                                <td>
                                    <button onclick="approveApplication(${a.id})" style="padding:6px 12px; font-size:12px; border-radius:6px; background:var(--accent-primary); color:white; border:none; cursor:pointer;">Approve</button>
                                </td>
                            </tr>
                        `;
                    });
                }
            }
        }
    } catch(err) {
        console.error("Failed to load fleet data", err);
    }
}

async function approveApplication(id) {
    if(!confirm("Approve this delivery partner? This will create a rider account for them.")) return;
    try {
        const res = await fetch(`http://localhost:5000/api/dash/approve-delivery/${id}`, {
            method: 'POST'
        });
        const data = await res.json();
        if(data.success) {
            alert(data.message);
            loadFleet();
        } else {
            alert(`Error: ${data.message}`);
        }
    } catch (err) {
        console.error(err);
        alert("Failed to approve application.");
    }
}

// Load on boot
if(document.getElementById('statUsers')) loadAdminStats();
if(document.getElementById('adminApplicationsTable')) loadFleet();