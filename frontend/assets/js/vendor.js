const user = JSON.parse(localStorage.getItem('user'));
if (!user || user.role !== 'vendor') window.location.href = "login.html";

const welcomeEl = document.getElementById('welcomeName') || document.getElementById('vendorName');
if (welcomeEl) welcomeEl.textContent = user.name;

function logout() {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    window.location.href = "../index.html";
}

let availablePartners = [];

async function loadPartners() {
    try {
        const res = await fetch("http://localhost:5000/api/dash/delivery-partners", {
            headers: { "x-auth-token": localStorage.getItem("token") }
        });
        const data = await res.json();
        if(data.success) {
            availablePartners = data.partners;
        }
    } catch(err) {
        console.error(err);
    }
}

async function fetchOrders() {
    try {
        const res = await fetch(`http://localhost:5000/api/dash/vendor-orders/${user.id}`, {
            headers: { "x-auth-token": localStorage.getItem("token") }
        });
        const data = await res.json();
        
        const queue = document.getElementById('orderTable');
        if (!queue) return;
        queue.innerHTML = '';

        if(data.success && data.orders.length > 0) {
            data.orders.forEach(o => {
                
                let partnerOptions = `<option value="">Select Rider...</option>`;
                availablePartners.forEach(p => {
                    partnerOptions += `<option value="${p.id}" ${o.delivery_partner_id === p.id ? 'selected' : ''}>${p.name}</option>`;
                });

                const badgeClass = o.status === 'placed' ? 'pending' : 'active';
                const buttonHtml = o.status === 'placed' 
                    ? `<button onclick="assignPartner(${o.order_id}, this)" style="padding:6px 12px; font-size:12px; border-radius:6px; background:var(--accent-blue); color:white; border:none; cursor:pointer;">Dispatch</button>`
                    : `<span style="font-size:12px; color:var(--text-sec);">Assigned</span>`;

                queue.innerHTML += `
                    <tr>
                        <td style="font-weight:500;">ORD-#00${o.order_id}</td>
                        <td style="color:var(--text-sec);">${o.user_name}</td>
                        <td>${o.meal_type}</td>
                        <td>
                            <select id="partner-select-${o.order_id}" class="partner-select" style="padding:4px; font-size:12px; border-radius:4px; border:1px solid var(--border-color); margin-right:8px;" ${o.status !== 'placed' && o.status !== 'assigned' ? 'disabled' : ''}>
                                ${partnerOptions}
                            </select>
                            ${buttonHtml}
                        </td>
                        <td><span class="badge ${badgeClass}">${o.status.toUpperCase()}</span></td>
                    </tr>
                `;
            });
        } else {
            queue.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text-sec);">No active orders right now.</td></tr>';
        }
    } catch(err) {
        console.error(err);
    }
}

async function assignPartner(order_id, btn) {
    const selectEl = document.getElementById(`partner-select-${order_id}`);
    if (!selectEl) { alert("Unable to find partner selector."); return; }
    const partner_id = selectEl.value;
    
    if(!partner_id) {
        alert("Please select a delivery partner first.");
        return;
    }

    try {
        const res = await fetch("http://localhost:5000/api/dash/assign-order", {
            method: "POST",
            headers: { 
                "Content-Type" : "application/json",
                "x-auth-token": localStorage.getItem("token")
            },
            body: JSON.stringify({ order_id, partner_id })
        });
        const d = await res.json();
        if(d.success) {
            alert("Order Dispatched!");
            fetchOrders(); // reload
        } else {
            alert("Failed to assign.");
        }
    } catch(err) {
        console.error(err);
    }
}

// Fetch and render vendor menu
async function fetchMenu() {
    try {
        const res = await fetch(`http://localhost:5000/api/dash/menu/${user.id}`);
        const data = await res.json();
        
        const menuOverview = document.getElementById('vendorMenuOverview');
        const menuListContainer = document.getElementById('menuListContainer');

        if(data.success && data.menu) {
            // Render on vendor.html
            if (menuOverview) {
                menuOverview.innerHTML = '';
                const todayMenu = data.menu.filter(item => item.is_today_special);
                if(todayMenu.length === 0) {
                    menuOverview.innerHTML = '<li style="color:var(--text-sec); padding:12px 0;">No items served today.</li>';
                } else {
                    todayMenu.forEach(item => {
                        menuOverview.innerHTML += `
                            <li style="padding:12px 0; border-bottom:1px solid var(--border-color); display:flex; justify-content:space-between;">
                                <span style="font-weight:500;">${item.name}</span> <span style="color:var(--text-sec);">₹${item.price}</span>
                            </li>
                        `;
                    });
                }
            }

            // Render on menu-management.html
            if (menuListContainer) {
                menuListContainer.innerHTML = '';
                if(data.menu.length === 0) {
                    menuListContainer.innerHTML = '<div style="grid-column: span 3; color:var(--text-sec); text-align:center;">Your menu is empty. Add an item.</div>';
                } else {
                    data.menu.forEach(item => {
                        const isSpecial = item.is_today_special ? 'checked' : '';
                        menuListContainer.innerHTML += `
                            <div class="dash-card">
                                <div style="display:flex; justify-content:space-between; align-items:center;">
                                    <h3>${item.name}</h3>
                                    <button onclick="deleteMenuItem(${item.id})" style="background:transparent; border:none; color:var(--accent-red); cursor:pointer;" title="Delete Item">
                                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                                    </button>
                                </div>
                                <p style="color:var(--text-sec); font-size:14px; margin-bottom:12px;">${item.description || 'No description'}</p>
                                <h2 style="font-size:24px; margin-bottom:16px;">₹ ${item.price}</h2>
                                <div style="display:flex; align-items:center; gap:8px; border-top:1px solid var(--border-color); padding-top:12px;">
                                    <input type="checkbox" id="toggle_${item.id}" ${isSpecial} onchange="toggleMenuItem(${item.id}, this.checked)" style="width:18px; height:18px; cursor:pointer;">
                                    <label for="toggle_${item.id}" style="font-size:14px; color:var(--text-primary); cursor:pointer; user-select:none;">Serve Today</label>
                                </div>
                            </div>
                        `;
                    });
                }
            }
        }
    } catch(err) {
        console.error("Failed to fetch menu:", err);
    }
}

async function fetchPlans() {
    try {
        const res = await fetch(`http://localhost:5000/api/dash/vendor-plans/${user.id}`, { headers: { "x-auth-token": localStorage.getItem("token") } });
        const data = await res.json();
        const plansContainer = document.getElementById('plansListContainer');
        if(plansContainer) {
            plansContainer.innerHTML = '';
            if(data.success && data.plans && data.plans.length > 0) {
                data.plans.forEach(p => {
                    plansContainer.innerHTML += `
                        <div class="dash-card">
                            <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                                <div>
                                    <h4 style="color:var(--accent-primary);">${p.plan_type} Plan</h4>
                                    <p style="font-size:13px; color:var(--text-sec); margin-top:4px;">Billed ${p.plan_duration}</p>
                                </div>
                                <button onclick="deletePlan(${p.id})" style="background:transparent; border:none; color:var(--accent-red); cursor:pointer;" title="Delete Plan">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                                </button>
                            </div>
                            <h2 style="margin-top:12px;">₹${p.price}</h2>
                        </div>
                    `;
                });
            } else {
                plansContainer.innerHTML = '<div style="grid-column: span 3; color:var(--text-sec); text-align:center;">You have no active subscription plans.</div>';
            }
        }
    } catch (err) {
        console.error("Failed to fetch plans:", err);
    }
}

async function toggleMenuItem(item_id, is_today_special) {
    try {
        const res = await fetch("http://localhost:5000/api/dash/toggle-menu-item", {
            method: "POST",
            headers: { 
                "Content-Type" : "application/json",
                "x-auth-token": localStorage.getItem("token")
            },
            body: JSON.stringify({ item_id, vendor_id: user.id, is_today_special })
        });
    } catch(err) {
        console.error("Failed to toggle item", err);
    }
}

async function deleteMenuItem(id) {
    if(!confirm("Are you sure you want to delete this menu item?")) return;
    try {
        const res = await fetch(`http://localhost:5000/api/dash/menu-item/${id}`, {
            method: "DELETE",
            headers: { "x-auth-token": localStorage.getItem("token") }
        });
        const data = await res.json();
        if(data.success) fetchMenu();
        else alert(data.message || "Failed to delete");
    } catch(err) { console.error(err); }
}

async function deletePlan(id) {
    if(!confirm("Are you sure you want to delete this subscription plan?")) return;
    try {
        const res = await fetch(`http://localhost:5000/api/dash/vendor-plan/${id}`, {
            method: "DELETE",
            headers: { "x-auth-token": localStorage.getItem("token") }
        });
        const data = await res.json();
        if(data.success) fetchPlans();
        else alert(data.message || "Failed to delete");
    } catch(err) { console.error(err); }
}

// Add Item Form Submission
const addMenuItemForm = document.getElementById('addMenuItemForm');
if (addMenuItemForm) {
    addMenuItemForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('itemName').value;
        const description = document.getElementById('itemDesc').value;
        const price = document.getElementById('itemPrice').value;

        try {
            const res = await fetch("http://localhost:5000/api/dash/menu-item", {
                method: "POST",
                headers: { 
                    "Content-Type": "application/json",
                    "x-auth-token": localStorage.getItem("token")
                },
                body: JSON.stringify({ vendor_id: user.id, name, description, price })
            });
            const data = await res.json();
            if (data.success) {
                window.location.href = "menu-management.html";
            } else {
                alert(data.message || "Failed to add menu item.");
            }
        } catch(err) {
            console.error(err);
        }
    });
}



// Init sequence
async function init() {
    await loadPartners();
    if(document.getElementById('orderTable')) await fetchOrders();
    await fetchMenu();
    await fetchPlans();
    if(document.getElementById('financialsTable')) await loadFinancialBreakdown();

    // Auto refresh active orders and available on-duty partners every 8 seconds
    setInterval(async () => {
        if (document.getElementById('orderTable')) {
            await loadPartners();
            await fetchOrders();
        }
    }, 8000);
}
init();

// --- Chart.js Integration (Real Financials) ---
async function loadFinancials() {
    const ctx = document.getElementById('profitChart') || document.getElementById('vendorFinancialChart');
    if(!ctx) return;

    try {
        const res = await fetch(`http://localhost:5000/api/dash/vendor-financials/${user.id}`);
        const data = await res.json();
        
        if (data.success) {
            // Process the financials array: group by Day
            const financials = data.financials;
            const grouped = {};
            
            // Initialize last 7 days to 0
            const labels = [];
            const revenueData = [];
            
            for(let i = 6; i >= 0; i--) {
                const d = new Date();
                d.setDate(d.getDate() - i);
                const dateStr = d.toISOString().split('T')[0];
                grouped[dateStr] = 0;
            }

            financials.forEach(f => {
                const dateStr = new Date(f.created_at).toISOString().split('T')[0];
                if (grouped[dateStr] !== undefined) {
                    grouped[dateStr] += Number(f.total_price);
                } else if (new Date(f.created_at) > new Date(Date.now() - 7 * 86400000)) {
                    // just in case of timezone shift
                    grouped[dateStr] = (grouped[dateStr] || 0) + Number(f.total_price);
                }
            });

            // Extract sorted arrays
            Object.keys(grouped).sort().forEach(date => {
                labels.push(date.substring(5)); // Show MM-DD
                revenueData.push(grouped[date]);
            });

            const totalRevenue = revenueData.reduce((a,b)=>a+b, 0);

            new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [{
                        label: 'Gross Revenue (₹)',
                        data: revenueData,
                        backgroundColor: 'rgba(0,113,227,0.7)',
                        borderRadius: 4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: true, position: 'bottom' },
                        title: { display: true, text: `Last 7 Days Revenue (Total: ₹${totalRevenue})` }
                    },
                    scales: {
                        y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } },
                        x: { grid: { display: false } }
                    }
                }
            });
        }
    } catch(err) {
        console.error("Failed to load financials", err);
    }
}
loadFinancials();
if (document.getElementById('vendorFinancialChart') || document.getElementById('profitChart')) {
    // Chart already called via loadFinancials() above — conditional guard added
}

// --- Live Monthly Financial Breakdown ---
async function loadFinancialBreakdown() {
    try {
        const res = await fetch(`http://localhost:5000/api/dash/vendor-financials-details/${user.id}`);
        const data = await res.json();

        if (data.success) {
            const orders = data.orders || [];
            const subs = data.subscriptions || [];

            let totalOrdersMoney = 0;
            let totalTiffins = 0;
            orders.forEach(o => {
                totalOrdersMoney += Number(o.total_price);
                totalTiffins += Number(o.quantity || 1);
            });

            let totalSubsMoney = 0;
            subs.forEach(s => {
                totalSubsMoney += Number(s.total_price);
            });

            const overallMoney = totalOrdersMoney + totalSubsMoney;

            // Populate KPIs
            const tm = document.getElementById('totalMoney');
            const ts = document.getElementById('totalSubs');
            const tom = document.getElementById('totalOrdersMoney');
            const tt = document.getElementById('totalTiffins');

            if (tm) tm.innerText = `₹ ${overallMoney}`;
            if (ts) ts.innerText = `₹ ${totalSubsMoney}`;
            if (tom) tom.innerText = `₹ ${totalOrdersMoney}`;
            if (tt) tt.innerText = totalTiffins;

            // Populate Table
            const tbody = document.getElementById('financialsTable');
            if(tbody) {
                // Combine and sort by date descending
                const allTrx = [];
                orders.forEach(o => allTrx.push({
                    user_name: o.user_name,
                    type: 'Direct Order',
                    date: o.created_at,
                    qty: o.quantity || 1,
                    amount: o.total_price
                }));
                subs.forEach(s => allTrx.push({
                    user_name: s.user_name,
                    type: `${s.plan_type} Subscription (${s.plan_duration})`,
                    date: s.created_at,
                    qty: '-',
                    amount: s.total_price
                }));

                allTrx.sort((a,b) => new Date(b.date) - new Date(a.date));

                if (allTrx.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color:var(--text-sec);">No transactions found for this month.</td></tr>`;
                    return;
                }

                tbody.innerHTML = allTrx.map(t => `
                    <tr>
                        <td style="font-weight:600;">${t.user_name}</td>
                        <td style="color:var(--text-sec);">${t.type}</td>
                        <td>${new Date(t.date).toLocaleString()}</td>
                        <td>${t.qty}</td>
                        <td style="font-weight:700; color:var(--accent-primary);">₹${t.amount}</td>
                    </tr>
                `).join("");
            }
        }
    } catch(err) {
        console.error("Failed to load full breakdown", err);
    }
}

function openReportModal() {
    const m = document.getElementById('reportModal');
    if (m) m.style.display = 'flex';
}

function closeReportModal() {
    const m = document.getElementById('reportModal');
    if (m) m.style.display = 'none';
}

async function downloadReport() {
    const format = document.getElementById('reportFormat').value;
    const timeframe = document.getElementById('reportTimeframe').value;
    
    const btn = event.target;
    const oldText = btn.innerText;
    btn.innerText = 'Generating...';
    btn.disabled = true;

    try {
        const res = await fetch(`http://localhost:5000/api/dash/vendor-report?vendor_id=${user.id}&format=${format}&timeframe=${timeframe}`, {
            method: 'GET',
            headers: { "x-auth-token": localStorage.getItem("token") }
        });
        
        if (!res.ok) {
            alert('Failed to generate report.');
            btn.innerText = oldText;
            btn.disabled = false;
            return;
        }

        const blob = await res.blob();
        let extension = format === 'excel' ? 'xlsx' : format === 'pdf' ? 'pdf' : 'docx';
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `Financial_Report_${timeframe}.${extension}`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        
        closeReportModal();
    } catch (err) {
        console.error(err);
        alert('Download error occurred.');
    }
    
    btn.innerText = oldText;
    btn.disabled = false;
}

// ============================
// VENDOR LOCATION LOGIC
// ============================
let vendorMap, vendorMarker;
let vendorMapInitialized = false;

function openVendorLocationModal() {
    document.getElementById('vendorLocationModal').style.display = 'flex';
    
    if (!vendorMapInitialized) {
        setTimeout(() => {
            vendorMap = L.map('vendorMap').setView([28.6139, 77.2090], 13);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(vendorMap);
            vendorMarker = L.marker([28.6139, 77.2090], {draggable: true}).addTo(vendorMap);
            
            // Try to fetch existing location
            fetch(`http://localhost:5000/api/dash/user-location/${user.id}`, { headers: {'x-auth-token': localStorage.getItem('token')} })
                .then(res => res.json())
                .then(data => {
                    if (data.success && data.location.lat) {
                        vendorMap.setView([data.location.lat, data.location.lng], 15);
                        vendorMarker.setLatLng([data.location.lat, data.location.lng]);
                        if (data.location.address) {
                            document.getElementById('vendorAddressText').value = data.location.address;
                        }
                    } else if (navigator.geolocation) {
                        navigator.geolocation.getCurrentPosition(pos => {
                            vendorMap.setView([pos.coords.latitude, pos.coords.longitude], 15);
                            vendorMarker.setLatLng([pos.coords.latitude, pos.coords.longitude]);
                        });
                    }
                }).catch(console.error);

            vendorMapInitialized = true;
        }, 300);
    }
}

async function saveVendorLocation() {
    const pos = vendorMarker.getLatLng();
    try {
        const res = await fetch(`http://localhost:5000/api/dash/update-location`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-auth-token': localStorage.getItem('token') },
            body: JSON.stringify({ 
                lat: pos.lat, 
                lng: pos.lng,
                address: document.getElementById('vendorAddressText').value
            })
        });
        const data = await res.json();
        if (data.success) {
            alert('Location saved successfully!');
            document.getElementById('vendorLocationModal').style.display = 'none';
        }
    } catch(e) {
        console.error(e);
        alert('Failed to save location.');
    }
}