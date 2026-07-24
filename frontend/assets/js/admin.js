const API = "http://localhost:5000/api/dash";
const user = JSON.parse(localStorage.getItem('user'));
const token = localStorage.getItem('token');
if (!user || user.role !== 'admin') window.location.href = "login.html";

function logout() {
  localStorage.removeItem('user');
  localStorage.removeItem('token');
  window.location.href = "../index.html";
}

// ═══════════════════════════════════════
// Tab Navigation System
// ═══════════════════════════════════════
document.querySelectorAll('.sidebar nav a[data-tab]').forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const tab = link.dataset.tab;

    // Toggle active sidebar link
    document.querySelectorAll('.sidebar nav a').forEach(a => a.classList.remove('active'));
    link.classList.add('active');

    // Toggle active panel
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    const panel = document.getElementById('panel-' + tab);
    if (panel) panel.classList.add('active');

    // Load data for the selected tab
    loadTabData(tab);
  });
});

function loadTabData(tab) {
  switch (tab) {
    case 'overview': loadOverview(); break;
    case 'users': loadUsers(); break;
    case 'vendors': loadVendors(); break;
    case 'fleet': loadFleet(); break;
    case 'orders': loadOrders(); break;
  }
}

// ═══════════════════════════════════════
// Helper: Format Date
// ═══════════════════════════════════════
function fmtDate(d) {
  if (!d) return '-';
  const dt = new Date(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ═══════════════════════════════════════
// Helper: Status badge class
// ═══════════════════════════════════════
function statusBadge(status) {
  const cls = (status || '').toLowerCase().replace(/\s+/g, '-');
  return `<span class="badge ${cls}">${status || 'unknown'}</span>`;
}

// ═══════════════════════════════════════
// Helper: Filter Table Rows
// ═══════════════════════════════════════
function filterTable(tbodyId, query) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  const rows = tbody.querySelectorAll('tr');
  const q = query.toLowerCase();
  rows.forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

// ═══════════════════════════════════════
// 1. OVERVIEW TAB
// ═══════════════════════════════════════
async function loadOverview() {
  try {
    const res = await fetch(`${API}/admin-stats`, { headers: { 'x-auth-token': token } });
    const data = await res.json();
    if (!data.success) return;

    const s = data.stats;
    document.getElementById('statUsers').textContent = s.users.toLocaleString();
    document.getElementById('statVendors').textContent = s.vendors.toLocaleString();
    document.getElementById('statPartners').textContent = s.partners.toLocaleString();
    document.getElementById('statOrders').textContent = s.orders.toLocaleString();
    document.getElementById('statRevenue').textContent = '₹' + Number(s.revenue).toLocaleString();
    document.getElementById('statPending').textContent = s.pendingApplications.toLocaleString();

    // Vendor snapshot table
    const tb = document.getElementById('overviewVendorTable');
    if (s.vendorList.length === 0) {
      tb.innerHTML = `<tr><td colspan="4" class="empty-state"><i data-lucide="store"></i><p>No vendors registered yet</p></td></tr>`;
    } else {
      tb.innerHTML = s.vendorList.map(v => `
        <tr>
          <td style="font-weight:600;">${v.name}</td>
          <td>
            <div style="font-size:13px;">${v.email}</div>
            <div class="cell-meta">${v.phone || '-'}</div>
          </td>
          <td>
            ${v.vendor_approved
              ? '<span class="badge approved"><i data-lucide="eye" style="width:12px;height:12px;"></i> Granted</span>'
              : '<span class="badge blocked"><i data-lucide="eye-off" style="width:12px;height:12px;"></i> Restricted</span>'
            }
          </td>
          <td>${v.is_verified ? '<span class="badge active">Verified</span>' : '<span class="badge pending">Unverified</span>'}</td>
        </tr>
      `).join('');
    }
    lucide.createIcons();
  } catch (err) {
    console.error("Failed to load overview:", err);
  }
}

// ═══════════════════════════════════════
// 2. CUSTOMERS TAB
// ═══════════════════════════════════════
async function loadUsers() {
  try {
    const res = await fetch(`${API}/admin/users`, { headers: { 'x-auth-token': token } });
    const data = await res.json();
    if (!data.success) return;

    const tb = document.getElementById('usersTableBody');
    if (data.users.length === 0) {
      tb.innerHTML = `<tr><td colspan="6" class="empty-state"><i data-lucide="users"></i><p>No customers found</p></td></tr>`;
    } else {
      tb.innerHTML = data.users.map(u => `
        <tr>
          <td style="color:var(--text-muted); font-size:12px;">#${u.id}</td>
          <td style="font-weight:600;">${u.name}</td>
          <td>${u.email}</td>
          <td>${u.phone || '-'}</td>
          <td style="font-size:13px; color:var(--text-sec);">${fmtDate(u.created_at)}</td>
          <td>
            <button class="act-btn red" onclick="deleteUser(${u.id}, '${u.name}')">
              <i data-lucide="trash-2"></i> Remove
            </button>
          </td>
        </tr>
      `).join('');
    }
    lucide.createIcons();
  } catch (err) {
    console.error("Failed to load users:", err);
  }
}

// ═══════════════════════════════════════
// 3. VENDORS TAB
// ═══════════════════════════════════════
async function loadVendors() {
  try {
    const res = await fetch(`${API}/admin/vendors`, { headers: { 'x-auth-token': token } });
    const data = await res.json();
    if (!data.success) return;

    const tb = document.getElementById('vendorsTableBody');
    if (data.vendors.length === 0) {
      tb.innerHTML = `<tr><td colspan="8" class="empty-state"><i data-lucide="store"></i><p>No vendors registered</p></td></tr>`;
    } else {
      tb.innerHTML = data.vendors.map(v => `
        <tr>
          <td style="color:var(--text-muted); font-size:12px;">#${v.id}</td>
          <td style="font-weight:600;">${v.name}</td>
          <td>
            <div style="font-size:13px;">${v.email}</div>
            <div class="cell-meta">${v.phone || '-'}</div>
          </td>
          <td style="text-align:center;">${v.menu_count}</td>
          <td style="text-align:center;">${v.order_count}</td>
          <td style="text-align:center;">
            ${Number(v.avg_rating) > 0 ? '★ ' + Number(v.avg_rating).toFixed(1) : '<span style="color:var(--text-muted);">N/A</span>'}
          </td>
          <td style="text-align:center;">
            <label class="toggle-switch" title="${v.vendor_approved ? 'Vendor CAN see users — click to revoke' : 'Vendor CANNOT see users — click to grant'}">
              <input type="checkbox" ${v.vendor_approved ? 'checked' : ''} onchange="toggleVendorAccess(${v.id})">
              <span class="toggle-slider"></span>
            </label>
          </td>
          <td>
            <button class="act-btn red" onclick="deleteUser(${v.id}, '${v.name}')">
              <i data-lucide="trash-2"></i> Remove
            </button>
          </td>
        </tr>
      `).join('');
    }
    lucide.createIcons();
  } catch (err) {
    console.error("Failed to load vendors:", err);
  }
}

// ═══════════════════════════════════════
// 4. FLEET TAB (Applications + Riders)
// ═══════════════════════════════════════
async function loadFleet() {
  try {
    // Load pending applications
    const appRes = await fetch(`${API}/delivery-applications`, { headers: { 'x-auth-token': token } });
    const appData = await appRes.json();

    const appTb = document.getElementById('applicationsTableBody');
    if (appData.success) {
      const pending = appData.applications.filter(a => a.status === 'pending');
      document.getElementById('pendingCount').textContent = pending.length + ' Pending';

      if (pending.length === 0) {
        appTb.innerHTML = `<tr><td colspan="6" class="empty-state"><i data-lucide="check-circle"></i><p>No pending applications</p></td></tr>`;
      } else {
        appTb.innerHTML = pending.map(a => `
          <tr>
            <td style="font-weight:600;">${a.name}</td>
            <td>
              <div style="font-size:13px;">${a.email}</div>
              <div class="cell-meta">${a.phone}</div>
            </td>
            <td>
              <span style="font-weight:500;">${a.vehicle_type}</span>
              <div class="cell-meta">${a.vehicle_number}</div>
            </td>
            <td style="font-size:13px;">${a.driving_license}</td>
            <td style="font-size:13px; color:var(--text-sec);">${fmtDate(a.created_at)}</td>
            <td>
              <div style="display:flex; gap:6px;">
                <button class="act-btn green" onclick="approveApplication(${a.id})">
                  <i data-lucide="check"></i> Approve
                </button>
                <button class="act-btn red" onclick="rejectApplication(${a.id})">
                  <i data-lucide="x"></i> Reject
                </button>
              </div>
            </td>
          </tr>
        `).join('');
      }
    }

    // Load active riders
    const riderRes = await fetch(`${API}/admin/riders`, { headers: { 'x-auth-token': token } });
    const riderData = await riderRes.json();

    const riderTb = document.getElementById('ridersTableBody');
    if (riderData.success) {
      if (riderData.riders.length === 0) {
        riderTb.innerHTML = `<tr><td colspan="7" class="empty-state"><i data-lucide="bike"></i><p>No active riders</p></td></tr>`;
      } else {
        riderTb.innerHTML = riderData.riders.map(r => `
          <tr>
            <td style="color:var(--text-muted); font-size:12px;">#${r.id}</td>
            <td style="font-weight:600;">${r.name}</td>
            <td>
              <div style="font-size:13px;">${r.email}</div>
              <div class="cell-meta">${r.phone || '-'}</div>
            </td>
            <td style="font-size:13px; color:var(--text-sec);">${r.address || 'Not set'}</td>
            <td style="text-align:center;">
              <span style="font-weight:700; color:var(--accent-green);">${r.completed_deliveries}</span>
            </td>
            <td style="text-align:center;">
              ${r.active_deliveries > 0
                ? `<span class="badge accepted">${r.active_deliveries} active</span>`
                : '<span style="color:var(--text-muted); font-size:12px;">Idle</span>'
              }
            </td>
            <td>
              <button class="act-btn red" onclick="deleteUser(${r.id}, '${r.name}')">
                <i data-lucide="trash-2"></i> Remove
              </button>
            </td>
          </tr>
        `).join('');
      }
    }

    lucide.createIcons();
  } catch (err) {
    console.error("Failed to load fleet:", err);
  }
}

// ═══════════════════════════════════════
// 5. ORDERS TAB
// ═══════════════════════════════════════
async function loadOrders() {
  try {
    const res = await fetch(`${API}/admin/orders`, { headers: { 'x-auth-token': token } });
    const data = await res.json();
    if (!data.success) return;

    const tb = document.getElementById('ordersTableBody');
    if (data.orders.length === 0) {
      tb.innerHTML = `<tr><td colspan="8" class="empty-state"><i data-lucide="package"></i><p>No orders found</p></td></tr>`;
    } else {
      tb.innerHTML = data.orders.map(o => `
        <tr>
          <td>
            <span style="font-weight:600; font-size:12px; background:#f1f5f9; padding:3px 10px; border-radius:10px; color:#475569;">
              ${o.tracking_id}
            </span>
          </td>
          <td>
            <div style="font-weight:500;">${o.meal_type}</div>
            <div class="cell-meta">Qty: ${o.quantity}</div>
          </td>
          <td style="font-size:13px;">${o.customer_name || '-'}</td>
          <td style="font-size:13px;">${o.vendor_name || '-'}</td>
          <td style="font-size:13px;">${o.rider_name || '<span style="color:var(--text-muted);">Unassigned</span>'}</td>
          <td style="font-weight:600;">₹${Number(o.total_price).toLocaleString()}</td>
          <td>${statusBadge(o.status)}</td>
          <td style="font-size:12px; color:var(--text-sec);">${fmtDate(o.created_at)}</td>
        </tr>
      `).join('');
    }
    lucide.createIcons();
  } catch (err) {
    console.error("Failed to load orders:", err);
  }
}

// ═══════════════════════════════════════
// Admin Actions
// ═══════════════════════════════════════

async function toggleVendorAccess(vendorId) {
  try {
    const res = await fetch(`${API}/admin/toggle-vendor-visibility/${vendorId}`, { method: 'POST', headers: { 'x-auth-token': token } });
    const data = await res.json();
    if (data.success) {
      // Refresh both overview and vendor tabs silently
      loadOverview();
      loadVendors();
    } else {
      alert('Error: ' + data.message);
    }
  } catch (err) {
    console.error(err);
    alert("Failed to toggle vendor access.");
  }
}

async function approveApplication(id) {
  if (!confirm("Approve this rider application? A new rider account will be created with the default password: Password@123.")) return;
  try {
    const res = await fetch(`${API}/approve-delivery/${id}`, { method: 'POST', headers: { 'x-auth-token': token } });
    const data = await res.json();
    if (data.success) {
      alert(data.message);
      loadFleet();
      loadOverview();
    } else {
      alert('Error: ' + data.message);
    }
  } catch (err) {
    console.error(err);
    alert("Failed to approve.");
  }
}

async function rejectApplication(id) {
  if (!confirm("Reject this rider application? This action cannot be undone.")) return;
  try {
    const res = await fetch(`${API}/reject-delivery/${id}`, { method: 'POST', headers: { 'x-auth-token': token } });
    const data = await res.json();
    if (data.success) {
      alert("Application rejected.");
      loadFleet();
      loadOverview();
    } else {
      alert('Error: ' + data.message);
    }
  } catch (err) {
    console.error(err);
    alert("Failed to reject.");
  }
}

async function deleteUser(id, name) {
  if (!confirm(`Permanently delete "${name}" (ID #${id})? All their orders, subscriptions, and data will be removed. This cannot be undone.`)) return;
  try {
    const res = await fetch(`${API}/admin/delete-user/${id}`, { method: 'DELETE', headers: { 'x-auth-token': token } });
    const data = await res.json();
    if (data.success) {
      alert("User deleted successfully.");
      // Refresh whichever tab is active
      const activeTab = document.querySelector('.sidebar nav a.active');
      if (activeTab) loadTabData(activeTab.dataset.tab);
      loadOverview();
    } else {
      alert('Error: ' + data.message);
    }
  } catch (err) {
    console.error(err);
    alert("Failed to delete user.");
  }
}

// ═══════════════════════════════════════
// Boot
// ═══════════════════════════════════════
loadOverview();