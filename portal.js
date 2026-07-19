// ==========================================
//    GLOBAL CONFIGURATION MANAGEMENT
// ==========================================
// TODO: Replace the string below with your absolute Google Web App Deployed Link URL
const APPS_SCRIPT_API_URL = "https://script.google.com/macros/s/AKfycbxJNmekLO_c-O13mXtfya0DIQ-YjDmfj6MEtIB5j0PJ97WvAqbmcliEBGE6CCp7PB6-sg/exec";

var currentUserEmail = "System Admin";
var masterData = [];
var currentlyFilteredData = [];
var workflowDept = localStorage.getItem('active_workflow_dept') || "B2B Dispatch";
var currentViewTarget = localStorage.getItem('current_view_target') || "entry-view";
var isSubmissionHaltedForDuplicate = false;
var globalProductMasterList = [];
var currentActiveRtoWorkflowSubMode = "B2B";
var html5QrScanner = null;

// ==========================================
//    ASYNCHRONOUS API CONNECTOR ENGINE
// ==========================================
async function apiFetch(action, payload) {
  try {
    const response = await fetch(APPS_SCRIPT_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: action,
        payload: payload,
        userEmail: localStorage.getItem('logged_session_email') || "System Admin"
      })
    });
    if (!response.ok) throw new Error("Network response error status: " + response.status);
    return await response.json();
  } catch (error) {
    console.error("API Fetch Gateway Error Vector:", error);
    return { success: false, message: "Server connection timed out or CORS check failed." };
  }
}

// ==========================================
//   BOOTSTRAP APPLICATION HANDSHAKE
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
  var savedEmail = localStorage.getItem('logged_session_email');
  if (savedEmail && savedEmail.includes('@')) {
    currentUserEmail = savedEmail;
    var uDisp = document.getElementById('userDisplay'); 
    if(uDisp) uDisp.innerText = currentUserEmail;
    
    document.getElementById('view-login').classList.add('hidden');
    document.getElementById('view-portal').classList.remove('hidden');
    initFormInterceptorsAndDropdowns();
  } else {
    document.getElementById('view-login').classList.remove('hidden');
    document.getElementById('view-portal').classList.add('hidden');
  }
});

// ==========================================
//   LIVE HARDWARE SCAN ENGINE INTEGRATION
// ==========================================
function openMobileCameraScanner(targetInputId) {
  var container = document.getElementById('qr-reader-container');
  if (!container) return;
  container.classList.remove('hidden');
  window.scrollTo(0, 0);

  if (html5QrScanner) {
    html5QrScanner.clear();
  }

  html5QrScanner = new Html5Qrcode("qr-reader");
  html5QrScanner.start(
    { facingMode: "environment" }, 
    { fps: 12, qrbox: { width: 250, height: 250 } },
    (decodedText) => {
      var inputEl = document.getElementById(targetInputId);
      if (inputEl) {
        inputEl.value = decodedText.trim();
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        inputEl.dispatchEvent(new Event('blur', { bubbles: true }));
      }
      closeGlobalCameraScanner();
    },
    (errorMessage) => { /* Bypass continuous framing output noise logs */ }
  ).catch(err => {
    console.error("Camera Hardware Matrix Access Denied:", err);
    alert("Camera initialization fault. Enable workspace runtime permissions.");
    container.classList.add('hidden');
  });
}

function closeGlobalCameraScanner() {
  var container = document.getElementById('qr-reader-container');
  if (container) container.classList.add('hidden');
  if (html5QrScanner) {
    html5QrScanner.stop().then(() => html5QrScanner.clear()).catch(e => console.log(e));
  }
}

// ==========================================
//      IDENTITY VALIDATION HANDLERS
// ==========================================
async function handleLogin(e) {
  e.preventDefault();
  var email = document.getElementById('email').value.trim();
  var password = document.getElementById('password').value.trim();
  var btn = document.getElementById('loginBtn');
  
  btn.disabled = true; btn.innerText = "Verifying Workspace Auth Credentials...";
  
  const response = await apiFetch("checkLogin", { email: email, password: password });
  if (response && response.success) {
    localStorage.setItem('logged_session_email', response.email);
    localStorage.setItem('active_workflow_dept', 'B2B Dispatch');
    localStorage.setItem('current_view_target', 'entry-view');
    window.location.reload();
  } else {
    var msg = document.getElementById('statusMessage');
    msg.innerText = response ? response.message : "Authentication handshake rejected.";
    msg.className = "text-xs mb-4 text-center p-2.5 rounded-lg font-semibold bg-red-50 text-red-700 border border-red-200";
    msg.classList.remove('hidden');
    btn.disabled = false; btn.innerText = "Access Workspace";
  }
}

var currentTrueOtpSeed = ""; 
var otpPurpose = "forgot"; 

async function handleOtpRequestFlow(purpose) {
  var email = document.getElementById('email').value.trim();
  otpPurpose = purpose;
  if(!email) { alert("Input corporate target email identity bar first."); return; }
  
  document.getElementById('passwordResetBlock').classList.add('hidden');
  document.getElementById('otpBlockTitle').innerText = (otpPurpose === 'login') ? "Direct OTP Authorization Flow" : "Password Recovery Loop Flow";
  
  const res = await apiFetch("requestPasswordOtp", { email: email });
  if(res && res.success) {
    currentTrueOtpSeed = res.trueOtpSeed;
    document.getElementById('otpVerificationBlock').classList.remove('hidden');
    document.getElementById('otpTokenInput').focus();
  } else {
    alert(res ? res.message : "Registry matching validation exception.");
  }
}

async function executePasswordOtpVerification() {
  var email = document.getElementById('email').value.trim();
  var userEnteredOtp = document.getElementById('otpTokenInput').value.trim();
  if(userEnteredOtp.length !== 6 || isNaN(userEnteredOtp)) { alert("Parameter length structural validation error."); return; }

  const res = await apiFetch("verifyOtpAndRetrievePassword", { email: email, userEnteredOtp: userEnteredOtp, trueOtp: currentTrueOtpSeed });
  if(res && res.success) {
    if (otpPurpose === 'login') {
      localStorage.setItem('logged_session_email', email);
      window.location.reload();
    } else {
      document.getElementById('otpVerificationBlock').classList.add('hidden');
      document.getElementById('passwordResetBlock').classList.remove('hidden');
    }
  } else { alert(res ? res.message : "Security ledger key token validation denied."); }
}

async function submitNewPasswordData() {
  var email = document.getElementById('email').value.trim();
  var newPass = document.getElementById('newPassInput').value.trim();
  var confirmPass = document.getElementById('confirmPassInput').value.trim();
  if(newPass !== confirmPass) { alert("Confirmation check values do not match."); return; }

  const res = await apiFetch("updateUserPassword", { email: email, newPassword: newPass });
  if(res && res.success) {
    document.getElementById('password').value = newPass;
    document.getElementById('passwordResetBlock').classList.add('hidden');
    alert("New password synced with internal data registries.");
  } else { alert(res ? res.message : "Write protection database logic failure."); }
}

function cancelOtpVerificationFlow() { document.getElementById('otpVerificationBlock').classList.add('hidden'); }
function triggerLogout() { localStorage.clear(); window.location.reload(); }

// ==========================================
//      DYNAMIC FORM LAYOUT INJECTOR
// ==========================================
function initFormInterceptorsAndDropdowns() {
  if(document.getElementById('deptDisplayField')) {
    document.getElementById('deptDisplayField').value = workflowDept;
  }
  
  apiFetch("getDropdownData", {}).then(dropdowns => {
    if(dropdowns) {
      populateDropdown('transporterSelect', dropdowns.transporters);
      populateDropdown('inchargeSelect', dropdowns.incharges);
      populateDropdown('invTransporterSelect', dropdowns.transporters);
      populateDropdown('invInchargeSelect', dropdowns.incharges);
      populateDropdown('rtoB2bTransporterSelect', dropdowns.transporters);
      populateDropdown('rtoB2bInchargeSelect', dropdowns.incharges);
      populateDropdown('rtoB2cCourierSelect', dropdowns.transporters);
      populateDropdown('rtoB2cInchargeSelect', dropdowns.incharges);
    }
    initB2bFormCacheLoad();
    initInventorySearchableDropdownEngine();
  });

  apiFetch("getProductMasterData", {}).then(products => {
    if(products) {
      globalProductMasterList = products;
      syncProductMasterLocalState(products);
    }
  });

  evaluateActiveWorkflowViewState();
  fetchLiveDashboardDataRecords();
  updateCorrectionLabels();
}

function populateDropdown(id, items) {
  var select = document.getElementById(id);
  if(!select || select.children.length > 1) return;
  items.forEach(function(item) {
    var opt = document.createElement('option'); opt.value = item; opt.innerText = item;
    select.appendChild(opt);
  });
  var otherOpt = document.createElement('option'); otherOpt.value = "Other"; otherOpt.innerText = "Other (Type Input)";
  select.appendChild(otherOpt);
}

// ==========================================
//    CORE DUPLICATE CHECKS & VALIDATION
// ==========================================
async function executeLiveDuplicateCheck(inputElement) {
  var val = inputElement.value.trim();
  if (!val) return;
  
  const res = await apiFetch("checkInvoiceDuplicateLive", { invoiceNum: val });
  var warnBox = document.getElementById('liveDuplicateWarningBox');
  if (res && res.isDuplicate) {
    inputElement.classList.add('border-red-500', 'bg-red-50', 'text-red-900');
    document.getElementById('dupSeries').innerText = res.seriesNo;
    document.getElementById('dupLr').innerText = res.lrNo;
    document.getElementById('dupDate').innerText = res.date;
    document.getElementById('dupTrans').innerText = res.transporter;
    warnBox.classList.remove('hidden');
    isSubmissionHaltedForDuplicate = true;
    
    var sBtn = document.getElementById('submitBtn');
    sBtn.disabled = true; sBtn.innerText = "LOCKED: DUPLICATE TRACKED";
  } else {
    inputElement.classList.remove('border-red-500', 'bg-red-50', 'text-red-900');
    evaluateFormSubmissionSubmissionValidityState();
  }
}

function evaluateFormSubmissionSubmissionValidityState() {
  var inputs = document.querySelectorAll('.invoice-num');
  var foundDupInForm = false;
  for(var i=0; i<inputs.length; i++) {
    if(inputs[i].classList.contains('border-red-500')) { foundDupInForm = true; break; }
  }
  var warnBox = document.getElementById('liveDuplicateWarningBox');
  var submitBtn = document.getElementById('submitBtn');
  if(!foundDupInForm) {
    if(warnBox) warnBox.classList.add('hidden'); 
    isSubmissionHaltedForDuplicate = false;
    if(submitBtn) { submitBtn.disabled = false; submitBtn.innerText = "Submit & Generate Gatepass"; }
  }
}

// ==========================================
//      B2B WORKSPACE MODULE HANDLING
// ==========================================
function initB2bFormCacheLoad() {
  if(document.getElementById('invoiceContainer').children.length === 0) addInvoiceRow();
  try {
    var rawCache = localStorage.getItem('cached_form_B2B_Dispatch');
    if (rawCache && workflowDept === "B2B Dispatch") loadFromLocalStorage(JSON.parse(rawCache));
  } catch (e) {}
}

function addInvoiceRow(savedNum = '', savedBox = '', savedLr = '') {
  var container = document.getElementById('invoiceContainer');
  if(!container) return;
  var rowId = 'row_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
  var html = `
    <div id="${rowId}" class="grid grid-cols-1 md:grid-cols-3 gap-2 bg-white p-2.5 border border-slate-200 rounded shadow-xs relative">
      <div>
        <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">Invoice Number *</label>
        <input type="text" maxlength="9" minlength="9" pattern="[0-9]{9}" title="Invoice must be exactly 9 digits" value="${savedNum}" required onblur="executeLiveDuplicateCheck(this)" class="invoice-num w-full p-1.5 border text-sm rounded focus:outline-none bg-white">
      </div>
      <div>
        <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">Box Count *</label>
        <input type="number" min="1" value="${savedBox}" required class="box-count w-full p-1.5 border text-sm rounded focus:outline-none bg-white">
      </div>
      <div class="flex items-end space-x-1">
        <div class="w-full">
          <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">LR No *</label>
          <div class="flex space-x-1">
            <input type="text" id="lr_input_${rowId}" value="${savedLr}" required class="lr-no w-full p-1.5 border text-sm rounded focus:outline-none bg-white font-mono">
            <button type="button" onclick="openMobileCameraScanner('lr_input_${rowId}')" class="bg-amber-500 text-slate-950 px-2 text-xs font-bold rounded">📷 Scan</button>
          </div>
        </div>
        ${container.children.length > 0 ? `<button type="button" onclick="document.getElementById('${rowId}').remove(); saveToLocalStorage();" class="bg-red-500 hover:bg-red-600 text-white px-2 py-1.5 rounded text-sm font-bold">X</button>` : ''}
      </div>
    </div>`;
  container.insertAdjacentHTML('beforeend', html);
}

function saveToLocalStorage() {
  if(workflowDept !== "B2B Dispatch") return;
  var invoiceRows = document.getElementById('invoiceContainer').children;
  var invoices = [];
  for(var i=0; i<invoiceRows.length; i++) {
    var numEl = invoiceRows[i].querySelector('.invoice-num');
    var boxEl = invoiceRows[i].querySelector('.box-count');
    var lrEl = invoiceRows[i].querySelector('.lr-no');
    if(numEl && boxEl && lrEl) invoices.push({ invoiceNum: numEl.value, boxCount: boxEl.value, lrNo: lrEl.value });
  }
  var cache = {
    date: document.getElementById('dateInput').value, time: document.getElementById('timeInput').value,
    transporter: document.getElementById('transporterSelect').value, transporterOther: document.getElementById('transporterOtherInput').value,
    vehicleNo: document.getElementById('vehicleNo').value, driverName: document.getElementById('driverName').value,
    driverMobile: document.getElementById('driverMobile').value, palletCount: document.getElementById('palletCount').value,
    incharge: document.getElementById('inchargeSelect').value, inchargeOther: document.getElementById('inchargeOtherInput').value,
    invoices: invoices
  };
  localStorage.setItem('cached_form_B2B_Dispatch', JSON.stringify(cache));
}

function loadFromLocalStorage(cache) {
  if(!cache) return;
  document.getElementById('dateInput').value = cache.date || "";
  document.getElementById('timeInput').value = cache.time || "";
  document.getElementById('transporterSelect').value = cache.transporter || "";
  document.getElementById('transporterOtherInput').value = cache.transporterOther || "";
  if(cache.transporter === "Other") document.getElementById('transporterOtherContainer').classList.remove('hidden');
  
  document.getElementById('vehicleNo').value = cache.vehicleNo || "";
  document.getElementById('driverName').value = cache.driverName || "";
  document.getElementById('driverMobile').value = cache.driverMobile || "";
  document.getElementById('palletCount').value = cache.palletCount || "";
  document.getElementById('inchargeSelect').value = cache.incharge || "";
  document.getElementById('inchargeOtherInput').value = cache.inchargeOther || "";
  if(cache.incharge === "Other") document.getElementById('inchargeOtherContainer').classList.remove('hidden');
  
  if(cache.invoices && cache.invoices.length > 0) {
    document.getElementById('invoiceContainer').innerHTML = '';
    cache.invoices.forEach(function(inv) { addInvoiceRow(inv.invoiceNum, inv.boxCount, inv.lrNo); });
  }
}

async function handleFormSubmit(e) {
  e.preventDefault();
  if(isSubmissionHaltedForDuplicate) { alert("Clear out duplicate transaction row warnings first."); return; }
  var invoiceRows = document.getElementById('invoiceContainer').children;
  var invoicesData = [];
  
  for(var i=0; i<invoiceRows.length; i++) {
    var invNum = invoiceRows[i].querySelector('.invoice-num').value.trim();
    if(invNum.length !== 9 || isNaN(invNum)) { alert("Invoices tracking structure must represent a direct 9 integer sequence."); return; }
    invoicesData.push({ invoiceNum: invNum, boxCount: invoiceRows[i].querySelector('.box-count').value, lrNo: invoiceRows[i].querySelector('.lr-no').value });
  }

  var btn = document.getElementById('submitBtn');
  btn.disabled = true; btn.innerText = "Transmitting Live Cryptic Gateway Streams...";

  var finalTransporter = document.getElementById('transporterSelect').value === "Other" ? document.getElementById('transporterOtherInput').value : document.getElementById('transporterSelect').value;
  var finalIncharge = document.getElementById('inchargeSelect').value === "Other" ? document.getElementById('inchargeOtherInput').value : document.getElementById('inchargeSelect').value;

  var payload = {
    date: document.getElementById('dateInput').value, time: document.getElementById('timeInput').value,
    department: "B2B Dispatch", transporter: finalTransporter, vehicleNo: document.getElementById('vehicleNo').value,
    driverName: document.getElementById('driverName').value, driverMobile: document.getElementById('driverMobile').value,
    palletCount: document.getElementById('palletCount').value || 0, incharge: finalIncharge, invoices: invoicesData
  };

  const res = await apiFetch("submitEntries", payload);
  btn.disabled = false; btn.innerText = "Submit & Generate Gatepass";
  if(res && res.success) {
    renderPrintLayout(payload, res.seriesNo);
    localStorage.removeItem('cached_form_B2B_Dispatch');
    document.getElementById('entryForm').reset();
    document.getElementById('invoiceContainer').innerHTML = ''; addInvoiceRow();
    fetchLiveDashboardDataRecords();
    alert("Transaction safely committed. Gatepass ID: " + res.seriesNo);
  } else { alert(res ? res.message : "Data logging execution failure."); }
}

// ==========================================
//      INVENTORY INWARD WORKSPACE
// ==========================================
function initInventorySearchableDropdownEngine() {
  var container = document.getElementById('inventoryItemsContainer');
  if(container && container.children.length === 0) addInventoryItemRow();
  loadInventoryFromCache();
}

function addInventoryItemRow(savedItem='', savedBarcode='', savedSku='', savedBatch='', savedQty='', savedBox='', savedStatus='Pending') {
  var container = document.getElementById('inventoryItemsContainer');
  if(!container) return;
  var uniqueRowId = 'invRow_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);

  var html = `
    <div id="${uniqueRowId}" class="bg-white p-3 border border-slate-200 rounded-lg shadow-xs space-y-2 relative" data-selected-item="${savedItem}" data-selected-barcode="${savedBarcode}" data-selected-sku="${savedSku}">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div class="relative">
          <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">Barcode ID *</label>
          <div class="flex space-x-1">
            <input type="text" id="bar_field_${uniqueRowId}" value="${savedBarcode}" placeholder="🔍 Search Barcode..." onfocus="showInvSearchDropdown('${uniqueRowId}', 'barcode')" onkeyup="filterInvSearchDropdown('${uniqueRowId}', 'barcode')" class="inv-barcode-search-input w-full p-1.5 border text-sm rounded font-mono bg-white focus:outline-none">
            <button type="button" onclick="openMobileCameraScanner('bar_field_${uniqueRowId}')" class="bg-amber-500 text-slate-950 px-2 text-xs font-bold rounded">📷 Scan</button>
          </div>
          <div class="inv-barcode-dropdown-list hidden absolute left-0 right-0 max-h-40 overflow-y-auto bg-white border border-slate-300 rounded shadow-lg z-50 mt-1 divide-y divide-slate-100 text-xs"></div>
        </div>
        <div class="relative">
          <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">Item Description Name *</label>
          <input type="text" value="${savedItem}" placeholder="🔍 Search Item Name..." onfocus="showInvSearchDropdown('${uniqueRowId}', 'item')" onkeyup="filterInvSearchDropdown('${uniqueRowId}', 'item')" class="inv-item-search-input w-full p-1.5 border text-sm rounded focus:outline-none font-medium bg-white">
          <div class="inv-item-dropdown-list hidden absolute left-0 right-0 max-h-40 overflow-y-auto bg-white border border-slate-300 rounded shadow-lg z-50 mt-1 divide-y divide-slate-100 text-xs"></div>
        </div>
        <div class="relative">
          <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">SKU Code *</label>
          <input type="text" value="${savedSku}" placeholder="🔍 Search SKU..." onfocus="showInvSearchDropdown('${uniqueRowId}', 'sku')" onkeyup="filterInvSearchDropdown('${uniqueRowId}', 'sku')" class="inv-sku-search-input w-full p-1.5 border text-sm rounded focus:outline-none font-mono font-bold bg-white">
          <div class="inv-sku-dropdown-list hidden absolute left-0 right-0 max-h-40 overflow-y-auto bg-white border border-slate-300 rounded shadow-lg z-50 mt-1 divide-y divide-slate-100 text-xs"></div>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
        <div>
          <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">Batch No. *</label>
          <input type="text" value="${savedBatch}" required class="inv-batch-no w-full p-1.5 border text-sm rounded focus:outline-none font-mono bg-white">
        </div>
        <div>
          <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">Physical Quantity *</label>
          <input type="number" value="${savedQty}" min="1" required class="inv-total-qty w-full p-1.5 border text-sm rounded focus:outline-none font-bold bg-white">
        </div>
        <div>
          <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">No of Box *</label>
          <input type="number" value="${savedBox}" min="1" required class="inv-no-of-box w-full p-1.5 border text-sm rounded focus:outline-none bg-white">
        </div>
        <div>
          <label class="block text-[10px] uppercase tracking-wider font-bold text-gray-400">Operational Status *</label>
          <select class="inv-status w-full p-1.5 border text-sm rounded bg-white font-semibold text-slate-700 focus:outline-none">
            <option value="Pending" ${savedStatus === 'Pending' ? 'selected' : ''}>Pending</option>
            <option value="Closed" ${savedStatus === 'Closed' ? 'selected' : ''}>Closed</option>
          </select>
        </div>
      </div>
      ${container.children.length > 0 ? `<button type="button" onclick="document.getElementById('${uniqueRowId}').remove(); saveInventoryToCache();" class="absolute -top-1 -right-1 bg-red-500 hover:bg-red-600 text-white w-5 h-5 rounded-full text-xs font-black flex items-center justify-center shadow-sm">✕</button>` : ''}
    </div>`;
  container.insertAdjacentHTML('beforeend', html);
  buildDropdownDomTreeLists(uniqueRowId);
}

function saveInventoryToCache() {
  var rows = document.getElementById('inventoryItemsContainer')?.children || [];
  var items = [];
  for(var i=0; i<rows.length; i++) {
    items.push({
      item: rows[i].getAttribute('data-selected-item') || rows[i].querySelector('.inv-item-search-input').value,
      barcode: rows[i].getAttribute('data-selected-barcode') || rows[i].querySelector('.inv-barcode-search-input').value,
      sku: rows[i].getAttribute('data-selected-sku') || rows[i].querySelector('.inv-sku-search-input').value,
      batch: rows[i].querySelector('.inv-batch-no').value,
      qty: rows[i].querySelector('.inv-total-qty').value,
      box: rows[i].querySelector('.inv-no-of-box').value,
      status: rows[i].querySelector('.inv-status').value
    });
  }
  var cache = {
    date: document.getElementById('invDateInput').value, poInvoiceNo: document.getElementById('invPoInvoiceNo').value,
    customerName: document.getElementById('invCustomerName').value, incharge: document.getElementById('invInchargeSelect').value,
    inchargeOther: document.getElementById('invInchargeOtherInput').value, transporter: document.getElementById('invTransporterSelect').value,
    transporterOther: document.getElementById('invTransporterOtherInput').value, vehicleNo: document.getElementById('invVehicleNo').value,
    driverName: document.getElementById('invDriverName').value, driverNumber: document.getElementById('invDriverNumber').value,
    lrNo: document.getElementById('invLrNo').value, poTotalQty: document.getElementById('invPoTotalQty').value,
    poTotalBoxQty: document.getElementById('invPoTotalBoxQty').value, items: items
  };
  localStorage.setItem('cached_inventory_stream', JSON.stringify(cache));
}

function loadInventoryFromCache() {
  try {
    var raw = localStorage.getItem('cached_inventory_stream');
    if (!raw) return;
    var cache = JSON.parse(raw);
    document.getElementById('invDateInput').value = cache.date || "";
    document.getElementById('invPoInvoiceNo').value = cache.poInvoiceNo || "";
    document.getElementById('invCustomerName').value = cache.customerName || "";
    document.getElementById('invInchargeSelect').value = cache.incharge || "";
    document.getElementById('invInchargeOtherInput').value = cache.inchargeOther || "";
    if(cache.incharge === "Other") document.getElementById('invInchargeOtherContainer').classList.remove('hidden');
    
    document.getElementById('invTransporterSelect').value = cache.transporter || "";
    document.getElementById('invTransporterOtherInput').value = cache.transporterOther || "";
    if(cache.transporter === "Other") document.getElementById('invTransporterOtherContainer').classList.remove('hidden');
    
    document.getElementById('invVehicleNo').value = cache.vehicleNo || "";
    document.getElementById('invDriverName').value = cache.driverName || "";
    document.getElementById('invDriverNumber').value = cache.driverNumber || "";
    document.getElementById('invLrNo').value = cache.lrNo || "";
    document.getElementById('invPoTotalQty').value = cache.poTotalQty || "";
    document.getElementById('invPoTotalBoxQty').value = cache.poTotalBoxQty || "";
    
    if(cache.items && cache.items.length > 0) {
      document.getElementById('inventoryItemsContainer').innerHTML = "";
      cache.items.forEach(function(r) { addInventoryItemRow(r.item, r.barcode, r.sku, r.batch, r.qty, r.box, r.status); });
    }
  } catch(e){}
}

function buildDropdownDomTreeLists(rowId) {
  var rowElement = document.getElementById(rowId);
  var barcodeDropdown = rowElement.querySelector('.inv-barcode-dropdown-list');
  var itemDropdown = rowElement.querySelector('.inv-item-dropdown-list');
  var skuDropdown = rowElement.querySelector('.inv-sku-dropdown-list');
  
  barcodeDropdown.innerHTML = ""; itemDropdown.innerHTML = ""; skuDropdown.innerHTML = "";

  globalProductMasterList.forEach(function(prod) {
    var barDiv = document.createElement('div');
    barDiv.className = "p-2 hover:bg-amber-50 cursor-pointer font-mono font-medium text-slate-700";
    barDiv.innerText = prod.barcode + " (" + prod.itemName + ")";
    barDiv.onclick = function() { selectInvProductData(rowId, prod); saveInventoryToCache(); };
    barcodeDropdown.appendChild(barDiv);

    var itemDiv = document.createElement('div');
    itemDiv.className = "p-2 hover:bg-amber-50 cursor-pointer font-medium text-slate-700";
    itemDiv.innerText = prod.itemName + " [" + prod.skuCode + "]";
    itemDiv.onclick = function() { selectInvProductData(rowId, prod); saveInventoryToCache(); };
    itemDropdown.appendChild(itemDiv);

    var skuDiv = document.createElement('div');
    skuDiv.className = "p-2 hover:bg-amber-50 cursor-pointer font-mono font-bold text-slate-900";
    skuDiv.innerText = prod.skuCode + " - " + prod.itemName;
    skuDiv.onclick = function() { selectInvProductData(rowId, prod); saveInventoryToCache(); };
    skuDropdown.appendChild(skuDiv);
  });
}

function showInvSearchDropdown(rowId, fieldType) {
  hideAllInvDropdownLists();
  var row = document.getElementById(rowId);
  var targetList = (fieldType === 'barcode') ? row.querySelector('.inv-barcode-dropdown-list') : ((fieldType === 'item') ? row.querySelector('.inv-item-dropdown-list') : row.querySelector('.inv-sku-dropdown-list'));
  targetList.classList.remove('hidden');
}

function filterInvSearchDropdown(rowId, fieldType) {
  var row = document.getElementById(rowId);
  var inputVal = (fieldType === 'barcode') ? row.querySelector('.inv-barcode-search-input').value.toLowerCase() : ((fieldType === 'item') ? row.querySelector('.inv-item-search-input').value.toLowerCase() : row.querySelector('.inv-sku-search-input').value.toLowerCase());
  var list = (fieldType === 'barcode') ? row.querySelector('.inv-barcode-dropdown-list') : ((fieldType === 'item') ? row.querySelector('.inv-item-dropdown-list') : row.querySelector('.inv-sku-dropdown-list'));
  
  var options = list.children;
  for(var i=0; i < options.length; i++) {
    options[i].className = options[i].textContent.toLowerCase().includes(inputVal) ? "p-2 hover:bg-amber-50 cursor-pointer" : "hidden";
  }
}

function selectInvProductData(rowId, product) {
  var row = document.getElementById(rowId);
  row.querySelector('.inv-barcode-search-input').value = product.barcode || "";
  row.querySelector('.inv-item-search-input').value = product.itemName || "";
  row.querySelector('.inv-sku-search-input').value = product.skuCode || "";
  
  row.setAttribute('data-selected-item', product.itemName);
  row.setAttribute('data-selected-barcode', product.barcode);
  row.setAttribute('data-selected-sku', product.skuCode);
  hideAllInvDropdownLists();
}

function hideAllInvDropdownLists() {
  document.querySelectorAll('.inv-barcode-dropdown-list, .inv-item-dropdown-list, .inv-sku-dropdown-list').forEach(el => el.classList.add('hidden'));
}

document.addEventListener('click', function(e) {
  if(!e.target.closest('.inv-item-search-input') && !e.target.closest('.inv-sku-search-input') && !e.target.closest('.inv-barcode-search-input')) hideAllInvDropdownLists();
});

async function handleInventorySubmit(e) {
  e.preventDefault();
  var sBtn = document.getElementById('invSubmitBtn');
  var rows = document.getElementById('inventoryItemsContainer').children;
  var materialItemsPayload = [];

  for (var i=0; i < rows.length; i++) {
    var finalItemName = rows[i].getAttribute('data-selected-item') || rows[i].querySelector('.inv-item-search-input').value.trim();
    var finalBarcode = rows[i].getAttribute('data-selected-barcode') || rows[i].querySelector('.inv-barcode-search-input').value.trim();
    var finalSkuCode = rows[i].getAttribute('data-selected-sku') || rows[i].querySelector('.inv-sku-search-input').value.trim();
    
    if (!finalItemName || !finalSkuCode) { alert("Select functional master barcode rows reference mappings."); return; }
    materialItemsPayload.push({
      itemName: finalItemName, barcode: finalBarcode, skuCode: finalSkuCode,
      batchNo: rows[i].querySelector('.inv-batch-no').value.trim(),
      physicalQuantity: rows[i].querySelector('.inv-total-qty').value.trim(),
      boxCount: rows[i].querySelector('.inv-no-of-box').value.trim(),
      status: rows[i].querySelector('.inv-status').value
    });
  }

  var finalTransporter = document.getElementById('invTransporterSelect').value === "Other" ? document.getElementById('invTransporterOtherInput').value : document.getElementById('invTransporterSelect').value;
  var finalIncharge = document.getElementById('invInchargeSelect').value === "Other" ? document.getElementById('invInchargeOtherInput').value : document.getElementById('invInchargeSelect').value;

  sBtn.disabled = true; sBtn.innerText = "Transmitting Live Inward Ledger Allocation Rows...";
  var parentPayload = {
    date: document.getElementById('invDateInput').value, poInvoiceNo: document.getElementById('invPoInvoiceNo').value.trim(),
    customerName: document.getElementById('invCustomerName').value.trim(), poTotalQty: document.getElementById('invPoTotalQty').value,
    poTotalBoxQty: document.getElementById('invPoTotalBoxQty').value, vehicleNo: document.getElementById('invVehicleNo').value.trim(),
    transporter: finalTransporter, driverName: document.getElementById('invDriverName').value.trim(),
    driverNumber: document.getElementById('invDriverNumber').value.trim(), lrNo: document.getElementById('invLrNo').value.trim(),
    incharge: finalIncharge, items: materialItemsPayload
  };

  const res = await apiFetch("submitInventoryLogs", parentPayload);
  sBtn.disabled = false; sBtn.innerText = "Commit Material Logs to Tab4 Ledger";
  if(res && res.success) {
    localStorage.removeItem('cached_inventory_stream');
    var printPayload = { date: parentPayload.date, time: new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }), department: "Inventory Inward", transporter: parentPayload.transporter, vehicleNo: parentPayload.vehicleNo, driverName: parentPayload.driverName, driverMobile: parentPayload.driverNumber, palletCount: "0", incharge: parentPayload.incharge, poInvoiceNo: parentPayload.poInvoiceNo, lrNo: parentPayload.lrNo, invoices: parentPayload.items };
    renderPrintLayout(printPayload, res.seriesNo);
    document.getElementById('inventoryLogForm').reset();
    document.getElementById('inventoryItemsContainer').innerHTML = ""; addInventoryItemRow();
    fetchLiveDashboardDataRecords();
    alert("Inward Processing Complete. Gate Entry No: " + res.seriesNo);
  } else { alert(res ? res.message : "Inward submission error mapping logs."); }
}

// ==========================================
//      RTO SYSTEM OPERATIONS CODES
// ==========================================
function addRtoB2cAwbRow() {
  var container = document.getElementById('rtoB2cAwbContainer');
  if(!container) return;
  var rowId = 'b2cAwb_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
  var html = `
    <div id="${rowId}" class="flex items-center space-x-2 bg-white p-2 border border-slate-200 rounded shadow-xs relative">
      <div class="w-full">
        <label class="block text-[9px] uppercase tracking-wider font-bold text-gray-400">AWB Number *</label>
        <div class="flex space-x-1">
          <input type="text" id="awb_field_${rowId}" required class="b2c-awb-input w-full p-1.5 border text-xs rounded font-mono font-bold bg-white focus:outline-none">
          <button type="button" onclick="openMobileCameraScanner('awb_field_${rowId}')" class="bg-amber-500 text-slate-950 px-2 text-xs font-bold rounded">📷 Scan</button>
        </div>
      </div>
      ${container.children.length > 0 ? `<button type="button" onclick="document.getElementById('${rowId}').remove();" class="bg-red-500 hover:bg-red-600 text-white h-9 px-3 mt-4 rounded text-xs font-bold">✕</button>` : ''}
    </div>`;
  container.insertAdjacentHTML('beforeend', html);
}

function switchRtoSubWorkflow(mode) {
  currentActiveRtoWorkflowSubMode = mode;
  var b2bTab = document.getElementById('rtoB2bToggleTab');
  var b2cTab = document.getElementById('rtoB2cToggleTab');
  var b2bBlock = document.getElementById('rtoB2bLayoutSection');
  var b2cBlock = document.getElementById('rtoB2cLayoutSection');

  if(mode === "B2B") {
    b2bBlock.classList.remove('hidden'); b2cBlock.classList.add('hidden');
    b2bTab.className = "w-1/2 text-center py-2 px-4 rounded-md text-xs font-bold tracking-wider uppercase bg-slate-900 text-amber-400 shadow-sm";
    b2cTab.className = "w-1/2 text-center py-2 px-4 rounded-md text-xs font-bold tracking-wider uppercase text-slate-600 hover:text-slate-900";
  } else {
    b2bBlock.classList.add('hidden'); b2cBlock.classList.remove('hidden');
    b2cTab.className = "w-1/2 text-center py-2 px-4 rounded-md text-xs font-bold tracking-wider uppercase bg-amber-500 text-slate-950 shadow-sm";
    b2bTab.className = "w-1/2 text-center py-2 px-4 rounded-md text-xs font-bold tracking-wider uppercase text-slate-600 hover:text-slate-900";
  }
}

async function handleRtoB2bSubmit(e) {
  e.preventDefault();
  var sBtn = document.getElementById('rtoB2bSubmitBtn');
  var finalTransporter = document.getElementById('rtoB2bTransporterSelect').value === "Other" ? document.getElementById('rtoB2bTransporterOtherInput').value : document.getElementById('rtoB2bTransporterSelect').value;
  var finalIncharge = document.getElementById('rtoB2bInchargeSelect').value === "Other" ? document.getElementById('rtoB2bInchargeOtherInput').value : document.getElementById('rtoB2bInchargeSelect').value;

  sBtn.disabled = true; sBtn.innerText = "Appending Institutional Returns Data Rows...";
  var payload = {
    date: document.getElementById('rtoB2bDate').value, invoiceNo: document.getElementById('rtoB2bInvoice').value.trim(),
    lrNo: document.getElementById('rtoB2bLrNo').value.trim(), transporter: finalTransporter,
    boxQty: document.getElementById('rtoB2bBoxQty').value, vehicleNo: document.getElementById('rtoB2bVehicle').value.trim(),
    driverName: document.getElementById('rtoB2bDriver').value.trim(), driverMobile: document.getElementById('rtoB2bMobile').value.trim(),
    remark: document.getElementById('rtoB2bRemark').value.trim(), incharge: finalIncharge, status: "Pending"
  };

  const res = await apiFetch("submitRtoB2bLog", payload);
  sBtn.disabled = false; sBtn.innerText = "Log B2B Return Entry";
  if(res && res.success) {
    var printPayload = { date: payload.date, time: "--:--", department: "B2B Return", transporter: payload.transporter, vehicleNo: payload.vehicleNo, driverName: payload.driverName, driverMobile: payload.driverMobile, palletCount: "0", incharge: payload.incharge, globalRemark: payload.remark, invoices: [{ invoiceNum: payload.invoiceNo, boxCount: payload.boxQty, lrNo: payload.lrNo }] };
    renderPrintLayout(printPayload, res.seriesNo);
    document.getElementById('rtoB2bForm').reset();
    fetchLiveDashboardDataRecords();
    alert("B2B Return Entry logged. Series ID: " + res.seriesNo);
  } else { alert(res ? res.message : "B2B Logging error exception."); }
}

async function handleRtoB2cSubmit(e) {
  e.preventDefault();
  var sBtn = document.getElementById('rtoB2cSubmitBtn');
  var rows = document.getElementById('rtoB2cAwbContainer').children;
  var parsedRecords = [];
  var commonRemark = document.getElementById('rtoB2cCommonRemark').value.trim();

  for (var i = 0; i < rows.length; i++) {
    var awb = rows[i].querySelector('.b2c-awb-input').value.trim();
    if (awb) parsedRecords.push({ awbNo: awb, status: "Pending" });
  }

  if(parsedRecords.length === 0) { alert("Add structural tracking elements array keys logs."); return; }
  var finalCourier = document.getElementById('rtoB2cCourierSelect').value === "Other" ? document.getElementById('rtoB2cCourierOtherInput').value : document.getElementById('rtoB2cCourierSelect').value;
  var finalIncharge = document.getElementById('rtoB2cInchargeSelect').value === "Other" ? document.getElementById('rtoB2cInchargeOtherInput').value : document.getElementById('rtoB2cInchargeSelect').value;

  sBtn.disabled = true; sBtn.innerText = "Log B2C Return Matrix Entries...";
  var payload = {
    date: document.getElementById('rtoB2cDate').value, vehicleNo: document.getElementById('rtoB2cVehicle').value.trim(),
    courierOrTransporter: finalCourier, driverName: document.getElementById('rtoB2cDriver').value.trim(),
    driverMobile: document.getElementById('rtoB2cMobile').value.trim(), remark: commonRemark,
    incharge: finalIncharge, records: parsedRecords
  };

  const res = await apiFetch("submitRtoB2cBulkMatrix", payload);
  sBtn.disabled = false; sBtn.innerText = "Log B2C Return Entries";
  if(res && res.success) {
    var printInvoices = payload.records.map(function(item) { return { invoiceNum: item.awbNo, boxCount: "1", lrNo: "" }; });
    var printPayload = { date: payload.date, time: "--:--", department: "B2C Return", transporter: payload.courierOrTransporter, vehicleNo: payload.vehicleNo, driverName: payload.driverName, driverMobile: payload.driverMobile, palletCount: "0", incharge: payload.incharge, globalRemark: commonRemark, invoices: printInvoices };
    renderPrintLayout(printPayload, res.seriesNo);
    document.getElementById('rtoB2cForm').reset();
    document.getElementById('rtoB2cAwbContainer').innerHTML = ""; addRtoB2cAwbRow();
    fetchLiveDashboardDataRecords();
    alert("B2C Bulk Entry sequence committed under Token: " + res.seriesNo);
  } else { alert(res ? res.message : "Error appending target row streams."); }
}

// ==========================================
//      CENTRAL SYSTEM LEDGER AUDITING
// ==========================================
function toggleSidebar() {
  document.getElementById('sidebarMenu').classList.toggle('-translate-x-full');
  document.getElementById('menuBackdrop').classList.toggle('hidden');
}

function toggleSubMenu(menuId, forceOpen = false) {
  var menu = document.getElementById(menuId);
  if(!menu) return;
  if (menu.style.maxHeight && menu.style.maxHeight !== "0px" && !forceOpen) {
    menu.style.maxHeight = "0px"; menu.style.opacity = "0";
  } else {
    menu.style.maxHeight = "250px"; menu.style.opacity = "1";
  }
}

function activateModuleWorkflow(deptName, viewTarget) {
  workflowDept = deptName;
  currentViewTarget = viewTarget;
  localStorage.setItem('active_workflow_dept', deptName);
  localStorage.setItem('current_view_target', viewTarget);
  
  document.getElementById('moduleTitle').innerText = workflowDept + " Desk";
  evaluateActiveWorkflowViewState();
  switchView(viewTarget);
  fetchLiveDashboardDataRecords();
}

function evaluateActiveWorkflowViewState() {
  var b2bBlock = document.getElementById('b2bDispatchFormBlock');
  var invBlock = document.getElementById('inventoryFormBlock');
  var rtoBlock = document.getElementById('rtoFormBlock');
  
  if(b2bBlock) b2bBlock.classList.add('hidden');
  if(invBlock) invBlock.classList.add('hidden');
  if(rtoBlock) rtoBlock.classList.add('hidden');

  if (workflowDept === "B2B Dispatch" && b2bBlock) {
     b2bBlock.classList.remove('hidden');
  } else if (workflowDept === "Inventory Logging" && invBlock) {
     invBlock.classList.remove('hidden');
     initInventorySearchableDropdownEngine();
  } else if (workflowDept === "RTO (IN)" && rtoBlock) {
     rtoBlock.classList.remove('hidden');
  }
}

function switchView(viewKey) {
  currentViewTarget = viewKey;
  localStorage.setItem('current_view_target', viewKey);
  
  document.getElementById('printArea').classList.add('hidden');
  var sMsg = document.getElementById('statusMsg'); if(sMsg) sMsg.classList.add('hidden'); 
  
  document.querySelectorAll('.app-view').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('#sidebarMenu button').forEach(btn => btn.classList.remove('text-amber-400', 'font-bold'));

  if(viewKey === 'entry-view') {
    document.getElementById('view-entry').classList.remove('hidden');
    if(workflowDept === "B2B Dispatch") document.getElementById('sub-b2b-entry')?.classList.add('text-amber-400', 'font-bold');
    if(workflowDept === "Inventory Logging") document.getElementById('sub-inv-entry')?.classList.add('text-amber-400', 'font-bold');
    if(workflowDept === "RTO (IN)") document.getElementById('sub-rto-entry')?.classList.add('text-amber-400', 'font-bold');
  } else if (viewKey === 'product-master-view') {
    document.getElementById('view-product-master').classList.remove('hidden');
    document.getElementById('sub-inv-pm')?.classList.add('text-amber-400', 'font-bold');
  } else if (viewKey === 'reprint-view') {
    document.getElementById('view-reprint').classList.remove('hidden');
    document.getElementById('sub-b2b-reprint')?.classList.add('text-amber-400', 'font-bold');
    adjustReprintLabelsText();
  } else if (viewKey === 'correction-view') {
    document.getElementById('view-correction').classList.remove('hidden');
    document.getElementById('sub-b2b-correction')?.classList.add('text-amber-400', 'font-bold');
  } else if (viewKey === 'dashboard-view') {
    document.getElementById('view-dashboard').classList.remove('hidden');
    if(workflowDept === "B2B Dispatch") document.getElementById('sub-b2b-dashboard')?.classList.add('text-amber-400', 'font-bold');
    if(workflowDept === "Inventory Logging") document.getElementById('sub-inv-dashboard')?.classList.add('text-amber-400', 'font-bold');
    if(workflowDept === "RTO (IN)") document.getElementById('sub-rto-dashboard')?.classList.add('text-amber-400', 'font-bold');
  }
}

async function fetchLiveDashboardDataRecords() {
  masterData = [];
  var body = document.getElementById('dataTableBody'); 
  if(!body) return;
  body.innerHTML = `<tr><td colspan="11" class="text-center p-4 text-gray-400">Loading dynamic database logs...</td></tr>`;
  
  var currentTabLabel = (workflowDept === "B2B Dispatch") ? "Tab1" : (workflowDept === "Inventory Logging" ? "Tab4" : "Tab5/Tab6");
  var dashTitle = document.getElementById('dashTabTitle'); if(dashTitle) dashTitle.innerText = currentTabLabel;
  var thSeries = document.getElementById('thSeriesId'); if(thSeries) thSeries.innerText = (workflowDept === "B2B Dispatch") ? "Gatepass ID" : "Gate Entry No";

  const data = await apiFetch("getDashboardDataByWorkspace", workflowDept);
  if(data && Array.isArray(data)) {
    masterData = data;
    applyFilters();
  } else {
    body.innerHTML = `<tr><td colspan="11" class="text-center p-4 text-red-400">Ledger synchronization offline.</td></tr>`;
  }
}

function applyFilters() {
  var fromDate = document.getElementById('filterFromDate').value;
  var toDate = document.getElementById('filterToDate').value;
  var sF = document.getElementById('searchSeries').value.toLowerCase().trim();
  var deF = document.getElementById('searchDept').value.toLowerCase().trim();
  var iF = document.getElementById('searchInvoice').value.toLowerCase().trim();
  var lF = document.getElementById('searchLr').value.toLowerCase().trim();
  var tF = document.getElementById('searchTransporter').value.toLowerCase().trim();

  currentlyFilteredData = masterData.filter(function(row) {
    if (fromDate && row.date && row.date < fromDate) return false;
    if (toDate && row.date && row.date > toDate) return false;
    return (!sF || (row.seriesNo && row.seriesNo.toString().toLowerCase().includes(sF))) &&
           (!deF || (row.dept && row.dept.toLowerCase().includes(deF))) &&
           (!iF || (row.invoice && row.invoice.toString().toLowerCase().includes(iF))) &&
           (!lF || (row.lr && row.lr.toLowerCase().includes(lF)) || (row.status && row.status.toLowerCase().includes(lF))) &&
           (!tF || (row.transporter && row.transporter.toLowerCase().includes(tF)));
  });
  renderTable(currentlyFilteredData);
}

function renderTable(data) {
  var body = document.getElementById('dataTableBody'); if(!body) return; body.innerHTML = "";
  document.getElementById('rowCountLabel').innerText = data.length;
  if(data.length === 0) {
    body.innerHTML = `<tr><td colspan="11" class="text-center p-4 text-gray-400">No logs found matching dynamic filters.</td></tr>`; return;
  }
  data.forEach(function(row){
    var tr = document.createElement('tr'); tr.className = "hover:bg-slate-50 text-xs divide-y";
    tr.innerHTML = `
      <td class="px-3 py-2 font-bold font-mono text-slate-900">${row.seriesNo || 'N/A'}</td>
      <td class="px-3 py-2 whitespace-nowrap text-gray-500">${row.date || ""} <span class="text-[10px] font-mono text-slate-400">@ ${row.time || "--:--"}</span></td>
      <td class="px-3 py-2 font-bold text-amber-600">${row.dept || 'N/A'}</td>
      <td class="px-3 py-2">${row.transporter || 'N/A'}</td>
      <td class="px-3 py-2 uppercase font-mono font-bold tracking-wider text-slate-700">${row.vehicleNo || 'N/A'}</td>
      <td class="px-3 py-2 text-gray-500">${row.driverName || 'N/A'} <br><span class="text-[10px] font-mono text-slate-400">${row.driverMobile || ''}</span></td>
      <td class="px-3 py-2 font-mono">${row.invoice || 'N/A'}</td>
      <td class="px-3 py-2 text-center font-bold text-slate-900">${row.boxes || '0'}</td>
      <td class="px-3 py-2 font-mono text-gray-500 max-w-[120px] truncate" title="${row.remark || ''}">${row.remark || row.lr || 'N/A'}</td>
      <td class="px-3 py-2 text-center font-semibold ${row.status === 'Pending' ? 'text-red-500 bg-red-50' : (row.status ? 'text-green-600 bg-green-50' : '')}">${row.pallets || row.status || '0'}</td>
      <td class="px-3 py-2 text-gray-500 font-medium">${row.incharge || 'N/A'}</td>`;
    body.appendChild(tr);
  });
}

function exportFilteredDataToExcel() {
  if(currentlyFilteredData.length === 0) return;
  var csvContent = "\uFEFFID Reference,Date,Time,Department/Context,Transporter,Vehicle No,Driver Name,Driver Mobile,Invoice/Reference,Qty/Boxes,LR/Remark,Pallets/Status\r\n";
  currentlyFilteredData.forEach(function(row) {
    var lineItems = [
      '"' + (row.seriesNo || '') + '"', '"' + (row.date || '') + '"', '"' + (row.time || '') + '"', '"' + (row.dept || '') + '"',
      '"' + (row.transporter || '') + '"', '"' + (row.vehicleNo || '') + '"', '"' + (row.driverName || '') + '"', '"' + (row.driverMobile || '') + '"',
      '"\t' + (row.invoice || '') + '"', '"' + (row.boxes || '0') + '"', '"' + (row.remark || row.lr || '') + '"', '"' + (row.pallets || row.status || '0') + '"'
    ];
    csvContent += lineItems.join(",") + "\r\n";
  });
  var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  var link = document.createElement("a");
  link.setAttribute("href", URL.createObjectURL(blob));
  link.setAttribute("download", "QuickShift_Report_" + workflowDept.replace(/\s+/g, '_') + ".csv");
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
}

// ==========================================
//      PRODUCT CATALOG MASTER SYSTEMS
// ==========================================
function syncProductMasterLocalState(records) {
  var body = document.getElementById('productMasterTableBody'); if(!body) return;
  body.innerHTML = "";
  document.getElementById('pmTotalCountBadge').innerText = (records ? records.length : 0) + " Items";
  
  var viewLimit = parseInt(document.getElementById('pmViewLimitSelect').value, 10);
  var visibleCount = 0;
  records.forEach(function(item) {
    if (visibleCount >= viewLimit) return;
    var tr = document.createElement('tr'); tr.className = "hover:bg-slate-50 transition-colors";
    tr.innerHTML = `<td class="px-4 py-2.5 font-mono font-medium">${item.barcode}</td><td class="px-4 py-2.5 font-mono font-bold text-slate-900">${item.skuCode}</td><td class="px-4 py-2.5 font-medium text-slate-700">${item.itemName}</td><td class="px-4 py-2.5">${item.uom}</td><td class="px-4 py-2.5 font-mono">${item.packSize}</td>`;
    body.appendChild(tr); visibleCount++;
  });
}

function filterProductMasterViewTable() {
  var q = document.getElementById('pmSearchQuery').value.toLowerCase().trim();
  var limit = parseInt(document.getElementById('pmViewLimitSelect').value, 10);
  var body = document.getElementById('productMasterTableBody'); body.innerHTML = "";
  
  var matches = globalProductMasterList.filter(item => {
     return !q || item.barcode.toLowerCase().includes(q) || item.skuCode.toLowerCase().includes(q) || item.itemName.toLowerCase().includes(q);
  });

  document.getElementById('pmTotalCountBadge').innerText = matches.length + " Items";
  matches.slice(0, limit).forEach(item => {
     body.insertAdjacentHTML('beforeend', `<tr class="hover:bg-slate-50"><td class="px-4 py-2.5 font-mono">${item.barcode}</td><td class="px-4 py-2.5 font-mono font-bold text-slate-900">${item.skuCode}</td><td class="px-4 py-2.5 font-medium text-slate-700">${item.itemName}</td><td class="px-4 py-2.5">${item.uom}</td><td class="px-4 py-2.5 font-mono">${item.packSize}</td></tr>`);
  });
}

function toggleAddProductModal(show) {
  var modal = document.getElementById('addProductModal');
  if(show) modal.classList.remove('hidden');
  else { modal.classList.add('hidden'); document.getElementById('newProductForm').reset(); }
}

async function handleMasterProductSubmit(e) {
  e.preventDefault();
  var btn = document.getElementById('saveProductBtn');
  btn.disabled = true; btn.innerText = "Appending Matrix Ledger Row...";
  var payload = {
    barcode: document.getElementById('pmBarcode').value.trim(), skuCode: document.getElementById('pmSkuCode').value.trim(),
    itemName: document.getElementById('pmItemName').value.trim(), uom: document.getElementById('pmUom').value.trim(),
    packSize: document.getElementById('pmPackSize').value.trim()
  };
  const res = await apiFetch("addProductMasterItem", payload);
  btn.disabled = false; btn.innerText = "Save Item";
  if(res && res.success) {
    toggleAddProductModal(false);
    globalProductMasterList = await apiFetch("getProductMasterData", {});
    syncProductMasterLocalState(globalProductMasterList);
    alert(res.message);
  } else { alert(res ? res.message : "Catalog append failed."); }
}

// ==========================================
//      REPRINT ENGINE / UTILITY SLIPS
// ==========================================
function adjustReprintLabelsText() {
  var source = document.getElementById('reprintSourceDept').value;
  var title = document.getElementById('reprintHeaderTitle');
  var label = document.getElementById('reprintSeriesInputLabel');
  title.innerText = (source === "B2B Dispatch") ? "Reprint Historical Gatepass Slip" : "Reprint Historical Gate Entry Slip";
  label.innerText = (source === "B2B Dispatch") ? "Enter Unique Gatepass ID *" : "Enter Unique Gate Entry No *";
}

async function executeReprintQuery() {
  var searchInput = document.getElementById('searchSeriesId').value.trim();
  var reprintSource = document.getElementById('reprintSourceDept').value;
  var sBtn = document.getElementById('searchBtn');
  var statusContainer = document.getElementById('reprintStatusMsg');
  if(!searchInput) return;
  
  sBtn.disabled = true; statusContainer.innerText = "Querying universal archives engine records...";
  const res = await apiFetch("fetchUniversalGatepassRecord", { seriesId: searchInput, currentWorkspace: reprintSource });
  sBtn.disabled = false; sBtn.innerText = "Search";
  
  if(res && res.success && res.record) {
    renderPrintLayout(res.record, res.record.seriesNo);
    statusContainer.innerHTML = `<div class="p-3 bg-green-50 text-green-800 rounded text-xs font-bold">Successfully loaded execution tracking token ${res.record.seriesNo}!</div>`;
  } else {
    statusContainer.innerHTML = `<div class="p-3 bg-red-50 text-red-800 rounded text-xs font-bold">Error: ${res ? res.message : "Record structural lookup mismatch."}</div>`;
  }
}

function renderPrintLayout(data, seriesId) {
  document.getElementById('pdfSeries').innerText = seriesId;
  document.getElementById('pdfDate').innerText = data.date;
  document.getElementById('pdfTime').innerText = data.time || "--:--";
  document.getElementById('pdfDept').innerText = data.department;
  document.getElementById('pdfTransporter').innerText = data.transporter || "N/A";
  document.getElementById('pdfVehicle').innerText = data.vehicleNo || "N/A";
  document.getElementById('pdfDriver').innerText = data.driverName || "N/A";
  document.getElementById('pdfIncharge').innerText = data.incharge || "Warehouse Team";
  
  var pdfTitle = document.getElementById('pdfTitle');
  var pdfSeriesLabel = document.getElementById('pdfSeriesLabel');
  var pdfInchargeLabel = document.getElementById('pdfInchargeLabel');
  var thEl = document.getElementById('pdfTableHeader');
  var pBody = document.getElementById('pdfTableBody'); pBody.innerHTML = "";
  
  var palletCont = document.getElementById('pdfPalletContainer');
  var invMetaCont = document.getElementById('pdfInvMetaContainer');
  
  if (data.department === "Inventory Inward") {
    pdfTitle.innerText = "QUICKSHIFT - INVENTORY INWARD GATE ENTRY"; pdfSeriesLabel.innerText = "Gate Entry No:"; pdfInchargeLabel.innerText = "Inward Incharge:";
    if(palletCont) palletCont.classList.add('hidden');
    if(invMetaCont) {
       invMetaCont.classList.remove('hidden');
       document.getElementById('pdfInvPo').innerText = data.poInvoiceNo || "N/A";
       document.getElementById('pdfInvLr').innerText = data.lrNo || "N/A";
    }
    
    thEl.innerHTML = `<tr class="bg-gray-100 border-b border-black font-semibold text-[11px]"><th class="border border-black p-2 w-12 text-center">Sr No.</th><th class="border border-black p-2">Material Item Description</th><th class="border border-black p-2 w-28 font-mono">Barcode ID</th><th class="border border-black p-2 w-28 font-mono">SKU Code</th><th class="border border-black p-2 w-20 text-center">Qty Units</th><th class="border border-black p-2 w-20 text-center">Box Count</th></tr>`;
    var totalQtySum = 0, totalBoxesSum = 0;
    if (data.invoices) {
      data.invoices.forEach(function(item, idx){
        var itemQty = parseInt(item.physicalQuantity || 0, 10);
        var itemBoxes = parseInt(item.boxCount || 0, 10);
        totalQtySum += itemQty; totalBoxesSum += itemBoxes;
        pBody.innerHTML += `<tr><td class="border border-black p-2 text-center font-medium">${idx + 1}</td><td class="border border-black p-2 font-medium text-slate-800">${item.itemName || 'N/A'}</td><td class="border border-black p-2 font-mono text-[11px]">${item.barcode || '—'}</td><td class="border border-black p-2 font-mono text-[11px] font-bold">${item.skuCode || '—'}</td><td class="border border-black p-2 text-center font-bold">${itemQty}</td><td class="border border-black p-2 text-center font-bold">${itemBoxes}</td></tr>`;
      });
    }
    pBody.innerHTML += `<tr class="bg-gray-50 font-bold text-xs"><td colspan="4" class="border border-black p-2 text-right font-black">Aggregate Totals:</td><td class="border border-black p-2 text-center text-sm font-black underline">${totalQtySum}</td><td class="border border-black p-2 text-center text-sm font-black underline">${totalBoxesSum}</td></tr>`;
  } else {
    if(palletCont) { palletCont.classList.remove('hidden'); document.getElementById('pdfPallets').innerText = data.palletCount || "0"; }
    if(invMetaCont) invMetaCont.classList.add('hidden');
    
    if (data.department === "B2B Return" || data.department === "B2C Return") {
      pdfInchargeLabel.innerText = "Return Incharge:"; pdfTitle.innerText = "QUICKSHIFT - " + data.department.toUpperCase() + " GATE ENTRY"; pdfSeriesLabel.innerText = "Gate Entry No:";
    } else {
      pdfInchargeLabel.innerText = "Incharge Assigned:"; pdfTitle.innerText = "QUICKSHIFT - B2B DISPATCH GATEPASS"; pdfSeriesLabel.innerText = "Series Token ID:";
    }
    
    if (data.department === "B2C Return") {
      thEl.innerHTML = `<tr class="bg-gray-100 border-b border-black font-semibold text-[11px]"><th class="border border-black p-2 w-12 text-center">Sr No.</th><th class="border border-black p-2">Invoice</th><th class="border border-black p-2 w-36 font-mono">AWB No.</th><th class="border border-black p-2 w-40">Remark</th></tr>`;
    } else {
      thEl.innerHTML = `<tr class="bg-gray-100 border-b border-black font-semibold text-[11px]"><th class="border border-black p-2 w-12 text-center">Sr No.</th><th class="border border-black p-2">Invoice</th><th class="border border-black p-2 w-28 text-center">Box Count</th><th class="border border-black p-2 w-36 font-mono">LR / AWB</th><th class="border border-black p-2 w-40">Remark</th></tr>`;
    }
      
    var aggregateBoxesSum = 0;
    if (data.invoices) {
      data.invoices.forEach(function(item, idx){
        if (data.department === "B2C Return") {
          aggregateBoxesSum += 1;
          pBody.innerHTML += `<tr><td class="border border-black p-2 text-center">${idx + 1}</td><td class="border border-black p-2 font-mono">${item.invoiceNum}</td><td class="border border-black p-2 font-mono">${item.invoiceNum}</td><td class="border border-black p-2 text-xs font-medium">${data.globalRemark || "No Damage"}</td></tr>`;
        } else {
          var boxValue = parseInt(item.boxCount, 10) || 0; aggregateBoxesSum += boxValue;
          pBody.innerHTML += `<tr><td class="border border-black p-2 text-center">${idx + 1}</td><td class="border border-black p-2 font-mono">${item.invoiceNum}</td><td class="border border-black p-2 text-center font-bold">${boxValue}</td><td class="border border-black p-2 font-mono">${item.lrNo || 'N/A'}</td><td class="border border-black p-2 text-xs font-medium">${data.globalRemark || ""}</td></tr>`;
        }
      });
    }
    pBody.innerHTML += `<tr class="bg-gray-50 font-bold text-xs"><td colspan="2" class="border border-black p-2 text-right font-black">TOTAL PACK COUNT:</td><td class="border border-black p-2 text-center text-sm font-black underline">${aggregateBoxesSum}</td><td colspan="${data.department==='B2C Return'?'1':'2'}" class="border border-black p-2 bg-gray-50"></td></tr>`;
  }
  
  document.getElementById('printArea').classList.remove('hidden');
  window.scrollTo(0, document.getElementById('printArea').offsetTop);
}

function updateCorrectionLabels() {
  var type = document.getElementById('corrType').value;
  document.getElementById('searchKeyLabel').innerText = (type === "inv_against_lr") ? "Enter Known LR Number *" : "Enter Known Invoice Number *";
  document.getElementById('newValueLabel').innerText = (type === "inv_against_lr") ? "Enter New Corrected Invoice Number *" : "Enter New Corrected LR Number *";
}

async function runDatabaseCorrectionRoutine() {
  var type = document.getElementById('corrType').value;
  var searchKey = document.getElementById('corrSearchKey').value.trim();
  var newValue = document.getElementById('corrNewValue').value.trim();
  if(!searchKey || !newValue) { alert("Input text properties missing."); return; }
  if(!confirm("Execute change repair parameters across live ledger matrices?")) return;
  
  const res = await apiFetch("executeOperationalCorrection", { type: type, searchKey: searchKey, replacementValue: newValue });
  if(res && res.success) {
     alert(res.message);
     document.getElementById('corrSearchKey').value = ""; document.getElementById('corrNewValue').value = "";
     fetchLiveDashboardDataRecords();
  } else { alert(res ? res.message : "Correction logic fault error."); }
}

function toggleOtherInput(selectElement, containerId, inputId) {
  var container = document.getElementById(containerId);
  var input = document.getElementById(inputId);
  if (selectElement.value === "Other") {
    container.classList.remove('hidden'); input.required = true; input.focus();
  } else {
    container.classList.add('hidden'); input.required = false; input.value = "";
  }
}
