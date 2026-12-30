// =========================================================
// CONFIGURATION
// =========================================================
const API_BASE = "https://craftcost-api.davidolufemik.workers.dev";

// Leave these blank for now. Paste your real keys later to turn on EmailJS.
const EMAILJS_CONFIG = {
  publicKey: "",
  serviceId: "",
  templateId: "",
};

if (EMAILJS_CONFIG.publicKey && window.emailjs) {
  emailjs.init({ publicKey: EMAILJS_CONFIG.publicKey });
}

// =========================================================
// STATE
// =========================================================
let currentUser = JSON.parse(localStorage.getItem("craftcost_user") || "null");
let currentRecordId = null;
let savedRecords = [];

const $ = (id) => document.getElementById(id);

const formatMoney = (num, currency = $("currencySelect").value) => {
  const val = Number(num || 0);
  return `${currency}${val.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

// =========================================================
// VIEW SWITCHING
// =========================================================
function showView(viewId) {
  ["landingView", "authView", "appView"].forEach((id) => {
    $(id).classList.toggle("hidden", id !== viewId);
  });
  const loggedIn = !!currentUser;
  $("btnShowLogin").classList.toggle("hidden", loggedIn);
  $("btnShowSignup").classList.toggle("hidden", loggedIn);
  $("btnLogout").classList.toggle("hidden", !loggedIn);
}

function switchAuthTab(tab) {
  const isLogin = tab === "login";
  $("tabLogin").classList.toggle("active", isLogin);
  $("tabSignup").classList.toggle("active", !isLogin);
  $("loginForm").classList.toggle("hidden", !isLogin);
  $("signupForm").classList.toggle("hidden", isLogin);
  $("authMessage").textContent = "";
}

// Navigation buttons
$("btnShowLogin").onclick = () => { showView("authView"); switchAuthTab("login"); };
$("heroLogin").onclick = () => { showView("authView"); switchAuthTab("login"); };
$("btnShowSignup").onclick = () => { showView("authView"); switchAuthTab("signup"); };
$("heroStart").onclick = () => { showView("authView"); switchAuthTab("signup"); };
$("tabLogin").onclick = () => switchAuthTab("login");
$("tabSignup").onclick = () => switchAuthTab("signup");
$("btnBackToLanding").onclick = () => showView("landingView");
$("navBrand").onclick = (e) => {
  e.preventDefault();
  showView(currentUser ? "appView" : "landingView");
};

$("btnLogout").onclick = () => {
  currentUser = null;
  currentRecordId = null;
  savedRecords = [];
  localStorage.removeItem("craftcost_user");
  showView("landingView");
};

// =========================================================
// AUTH (SIGN UP / SIGN IN)
// =========================================================
$("signupForm").onsubmit = async (e) => {
  e.preventDefault();
  const msg = $("authMessage");
  msg.textContent = "Creating account...";

  const payload = {
    fullName: $("signupName").value.trim(),
    businessName: $("signupBusiness").value.trim(),
    phone: $("signupPhone").value.trim(),
    email: $("signupEmail").value.trim(),
    password: $("signupPassword").value,
  };

  try {
    const res = await fetch(`${API_BASE}/api/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Sign up failed.");

    // Send EmailJS alert if configured later
    if (EMAILJS_CONFIG.publicKey && EMAILJS_CONFIG.serviceId && EMAILJS_CONFIG.templateId && window.emailjs) {
      emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, {
        app_name: "Craft Cost",
        user_name: payload.fullName,
        business_name: payload.businessName,
        user_email: payload.email,
        user_phone: payload.phone,
        signup_time: new Date().toLocaleString(),
      }).catch(() => {});
    }

    currentUser = data.user;
    localStorage.setItem("craftcost_user", JSON.stringify(currentUser));
    enterApp();
  } catch (err) {
    msg.textContent = err.message;
  }
};

$("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  const msg = $("authMessage");
  msg.textContent = "Signing in...";

  try {
    const res = await fetch(`${API_BASE}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: $("loginEmail").value.trim(),
        password: $("loginPassword").value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Sign in failed.");

    currentUser = data.user;
    localStorage.setItem("craftcost_user", JSON.stringify(currentUser));
    enterApp();
  } catch (err) {
    msg.textContent = err.message;
  }
};

// =========================================================
// COST SHEET TABLE & CALCULATIONS
// =========================================================
function addRow(item = { name: "", unitCost: "", qty: 1 }) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><input type="text" class="item-name" placeholder="e.g. Flour (50kg) or Fabric (yards)" value="${item.name || ""}" /></td>
    <td><input type="number" class="item-cost num" min="0" step="0.01" placeholder="0" value="${item.unitCost ?? ""}" /></td>
    <td><input type="number" class="item-qty num" min="0" step="0.01" value="${item.qty ?? 1}" /></td>
    <td class="num line-total">0.00</td>
    <td class="no-print"><button type="button" class="row-del" title="Remove row">×</button></td>
  `;
  tr.querySelector(".row-del").onclick = () => {
    tr.remove();
    calculateTotals();
  };
  tr.querySelectorAll("input").forEach((inp) => {
    inp.oninput = calculateTotals;
  });
  $("itemsBody").appendChild(tr);
  calculateTotals();
}

function getItemsFromTable() {
  return Array.from($("itemsBody").querySelectorAll("tr")).map((tr) => ({
    name: tr.querySelector(".item-name").value.trim(),
    unitCost: parseFloat(tr.querySelector(".item-cost").value) || 0,
    qty: parseFloat(tr.querySelector(".item-qty").value) || 0,
  }));
}

function calculateTotals() {
  const currency = $("currencySelect").value;
  let subtotal = 0;

  $("itemsBody").querySelectorAll("tr").forEach((tr) => {
    const cost = parseFloat(tr.querySelector(".item-cost").value) || 0;
    const qty = parseFloat(tr.querySelector(".item-qty").value) || 0;
    const line = cost * qty;
    subtotal += line;
    tr.querySelector(".line-total").textContent = formatMoney(line, currency);
  });

  const wType = $("workmanshipType").value;
  const wVal = parseFloat($("workmanshipValue").value) || 0;
  const workmanshipAmount = wType === "percent" ? (subtotal * wVal) / 100 : wVal;

  const beforeDiscount = subtotal + workmanshipAmount;

  const dType = $("discountType").value;
  const dVal = parseFloat($("discountValue").value) || 0;
  const discountAmount = dType === "percent" ? (beforeDiscount * dVal) / 100 : dVal;

  const grandTotal = Math.max(0, beforeDiscount - discountAmount);

  $("subtotalDisplay").textContent = formatMoney(subtotal, currency);
  $("workmanshipDisplay").textContent = formatMoney(workmanshipAmount, currency);
  $("discountDisplay").textContent = `-${formatMoney(discountAmount, currency)}`;
  $("grandTotalDisplay").textContent = formatMoney(grandTotal, currency);

  return { subtotal, workmanshipAmount, discountAmount, grandTotal };
}

$("btnAddRow").onclick = () => addRow();
["currencySelect", "workmanshipType", "workmanshipValue", "discountType", "discountValue"].forEach((id) => {
  $(id).oninput = calculateTotals;
  $(id).onchange = calculateTotals;
});

function resetSheet() {
  currentRecordId = null;
  $("projectTitle").value = "";
  $("customerName").value = "";
  $("workmanshipType").value = "percent";
  $("workmanshipValue").value = "0";
  $("discountType").value = "amount";
  $("discountValue").value = "0";
  $("sheetDate").textContent = new Date().toLocaleDateString();
  $("itemsBody").innerHTML = "";
  addRow();
  addRow();
  $("syncStatus").textContent = "New unsaved sheet";
  renderRecordsList();
}

$("btnNewSheet").onclick = resetSheet;

// =========================================================
// CLOUDFLARE SYNC
// =========================================================
async function loadRecords() {
  if (!currentUser) return;
  $("syncStatus").textContent = "Syncing...";
  try {
    const res = await fetch(`${API_BASE}/api/records?userId=${encodeURIComponent(currentUser.id)}`);
    const data = await res.json();
    savedRecords = data.records || [];
    renderRecordsList();
    $("syncStatus").textContent = "Synced";
  } catch {
    $("syncStatus").textContent = "Offline / sync error";
  }
}

function renderRecordsList() {
  const list = $("recordsList");
  if (!savedRecords.length) {
    list.innerHTML = `<div class="muted small">No saved sheets yet.</div>`;
    return;
  }
  list.innerHTML = "";
  savedRecords.forEach((rec) => {
    const div = document.createElement("div");
    div.className = `record-item ${rec.id === currentRecordId ? "active" : ""}`;
    div.innerHTML = `
      <div class="record-item-top">
        <strong>${rec.title || "Untitled"}</strong>
        <button class="record-del" title="Delete">×</button>
      </div>
      <div class="muted small">${formatMoney(rec.grandTotal, rec.currency || "₦")}</div>
    `;
    div.onclick = (e) => {
      if (e.target.classList.contains("record-del")) return;
      loadRecordIntoSheet(rec);
    };
    div.querySelector(".record-del").onclick = async () => {
      await fetch(`${API_BASE}/api/records/${rec.id}?userId=${encodeURIComponent(currentUser.id)}`, {
        method: "DELETE",
      });
      if (currentRecordId === rec.id) resetSheet();
      loadRecords();
    };
    list.appendChild(div);
  });
}

function loadRecordIntoSheet(rec) {
  currentRecordId = rec.id;
  $("projectTitle").value = rec.title || "";
  $("customerName").value = rec.customerName || "";
  $("currencySelect").value = rec.currency || "₦";
  $("workmanshipType").value = rec.workmanshipType || "percent";
  $("workmanshipValue").value = rec.workmanshipValue ?? 0;
  $("discountType").value = rec.discountType || "amount";
  $("discountValue").value = rec.discountValue ?? 0;
  $("sheetDate").textContent = rec.updatedAt ? new Date(rec.updatedAt).toLocaleDateString() : "";
  $("itemsBody").innerHTML = "";
  (rec.items && rec.items.length ? rec.items : [{ name: "", unitCost: "", qty: 1 }]).forEach((i) => addRow(i));
  calculateTotals();
  renderRecordsList();
  $("syncStatus").textContent = "Loaded from cloud";
}

$("btnSaveSheet").onclick = async () => {
  if (!currentUser) return;
  $("syncStatus").textContent = "Saving...";
  const totals = calculateTotals();
  const payload = {
    id: currentRecordId,
    userId: currentUser.id,
    title: $("projectTitle").value.trim() || "Untitled Production",
    customerName: $("customerName").value.trim(),
    currency: $("currencySelect").value,
    items: getItemsFromTable(),
    subtotal: totals.subtotal,
    workmanshipType: $("workmanshipType").value,
    workmanshipValue: parseFloat($("workmanshipValue").value) || 0,
    workmanshipAmount: totals.workmanshipAmount,
    discountType: $("discountType").value,
    discountValue: parseFloat($("discountValue").value) || 0,
    discountAmount: totals.discountAmount,
    grandTotal: totals.grandTotal,
  };

  try {
    const res = await fetch(`${API_BASE}/api/records`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Save failed.");
    currentRecordId = data.id;
    $("syncStatus").textContent = "Saved to Cloudflare ✓";
    await loadRecords();
  } catch {
    $("syncStatus").textContent = "Could not save";
  }
};

// PDF Export (uses browser's built-in Save as PDF with clean print layout)
$("btnExportPdf").onclick = () => {
  window.print();
};

// =========================================================
// INIT
// =========================================================
function enterApp() {
  $("sidebarUserName").textContent = currentUser.businessName || currentUser.fullName || currentUser.email;
  $("sheetBusinessDisplay").textContent = currentUser.businessName || "Craft Cost Sheet";
  $("sheetContactDisplay").textContent = [currentUser.email, currentUser.phone].filter(Boolean).join(" • ");
  showView("appView");
  resetSheet();
  loadRecords();
}

if (currentUser) {
  enterApp();
} else {
  showView("landingView");
}
