// ⚙️ Configuration ของ Firebase
const firebaseConfig = {
    apiKey: "AIzaSyAhLhATdPDmgKHF-lPbGqo9waHuP2UAevA",
    authDomain: "my-stock-scanner-5604b.firebaseapp.com",
    projectId: "my-stock-scanner-5604b",
    storageBucket: "my-stock-scanner-5604b.firebasestorage.app",
    messagingSenderId: "229507507222",
    appId: "1:229507507222:web:ff82fa56b5655115590137"
};

// เริ่มต้นเปิดใช้งาน Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// ตัวแปรเก็บสถานะทั่วไปของแอป
let products = [], categories = [], history = [];
let currentPage = 'dashboard';
let filterSearch = '', filterCat = '', sortBy = 'name', currentP = 1;
const PAGE_SIZE = 12;

let adjProductId = '', adjQtyVal = 0;
let deleteTargetId = '';
let html5QrCode = null;
let lastScannedCode = null;
let activeBarcodeTargetInputId = 'f-barcode';

let stockChartInstance = null;
let statusChartInstance = null;

// ===== 🔒 LOGIN SYSTEM =====
function performLogin() {
    const user = document.getElementById('login-username').value.trim();
    const pass = document.getElementById('login-password').value.trim();
    if(user && pass) {
        localStorage.setItem('appUserLoggedIn', 'true');
        localStorage.setItem('appUsername', user);
        location.reload();
    } else {
        toast('กรุณากรอกข้อมูลให้ครบถ้วน', 'error');
    }
}

function performLogout() {
    localStorage.removeItem('appUserLoggedIn');
    localStorage.removeItem('appUsername');
    location.reload();
}

// ===== 📂 BRIDGE: Firebase Functions =====
async function dbGet(storeName) {
    const snapshot = await db.collection(storeName).get();
    let list = [];
    snapshot.forEach(doc => { list.push({ id: doc.id, ...doc.data() }); });
    return list;
}
async function dbAdd(storeName, data) {
    const docRef = await db.collection(storeName).add(data);
    return docRef.id;
}
async function dbPut(storeName, data) {
    const id = data.id;
    const updateData = { ...data };
    delete updateData.id;
    await db.collection(storeName).doc(id).set(updateData, { merge: true });
    return id;
}
async function dbDelete(storeName, id) {
    await db.collection(storeName).doc(id).delete();
}

function convertFileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = function (event) {
            const img = new Image();
            img.src = event.target.result;
            img.onload = function () {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const MAX_WIDTH = 800; const MAX_HEIGHT = 800;
                let width = img.width; let height = img.height;
                if (width > height) { if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; } } 
                else { if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; } }
                canvas.width = width; canvas.height = height;
                ctx.drawImage(img, 0, 0, width, height);
                const base64Data = canvas.toDataURL('image/jpeg', 0.7);
                resolve(base64Data);
            };
            img.onerror = error => reject(error);
        };
        reader.onerror = error => reject(error);
    });
}

// ========================================================
// INITIALIZE
// ========================================================
window.addEventListener('DOMContentLoaded', async () => {
    // 1. ตรวจสอบการล็อกอินก่อน
    if (localStorage.getItem('appUserLoggedIn') !== 'true') {
        document.getElementById('login-view').style.display = 'flex';
        document.getElementById('main-app').style.display = 'none';
        document.getElementById('slide-toggle-btn').style.display = 'none';
        return; // หยุดการทำงานถ้ายังไม่ล็อกอิน
    } else {
        document.getElementById('login-view').style.display = 'none';
        document.getElementById('main-app').style.display = 'flex';
        if (window.innerWidth <= 900) {
            document.getElementById('slide-toggle-btn').style.display = 'flex';
        }
    }

    // 2. การตั้งค่า UI
    document.getElementById('confirm-ok-btn').onclick = confirmDeleteOk;
    document.getElementById('f-image').onchange = function() {
        const file = this.files[0];
        if(file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                document.getElementById('modal-img-preview-box').innerHTML = `<img src="${e.target.result}" style="width:100%; height:100%; object-fit:cover; border-radius:8px;">`;
            }
            reader.readAsDataURL(file);
        }
    };

    // 3. ระบบควบคุม Slidebar
    const toggleBtn = document.getElementById('slide-toggle-btn');
    const sidebar = document.getElementById('sidebar');
    const mainContent = document.getElementById('main-content');
    const overlay = document.getElementById('sidebar-overlay');

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            if (window.innerWidth <= 900) {
                sidebar.classList.toggle('open');
                overlay.classList.toggle('open');
            } else {
                sidebar.classList.toggle('closed');
                mainContent.classList.toggle('expanded');
            }
        });
    }

    if (overlay) {
        overlay.addEventListener('click', () => {
            sidebar.classList.remove('open');
            overlay.classList.remove('open');
        });
    }
    
    // อัปเดตปุ่มเมื่อย่อ/ขยายจอ
    window.addEventListener('resize', () => {
        if(localStorage.getItem('appUserLoggedIn') === 'true') {
            document.getElementById('slide-toggle-btn').style.display = window.innerWidth <= 900 ? 'flex' : 'none';
        }
    });

    render();
});

// ===== 🧭 NAVIGATION =====
document.getElementById('nav').addEventListener('click', e => {
    const item = e.target.closest('.nav-item');
    if (!item) return;
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    item.classList.add('active');
    currentPage = item.dataset.page;
    currentP = 1;

    // ปิดเมนูอัตโนมัติเมื่อกดบนมือถือ
    if (window.innerWidth <= 900) {
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('sidebar-overlay').classList.remove('open');
    }
    render();
});

function goPage(pageName) {
    document.querySelectorAll('.nav-item').forEach(n => {
        if(n.dataset.page === pageName) n.classList.add('active');
        else n.classList.remove('active');
    });
    currentPage = pageName;
    currentP = 1;
    render();
}

// ===== 🖥️ RENDERING ENGINE =====
async function render() {
    products = await dbGet('products');
    categories = await dbGet('categories');
    const rawHistory = await dbGet('history');
    history = rawHistory.sort((a,b) => b.ts - a.ts);

    const main = document.getElementById('main-content');
    if (currentPage === 'dashboard') {
        main.innerHTML = renderDashboard();
        initDashboardCharts();
    }
    else if (currentPage === 'products') main.innerHTML = renderProducts();
    else if (currentPage === 'categories') main.innerHTML = renderCategories();
    else if (currentPage === 'lowstock') main.innerHTML = renderLowStock();
    else if (currentPage === 'history') main.innerHTML = renderHistory();
    updateCategorySelect();
}

function renderDashboard() {
    const total = products.length;
    const totalQty = products.reduce((s, p) => s + (p.qty || 0), 0);
    const totalValue = products.reduce((s, p) => s + ((p.qty || 0) * (p.cost || 0)), 0);
    const low = products.filter(p => p.qty <= (p.minQty || 5) && p.qty > 0).length;
    const out = products.filter(p => p.qty === 0).length;
    const recent = [...products].sort((a,b) => b.updatedAt - a.updatedAt).slice(0, 5);

    return `
    <div class="page-header">
      <div><div class="page-title">DashBoard</div><div class="page-subtitle">ภาพรวม</div></div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-primary" onclick="openAdd()">➕ เพิ่มสินค้า </button>
      </div>
    </div>
    
    <div class="dashboard-search-box">
      <div class="search-wrap" style="flex: 1;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input class="search-input" id="db-search-input" placeholder="พิมพ์ชื่อสินค้า, SKU หรือ บาร์โค้ด แล้วกด Enter เพื่อดูรายละเอียด..." onkeypress="if(event.key === 'Enter') searchAndEditProduct(this.value)">
      </div>
      <button class="btn btn-outline" onclick="openScanner('index-search')" style="border-color:var(--primary); color:var(--primary); background: #fff;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9V6a1 1 0 011-1h3M15 5h3a1 1 0 011 1v3M3 15v3a1 1 0 001 1h3m9 0h3a1 1 0 001-1v-3"/><line x1="7" y1="12" x2="7" y2="12.01"/><line x1="12" y1="7" x2="12" y2="7.01"/><line x1="17" y1="12" x2="17" y2="12.01"/><line x1="12" y1="17" x2="12" y2="17.01"/></svg>
        สแกนค้นหา
      </button>
    </div>

    ${low > 0 || out > 0 ? `<div class="alert-banner"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg><span>มีสินค้าสต็อกต่ำ <strong>${low}</strong> รายการ และหมดสต็อก <strong>${out}</strong> รายการ — <a href="#" onclick="goPage('lowstock')">ตรวจสอบที่นี่</a></span></div>` : ''}
    
    <div class="stats-grid">
      <div class="stat-card navy"><div class="stat-label">รายการทั้งหมด</div><div class="stat-value">${total}</div></div>
      <div class="stat-card blue"><div class="stat-label">ชิ้นส่วนในคลัง</div><div class="stat-value">${totalQty}</div></div>
      <div class="stat-card green"><div class="stat-label">มูลค่าทุนรวม</div><div class="stat-value">฿${totalValue.toLocaleString('th-TH',{maximumFractionDigits:2})}</div></div>
      <div class="stat-card amber"><div class="stat-label">สินค้าสต็อกต่ำ</div><div class="stat-value">${low}</div></div>
      <div class="stat-card red"><div class="stat-label">สินค้าหมดคลัง</div><div class="stat-value">${out}</div></div>
    </div>

    <div class="charts-grid">
      <div class="chart-card-wrap">
        <h4>📊 จำนวนชิ้นสินค้าแยกตามหมวดหมู่</h4>
        <canvas id="stockChart"></canvas>
      </div>
      <div class="chart-card-wrap">
        <h4>⭕ สัดส่วนสถานะสินค้าคงคลัง</h4>
        <canvas id="statusChart"></canvas>
      </div>
    </div>

    <h3 style="margin-bottom:12px; font-size:16px;">สินค้าอัปเดตล่าสุด</h3>
    <div class="table-wrap">
      <table>
        <thead><tr><th>สินค้า</th><th>บาร์โค้ด / SKU</th><th>จำนวน</th><th>ราคาขาย</th></tr></thead>
        <tbody>
          ${recent.length===0?'<tr><td colspan="4" class="empty-state">ไม่มีสินค้า</td></tr>':recent.map(p=>`
            <tr>
              <td>
                <div style="display:flex;align-items:center;gap:10px">
                  ${p.imageUrl ? `<img src="${p.imageUrl}" class="product-img">` : `<div class="product-img">${p.icon || '📦'}</div>`}
                  <div><div class="product-name">${p.name}</div><div class="product-sku">${p.sku || '-'}</div></div>
                </div>
              </td>
              <td><span style="font-family:monospace;">${p.barcode || '-'}</span></td>
              <td><strong>${p.qty}</strong> ${p.unit||'ชิ้น'}</td>
              <td>฿${(p.price||0).toLocaleString('th-TH')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

function initDashboardCharts() {
    const ctxStock = document.getElementById('stockChart')?.getContext('2d');
    const ctxStatus = document.getElementById('statusChart')?.getContext('2d');
    if (!ctxStock || !ctxStatus) return;

    if (stockChartInstance) stockChartInstance.destroy();
    if (statusChartInstance) statusChartInstance.destroy();

    const catNames = categories.map(c => c.name || 'ไม่มีชื่อ');
    const catQtyData = categories.map(c => products.filter(p => p.category == c.id).reduce((sum, p) => sum + (p.qty || 0), 0));
    const normalCount = products.filter(p => p.qty > (p.minQty || 5)).length;
    const lowCount = products.filter(p => p.qty <= (p.minQty || 5) && p.qty > 0).length;
    const outCount = products.filter(p => p.qty === 0).length;

    stockChartInstance = new Chart(ctxStock, {
        type: 'bar',
        data: {
            labels: catNames.length ? catNames : ['ไม่มีหมวดหมู่'],
            datasets: [{
                label: 'จำนวนสินค้าในคลัง (ชิ้น)',
                data: catQtyData.length ? catQtyData : [0],
                backgroundColor: 'rgba(45, 91, 163, 0.75)',
                borderColor: 'rgba(45, 91, 163, 1)',
                borderWidth: 1,
                borderRadius: 6
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            layout: { padding: { bottom: 15 } },
            scales: {
                x: {
                    ticks: {
                        maxRotation: 0, minRotation: 0, autoSkip: false, font: { size: 11 },
                        callback: function(value) {
                            const label = this.getLabelForValue(value);
                            if (label.length > 8) {
                                if (label.includes('และ')) return label.split('และ').map((part, i) => i === 0 ? part : 'และ' + part);
                                return [label.substr(0, 8), label.substr(8)];
                            }
                            return label;
                        }
                    }
                },
                y: { beginAtZero: true }
            }
        }
    });

    statusChartInstance = new Chart(ctxStatus, {
        type: 'pie',
        data: {
            labels: ['ระดับปกติ', 'สต็อกต่ำวิกฤต', 'สินค้าหมดสต็อก'],
            datasets: [{
                data: [normalCount, lowCount, outCount],
                backgroundColor: ['#1E7E4A', '#B87800', '#D94040'],
                borderWidth: 2
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    });
}

function renderProducts() {
    let filtered = products.filter(p => {
        const q = filterSearch.toLowerCase();
        return (p.name.toLowerCase().includes(q) || (p.sku||'').toLowerCase().includes(q) || (p.barcode||'').includes(q)) && (!filterCat || p.category == filterCat);
    });

    if (sortBy === 'name') filtered.sort((a,b) => a.name.localeCompare(b.name, 'th'));
    else if (sortBy === 'qty') filtered.sort((a,b) => (a.qty||0) - (b.qty||0));
    else if (sortBy === 'qty-desc') filtered.sort((a,b) => (b.qty||0) - (a.qty||0));
    else if (sortBy === 'price') filtered.sort((a,b) => (a.price||0) - (b.price||0));

    const total = filtered.length, pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (currentP > pages) currentP = pages;
    const paginated = filtered.slice((currentP-1)*PAGE_SIZE, currentP*PAGE_SIZE);
    const catOpts = categories.map(c => `<option value="${c.id}" ${filterCat==c.id?'selected':''}>${c.icon||'📁'} ${c.name}</option>`).join('');

    return `
    <div class="page-header">
      <div><div class="page-title">รายการสินค้าคลังคลาวด์</div><div class="page-subtitle">ทั้งหมด ${total} รายการ</div></div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-outline" onclick="exportCSV()">📤 Export CSV</button>
        <button class="btn btn-primary" onclick="openAdd()">➕ เพิ่มสินค้า</button>
      </div>
    </div>
    <div class="toolbar">
      <div class="search-wrap">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input class="search-input" id="search-input" placeholder="ค้นหาชื่อ, SKU, บาร์โค้ด..." value="${filterSearch}" oninput="filterSearch=this.value;currentP=1;render()">
      </div>
      <select class="filter-select" onchange="filterCat=this.value;currentP=1;render()">
        <option value="">หมวดหมู่ทั้งหมด</option>${catOpts}
      </select>
      <select class="filter-select" onchange="sortBy=this.value;render()">
        <option value="name" ${sortBy==='name'?'selected':''}>เรียงตามชื่อ</option>
        <option value="qty" ${sortBy==='qty'?'selected':''}>จำนวน (น้อย→มาก)</option>
        <option value="qty-desc" ${sortBy==='qty-desc'?'selected':''}>จำนวน (มาก→น้อย)</option>
        <option value="price" ${sortBy==='price'?'selected':''}>ราคา</option>
      </select>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>สินค้า</th><th>บาร์โค้ด / SKU</th><th>หมวดหมู่</th><th>จำนวน</th><th>ราคาขาย</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${paginated.length === 0 ? '<tr><td colspan="7" class="empty-state">ไม่พบรายการสินค้าที่ค้นหา</td></tr>' : paginated.map(p => {
            const cat = categories.find(c => c.id == p.category);
            const statusBadge = p.qty === 0 ? `<span class="badge badge-red">หมดสต็อก</span>` : (p.qty <= (p.minQty || 5) ? `<span class="badge badge-amber">สต็อกต่ำ</span>` : `<span class="badge badge-green">ปกติ</span>`);
            return `
            <tr>
              <td>
                <div style="display:flex;align-items:center;gap:10px">
                  ${p.imageUrl ? `<img src="${p.imageUrl}" class="product-img">` : `<div class="product-img">${p.icon || '📦'}</div>`}
                  <div><div class="product-name">${p.name}</div><div class="product-sku">${p.location ? `📍 ${p.location}` : ''}</div></div>
                </div>
              </td>
              <td><div style="font-family:monospace;font-size:13px;font-weight:bold;">${p.barcode || '-'}</div><div class="product-sku">${p.sku || '-'}</div></td>
              <td>${cat ? `${cat.icon || '📁'} ${cat.name}` : '<span style="color:#aaa">ไม่มี</span>'}</td>
              <td><strong>${p.qty}</strong> <span style="font-size:12px;color:var(--text-muted)">${p.unit || 'ชิ้น'}</span></td>
              <td>฿${(p.price || 0).toLocaleString('th-TH', {minimumFractionDigits:2})}</td>
              <td>${statusBadge}</td>
              <td>
                <div class="actions">
                  <button class="btn-icon" onclick="openAdjust('${p.id}')" title="ปรับสต็อก"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>
                  <button class="btn-icon" onclick="openEdit('${p.id}')" title="แก้ไข"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 113 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                  <button class="btn-icon danger" onclick="confirmDelete('${p.id}', '${p.name.replace(/'/g, "\\'")}')" title="ลบ"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg></button>
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
      ${total > PAGE_SIZE ? `<div class="pagination"><span>แสดง ${(currentP-1)*PAGE_SIZE+1}–${Math.min(currentP*PAGE_SIZE, total)} จาก ${total} รายการ</span><div class="page-btns"><button class="page-btn" ${currentP===1?'disabled':''} onclick="currentP--;render()">‹</button>${Array.from({length:pages},(_,i)=>i+1).map(p=>`<button class="page-btn ${p===currentP?'active':''}" onclick="currentP=${p};render()">${p}</button>`).join('')}<button class="page-btn" ${currentP===pages?'disabled':''} onclick="currentP++;render()">›</button></div></div>` : ''}
    </div>`;
}

function renderCategories() {
    return `
    <div class="page-header">
      <div><div class="page-title">หมวดหมู่สินค้า</div><div class="page-subtitle">ทั้งหมด ${categories.length} หมวดหมู่</div></div>
      <button class="btn btn-primary" onclick="openAddCat()">📁 เพิ่มหมวดหมู่</button>
    </div>
    ${categories.length === 0 ? `<div class="empty-state"><p style="font-size:40px">📂</p><p>ยังไม่มีหมวดหมู่สินค้า</p></div>` : `<div class="cat-grid">
      ${categories.map(c => {
        const cnt = products.filter(p => p.category == c.id).length;
        return `<div class="cat-card">
          <div style="display:flex;justify-content:space-between;align-items:start">
            <div class="cat-icon">${c.icon||'📁'}</div>
            <div class="actions">
              <button class="btn-icon" onclick="openEditCat('${c.id}')" title="แก้ไขหมวดหมู่"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 113 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
              <button class="btn-icon danger" onclick="deleteCategory('${c.id}')" title="ลบหมวดหมู่"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg></button>
            </div>
          </div>
          <div class="cat-name">${c.name}</div><div class="cat-count">${cnt} รายการ</div>
        </div>`;
      }).join('')}
    </div>`}`;
}

function renderLowStock() {
    const low = products.filter(p => p.qty <= (p.minQty || 5) && p.qty > 0);
    const out = products.filter(p => p.qty === 0);
    const totalAlerts = low.length + out.length;
    
    return `
    <div class="page-header">
      <div><div class="page-title">สินค้าที่ต้องสั่งเพิ่ม緊急</div><div class="page-subtitle">พบสินค้าวิกฤตทั้งหมด ${totalAlerts} รายการ</div></div>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>สินค้า</th><th>บาร์โค้ด / SKU</th><th>จำนวนปัจจุบัน</th><th>ขั้นต่ำแจ้งเตือน</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${totalAlerts === 0 ? '<tr><td colspan="6" class="empty-state">🎉 ยอดเยี่ยม! คลังสินค้าสมบูรณ์ ไม่มีสินค้าสต็อกต่ำในขณะนี้</td></tr>' : [...out, ...low].map(p => {
            return `<tr>
              <td>
                <div style="display:flex;align-items:center;gap:10px">
                  ${p.imageUrl ? `<img src="${p.imageUrl}" class="product-img">` : `<div class="product-img">${p.icon || '📦'}</div>`}
                  <div class="product-name">${p.name}</div>
                </div>
              </td>
              <td><span style="font-family:monospace;">${p.barcode || '-'}</span><br><span class="product-sku">${p.sku || '-'}</span></td>
              <td><strong style="color:${p.qty===0?'var(--danger)':'var(--warning)'}">${p.qty}</strong> ${p.unit || 'ชิ้น'}</td>
              <td>${p.minQty || 5} ${p.unit || 'ชิ้น'}</td>
              <td>${p.qty===0?'<span class="badge badge-red">หมดสต็อก</span>':'<span class="badge badge-amber">สต็อกต่ำ</span>'}</td>
              <td><button class="btn btn-outline btn-sm" onclick="openAdjust('${p.id}')">➕ เติมสต็อก</button></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderHistory() {
    return `
    <div class="page-header">
      <div><div class="page-title">ประวัติกิจกรรมสต็อก</div><div class="page-subtitle">บันทึกประวัติย้อนหลังเรียลไทม์</div></div>
      <button class="btn btn-outline btn-sm" onclick="clearHistory()">🧹 ล้างประวัติทั้งหมด</button>
    </div>
    <div class="history-list">
      ${history.length === 0 ? `<div class="empty-state">ไม่มีประวัติกิจกรรมล่าสุด</div>` : history.map(h => {
        let emoji = 'ℹ️';
        if(h.type === 'add') emoji = '✨';
        if(h.type === 'edit') emoji = '📝';
        if(h.type === 'del') emoji = '🗑️';
        if(h.type === 'adj') emoji = '🔄';
        if(h.type === 'cat') emoji = '📁';
        return `
        <div class="history-item">
          <div class="history-icon ${h.type || 'info'}">${emoji}</div>
          <div class="history-info"><div class="history-title">${h.title}</div><div class="history-desc">${h.desc || ''}</div></div>
          <div class="history-time">${formatTime(h.ts)}</div>
        </div>`;
      }).join('')}
    </div>`;
}

function formatTime(ts) {
    const d = new Date(ts), now = Date.now(), diff = now - ts;
    if (diff < 60000) return 'เมื่อกี้';
    if (diff < 3600000) return `${Math.floor(diff/60000)} นาทีที่แล้ว`;
    if (diff < 86400000) return `${Math.floor(diff/3600000)} ชั่วโมงที่แล้ว`;
    return d.toLocaleDateString('th-TH', {day:'numeric', month:'short', year:'2-digit', hour:'2-digit', minute:'2-digit'});
}

function searchAndEditProduct(keyword) {
    const q = keyword.trim().toLowerCase();
    if (!q) return;
    const matched = products.find(p => (p.barcode && p.barcode.toLowerCase() === q) || (p.sku && p.sku.toLowerCase() === q) || (p.name && p.name.toLowerCase().includes(q)));
    if (matched) {
        toast(`พบสินค้า: ${matched.name}`, 'success');
        if(document.getElementById('db-search-input')) document.getElementById('db-search-input').value = '';
        openEdit(matched.id);
    } else {
        toast(`ไม่พบข้อมูลสินค้าสำหรับ: "${keyword}"`, 'error');
    }
}

// ===== 📦 SYSTEM MODALS CONTROL =====
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

function openAdd() {
    document.getElementById('modal-title').textContent = 'เพิ่มสินค้าใหม่';
    document.getElementById('product-id').value = '';
    ['name','sku','barcode','unit','qty','minqty','cost','price','supplier','location','note'].forEach(f => {
        const el = document.getElementById('f-'+f);
        if(el) el.value = f === 'minqty' ? '5' : '';
    });
    document.getElementById('f-category').value = '';
    document.getElementById('modal-img-preview-box').innerHTML = '📦';
    document.getElementById('f-image').value = '';
    openModal('product-modal');
}

async function openEdit(id) {
    const p = products.find(x => x.id === id);
    if (!p) return;
    document.getElementById('modal-title').textContent = 'แก้ไขข้อมูลสินค้า';
    document.getElementById('product-id').value = id;
    document.getElementById('f-name').value = p.name || '';
    document.getElementById('f-sku').value = p.sku || '';
    document.getElementById('f-barcode').value = p.barcode || '';
    document.getElementById('f-category').value = p.category || '';
    document.getElementById('f-unit').value = p.unit || '';
    document.getElementById('f-qty').value = p.qty || 0;
    document.getElementById('f-minqty').value = p.minQty || 5;
    document.getElementById('f-cost').value = p.cost || '';
    document.getElementById('f-price').value = p.price || '';
    document.getElementById('f-supplier').value = p.supplier || '';
    document.getElementById('f-location').value = p.location || '';
    document.getElementById('f-note').value = p.note || '';
    
    if (p.imageUrl) {
        document.getElementById('modal-img-preview-box').innerHTML = `<img src="${p.imageUrl}" style="width:100%; height:100%; object-fit:cover; border-radius:8px;">`;
    } else {
        document.getElementById('modal-img-preview-box').innerHTML = p.icon || '📦';
    }
    document.getElementById('f-image').value = '';
    openModal('product-modal');
}

async function saveProduct() {
    const name = document.getElementById('f-name').value.trim();
    if (!name) return toast('กรุณากรอกชื่อสินค้า', 'error');

    const qty = parseInt(document.getElementById('f-qty').value) || 0;
    const id = document.getElementById('product-id').value;
    const isEdit = !!id;

    const fileInput = document.getElementById('f-image');
    const file = fileInput.files[0];
    let imageUrl = '';

    if (isEdit) {
        const existingProd = products.find(x => x.id === id);
        imageUrl = existingProd ? (existingProd.imageUrl || '') : '';
    }

    if (file) {
        try {
            imageUrl = await convertFileToBase64(file);
            const stringSizeInBytes = imageUrl.length;
            if (stringSizeInBytes > 950000) return toast('รูปภาพใหญ่เกินไป กรุณาใช้รูปอื่น', 'error');
        } catch (err) {
            return toast('เกิดข้อผิดพลาดกับไฟล์รูป', 'error');
        }
    }

    const data = {
        name,
        sku: document.getElementById('f-sku').value.trim(),
        barcode: document.getElementById('f-barcode').value.trim(),
        category: document.getElementById('f-category').value || null,
        unit: document.getElementById('f-unit').value.trim(),
        qty,
        minQty: parseInt(document.getElementById('f-minqty').value) || 5,
        cost: parseFloat(document.getElementById('f-cost').value) || 0,
        price: parseFloat(document.getElementById('f-price').value) || 0,
        supplier: document.getElementById('f-supplier').value.trim(),
        location: document.getElementById('f-location').value.trim(),
        note: document.getElementById('f-note').value.trim(),
        imageUrl: imageUrl,
        updatedAt: Date.now()
    };

    if (isEdit) {
        data.id = id;
        await dbPut('products', data);
        await addHistory('edit', `📝 แก้ไขสินค้า: ${name}`, `ปรับปรุงข้อมูลทั่วไปเรียบร้อย`);
        toast('แก้ไขข้อมูลสำเร็จเรียบร้อย', 'success');
    } else {
        data.createdAt = Date.now();
        await dbAdd('products', data);
        await addHistory('add', `✨ เพิ่มสินค้าใหม่: ${name}`, `นำเข้าสำเร็จจำนวน ${qty} ${data.unit||'ชิ้น'}`);
        toast('เพิ่มสินค้าสำเร็จออนไลน์แล้ว', 'success');
    }

    closeModal('product-modal');
    render();
}

function confirmDelete(id, name) {
    deleteTargetId = id;
    document.getElementById('confirm-text').textContent = `คุณแน่ใจหรือไม่ว่าต้องการลบสินค้า "${name}"? ข้อมูลบนคลาวด์จะสูญหายถาวร`;
    openModal('confirm-modal');
}
async function confirmDeleteOk() {
    if (deleteTargetId) {
        const p = products.find(x => x.id === deleteTargetId);
        await dbDelete('products', deleteTargetId);
        if (p) await addHistory('del', `🗑️ ลบสินค้า: ${p.name}`, `รหัสบาร์โค้ดเก่า: ${p.barcode || '-'}`);
        toast('ลบสินค้าชิ้นนี้เรียบร้อยแล้ว', 'warning');
        closeModal('confirm-modal');
        render();
    }
}

function openAdjust(id) {
    const p = products.find(x => x.id === id);
    if (!p) return;
    adjProductId = id; adjQtyVal = p.qty || 0;
    document.getElementById('adj-title').textContent = p.name;
    document.getElementById('adj-current').textContent = p.qty || 0;
    document.getElementById('adj-unit').textContent = p.unit || 'ชิ้น';
    document.getElementById('adj-qty-display').textContent = adjQtyVal;
    
    document.getElementById('adj-minus').onclick = () => { if(adjQtyVal > 0){ adjQtyVal--; document.getElementById('adj-qty-display').textContent = adjQtyVal; } };
    document.getElementById('adj-plus').onclick = () => { adjQtyVal++; document.getElementById('adj-qty-display').textContent = adjQtyVal; };
    openModal('adjust-modal');
}
async function saveAdjust() {
    const p = products.find(x => x.id === adjProductId);
    if (!p) return;
    const old = p.qty || 0, diff = adjQtyVal - old;
    p.qty = adjQtyVal;
    p.updatedAt = Date.now();
    await dbPut('products', p);
    const reason = document.getElementById('adj-reason').value;
    await addHistory('adj', `🔄 ปรับสต็อก: ${p.name}`, `เปลี่ยนจาก ${old} → ${adjQtyVal} (${diff >= 0 ? '+' : ''}${diff}) — ${reason}`);
    toast(`ปรับสต็อกสินค้าสำเร็จ`, 'success');
    closeModal('adjust-modal');
    render();
}

function openAddCat() {
    document.getElementById('cat-modal-title').textContent = 'เพิ่มหมวดหมู่';
    document.getElementById('cat-id').value = '';
    document.getElementById('cat-name').value = '';
    document.getElementById('cat-icon').value = '📁';
    openModal('cat-modal');
}
function openEditCat(id) {
    const cat = categories.find(c => c.id === id);
    if (!cat) return;
    document.getElementById('cat-modal-title').textContent = 'แก้ไขหมวดหมู่สินค้า';
    document.getElementById('cat-id').value = cat.id;
    document.getElementById('cat-name').value = cat.name || '';
    document.getElementById('cat-icon').value = cat.icon || '📁';
    openModal('cat-modal');
}
async function saveCategory() {
    const name = document.getElementById('cat-name').value.trim();
    if (!name) return toast('กรุณากรอกชื่อหมวดหมู่', 'error');
    const icon = document.getElementById('cat-icon').value.trim() || '📁';
    const id = document.getElementById('cat-id').value;
    const isEdit = !!id;

    if (isEdit) {
        await dbPut('categories', { id, name, icon });
        await addHistory('cat', `📝 แก้ไขหมวดหมู่: ${name}`, 'อัปเดตชื่อ/ไอคอนเรียบร้อย');
        toast('แก้ไขข้อมูลหมวดหมู่เรียบร้อย', 'success');
    } else {
        await dbAdd('categories', { name, icon, createdAt: Date.now() });
        await addHistory('cat', `📁 เพิ่มหมวดหมู่: ${name}`, '');
        toast('เพิ่มหมวดหมู่เรียบร้อย', 'success');
    }
    closeModal('cat-modal');
    render();
}
async function deleteCategory(id) {
    const cat = categories.find(c => c.id === id);
    if (!confirm(`ยืนยันการลบหมวดหมู่ "${cat?.name}" หรือไม่?`)) return;
    await dbDelete('categories', id);
    toast('ลบหมวดหมู่เสร็จสิ้น', 'warning');
    render();
}
function updateCategorySelect() {
    const sel = document.getElementById('f-category');
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = '<option value="">-- เลือกหมวดหมู่ --</option>' + categories.map(c => `<option value="${c.id}">${c.icon||''} ${c.name}</option>`).join('');
    sel.value = cur;
}

function openScanner(targetInputId) {
    activeBarcodeTargetInputId = targetInputId;
    lastScannedCode = null;
    document.getElementById('scan-result-box').classList.remove('show');
    document.getElementById('use-scan-btn').style.display = 'none';
    openModal('scanner-modal');
    initScannerDevices();
}
async function initScannerDevices() {
    const sel = document.getElementById('camera-select');
    sel.innerHTML = '<option value="">กำลังหาอุปกรณ์กล้อง...</option>';
    try {
        const devices = await Html5Qrcode.getCameras();
        if (devices && devices.length > 0) {
            sel.innerHTML = devices.map((d, i) => `<option value="${d.id}">${d.label || `กล้องตัวที่ ${i+1}`}</option>`).join('');
            sel.onchange = () => restartScanner(sel.value);
            startQrScanner(devices[0].id);
        } else {
            sel.innerHTML = '<option value="">❌ ไม่พบกล้องวิดีโอ</option>';
        }
    } catch(e) { toast('ไม่สามารถเรียกเปิดสแกนเนอร์ได้', 'error'); }
}
function startQrScanner(cameraId) {
    if (html5QrCode) { try { html5QrCode.stop().catch(()=>{}); } catch(e){} html5QrCode = null; }
    html5QrCode = new Html5Qrcode('qr-reader');
    html5QrCode.start(
        cameraId,
        { fps: 10, qrbox: { width: 250, height: 150 }, aspectRatio: 1.5 },
        (text) => { if(text && text !== lastScannedCode) onScanSuccess(text); },
        () => {}
    ).catch(err => console.error(err));
}
function restartScanner(cameraId) {
    lastScannedCode = null;
    document.getElementById('scan-result-box').classList.remove('show');
    document.getElementById('use-scan-btn').style.display = 'none';
    startQrScanner(cameraId);
}
function useScannedBarcode() {
    if (lastScannedCode) {
        document.getElementById(activeBarcodeTargetInputId).value = lastScannedCode;
        closeScanner();
    }
}
function useManualBarcode() {
    const code = document.getElementById('manual-barcode').value.trim();
    if (code) { document.getElementById(activeBarcodeTargetInputId).value = code; closeScanner(); }
}
function closeScanner() {
    if (html5QrCode) { html5QrCode.stop().then(() => { html5QrCode = null; }).catch(()=>{}); }
    closeModal('scanner-modal');
}

async function addHistory(type, title, desc) { await dbAdd('history', { type, title, desc, ts: Date.now() }); }
async function clearHistory() {
    if(!confirm('คุณต้องการล้างประวัติกิจกรรมทั้งหมดใช่หรือไม่?')) return;
    const all = await dbGet('history');
    for (const h of all) await dbDelete('history', h.id);
    render();
}
function exportCSV() {
    const headers = ['ชื่อสินค้า', 'SKU', 'บาร์โค้ด', 'หมวดหมู่', 'จำนวนคงเหลือ', 'หน่วย', 'ทุน', 'ราคาขาย', 'ซัพพลายเออร์', 'ที่ตั้ง'];
    const rows = products.map(p => {
        const cat = categories.find(c => c.id == p.category);
        return [`"${p.name||''}"`, `"${p.sku||''}"`, `"${p.barcode||''}"`, `"${cat?.name||''}"`, p.qty||0, `"${p.unit||''}"`, p.cost||0, p.price||0, `"${p.supplier||''}"`, `"${p.location||''}"`].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csv], {type: 'text/csv;charset=utf-8'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `stock_cloud_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    toast('ส่งออกไฟล์คลัง CSV สำเร็จแล้ว', 'success');
}
function toast(msg, type = 'success') {
    const container = document.getElementById('toasts');
    const t = document.createElement('div');
    const icons = { success: '✅', error: '❌', warning: '⚠️' };
    t.className = `toast ${type}`;
    t.innerHTML = `<span>${icons[type]||'ℹ️'}</span><span>${msg}</span>`;
    container.appendChild(t);
    setTimeout(() => {
        t.style.opacity = '0';
        t.style.transition = 'opacity 0.3s';
        setTimeout(() => t.remove(), 300);
    }, 3000);
}
function onScanSuccess(decodedText) {
    if (decodedText === lastScannedCode) return;
    lastScannedCode = decodedText;
    document.getElementById('scan-code-text').textContent = decodedText;
    document.getElementById('scan-result-box').classList.add('show');
    if (activeBarcodeTargetInputId === 'index-search') {
        const matchedProduct = products.find(p => p.barcode === decodedText || p.sku === decodedText);
        if (matchedProduct) {
            toast(`พบสินค้า: ${matchedProduct.name}`, 'success');
            closeScanner(); openEdit(matchedProduct.id); 
        } else { toast(`ไม่พบสินค้าสำหรับรหัส: ${decodedText}`, 'error'); }
        return;
    }
    document.getElementById('use-scan-btn').style.display = 'inline-flex';
}