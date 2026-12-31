const API_BASE = "https://craftcost-api.davidolufemik.workers.dev";

const EMAILJS_CONFIG = {
  publicKey: "SuO--k8QzvcLgu_Yj",
  serviceId: "service_35ax3qr",
  templateId: "template_vvq20gr",
};

if (EMAILJS_CONFIG.publicKey && window.emailjs) {
  emailjs.init({ publicKey: EMAILJS_CONFIG.publicKey });
}

let currentUser = JSON.parse(localStorage.getItem("craftcost_user") || "null");
let currentRecordId = null;
let savedRecords = [];
let pendingOrgLogo = "";

const $ = (id) => document.getElementById(id);

const formatMoney = (num, currency = $("currencySelect").value) => {
  const val = Number(num || 0);
  return `${currency}${val.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

function showView(viewId) {
  ["landingView", "authView", "appView"].forEach((id) => {
    $(id).classList.toggle("hidden", id !== viewId);
  });
  const loggedIn = !!currentUser;
  $("btnShowLogin").classList.toggle("hidden", loggedIn);
  $("btnShowSignup").classList.toggle("hidden", loggedIn);
}

function setActiveTab(tabName) {
  ["sheet", "reports", "settings"].forEach((tab) => {
    $(`tab${tab[0].toUpperCase()}${tab.slice(1)}`).classList.toggle("hidden", tab !== tabName);
  });
  document.querySelectorAll(".rail-btn[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  if (tabName === "reports") renderReportsList();
  if (tabName === "settings") fillSettingsForm();
}

function renderBranding() {
  if (!currentUser) return;
  const bizName = currentUser.businessName || "Craft Cost Sheet";
  $("sheetBusinessDisplay").textContent = bizName;
  $("reportsUserName").textContent = bizName;
  $("sheetContactDisplay").textContent = [currentUser.email, currentUser.phone].filter(Boolean).join(" • ") || "Powered by Craft Cost";

  const orgImg = $("orgLogoDisplay");
  if (currentUser.logoUrl) {
    orgImg.src = currentUser.logoUrl;
    orgImg.classList.remove("hidden");
  } else {
    orgImg.removeAttribute("src");
    orgImg.classList.add("hidden");
  }
}

function switchAuthTab(tab) {
  const isLogin = tab === "login";
  $("tabLogin").classList.toggle("active", isLogin);
  $("tabSignup").classList.toggle("active", !isLogin);
  $("loginForm").classList.toggle("hidden", !isLogin);
  $("signupForm").classList.toggle("hidden", isLogin);
  $("verifyForm").classList.add("hidden");
  $("authMessage").textContent = "";
}

function showVerifyStep(email) {
  $("tabLogin").classList.remove("active");
  $("tabSignup").classList.remove("active");
  $("loginForm").classList.add("hidden");
  $("signupForm").classList.add("hidden");
  $("verifyForm").classList.remove("hidden");
  $("verifyEmail").value = email || "";
  $("verifyCode").value = "";
  $("verifyCode").focus();
}

$("btnShowLogin").onclick = () => { showView("authView"); switchAuthTab("login"); };
$("heroLogin").onclick = () => { showView("authView"); switchAuthTab("login"); };
$("btnShowSignup").onclick = () => { showView("authView"); switchAuthTab("signup"); };
$("heroStart").onclick = () => { showView("authView"); switchAuthTab("signup"); };
$("tabLogin").onclick = () => switchAuthTab("login");
$("tabSignup").onclick = () => switchAuthTab("signup");
$("btnBackToLoginFromVerify").onclick = () => switchAuthTab("login");
$("btnBackToLanding").onclick = () => showView("landingView");
$("navBrand").onclick = (e) => {
  e.preventDefault();
  if (currentUser) {
    showView("appView");
    setActiveTab("sheet");
  } else {
    showView("landingView");
  }
};

$("navDashboard").onclick = () => showView("landingView");
$("navSheet").onclick = () => { showView("appView"); setActiveTab("sheet"); };
$("navReports").onclick = () => { showView("appView"); setActiveTab("reports"); };
$("navSettings").onclick = () => { showView("appView"); setActiveTab("settings"); };

function logout() {
  currentUser = null;
  currentRecordId = null;
  savedRecords = [];
  pendingOrgLogo = "";
  localStorage.removeItem("craftcost_user");
  showView("landingView");
}
$("navLogout").onclick = logout;

$("signupForm").onsubmit = async (e) => {
  e.preventDefault();
  const msg = $("authMessage");
  msg.textContent = "Generating approval code and sending request...";

  const verificationCode = String(Math.floor(100000 + Math.random() * 900000));
  const payload = {
    fullName: $("signupName").value.trim(),
    businessName: $("signupBusiness").value.trim(),
    phone: $("signupPhone").value.trim(),
    email: $("signupEmail").value.trim(),
    password: $("signupPassword").value,
    verificationCode,
  };

  try {
    const res = await fetch(`${API_BASE}/api/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Sign up failed.");

    if (EMAILJS_CONFIG.publicKey && EMAILJS_CONFIG.serviceId && EMAILJS_CONFIG.templateId && window.emailjs) {
      await emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, {
        app_name: "Craft Cost",
        verification_code: verificationCode,
        user_name: payload.fullName,
        business_name: payload.businessName,
        user_email: payload.email,
        user_phone: payload.phone,
        signup_time: new Date().toLocaleString(),
      });
    }

    showVerifyStep(payload.email);
    msg.textContent = "Approval code sent to admin (cis.technologies31@gmail.com). Enter the code once approved.";
  } catch (err) {
    msg.textContent = err.message || "Could not complete sign-up request.";
  }
};

$("verifyForm").onsubmit = async (e) => {
  e.preventDefault();
  const msg = $("authMessage");
  msg.textContent = "Verifying code...";

  try {
    const res = await fetch(`${API_BASE}/api/verify-signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: $("verifyEmail").value.trim(),
        code: $("verifyCode").value.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Verification failed.");

    currentUser = data.user;
    localStorage.setItem("craftcost_user", JSON.stringify(currentUser));
    msg.textContent = "";
    enterApp();
  } catch (err) {
    msg.textContent = err.message;
  }
};

$("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  const msg = $("authMessage");
  msg.textContent = "Signing in...";
  const email = $("loginEmail").value.trim();

  try {
    const res = await fetch(`${API_BASE}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: $("loginPassword").value,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 403) {
        showVerifyStep(email);
      }
      throw new Error(data.error || "Sign in failed.");
    }

    currentUser = data.user;
    localStorage.setItem("craftcost_user", JSON.stringify(currentUser));
    msg.textContent = "";
    enterApp();
  } catch (err) {
    msg.textContent = err.message;
  }
};

function addRow(item = { name: "", unitCost: "", qty: 1 }) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><input type="text" class="item-name" placeholder="e.g. Flour (50kg) or Fabric (yards)" value="${item.name || ""}" /></td>
    <td><input type="number" class="item-cost num" min="0" step="0.01" placeholder="0" value="${item.unitCost ?? ""}" /></td>
    <td><input type="number" class="item-qty num" min="0" step="0.01" value="${item.qty ?? 1}" /></td>
    <td class="num line-total">0.00</td>
    <td class="no-print"><button type="button" class="row-del" title="Remove row">×</button></td>
  `;
  tr.querySelector(".row-del").onclick = () => { tr.remove(); calculateTotals(); };
  tr.querySelectorAll("input").forEach((inp) => { inp.oninput = calculateTotals; });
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
    const line = (parseFloat(tr.querySelector(".item-cost").value) || 0) * (parseFloat(tr.querySelector(".item-qty").value) || 0);
    subtotal += line;
    tr.querySelector(".line-total").textContent = formatMoney(line, currency);
  });

  const oType = $("overheadType").value;
  const oVal = parseFloat($("overheadValue").value) || 0;
  const overheadAmount = oType === "percent" ? (subtotal * oVal) / 100 : oVal;

  const wType = $("workmanshipType").value;
  const wVal = parseFloat($("workmanshipValue").value) || 0;
  const workmanshipAmount = wType === "percent" ? ((subtotal + overheadAmount) * wVal) / 100 : wVal;

  const beforeDiscount = subtotal + overheadAmount + workmanshipAmount;

  const dType = $("discountType").value;
  const dVal = parseFloat($("discountValue").value) || 0;
  const discountAmount = dType === "percent" ? (beforeDiscount * dVal) / 100 : dVal;

  const grandTotal = Math.max(0, beforeDiscount - discountAmount);
  const amountPaid = Math.max(0, parseFloat($("amountPaid").value) || 0);
  const balanceDue = Math.max(0, grandTotal - amountPaid);
  const batchYield = Math.max(1, parseFloat($("batchYield").value) || 1);
  const costPerUnit = grandTotal / batchYield;

  $("sheetStatusBadge").textContent = $("statusSelect").value;
  $("subtotalDisplay").textContent = formatMoney(subtotal, currency);
  $("overheadDisplay").textContent = formatMoney(overheadAmount, currency);
  $("workmanshipDisplay").textContent = formatMoney(workmanshipAmount, currency);
  $("discountDisplay").textContent = `-${formatMoney(discountAmount, currency)}`;
  $("grandTotalDisplay").textContent = formatMoney(grandTotal, currency);
  $("paidDisplay").textContent = formatMoney(amountPaid, currency);
  $("balanceDisplay").textContent = formatMoney(balanceDue, currency);
  $("unitCostDisplay").textContent = formatMoney(costPerUnit, currency);

  return { subtotal, overheadAmount, workmanshipAmount, discountAmount, grandTotal, amountPaid };
}

$("btnAddRow").onclick = () => addRow();
[
  "statusSelect", "batchYield", "currencySelect",
  "overheadType", "overheadValue", "workmanshipType", "workmanshipValue",
  "discountType", "discountValue", "amountPaid",
].forEach((id) => {
  $(id).oninput = calculateTotals;
  $(id).onchange = calculateTotals;
});

function resetSheet() {
  currentRecordId = null;
  $("projectTitle").value = "";
  $("customerName").value = "";
  $("statusSelect").value = "Quote";
  $("batchYield").value = "1";
  $("overheadType").value = "amount";
  $("overheadValue").value = "0";
  $("workmanshipType").value = "percent";
  $("workmanshipValue").value = "0";
  $("discountType").value = "amount";
  $("discountValue").value = "0";
  $("amountPaid").value = "0";
  $("sheetNotes").value = "";
  $("sheetDate").textContent = new Date().toLocaleDateString();
  $("itemsBody").innerHTML = "";
  addRow();
  addRow();
  $("syncStatus").textContent = "New unsaved sheet";
}

$("btnNewSheet").onclick = resetSheet;
$("btnNewFromReports").onclick = () => {
  resetSheet();
  setActiveTab("sheet");
};

$("btnDuplicateSheet").onclick = () => {
  currentRecordId = null;
  $("projectTitle").value = `${$("projectTitle").value || "Untitled"} (Copy)`;
  $("statusSelect").value = "Draft";
  calculateTotals();
  $("syncStatus").textContent = "Duplicated — click Save & Sync";
};

async function loadRecords() {
  if (!currentUser) return;
  $("syncStatus").textContent = "Syncing...";
  try {
    const res = await fetch(`${API_BASE}/api/records?userId=${encodeURIComponent(currentUser.id)}`);
    const data = await res.json();
    savedRecords = data.records || [];
    updateKpis();
    renderReportsList();
    $("syncStatus").textContent = "Synced";
  } catch {
    $("syncStatus").textContent = "Offline / sync error";
  }
}

function updateKpis() {
  const currency = $("currencySelect").value || "₦";
  $("kpiCount").textContent = String(savedRecords.length);

  const totalDisc = savedRecords.reduce((acc, r) => acc + (Number(r.discountAmount) || 0), 0);
  const totalVal = savedRecords.reduce((acc, r) => acc + (Number(r.grandTotal) || 0), 0);
  const totalBal = savedRecords.reduce(
    (acc, r) => acc + Math.max(0, (Number(r.grandTotal) || 0) - (Number(r.amountPaid) || 0)),
    0
  );

  $("kpiDiscounts").textContent = formatMoney(totalDisc, currency);
  $("kpiTotalValue").textContent = formatMoney(totalVal, currency);
  $("kpiBalanceDue").textContent = formatMoney(totalBal, currency);
}

function renderReportsList() {
  const query = ($("searchRecords").value || "").trim().toLowerCase();
  const status = $("statusFilter").value;
  const list = $("recordsList");

  const filtered = savedRecords.filter((r) => {
    const matchStatus = status === "ALL" || (r.status || "Quote") === status;
    const matchText =
      (r.title || "").toLowerCase().includes(query) ||
      (r.customerName || "").toLowerCase().includes(query);
    return matchStatus && matchText;
  });

  if (!filtered.length) {
    list.innerHTML = `<div class="muted small">No matching quotations or invoices.</div>`;
    return;
  }

  list.innerHTML = "";
  filtered.forEach((rec) => {
    const card = document.createElement("div");
    card.className = "report-card";
    card.innerHTML = `
      <div>
        <div class="report-title-row">
          <strong>${rec.title || "Untitled Production"}</strong>
          <span class="tag">${rec.status || "Quote"}</span>
        </div>
        <div class="muted small">${rec.customerName || "No client"} • Updated ${rec.updatedAt ? new Date(rec.updatedAt).toLocaleDateString() : "—"}</div>
      </div>
      <div class="report-actions">
        <strong>${formatMoney(rec.grandTotal, rec.currency || "₦")}</strong>
        <button type="button" class="btn btn-outline btn-sm btn-open">Open</button>
        <button type="button" class="btn btn-ghost btn-sm btn-del">Delete</button>
      </div>
    `;
    card.querySelector(".btn-open").onclick = () => {
      loadRecordIntoSheet(rec);
      setActiveTab("sheet");
    };
    card.querySelector(".btn-del").onclick = async () => {
      await fetch(`${API_BASE}/api/records/${rec.id}?userId=${encodeURIComponent(currentUser.id)}`, { method: "DELETE" });
      if (currentRecordId === rec.id) resetSheet();
      await loadRecords();
    };
    list.appendChild(card);
  });
}

$("searchRecords").oninput = renderReportsList;
$("statusFilter").onchange = renderReportsList;

function loadRecordIntoSheet(rec) {
  currentRecordId = rec.id;
  $("projectTitle").value = rec.title || "";
  $("customerName").value = rec.customerName || "";
  $("statusSelect").value = rec.status || "Quote";
  $("batchYield").value = rec.batchYield || 1;
  $("currencySelect").value = rec.currency || "₦";
  $("overheadType").value = rec.overheadType || "amount";
  $("overheadValue").value = rec.overheadValue ?? 0;
  $("workmanshipType").value = rec.workmanshipType || "percent";
  $("workmanshipValue").value = rec.workmanshipValue ?? 0;
  $("discountType").value = rec.discountType || "amount";
  $("discountValue").value = rec.discountValue ?? 0;
  $("amountPaid").value = rec.amountPaid ?? 0;
  $("sheetNotes").value = rec.notes || "";
  $("sheetDate").textContent = rec.updatedAt ? new Date(rec.updatedAt).toLocaleDateString() : "";
  $("itemsBody").innerHTML = "";
  (rec.items && rec.items.length ? rec.items : [{ name: "", unitCost: "", qty: 1 }]).forEach((i) => addRow(i));
  calculateTotals();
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
    status: $("statusSelect").value,
    batchYield: parseFloat($("batchYield").value) || 1,
    currency: $("currencySelect").value,
    items: getItemsFromTable(),
    subtotal: totals.subtotal,
    overheadType: $("overheadType").value,
    overheadValue: parseFloat($("overheadValue").value) || 0,
    overheadAmount: totals.overheadAmount,
    workmanshipType: $("workmanshipType").value,
    workmanshipValue: parseFloat($("workmanshipValue").value) || 0,
    workmanshipAmount: totals.workmanshipAmount,
    discountType: $("discountType").value,
    discountValue: parseFloat($("discountValue").value) || 0,
    discountAmount: totals.discountAmount,
    grandTotal: totals.grandTotal,
    amountPaid: totals.amountPaid,
    notes: $("sheetNotes").value.trim(),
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

function fillSettingsForm() {
  if (!currentUser) return;
  pendingOrgLogo = currentUser.logoUrl || "";
  $("settingsBusinessName").value = currentUser.businessName || "";
  $("settingsFullName").value = currentUser.fullName || "";
  $("settingsPhone").value = currentUser.phone || "";
  $("settingsStatus").textContent = "";

  const preview = $("settingsLogoPreview");
  if (pendingOrgLogo) {
    preview.src = pendingOrgLogo;
    preview.classList.remove("hidden");
  } else {
    preview.removeAttribute("src");
    preview.classList.add("hidden");
  }
}

function compressLogo(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 220;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png", 0.85));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

$("settingsLogoInput").onchange = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  pendingOrgLogo = await compressLogo(file);
  const preview = $("settingsLogoPreview");
  preview.src = pendingOrgLogo;
  preview.classList.remove("hidden");
};

$("btnRemoveLogo").onclick = () => {
  pendingOrgLogo = "";
  $("settingsLogoInput").value = "";
  const preview = $("settingsLogoPreview");
  preview.removeAttribute("src");
  preview.classList.add("hidden");
};

$("settingsForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  $("settingsStatus").textContent = "Saving...";
  try {
    const res = await fetch(`${API_BASE}/api/profile`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: currentUser.id,
        businessName: $("settingsBusinessName").value.trim(),
        fullName: $("settingsFullName").value.trim(),
        phone: $("settingsPhone").value.trim(),
        logoUrl: pendingOrgLogo,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not update settings.");
    currentUser = { ...currentUser, ...data.user };
    localStorage.setItem("craftcost_user", JSON.stringify(currentUser));
    renderBranding();
    $("settingsStatus").textContent = "Saved ✓";
  } catch (err) {
    $("settingsStatus").textContent = err.message;
  }
};

$("btnExportPdf").onclick = () => window.print();

function enterApp() {
  renderBranding();
  showView("appView");
  setActiveTab("sheet");
  resetSheet();
  loadRecords();
}

if (currentUser) {
  enterApp();
} else {
  showView("landingView");
}
