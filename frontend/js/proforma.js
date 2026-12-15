(function () {
  "use strict";

  var KEY = "techwave_proforma_v1";
  var LOG_KEY = "techwave_proforma_log_v1";
  var CTR_KEY = "techwave_proforma_counter_v1";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function pad(n) { return String(n).padStart(2, "0"); }
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function money(n) { return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function dmy(iso) { if (!iso) return ""; var p = iso.split("-"); return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : iso; }
  function pct(n) { return n ? (Math.round(n * 100) / 100) + "%" : ""; }

  var ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  var TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  function below100(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : ""); }
  function below1000(n) { var s = ""; if (n >= 100) { s = ONES[Math.floor(n / 100)] + " Hundred"; n %= 100; if (n) s += " "; } return s + (n ? below100(n) : ""); }
  function wordsInt(n) {
    if (n === 0) return "Zero";
    var parts = [], cr = Math.floor(n / 1e7); n %= 1e7;
    var lk = Math.floor(n / 1e5); n %= 1e5;
    var th = Math.floor(n / 1e3); n %= 1e3;
    if (cr) parts.push(wordsInt(cr) + " Crore");
    if (lk) parts.push(below100(lk) + " Lakh");
    if (th) parts.push(below100(th) + " Thousand");
    if (n) parts.push(below1000(n));
    return parts.join(" ");
  }
  function amountWords(amt) {
    var total = Math.round(amt * 100), rs = Math.floor(total / 100), ps = total % 100;
    var s = "Rupees " + wordsInt(rs);
    if (ps) s += " and " + below100(ps) + " Paise";
    return s + " Only";
  }

  function blankItem() {
    return { desc: "", hsn: "", amount: 0, gst: 18 };
  }

  function defaults() {
    return {
      recId: "",
      recNo: "",
      proformaNo: "",
      dateOfInvoice: today(),
      payStatus: "",

      fromName: "Techwave Enterprises",
      fromAddress: "Fourth Floor Ten No.1, LIG 20, Navi Mumbai, - 400706",
      fromGstin: "27AAFPY8345R1ZJ",
      fromContact: "",
      mobile: "+918356058098",
      email: "support@techwaveenterprises.com",
      fromState: "Maharashtra",
      fromStateCode: "27",

      billName: "",
      billAddress: "",
      billGstin: "",
      billContact: "",
      billState: "Maharashtra",
      billStateCode: "27",

      bankAccountName: "TECHWAVE ENTERPRISES",
      bankAccountNo: "21290200007492",
      bankIfscCode: "FDRL0002129",
      bankName: "Federal Bank Ltd.",

      freight: 0,
      roundMode: "auto",
      orientation: "portrait",
      terms: "Terms & Conditions:\n1. Prices are in Indian Rupees and GST is shown separately above.\n2. Delivery: Within 5–7 working days from confirmed purchase order, subject to stock availability.\n3. Payment: 100% within 15 days from delivery / invoice date.\n4. Warranty: As per respective manufacturer's standard warranty, where applicable.\n\nWe trust you will find our offer most competitive and request you favor us with your valued purchase / work order.\nWe are always at your service and thanking you in the meanwhile, we remain.\n\nThanking you,",
      items: [blankItem()]
    };
  }

  var P = defaults();
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {}
  }

  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && typeof saved === "object") {
      P = Object.assign(defaults(), saved);
      delete P.date;
      if (!P.items || !P.items.length) P.items = [blankItem()];
    }
  } catch (e) {}

  // Ensure Proforma contact & bank defaults never revert to legacy values
  var D0 = defaults();
  if (!P.mobile || P.mobile.indexOf("9975589895") !== -1 || P.mobile.indexOf("9823158790") !== -1) P.mobile = D0.mobile;
  if (!P.email || P.email === "techwave8790@gmail.com") P.email = D0.email;
  if (!P.bankAccountName) P.bankAccountName = D0.bankAccountName;
  if (!P.bankAccountNo || P.bankAccountNo.indexOf("4168976430") !== -1) P.bankAccountNo = D0.bankAccountNo;
  if (!P.bankIfscCode) P.bankIfscCode = D0.bankIfscCode;
  if (!P.bankName) P.bankName = D0.bankName;

  /* ---------- Independent Invoice Numbering (I-001/2026-27) ---------- */
  function fyOf(d) {
    d = d || new Date();
    var y = d.getFullYear(), m = d.getMonth() + 1, a = m >= 4 ? y : y - 1;
    return a + "-" + String((a + 1) % 100).padStart(2, "0");
  }
  var NO_RE = /^\s*I-(\d+)\s*\/\s*(\d{4}-\d{2})\s*$/;
  var ANY_NO_RE = /^\s*(?:I|PI)-(\d+)\s*\/\s*(\d{4}-\d{2})\s*$/;
  function isValidNo(no) { return NO_RE.test(String(no || "")); }
  function seqOf(no, fy) {
    var m = ANY_NO_RE.exec(String(no || ""));
    return m && m[2] === fy ? parseInt(m[1], 10) : 0;
  }
  function makeNo(n, fy) { return "I-" + String(n).padStart(3, "0") + "/" + fy; }
  function readLog() { try { return JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); } catch (e) { return []; } }
  function readCtr() { try { return JSON.parse(localStorage.getItem(CTR_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function bumpCounter(no) {
    var m = ANY_NO_RE.exec(String(no || ""));
    if (!m) return;
    var c = readCtr(), n = parseInt(m[1], 10);
    if (!(c[m[2]] >= n)) {
      c[m[2]] = n;
      try { localStorage.setItem(CTR_KEY, JSON.stringify(c)); } catch (e) {}
    }
  }
  function upsertLog(rec) {
    var log = readLog(), k = rec.no.toUpperCase();
    var i = log.findIndex(function (r) { return String(r.no).toUpperCase() === k; });
    if (i >= 0) log[i] = rec; else log.push(rec);
    try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); } catch (e) {}
    return i >= 0;
  }
  function highestSeq(fy) {
    var hi = readCtr()[fy] || 0;
    readLog().forEach(function (r) { hi = Math.max(hi, seqOf(r.no, fy)); });
    return hi;
  }
  function nextProformaNo() {
    var fy = fyOf();
    return makeNo(highestSeq(fy) + 1, fy);
  }

  if (!isValidNo(P.proformaNo) && !P.recId && !P.recNo) {
    P.proformaNo = nextProformaNo();
    persist();
  }

  /* ---------- Independent Calculations (Amount -> Taxable Value -> CGST + SGST -> Total Amount) ---------- */
  function compute() {
    var rows = [];
    var sum = { amount: 0, taxable: 0, cgst: 0, sgst: 0, net: 0 };

    P.items.forEach(function (it, idx) {
      var amount = r2(Math.max(num(it.amount), 0));
      var taxable = amount;
      var gst = Math.max(num(it.gst), 0);
      var cgstRate = r2(gst / 2);
      var sgstRate = r2(gst / 2);
      var cgstAmount = r2((taxable * gst) / 200);
      var sgstAmount = r2((taxable * gst) / 200);
      var totalAmount = r2(taxable + cgstAmount + sgstAmount);

      sum.amount += amount;
      sum.taxable += taxable;
      sum.cgst += cgstAmount;
      sum.sgst += sgstAmount;
      sum.net += totalAmount;

      rows.push({
        sno: idx + 1,
        it: it,
        amount: amount,
        taxable: taxable,
        gst: gst,
        cgstRate: cgstRate,
        cgstAmount: cgstAmount,
        sgstRate: sgstRate,
        sgstAmount: sgstAmount,
        totalAmount: totalAmount
      });
    });

    Object.keys(sum).forEach(function (k) { sum[k] = r2(sum[k]); });

    var freight = r2(Math.max(num(P.freight), 0));
    var gross = r2(sum.taxable + sum.cgst + sum.sgst);
    var pre = r2(gross + freight);
    var grand = pre;
    var round = 0;
    if (P.roundMode === "auto") {
      grand = Math.round(pre);
      round = r2(grand - pre);
    }

    return { rows: rows, sum: sum, freight: freight, gross: gross, round: round, grand: grand };
  }

  /* ---------- Independent PDF / Print Sheet Template ---------- */
  var LOGO = '<svg viewBox="0 0 170 100" aria-hidden="true"><defs><clipPath id="twc"><rect x="0" y="10" width="200" height="80"/></clipPath></defs>' +
    '<g transform="translate(24,0) skewX(-14)"><rect x="0" y="10" width="62" height="15" fill="#0b2a6b"/><rect x="22" y="25" width="17" height="65" fill="#0b2a6b"/>' +
    '<g clip-path="url(#twc)"><polyline points="58,0 75,92 96,40 117,92 134,0" fill="none" stroke="#1e56d8" stroke-width="15" stroke-linejoin="miter" stroke-miterlimit="10"/></g></g>' +
    '<polygon points="72,0 50,48 62,48 42,100 80,40 66,40 82,0" fill="#f26a1b" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>';

  function uv(v) { return '<span class="uv">' + esc(v) + '</span>'; }

  function render() {
    if (!isActive()) return;
    var c = compute();
    var landscape = P.orientation === "landscape";
    var h = "";

    h += '<div class="inv-head"><div class="brand">' + LOGO + '<div><div class="name">TECH<b>WAVE</b></div><div class="sub">ENTERPRISES</div><div class="tag">POWERING YOUR INDUSTRY</div></div></div>';
    h += '<div class="contact">' +
      (P.fromAddress ? '<div class="addr">' + esc(P.fromAddress) + '</div>' : '') +
      (P.mobile ? '<div><b>Mobile:</b> ' + esc(P.mobile) + '</div>' : '') +
      (P.email ? '<div><b>Email:</b> ' + esc(P.email) + '</div>' : '') +
      (P.fromGstin ? '<div><b>GSTIN:</b> ' + esc(P.fromGstin) + '</div>' : '') +
      '</div></div>';

    h += '<div class="inv-title">Invoice</div>';
    document.title = "Invoice" + (P.proformaNo ? " " + P.proformaNo.replace(/[\\/:*?"<>|]+/g, "-") : "") + " - Techwave Enterprises";

    // Header Info Grid: Invoice No, Date of Invoice, and GSTIN (Date field removed)
    h += '<div class="meta">' +
      '<div><b>Invoice No:</b> ' + uv(P.proformaNo) + '</div><div><b>Date of Invoice:</b> ' + uv(dmy(P.dateOfInvoice)) + '</div>' +
      '<div class="meta-full"><b>GSTIN:</b> ' + uv(P.fromGstin) + '</div>' +
      '</div>';

    // Two-column FROM: and BILL TO: sections
    var fromContactLine = [P.mobile, P.email, P.fromContact].filter(Boolean).join(" | ");
    h += '<div class="parties">' +
      '<div><h4>FROM:</h4>' +
        '<div class="line"><b>Name:</b> ' + uv(P.fromName) + '</div>' +
        '<div class="line"><b>Address:</b> ' + uv(P.fromAddress) + '</div>' +
        '<div><b>State:</b> ' + uv(P.fromState) + ' &nbsp; <b>State Code:</b> ' + uv(P.fromStateCode) + '</div>' +
        '<div><b>GSTIN/Unique ID:</b> ' + uv(P.fromGstin) + '</div>' +
        (fromContactLine ? '<div><b>Contact:</b> ' + uv(fromContactLine) + '</div>' : '') +
      '</div>' +
      '<div><h4>BILL TO:</h4>' +
        '<div class="line"><b>Name:</b> ' + uv(P.billName) + '</div>' +
        '<div class="line"><b>Address:</b> ' + uv(P.billAddress) + '</div>' +
        '<div><b>State:</b> ' + uv(P.billState) + ' &nbsp; <b>State Code:</b> ' + uv(P.billStateCode) + '</div>' +
        '<div><b>GSTIN/Unique ID:</b> ' + uv(P.billGstin) + '</div>' +
        '<div><b>Contact:</b> ' + uv(P.billContact) + '</div>' +
      '</div>' +
      '</div>';

    // Items Table: S. No | Description | HSN Code | Amount | Taxable Value | CGST (Rate, Amount) | SGST (Rate, Amount) | Total Amount
    h += '<table class="items pi-items">' +
      '<thead><tr>' +
        '<th rowspan="2" class="wrap">S. No</th>' +
        '<th rowspan="2" class="wrap" style="min-width:34mm">Description</th>' +
        '<th rowspan="2" class="wrap">HSN Code</th>' +
        '<th rowspan="2">Amount</th>' +
        '<th rowspan="2" class="wrap">Taxable Value</th>' +
        '<th colspan="2">CGST</th>' +
        '<th colspan="2">SGST</th>' +
        '<th rowspan="2" class="wrap">Total Amount</th>' +
      '</tr><tr>' +
        '<th>Rate</th><th>Amount</th><th>Rate</th><th>Amount</th>' +
      '</tr></thead><tbody>';

    c.rows.forEach(function (r) {
      h += '<tr>' +
        '<td class="c">' + r.sno + '</td>' +
        '<td class="desc">' + esc(r.it.desc) + '</td>' +
        '<td class="c">' + esc(r.it.hsn) + '</td>' +
        '<td class="n">' + money(r.amount) + '</td>' +
        '<td class="n">' + money(r.taxable) + '</td>' +
        '<td class="c">' + pct(r.cgstRate) + '</td>' +
        '<td class="n">' + money(r.cgstAmount) + '</td>' +
        '<td class="c">' + pct(r.sgstRate) + '</td>' +
        '<td class="n">' + money(r.sgstAmount) + '</td>' +
        '<td class="n"><b>' + money(r.totalAmount) + '</b></td>' +
      '</tr>';
    });

    var fillMm = Math.max(0, 4 - c.rows.length) * 9;
    if (fillMm) {
      h += '<tr class="fill" style="height:' + fillMm + 'mm">' + new Array(11).join("<td></td>") + '</tr>';
    }

    h += '<tr style="font-weight:700;background:#f5f8ff">' +
      '<td colspan="3" class="n" style="border-top:1px solid #333">Sub-total</td>' +
      '<td class="n" style="border-top:1px solid #333">' + money(c.sum.amount) + '</td>' +
      '<td class="n" style="border-top:1px solid #333">' + money(c.sum.taxable) + '</td>' +
      '<td style="border-top:1px solid #333"></td>' +
      '<td class="n" style="border-top:1px solid #333">' + money(c.sum.cgst) + '</td>' +
      '<td style="border-top:1px solid #333"></td>' +
      '<td class="n" style="border-top:1px solid #333">' + money(c.sum.sgst) + '</td>' +
      '<td class="n" style="border-top:1px solid #333">' + money(c.sum.net) + '</td>' +
      '</tr>';
    h += '</tbody></table>';

    // Bank Details block
    var bankHtml = '<div class="bank"><b>BANK DETAILS</b>\n' +
      'NAME: ' + esc(P.bankAccountName) + '\n' +
      'Account No: ' + esc(P.bankAccountNo) + '\n' +
      'IFSC CODE: ' + esc(P.bankIfscCode) + '\n' +
      'Bank Name: ' + esc(P.bankName) +
      '</div>';

    h += '<div class="bottom"><div class="row"><div class="left">' +
      '<div><b>INVOICE TOTAL (In Words)</b></div>' +
      '<div class="words">' + esc(amountWords(c.grand)) + '</div>' +
      (P.terms ? '<div class="terms">' + esc(P.terms) + '</div>' : '') +
      bankHtml +
      '</div>' +
      '<div class="sum">' +
        '<div><span>TOTAL</span><span>' + money(c.gross) + '</span></div>' +
        '<div><span>Freight Charges</span><span>' + (c.freight ? money(c.freight) : "") + '</span></div>' +
        '<div><span>Round Off</span><span>' + (c.round ? (c.round > 0 ? "+" : "−") + money(Math.abs(c.round)) : "") + '</span></div>' +
        '<div><span>INVOICE TOTAL (₹)</span><span>' + money(c.grand) + '</span></div>' +
      '</div></div>' +
      '<div class="sign"><div>Received the goods in good condition.<br><br>Receiver\'s signature</div><div class="r"><div>For <b>Techwave Enterprises</b></div><div>Authorized Signatory</div></div></div></div>';
    h += '<div class="foot">Your Trusted Partner</div>';

    var sh = $("#sheet");
    if (sh) {
      sh.innerHTML = h;
      sh.classList.toggle("landscape", landscape);
      var pageRule = $("#pageRule");
      if (pageRule) pageRule.textContent = "@page{size:A4 " + (landscape ? "landscape" : "portrait") + ";margin:8mm}";
      sh.style.zoom = "";
      fitPreview();
    }
  }

  function fitPreview() {
    var sh = $("#sheet"), wrap = $("#previewWrap");
    if (!sh || !wrap) return;
    sh.style.zoom = "";
    var avail = wrap.clientWidth - 4, need = sh.offsetWidth;
    if (avail > 0 && need > avail) sh.style.zoom = (avail / need).toFixed(3);
  }

  /* ---------- Independent Form Bindings ---------- */
  function renderItems() {
    var box = $("#piItemsBox");
    if (!box) return;
    box.innerHTML = "";
    P.items.forEach(function (it, i) {
      var d = document.createElement("div");
      d.className = "item";
      d.innerHTML =
        '<div class="item-head"><span>Item ' + (i + 1) + '</span>' +
        (P.items.length > 1 ? '<button type="button" class="btn-small btn-danger" data-pi-del="' + i + '">Remove</button>' : '') +
        '</div>' +
        '<div style="margin-bottom:8px"><label>Description</label><textarea data-pi-i="' + i + '" data-pi-f="desc" rows="2" placeholder="Item description">' + esc(it.desc) + '</textarea></div>' +
        '<div class="grid3">' +
          '<div><label>HSN Code</label><input data-pi-i="' + i + '" data-pi-f="hsn" value="' + esc(it.hsn) + '" placeholder="HSN"></div>' +
          '<div><label>Amount (₹)</label><input type="number" min="0" step="any" data-pi-i="' + i + '" data-pi-f="amount" value="' + esc(it.amount) + '"></div>' +
          '<div><label>GST %</label><input type="number" min="0" step="any" data-pi-i="' + i + '" data-pi-f="gst" value="' + esc(it.gst) + '"></div>' +
        '</div>';
      box.appendChild(d);
    });
  }

  function syncForm() {
    $$("[data-pk]").forEach(function (el) {
      var k = el.getAttribute("data-pk");
      el.value = P[k] == null ? "" : P[k];
    });
  }

  function bindFormEvents() {
    $$("[data-pk]").forEach(function (el) {
      el.addEventListener("input", function () {
        var k = el.getAttribute("data-pk");
        P[k] = el.value;
        persist();
        if (isActive()) render();
      });
    });

    var itemsBox = $("#piItemsBox");
    if (itemsBox) {
      itemsBox.addEventListener("input", function (e) {
        var t = e.target, i = t.getAttribute("data-pi-i"), f = t.getAttribute("data-pi-f");
        if (i === null) return;
        P.items[+i][f] = t.value;
        persist();
        if (isActive()) render();
      });
      itemsBox.addEventListener("click", function (e) {
        var i = e.target.getAttribute("data-pi-del");
        if (i === null) return;
        P.items.splice(+i, 1);
        persist();
        renderItems();
        if (isActive()) render();
      });
    }

    var addBtn = $("#piAddItem");
    if (addBtn) {
      addBtn.addEventListener("click", function () {
        var last = P.items[P.items.length - 1] || {};
        var n = blankItem();
        n.gst = last.gst != null ? last.gst : 18;
        P.items.push(n);
        persist();
        renderItems();
        if (isActive()) render();
      });
    }
  }

  function isActive() {
    var sel = $("#docTypeMaster");
    return sel && sel.value === "proforma";
  }

  var toastT = null;
  function setMsg(t, bad) {
    var m = $("#toast");
    if (!m) return;
    if (!t) { m.style.display = "none"; return; }
    m.textContent = t;
    m.style.background = bad ? "#b42318" : "#17233f";
    m.style.display = "block";
    clearTimeout(toastT);
    toastT = setTimeout(function () { m.style.display = "none"; }, bad ? 9000 : 4500);
  }

  function updateEditModeUI() {
    if (!isActive()) return;
    var isEdit = !!(P.recId || (P.recNo && P.recNo === P.proformaNo));
    var banner = $("#editBanner");
    if (banner) {
      banner.style.display = isEdit ? "flex" : "none";
      if (isEdit) {
        $("#editBannerNo").textContent = P.proformaNo;
        $("#editBannerSub").textContent = "Invoice" + (P.billName ? " · " + P.billName : "");
      }
    }
    var btnSave = $("#btnSaveDb");
    if (btnSave && !btnSave.classList.contains("ok")) {
      btnSave.textContent = isEdit ? "💾 Update Invoice" : "💾 Save to DB";
      btnSave.title = isEdit ? "Update this saved Invoice in proforma_invoices" : "Save this Invoice to proforma_invoices";
    }
  }

  async function syncNextNoFromDb() {
    if (P.recNo || P.recId) return;
    try {
      var res = await fetch(window.apiUrl("/api/proforma-invoices/next-no"));
      var data = await res.json();
      if (data && data.success && data.nextNo && !P.recNo && !P.recId) {
        var fy = fyOf();
        var dbSeq = seqOf(data.nextNo, fy);
        if (dbSeq > 0) {
          // Keep local counter & log aligned with authoritative DB sequence (supports latest-delete reuse)
          var c = readCtr();
          c[fy] = dbSeq - 1;
          try { localStorage.setItem(CTR_KEY, JSON.stringify(c)); } catch (e) {}
          var log = readLog().filter(function (r) {
            var s = seqOf(r.no, fy);
            return s === 0 || s < dbSeq;
          });
          try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); } catch (e) {}
        }
        if (P.proformaNo !== data.nextNo) {
          P.proformaNo = data.nextNo;
          persist();
          syncForm();
          if (isActive()) render();
        }
      }
    } catch (e) {}
  }

  /* ---------- Independent MongoDB CRUD (`proforma_invoices`) ---------- */
  async function saveToMongoDb(silent) {
    var c = compute();
    var isEdit = !!(P.recId || (P.recNo && P.recNo === P.proformaNo));

    var payload = {
      _id: P.recId || undefined,
      isEdit: isEdit,
      proformaNo: P.proformaNo,
      dateOfInvoice: P.dateOfInvoice,
      payStatus: P.payStatus,
      from: {
        name: P.fromName,
        address: P.fromAddress,
        gstin: P.fromGstin,
        contact: P.fromContact,
        mobile: P.mobile,
        email: P.email,
        state: P.fromState,
        stateCode: P.fromStateCode
      },
      billTo: {
        name: P.billName,
        address: P.billAddress,
        gstin: P.billGstin,
        contact: P.billContact,
        state: P.billState,
        stateCode: P.billStateCode
      },
      contactInfo: {
        mobile: P.mobile,
        email: P.email
      },
      bankDetails: {
        accountName: P.bankAccountName,
        accountNo: P.bankAccountNo,
        ifscCode: P.bankIfscCode,
        bankName: P.bankName
      },
      items: c.rows.map(function (r) {
        return {
          sno: r.sno,
          desc: r.it.desc || "",
          hsn: r.it.hsn || "",
          amount: r.amount,
          taxable: r.taxable,
          gst: r.gst,
          cgstRate: r.cgstRate,
          cgstAmount: r.cgstAmount,
          sgstRate: r.sgstRate,
          sgstAmount: r.sgstAmount,
          totalAmount: r.totalAmount
        };
      }),
      freight: c.freight,
      roundMode: P.roundMode,
      terms: P.terms,
      orientation: P.orientation,
      totals: {
        subTotal: c.sum.amount,
        totalTaxable: c.sum.taxable,
        cgstTotal: c.sum.cgst,
        sgstTotal: c.sum.sgst,
        grossTotal: c.gross,
        roundOff: c.round,
        grandTotal: c.grand,
        grandTotalWords: amountWords(c.grand)
      },
      rawFormState: P
    };

    try {
      var res = await fetch(window.apiUrl("/api/proforma-invoices"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      var data = await res.json();
      if (data && data.success && data.data) {
        P.recId = data.data._id || P.recId;
        P.proformaNo = data.data.proformaNo || P.proformaNo;
        P.recNo = P.proformaNo;
        upsertLog({ no: P.proformaNo, dateOfInvoice: P.dateOfInvoice, total: c.grand });
        bumpCounter(P.proformaNo);
        persist();
        syncForm();
        if (isActive()) render();
        updateEditModeUI();

        if (!silent) {
          setMsg("✓ Invoice " + P.proformaNo + (isEdit ? " updated in proforma_invoices!" : " saved to proforma_invoices!"), false);
        }
        var btn = $("#btnSaveDb");
        if (btn) {
          btn.textContent = isEdit ? "💾 Updated ✓" : "💾 Saved ✓";
          btn.classList.add("ok");
          setTimeout(function () {
            btn.classList.remove("ok");
            updateEditModeUI();
          }, 3000);
        }
        return true;
      } else {
        if (!silent) setMsg("Invoice DB: " + ((data && data.message) || "Could not save"), true);
        return false;
      }
    } catch (e) {
      if (!silent) setMsg("Backend offline: Invoice saved locally on device.", false);
      return false;
    }
  }

  async function recordAndPrint() {
    saveToMongoDb(true);
    upsertLog({ no: P.proformaNo, dateOfInvoice: P.dateOfInvoice, total: compute().grand });
    bumpCounter(P.proformaNo);
    persist();
    setMsg("Invoice " + P.proformaNo + " prepared for PDF/Print.", false);
    window.print();
  }

  function startNew(skipConfirm) {
    if (!skipConfirm && !confirm("Start a new Invoice? Your company & bank details will be kept.")) return;
    var d = defaults();
    d.fromName = P.fromName;
    d.fromAddress = P.fromAddress;
    d.fromGstin = P.fromGstin;
    d.fromContact = P.fromContact;
    d.mobile = P.mobile;
    d.email = P.email;
    d.fromState = P.fromState;
    d.fromStateCode = P.fromStateCode;
    d.bankAccountName = P.bankAccountName;
    d.bankAccountNo = P.bankAccountNo;
    d.bankIfscCode = P.bankIfscCode;
    d.bankName = P.bankName;
    d.terms = P.terms;
    d.orientation = P.orientation;

    P = d;
    P.recId = "";
    P.recNo = "";
    P.proformaNo = nextProformaNo();
    persist();
    syncForm();
    renderItems();
    if (isActive()) render();
    updateEditModeUI();
    syncNextNoFromDb();
  }

  function stateFromDbDoc(doc) {
    var base = defaults();
    if (doc.rawFormState && typeof doc.rawFormState === "object") {
      base = Object.assign(base, doc.rawFormState);
    }
    base.recId = doc._id || base.recId || "";
    base.proformaNo = doc.proformaNo || base.proformaNo || "";
    base.recNo = base.proformaNo;
    delete base.date;
    if (doc.dateOfInvoice !== undefined) base.dateOfInvoice = doc.dateOfInvoice;
    else if (doc.date) base.dateOfInvoice = doc.date;
    if (doc.payStatus !== undefined) base.payStatus = doc.payStatus;

    if (doc.from) {
      if (doc.from.name !== undefined) base.fromName = doc.from.name;
      if (doc.from.address !== undefined) base.fromAddress = doc.from.address;
      if (doc.from.gstin !== undefined) base.fromGstin = doc.from.gstin;
      if (doc.from.contact !== undefined) base.fromContact = doc.from.contact;
      if (doc.from.mobile !== undefined) base.mobile = doc.from.mobile;
      if (doc.from.email !== undefined) base.email = doc.from.email;
      if (doc.from.state !== undefined) base.fromState = doc.from.state;
      if (doc.from.stateCode !== undefined) base.fromStateCode = doc.from.stateCode;
    }
    if (doc.contactInfo) {
      if (doc.contactInfo.mobile) base.mobile = doc.contactInfo.mobile;
      if (doc.contactInfo.email) base.email = doc.contactInfo.email;
    }
    if (doc.billTo) {
      if (doc.billTo.name !== undefined) base.billName = doc.billTo.name;
      if (doc.billTo.address !== undefined) base.billAddress = doc.billTo.address;
      if (doc.billTo.gstin !== undefined) base.billGstin = doc.billTo.gstin;
      if (doc.billTo.contact !== undefined) base.billContact = doc.billTo.contact;
      if (doc.billTo.state !== undefined) base.billState = doc.billTo.state;
      if (doc.billTo.stateCode !== undefined) base.billStateCode = doc.billTo.stateCode;
    }
    if (doc.bankDetails) {
      if (doc.bankDetails.accountName) base.bankAccountName = doc.bankDetails.accountName;
      if (doc.bankDetails.accountNo) base.bankAccountNo = doc.bankDetails.accountNo;
      if (doc.bankDetails.ifscCode) base.bankIfscCode = doc.bankDetails.ifscCode;
      if (doc.bankDetails.bankName) base.bankName = doc.bankDetails.bankName;
    }
    if (doc.freight !== undefined) base.freight = doc.freight;
    if (doc.roundMode !== undefined) base.roundMode = doc.roundMode;
    if (doc.terms !== undefined) base.terms = doc.terms;
    if (doc.orientation !== undefined) base.orientation = doc.orientation;

    if (Array.isArray(doc.items) && doc.items.length) {
      base.items = doc.items.map(function (it) {
        return {
          desc: it.desc || "",
          hsn: it.hsn || "",
          amount: it.amount != null ? it.amount : 0,
          gst: it.gst != null ? it.gst : 18
        };
      });
    }
    if (!base.items || !base.items.length) base.items = [blankItem()];
    return base;
  }

  function loadIntoEditor(doc) {
    P = stateFromDbDoc(doc);
    persist();
    if (window.__invoice && window.__invoice.activateMode) {
      window.__invoice.activateMode("proforma");
    }
    syncForm();
    renderItems();
    render();
    updateEditModeUI();
    var modal = $("#prevBillsModal");
    if (modal) modal.style.display = "none";
    setMsg("Loaded Invoice " + P.proformaNo + " from proforma_invoices.", false);
  }

  function activate() {
    syncForm();
    renderItems();
    render();
    updateEditModeUI();
    syncNextNoFromDb();
  }

  // Initialize form bindings on load
  bindFormEvents();
  syncForm();
  renderItems();

  window.ProformaApp = {
    activate: activate,
    render: render,
    compute: compute,
    saveToMongoDb: saveToMongoDb,
    recordAndPrint: recordAndPrint,
    startNew: startNew,
    loadIntoEditor: loadIntoEditor,
    updateEditModeUI: updateEditModeUI,
    syncNextNoFromDb: syncNextNoFromDb,
    state: function () { return P; },
    clearActiveRec: function (proformaNo) {
      var fy = fyOf();
      var log = readLog().filter(function (r) { return String(r.no).toUpperCase() !== String(proformaNo).toUpperCase(); });
      try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); } catch (e) {}
      var c = readCtr();
      var hi = 0;
      log.forEach(function (r) { hi = Math.max(hi, seqOf(r.no, fy)); });
      c[fy] = hi;
      try { localStorage.setItem(CTR_KEY, JSON.stringify(c)); } catch (e) {}

      if (P.recNo === proformaNo) {
        P.recNo = "";
        P.recId = "";
        persist();
        updateEditModeUI();
      }
      syncNextNoFromDb();
    }
  };
})();
