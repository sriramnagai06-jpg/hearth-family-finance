(() => {
  "use strict";

  const STORAGE_KEY = "hearth-family-finance-v1";
  const CATEGORIES = [
    "Groceries", "Vegetables", "Fruits", "Milk", "Electricity", "Water", "Gas", "Internet",
    "Rent", "Medical", "Cleaning Products", "Kitchen Products", "Furniture", "Electronics",
    "Personal Care", "Salary", "Transportation", "Other Expenses"
  ];
  const PAYMENT_METHODS = ["Cash", "UPI", "Card", "Bank"];
  const UNITS = ["piece", "kg", "litre", "packet"];
  const ACCOUNT_TABS = ["Journal", "Ledger", "Trial Balance", "Trading Account", "Profit & Loss", "Balance Sheet", "Cash Flow", "Fund Flow"];
  const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
  const today = new Date().toISOString().slice(0, 10);
  let page = "dashboard";
  let accountTab = "Journal";
  let transactionTypeFilter = "all";
  let transactionSearch = "";
  let reportPeriod = "month";
  let reportCategory = "all";
  let state = loadState();

  function initialState() {
    return {
      version: 1,
      transactions: [],
      purchases: [],
      products: [],
      settings: { monthlyBudget: 0, openingCash: 0, openingBank: 0, openingCapital: 0, openingStock: 0, openingWorkingCapital: 0, additionalCapital: 0, drawings: 0, liabilities: 0 },
      processedFiles: []
    };
  }
  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return initialState();
      const parsed = JSON.parse(saved);
      return { ...initialState(), ...parsed, settings: { ...initialState().settings, ...(parsed.settings || {}) } };
    } catch (error) {
      console.error("Could not load saved finance data.", error);
      return initialState();
    }
  }
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      console.error("Could not save finance data.", error);
      toast("Could not save. Storage may be full; download a backup and remove large receipts.", true);
      return false;
    }
  }
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }
  function money(value) { return INR.format(Number(value) || 0); }
  function num(value) { const result = Number(value); return Number.isFinite(result) ? result : 0; }
  function totalTransactions(kind = null, start = "", end = "") {
    return state.transactions.filter(item => (!kind || item.type === kind) && (!start || item.date >= start) && (!end || item.date <= end))
      .reduce((sum, item) => sum + num(item.amount), 0);
  }
  function monthRange(date = new Date()) {
    const y = date.getFullYear(), m = date.getMonth();
    return [`${y}-${String(m + 1).padStart(2, "0")}-01`, `${y}-${String(m + 1).padStart(2, "0")}-${new Date(y, m + 1, 0).getDate()}`];
  }
  function monthTransactions() {
    const [start, end] = monthRange();
    return state.transactions.filter(item => item.date >= start && item.date <= end);
  }
  function fmtDate(date) {
    if (!date) return "—";
    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }
  function toast(message, error = false) {
    const root = document.getElementById("toast-root");
    const element = document.createElement("div");
    element.className = `toast${error ? " error" : ""}`;
    element.textContent = message;
    root.appendChild(element);
    setTimeout(() => element.remove(), 3900);
  }
  function setPage(next) {
    page = next;
    document.querySelectorAll(".nav-item[data-page]").forEach(button => button.classList.toggle("active", button.dataset.page === page));
    document.getElementById("current-page").textContent = ({ dashboard: "Overview", transactions: "Income & expenses", purchases: "Purchases & stock", accounting: "Accounting", reports: "Reports" })[page];
    document.getElementById("sidebar").classList.remove("open");
    render();
  }
  function pageHeader(eyebrow, title, subtitle, actions = "") {
    return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p class="subtitle">${subtitle}</p></div><div class="heading-actions">${actions}</div></div>`;
  }
  function statCard(label, value, note, icon, positive = false) {
    return `<article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-foot${positive ? " positive" : ""}">${note}</div></article>`;
  }
  function transactionTitle(item) { return item.name || item.description || (item.type === "income" ? "Income" : "Expense"); }
  function recentTransactionMarkup(items) {
    if (!items.length) return `<div class="empty-state"><span>⌁</span>No transactions yet. Add your first income or expense.</div>`;
    return `<div class="activity-list">${items.slice(0, 6).map(item => `<div class="activity-item"><span class="category-dot">${item.type === "income" ? "↗" : "↘"}</span><div class="activity-description"><strong>${esc(transactionTitle(item))}</strong><small>${esc(item.category || (item.type === "income" ? item.source : "Expense"))} · ${fmtDate(item.date)}</small></div><span class="amount ${item.type}">${item.type === "income" ? "+" : "−"}${money(item.amount)}</span></div>`).join("")}</div>`;
  }
  function dashboard() {
    const month = monthTransactions();
    const income = month.filter(x => x.type === "income").reduce((s, x) => s + num(x.amount), 0);
    const expenses = month.filter(x => x.type === "expense").reduce((s, x) => s + num(x.amount), 0);
    const budget = num(state.settings.monthlyBudget), remaining = budget - expenses;
    const stockValue = inventoryValue();
    const cashBalance = assetBalance("Cash") + assetBalance("Bank");
    const usedPercent = budget > 0 ? Math.min(100, Math.max(0, expenses / budget * 100)) : 0;
    const actions = `<select class="select period-select" id="dashboard-month"><option value="this">This month</option><option value="all">All time</option></select>`;
    return `${pageHeader("YOUR FINANCES AT A GLANCE", "Good things add up.", "A clear picture of your family’s finances, all in one place.", actions)}
      <section class="stats-grid">
        ${statCard("Income this month", money(income), `${month.filter(x => x.type === "income").length} recorded entries`, "↗", true)}
        ${statCard("Home expenses", money(expenses), `${month.filter(x => x.type === "expense").length} recorded entries`, "↘")}
        ${statCard("Monthly savings", money(income - expenses), income >= expenses ? "Income minus monthly expenses" : "Expenses are above income", "✳", income >= expenses)}
        ${statCard("Available balance", money(cashBalance), "Cash and bank balances", "◉")}
      </section>
      <section class="dashboard-grid">
        <article class="panel"><div class="panel-header"><div><h2 class="panel-title">Cash flow</h2><p class="panel-subtitle">Income and spending over the last 6 months</p></div><span class="tag">INR</span></div><div class="chart-wrap"><canvas id="cash-chart" aria-label="Monthly income and expense chart"></canvas></div></article>
        <article class="panel budget-panel"><div class="panel-header"><div><h2 class="panel-title">Monthly budget</h2><p class="panel-subtitle">Keep your spending on track</p></div><button class="link-button" data-action="settings">Edit</button></div><div class="budget-amount">${money(budget)}</div><div class="budget-meta">${money(expenses)} spent this month</div><div class="progress-track"><div class="progress-fill" style="width:${usedPercent}%"></div></div><div class="progress-label"><span>${usedPercent.toFixed(0)}% used</span><span>${money(remaining)} left</span></div><div class="budget-note">${budget ? (remaining >= 0 ? `You have ${money(remaining)} left in your budget this month.` : `You are ${money(Math.abs(remaining))} over your monthly budget.`) : "Set a monthly budget to keep an eye on spending."}</div></article>
      </section>
      <section class="lower-grid">
        <article class="panel"><div class="panel-header"><div><h2 class="panel-title">Recent activity</h2><p class="panel-subtitle">Your latest income and expenses</p></div><button class="link-button" data-page="transactions">View all →</button></div>${recentTransactionMarkup([...state.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6))}</article>
        <article class="panel"><div class="panel-header"><div><h2 class="panel-title">Quick actions</h2><p class="panel-subtitle">Keep things up to date</p></div></div><div class="quick-grid"><button class="quick-action" data-action="add-income"><span>＋</span><strong>Add income</strong></button><button class="quick-action" data-action="add-expense"><span>－</span><strong>Add expense</strong></button><button class="quick-action" data-action="add-purchase"><span>▤</span><strong>Record purchase</strong></button><button class="quick-action" data-action="upload-expense"><span>⇧</span><strong>Scan a bill</strong></button></div></article>
      </section>`;
  }
  function transactionRows(items) {
    if (!items.length) return `<tr><td colspan="7"><div class="empty-state">No matching transactions yet.</div></td></tr>`;
    return items.map(item => `<tr><td>${fmtDate(item.date)}</td><td><strong>${esc(transactionTitle(item))}</strong>${item.receiptData ? ` <a class="receipt-link" href="${item.receiptData}" download="${esc(item.receiptName || "receipt")}">↗ receipt</a>` : ""}</td><td>${esc(item.type === "income" ? (item.source || "Income") : (item.category || "Other Expenses"))}</td><td>${esc(item.type === "income" ? (item.source || "—") : (item.shop || "—"))}</td><td><span class="tag ${item.type === "income" ? "" : "neutral"}">${item.type === "income" ? "Income" : "Expense"}</span></td><td class="amount ${item.type}">${item.type === "income" ? "+" : "−"}${money(item.amount)}</td><td><div class="row-actions"><button class="mini-action" data-action="edit-transaction" data-id="${esc(item.id)}">Edit</button><button class="mini-action delete" data-action="delete-transaction" data-id="${esc(item.id)}">Delete</button></div></td></tr>`).join("");
  }
  function transactionsPage() {
    const items = [...state.transactions].filter(item => transactionTypeFilter === "all" || item.type === transactionTypeFilter)
      .filter(item => [transactionTitle(item), item.category, item.source, item.shop, item.description].join(" ").toLowerCase().includes(transactionSearch.toLowerCase()))
      .sort((a, b) => b.date.localeCompare(a.date));
    const actions = `<button class="button button-secondary button-small" data-action="upload-income">⇧ Income image</button><button class="button button-secondary button-small" data-action="upload-expense">⇧ Expense image</button><button class="button button-primary button-small" data-action="add-income">＋ Add income</button><button class="button button-primary button-small" data-action="add-expense">＋ Add expense</button>`;
    return `${pageHeader("MONEY IN, MONEY OUT", "Income & expenses", "Track household money and keep the supporting receipts together.", actions)}
      <div class="stats-grid">
        ${statCard("All-time income", money(totalTransactions("income")), "Approved income entries", "↗", true)}
        ${statCard("All-time expenses", money(totalTransactions("expense")), "Approved expense entries", "↘")}
        ${statCard("This month", money(totalTransactions("income", ...monthRange()) - totalTransactions("expense", ...monthRange())), "Net income after expenses", "✳")}
        ${statCard("Transactions", String(state.transactions.length), "All recorded entries", "▤")}
      </div>
      <section class="table-panel"><div class="table-toolbar"><div><h2 class="panel-title">Transactions</h2><p class="panel-subtitle">Each saved entry updates accounting reports automatically</p></div><div class="table-tools"><input id="transaction-search" class="input search-input" placeholder="Search transactions" value="${esc(transactionSearch)}" /><button class="button button-secondary button-small" data-action="export-csv">Export CSV</button></div></div>
      <div class="filters-row"><select class="select" id="transaction-filter"><option value="all" ${transactionTypeFilter === "all" ? "selected" : ""}>All transactions</option><option value="income" ${transactionTypeFilter === "income" ? "selected" : ""}>Income</option><option value="expense" ${transactionTypeFilter === "expense" ? "selected" : ""}>Expenses</option></select><span class="panel-subtitle">${items.length} entries</span></div>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th>Name</th><th>Category / source</th><th>Shop / source</th><th>Type</th><th>Amount</th><th></th></tr></thead><tbody>${transactionRows(items)}</tbody></table></div></section>`;
  }
  function inventoryValue() {
    return state.purchases.reduce((sum, item) => {
      const used = state.products.filter(p => p.name.toLowerCase() === String(item.product).toLowerCase()).reduce((s, p) => s + num(p.usedQuantity), 0);
      const purchased = num(item.quantity);
      const remaining = Math.max(0, purchased - used);
      return sum + remaining * num(item.rate);
    }, 0);
  }
  function purchaseRows() {
    if (!state.purchases.length) return `<tr><td colspan="9"><div class="empty-state">No purchases recorded. Add a product purchase to get started.</div></td></tr>`;
    return [...state.purchases].sort((a, b) => b.date.localeCompare(a.date)).map(item => {
      const used = state.products.filter(p => p.name.toLowerCase() === String(item.product).toLowerCase()).reduce((s, p) => s + num(p.usedQuantity), 0);
      const remaining = Math.max(0, num(item.quantity) - used);
      return `<tr><td>${fmtDate(item.date)}</td><td><strong>${esc(item.product)}</strong><small class="table-muted">${esc(item.brand || "")}</small></td><td>${esc(item.shop || item.supplier || "—")}</td><td>${num(item.quantity)} ${esc(item.unit || "piece")}</td><td>${money(item.rate)}</td><td>${money(item.total)}</td><td>${remaining} ${esc(item.unit || "piece")}</td><td><span class="tag ${remaining < 2 ? "warning" : ""}">${remaining < 2 ? "Low stock" : "In stock"}</span></td><td><div class="row-actions"><button class="mini-action" data-action="edit-purchase" data-id="${esc(item.id)}">Edit</button><button class="mini-action delete" data-action="delete-purchase" data-id="${esc(item.id)}">Delete</button></div></td></tr>`;
    }).join("");
  }
  function productsRows() {
    if (!state.products.length) return `<tr><td colspan="7"><div class="empty-state">No product details saved. Add product information to track usage and warranty.</div></td></tr>`;
    return state.products.map(product => {
      const purchased = state.purchases.filter(p => p.product.toLowerCase() === product.name.toLowerCase()).reduce((s, p) => s + num(p.quantity), 0);
      const remaining = Math.max(0, purchased - num(product.usedQuantity));
      return `<tr><td><strong>${esc(product.name)}</strong></td><td>${esc(product.category || "—")}</td><td>${esc(product.brand || "—")}</td><td>${purchased} ${esc(product.unit || "piece")}</td><td><input aria-label="Used quantity for ${esc(product.name)}" class="input used-input" data-id="${esc(product.id)}" type="number" min="0" max="${purchased}" step="any" value="${num(product.usedQuantity)}" style="width:76px;min-height:28px" /></td><td>${remaining} ${esc(product.unit || "piece")}</td><td>${esc(product.warranty || "—")}</td><td><div class="row-actions"><button class="mini-action" data-action="edit-product" data-id="${esc(product.id)}">Edit</button><button class="mini-action delete" data-action="delete-product" data-id="${esc(product.id)}">Delete</button></div></td></tr>`;
    }).join("");
  }
  function purchasesPage() {
    const actions = `<button class="button button-secondary button-small" data-action="add-product">＋ Product details</button><button class="button button-primary button-small" data-action="add-purchase">＋ Add purchase</button>`;
    const low = state.purchases.filter(p => {
      const used = state.products.filter(x => x.name.toLowerCase() === p.product.toLowerCase()).reduce((s, x) => s + num(x.usedQuantity), 0);
      return num(p.quantity) - used <= 2;
    }).length;
    return `${pageHeader("HOME INVENTORY", "Purchases & stock", "Track what comes into your home and what’s still on the shelf.", actions)}
      <div class="inventory-cards"><div class="inventory-stat"><span>Purchase records</span><strong>${state.purchases.length}</strong></div><div class="inventory-stat"><span>Stock value</span><strong>${money(inventoryValue())}</strong></div><div class="inventory-stat"><span>Low-stock alerts</span><strong>${low}</strong></div></div>
      <section class="table-panel"><div class="table-toolbar"><div><h2 class="panel-title">Purchase register</h2><p class="panel-subtitle">Invoice, supplier, purchase price and remaining quantity</p></div><div class="table-tools"><button class="button button-secondary button-small" data-action="export-purchases">Export CSV</button></div></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Product</th><th>Shop / supplier</th><th>Quantity</th><th>Rate</th><th>Total</th><th>Remaining</th><th>Stock</th><th></th></tr></thead><tbody>${purchaseRows()}</tbody></table></div></section>
      <section class="table-panel section-spacer"><div class="table-toolbar"><div><h2 class="panel-title">Product details &amp; stock usage</h2><p class="panel-subtitle">Add opening quantity, brand and warranty; update used quantity as needed</p></div></div><div class="table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>Brand</th><th>Purchased</th><th>Used quantity</th><th>Remaining</th><th>Warranty</th><th></th></tr></thead><tbody>${productsRows()}</tbody></table></div></section>`;
  }
  function accountEntries() {
    const entries = [];
    for (const item of state.transactions) {
      const cashAccount = item.payment === "Cash" ? "Cash" : "Bank";
      if (item.type === "income") {
        entries.push({ date: item.date, voucher: item.voucher || `INC-${item.id.slice(-5)}`, particulars: item.name, account: cashAccount, debit: num(item.amount), credit: 0, narration: item.description || "Income received" });
        entries.push({ date: item.date, voucher: item.voucher || `INC-${item.id.slice(-5)}`, particulars: item.name, account: item.source || "Income", debit: 0, credit: num(item.amount), narration: item.description || "Income received" });
      } else {
        entries.push({ date: item.date, voucher: item.voucher || `EXP-${item.id.slice(-5)}`, particulars: item.name, account: item.category || "Other Expenses", debit: num(item.amount), credit: 0, narration: item.description || "Home expense" });
        entries.push({ date: item.date, voucher: item.voucher || `EXP-${item.id.slice(-5)}`, particulars: item.name, account: cashAccount, debit: 0, credit: num(item.amount), narration: item.description || "Home expense" });
      }
    }
    for (const item of state.purchases) {
      const cashAccount = item.payment === "Cash" ? "Cash" : "Bank";
      const amount = num(item.total);
      entries.push({ date: item.date, voucher: item.invoice || `PUR-${item.id.slice(-5)}`, particulars: item.product, account: "Stock", debit: amount, credit: 0, narration: `Purchase from ${item.supplier || item.shop || "supplier"}` });
      entries.push({ date: item.date, voucher: item.invoice || `PUR-${item.id.slice(-5)}`, particulars: item.product, account: cashAccount, debit: 0, credit: amount, narration: `Purchase from ${item.supplier || item.shop || "supplier"}` });
    }
    return entries.sort((a, b) => a.date.localeCompare(b.date) || a.voucher.localeCompare(b.voucher));
  }
  function ledgerBalances() {
    const ledger = {};
    for (const entry of accountEntries()) {
      ledger[entry.account] ||= { debit: 0, credit: 0, rows: [] };
      ledger[entry.account].debit += entry.debit;
      ledger[entry.account].credit += entry.credit;
      ledger[entry.account].rows.push(entry);
    }
    const stock = inventoryValue();
    ledger.Stock ||= { debit: 0, credit: 0, rows: [] };
    const purchaseTotal = state.purchases.reduce((sum, p) => sum + num(p.total), 0);
    const usedValue = Math.max(0, purchaseTotal - stock);
    if (usedValue > 0) { ledger.Stock.credit += usedValue; ledger["Cost of Goods Used"] = { debit: usedValue, credit: 0, rows: [] }; }
    if (num(state.settings.openingCash) > 0) ledger.Cash = { ...(ledger.Cash || { debit: 0, credit: 0, rows: [] }), debit: (ledger.Cash?.debit || 0) + num(state.settings.openingCash) };
    if (num(state.settings.openingBank) > 0) ledger.Bank = { ...(ledger.Bank || { debit: 0, credit: 0, rows: [] }), debit: (ledger.Bank?.debit || 0) + num(state.settings.openingBank) };
    if (num(state.settings.openingStock) > 0) ledger.Stock.debit += num(state.settings.openingStock);
    if (num(state.settings.openingCapital) > 0) ledger.Capital = { debit: 0, credit: num(state.settings.openingCapital), rows: [] };
    return ledger;
  }
  function accountDebitCredit() {
    const ledgers = ledgerBalances(), result = [];
    for (const [name, values] of Object.entries(ledgers)) {
      const balance = values.debit - values.credit;
      if (Math.abs(balance) > .005) result.push({ name, debit: Math.max(0, balance), credit: Math.max(0, -balance) });
    }
    return result.sort((a, b) => a.name.localeCompare(b.name));
  }
  function assetBalance(account) {
    const data = ledgerBalances()[account];
    return data ? data.debit - data.credit : 0;
  }
  function sumByType(type) { return state.transactions.filter(x => x.type === type).reduce((sum, x) => sum + num(x.amount), 0); }
  function accountTable(tab) {
    const entries = accountEntries();
    if (tab === "Journal") {
      return `<div class="table-panel"><div class="table-toolbar"><div><h2 class="panel-title">Journal entries</h2><p class="panel-subtitle">Double-entry entries generated from saved transactions and purchases</p></div><button class="button button-secondary button-small" data-action="export-journal">Export CSV</button></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Voucher</th><th>Particulars</th><th>Ledger account</th><th>Debit</th><th>Credit</th><th>Narration</th></tr></thead><tbody>${entries.length ? entries.map(e => `<tr><td>${fmtDate(e.date)}</td><td>${esc(e.voucher)}</td><td>${esc(e.particulars)}</td><td><strong>${esc(e.account)}</strong></td><td>${e.debit ? money(e.debit) : "—"}</td><td>${e.credit ? money(e.credit) : "—"}</td><td>${esc(e.narration)}</td></tr>`).join("") : `<tr><td colspan="7"><div class="empty-state">Journal entries will appear when you approve an income, expense or purchase.</div></td></tr>`}</tbody></table></div></div>`;
    }
    if (tab === "Ledger") {
      const ledgers = ledgerBalances();
      const rows = Object.entries(ledgers).sort(([a], [b]) => a.localeCompare(b));
      return `<div class="table-panel"><div class="table-toolbar"><div><h2 class="panel-title">Ledger accounts</h2><p class="panel-subtitle">Account-wise balance from all recorded double entries</p></div></div><div class="table-wrap"><table><thead><tr><th>Ledger account</th><th>Debit transactions</th><th>Credit transactions</th><th>Closing balance</th></tr></thead><tbody>${rows.length ? rows.map(([name, value]) => `<tr><td><strong>${esc(name)}</strong></td><td>${money(value.debit)}</td><td>${money(value.credit)}</td><td class="amount">${money(value.debit - value.credit)}</td></tr>`).join("") : `<tr><td colspan="4"><div class="empty-state">Ledger accounts will appear after your first entry.</div></td></tr>`}</tbody></table></div></div>`;
    }
    if (tab === "Trial Balance") {
      const rows = accountDebitCredit();
      const debit = rows.reduce((s, row) => s + row.debit, 0), credit = rows.reduce((s, row) => s + row.credit, 0);
      return `<div class="table-panel"><div class="table-toolbar"><div><h2 class="panel-title">Trial balance</h2><p class="panel-subtitle">Ledger balances as of today</p></div></div><div class="table-wrap"><table><thead><tr><th>Account name</th><th>Debit amount</th><th>Credit amount</th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr><td><strong>${esc(row.name)}</strong></td><td>${row.debit ? money(row.debit) : "—"}</td><td>${row.credit ? money(row.credit) : "—"}</td></tr>`).join("") : `<tr><td colspan="3"><div class="empty-state">Trial balance is ready for your first transaction.</div></td></tr>`}<tr class="total-row"><td><strong>Total</strong></td><td><strong>${money(debit)}</strong></td><td><strong>${money(credit)}</strong></td></tr></tbody></table></div><div class="balance-banner ${Math.abs(debit - credit) > .01 ? "unbalanced" : ""}"><span>${Math.abs(debit - credit) > .01 ? "Difference" : "Debit and credit totals"}</span><strong>${money(Math.abs(debit - credit))} ${Math.abs(debit - credit) > .01 ? "· Review opening balances" : "· Balanced"}</strong></div></div>`;
    }
    if (tab === "Trading Account") {
      const opening = num(state.settings.openingStock), purchases = state.purchases.reduce((s, p) => s + num(p.total), 0);
      const sales = state.transactions.filter(t => t.type === "income" && /sale/i.test(`${t.category} ${t.name} ${t.source}`)).reduce((s, t) => s + num(t.amount), 0);
      const closing = inventoryValue(), directExpenses = state.transactions.filter(t => t.type === "expense" && /transport|freight|direct/i.test(t.category)).reduce((s, t) => s + num(t.amount), 0);
      const gross = sales + closing - opening - purchases - directExpenses;
      return `<div class="statement-grid"><div class="panel"><div class="panel-header"><h2 class="panel-title">Trading account</h2><span class="tag">Period to date</span></div>${statementRow("Sales", money(sales))}${statementRow("Less: sales returns", money(0))}${statementRow("Opening stock", money(opening))}${statementRow("Purchases", money(purchases))}${statementRow("Direct expenses", money(directExpenses))}${statementRow("Less: closing stock", money(closing))}<div class="statement-row total"><span>${gross >= 0 ? "Gross profit" : "Gross loss"}</span><strong>${money(Math.abs(gross))}</strong></div><p class="panel-subtitle footer-spacer">Sales are transactions with a sales-related name or source. No sales have been assumed.</p></div><div class="panel"><div class="panel-header"><h2 class="panel-title">Inventory valuation</h2></div>${statementRow("Opening stock", money(opening))}${statementRow("Purchase value", money(purchases))}${statementRow("Current stock value", money(closing))}${statementRow("Estimated cost of stock used", money(Math.max(0, purchases + opening - closing)))}</div></div>`;
    }
    if (tab === "Profit & Loss") {
      const income = sumByType("income"), expenses = sumByType("expense"), usedCost = Math.max(0, state.purchases.reduce((s, p) => s + num(p.total), 0) - inventoryValue());
      const net = income - expenses - usedCost;
      const categories = {};
      state.transactions.filter(t => t.type === "expense").forEach(t => { categories[t.category || "Other Expenses"] = (categories[t.category || "Other Expenses"] || 0) + num(t.amount); });
      return `<div class="statement-grid"><div class="panel"><div class="panel-header"><h2 class="panel-title">Profit &amp; loss account</h2><span class="tag">Period to date</span></div>${statementRow("Income", money(income))}${statementRow("Less: expenses", money(expenses))}${statementRow("Less: cost of goods used", money(usedCost))}<div class="statement-row total"><span>${net >= 0 ? "Net profit" : "Net loss"}</span><strong>${money(Math.abs(net))}</strong></div></div><div class="panel"><div class="panel-header"><h2 class="panel-title">Expenses by category</h2></div>${Object.keys(categories).length ? Object.entries(categories).sort((a, b) => b[1] - a[1]).map(([category, amount]) => statementRow(category, money(amount))).join("") : `<div class="empty-state">No expenses recorded.</div>`}</div></div>`;
    }
    if (tab === "Balance Sheet") {
      const cash = assetBalance("Cash"), bank = assetBalance("Bank"), stock = inventoryValue() + num(state.settings.openingStock);
      const otherAssets = 0, liabilities = num(state.settings.liabilities);
      const net = sumByType("income") - sumByType("expense") - Math.max(0, state.purchases.reduce((s, p) => s + num(p.total), 0) - inventoryValue());
      const capital = num(state.settings.openingCapital) + num(state.settings.additionalCapital) + net - num(state.settings.drawings);
      const assets = cash + bank + stock + otherAssets;
      const lAndC = liabilities + capital;
      return `<div class="statement-grid"><div class="panel"><div class="panel-header"><h2 class="panel-title">Assets</h2></div>${statementRow("Cash", money(cash))}${statementRow("Bank balance", money(bank))}${statementRow("Stock", money(stock))}${statementRow("Furniture & equipment", money(0))}${statementRow("Investments & debtors", money(0))}<div class="statement-row total"><span>Total assets</span><strong>${money(assets)}</strong></div></div><div class="panel"><div class="panel-header"><h2 class="panel-title">Liabilities &amp; capital</h2></div>${statementRow("Creditors, loans & outstanding expenses", money(liabilities))}${statementRow("Opening capital", money(num(state.settings.openingCapital)))}${statementRow("Additional capital", money(num(state.settings.additionalCapital)))}${statementRow("Current net profit / (loss)", money(net))}${statementRow("Drawings", `(${money(num(state.settings.drawings))})`)}<div class="statement-row total"><span>Total liabilities &amp; capital</span><strong>${money(lAndC)}</strong></div></div></div><div class="balance-banner ${Math.abs(assets - lAndC) > .01 ? "unbalanced" : ""}"><span>Balance check · Assets = Liabilities + Capital</span><strong>${Math.abs(assets - lAndC) < .01 ? "Balanced" : `Difference ${money(assets - lAndC)}`}</strong></div><p class="panel-subtitle footer-spacer">Enter opening balances and liabilities under Budget &amp; settings. Unentered assets and liabilities are shown as ₹0.</p>`;
    }
    if (tab === "Cash Flow") {
      const opening = num(state.settings.openingCash) + num(state.settings.openingBank);
      const operatingIn = sumByType("income");
      const operatingOut = sumByType("expense") + state.purchases.reduce((s, p) => s + num(p.total), 0);
      const financing = num(state.settings.additionalCapital) - num(state.settings.drawings);
      const closing = opening + operatingIn - operatingOut + financing;
      return `<div class="statement-grid"><div class="panel"><div class="panel-header"><h2 class="panel-title">Cash flow statement</h2><span class="tag">Period to date</span></div>${statementRow("Opening cash & bank", money(opening))}${statementRow("Operating inflows", money(operatingIn))}${statementRow("Operating outflows", money(operatingOut))}${statementRow("Investing activities", money(0))}${statementRow("Financing activities", money(financing))}<div class="statement-row total"><span>Closing cash flow balance</span><strong>${money(closing)}</strong></div></div><div class="panel"><div class="panel-header"><h2 class="panel-title">Cash movement</h2></div>${statementRow("Cash inflow", money(operatingIn + Math.max(0, financing)))}${statementRow("Cash outflow", money(operatingOut + Math.max(0, -financing)))}${statementRow("Net movement", money(operatingIn - operatingOut + financing))}<p class="panel-subtitle footer-spacer">Transactions are treated as cash or bank movements based on the selected payment method. Non-cash adjustments are not inferred.</p></div></div>`;
    }
    if (tab === "Fund Flow") {
      const opening = num(state.settings.openingWorkingCapital);
      const currentAssets = assetBalance("Cash") + assetBalance("Bank") + inventoryValue();
      const currentLiabilities = num(state.settings.liabilities);
      const closing = currentAssets - currentLiabilities;
      return `<div class="statement-grid"><div class="panel"><div class="panel-header"><h2 class="panel-title">Fund flow statement</h2></div>${statementRow("Opening working capital", money(opening))}${statementRow("Closing current assets", money(currentAssets))}${statementRow("Less: current liabilities", money(currentLiabilities))}<div class="statement-row total"><span>Closing working capital</span><strong>${money(closing)}</strong></div></div><div class="panel"><div class="panel-header"><h2 class="panel-title">Sources &amp; applications</h2></div>${statementRow("Sources: income and additional capital", money(sumByType("income") + num(state.settings.additionalCapital)))}${statementRow("Applications: expenses and purchases", money(sumByType("expense") + state.purchases.reduce((s, p) => s + num(p.total), 0)))}${statementRow("Working capital change", money(closing - opening))}<p class="panel-subtitle footer-spacer">Working capital is calculated from recorded cash, bank, stock and entered current liabilities.</p></div></div>`;
    }
    return "";
  }
  function statementRow(label, amount) { return `<div class="statement-row"><span>${esc(label)}</span><strong>${amount}</strong></div>`; }
  function accountingPage() {
    const tabs = ACCOUNT_TABS.map(tab => `<button class="accounting-tab ${accountTab === tab ? "active" : ""}" data-account-tab="${esc(tab)}">${esc(tab)}</button>`).join("");
    return `${pageHeader("CONNECTED BOOKS", "Accounting", "Entries, ledgers and statements built from your approved records.", `<button class="button button-secondary button-small" data-action="settings">Opening balances</button>`)}
      <div class="accounting-tabs">${tabs}</div>${accountTable(accountTab)}`;
  }
  function reportsPage() {
    const range = reportPeriod === "day" ? [today, today] : reportPeriod === "week" ? [new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10), today] : reportPeriod === "year" ? [`${new Date().getFullYear()}-01-01`, `${new Date().getFullYear()}-12-31`] : monthRange();
    let rows = state.transactions.filter(t => t.date >= range[0] && t.date <= range[1] && (reportCategory === "all" || t.category === reportCategory))
      .sort((a, b) => b.date.localeCompare(a.date));
    const income = rows.filter(t => t.type === "income").reduce((s, t) => s + num(t.amount), 0);
    const expenses = rows.filter(t => t.type === "expense").reduce((s, t) => s + num(t.amount), 0);
    const actions = `<select class="select period-select" id="report-period"><option value="day" ${reportPeriod === "day" ? "selected" : ""}>Daily</option><option value="week" ${reportPeriod === "week" ? "selected" : ""}>Weekly</option><option value="month" ${reportPeriod === "month" ? "selected" : ""}>Monthly</option><option value="year" ${reportPeriod === "year" ? "selected" : ""}>Yearly</option></select><button class="button button-secondary button-small" data-action="export-csv">Export CSV</button><button class="button button-primary button-small" data-action="print">Print / PDF</button>`;
    return `${pageHeader("THE BIGGER PICTURE", "Reports", "Review income and expenses by date, category and payment method.", actions)}
      <div class="report-summary">${statCard("Income", money(income), `${rows.filter(t => t.type === "income").length} entries`, "↗", true)}${statCard("Expenses", money(expenses), `${rows.filter(t => t.type === "expense").length} entries`, "↘")}${statCard("Net", money(income - expenses), "For selected period", "✳")}</div>
      <section class="table-panel"><div class="table-toolbar"><div><h2 class="panel-title">${reportPeriod[0].toUpperCase() + reportPeriod.slice(1)} transaction report</h2><p class="panel-subtitle">${fmtDate(range[0])} — ${fmtDate(range[1])}</p></div><select class="select" id="report-category" style="width:170px"><option value="all">All categories</option>${CATEGORIES.map(c => `<option ${reportCategory === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Name</th><th>Category / source</th><th>Payment method</th><th>Type</th><th>Amount</th></tr></thead><tbody>${rows.length ? rows.map(t => `<tr><td>${fmtDate(t.date)}</td><td><strong>${esc(transactionTitle(t))}</strong></td><td>${esc(t.category || t.source || "—")}</td><td>${esc(t.payment || "—")}</td><td><span class="tag ${t.type === "income" ? "" : "neutral"}">${t.type}</span></td><td class="amount ${t.type}">${money(t.amount)}</td></tr>`).join("") : `<tr><td colspan="6"><div class="empty-state">No transactions in this reporting period.</div></td></tr>`}</tbody></table></div></section>
      <section class="table-panel section-spacer"><div class="table-toolbar"><div><h2 class="panel-title">Payment methods</h2><p class="panel-subtitle">Expenses grouped by how they were paid</p></div></div><div class="table-wrap"><table><thead><tr><th>Payment method</th><th>Expense transactions</th><th>Total</th></tr></thead><tbody>${PAYMENT_METHODS.map(method => { const matches = rows.filter(t => t.type === "expense" && t.payment === method); return `<tr><td><strong>${method}</strong></td><td>${matches.length}</td><td>${money(matches.reduce((s, t) => s + num(t.amount), 0))}</td></tr>`; }).join("")}</tbody></table></div></section>`;
  }
  function render() {
    const root = document.getElementById("page-content");
    root.innerHTML = ({ dashboard, transactions: transactionsPage, purchases: purchasesPage, accounting: accountingPage, reports: reportsPage })[page]();
    if (page === "dashboard") drawChart();
  }
  function drawChart() {
    const canvas = document.getElementById("cash-chart");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, rect.width * ratio); canvas.height = Math.max(1, rect.height * ratio);
    const ctx = canvas.getContext("2d"); ctx.scale(ratio, ratio);
    const width = rect.width, height = rect.height, padding = { top: 10, right: 12, bottom: 28, left: 52 };
    const chartW = width - padding.left - padding.right, chartH = height - padding.top - padding.bottom;
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - i);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const tx = state.transactions.filter(t => t.date.startsWith(key));
      months.push({ label: date.toLocaleDateString("en-IN", { month: "short" }), income: tx.filter(t => t.type === "income").reduce((s, t) => s + num(t.amount), 0), expenses: tx.filter(t => t.type === "expense").reduce((s, t) => s + num(t.amount), 0) });
    }
    const max = Math.max(1, ...months.flatMap(m => [m.income, m.expenses]));
    const nice = max <= 1000 ? 1000 : Math.pow(10, Math.floor(Math.log10(max))) * Math.ceil(max / Math.pow(10, Math.floor(Math.log10(max))));
    ctx.clearRect(0, 0, width, height);
    ctx.font = "9px DM Sans, sans-serif"; ctx.fillStyle = "#99a59e"; ctx.strokeStyle = "#edf1ee"; ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const y = padding.top + chartH * i / 3;
      ctx.beginPath(); ctx.moveTo(padding.left, y); ctx.lineTo(width - padding.right, y); ctx.stroke();
      const val = nice * (1 - i / 3);
      ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(val >= 100000 ? `${(val / 100000).toFixed(1)}L` : val >= 1000 ? `${(val / 1000).toFixed(0)}k` : String(Math.round(val)), padding.left - 9, y);
    }
    const slot = chartW / months.length, bw = Math.min(14, slot * .24);
    months.forEach((m, i) => {
      const center = padding.left + slot * (i + .5);
      const h1 = m.income / nice * chartH, h2 = m.expenses / nice * chartH;
      ctx.fillStyle = "#6b9b76"; ctx.beginPath(); ctx.roundRect(center - bw - 2, padding.top + chartH - h1, bw, h1, [4, 4, 0, 0]); ctx.fill();
      ctx.fillStyle = "#d5e4d9"; ctx.beginPath(); ctx.roundRect(center + 2, padding.top + chartH - h2, bw, h2, [4, 4, 0, 0]); ctx.fill();
      ctx.fillStyle = "#89968e"; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(m.label, center, height - 19);
    });
    ctx.fillStyle = "#6b9b76"; ctx.fillRect(width - 128, 1, 8, 8); ctx.fillStyle = "#829088"; ctx.textAlign = "left"; ctx.fillText("Income", width - 116, 5);
    ctx.fillStyle = "#d5e4d9"; ctx.fillRect(width - 63, 1, 8, 8); ctx.fillStyle = "#829088"; ctx.fillText("Expenses", width - 51, 5);
  }
  function field(label, name, value = "", type = "text", options = null, required = false, extra = "") {
    const requiredAttr = required ? "required" : "";
    let control;
    if (options) control = `<select class="select" name="${name}" ${requiredAttr}><option value="">Select…</option>${options.map(x => `<option value="${esc(x)}" ${String(value) === String(x) ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
    else if (type === "textarea") control = `<textarea class="textarea" name="${name}" ${requiredAttr} ${extra}>${esc(value)}</textarea>`;
    else control = `<input class="input" name="${name}" type="${type}" value="${esc(value)}" ${requiredAttr} ${extra} />`;
    return `<div class="field"><label>${label}${required ? ' <span class="required">*</span>' : ""}</label>${control}</div>`;
  }
  function showModal(title, subtitle, body, buttons, wide = false) {
    document.getElementById("modal-root").innerHTML = `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-header"><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="close-button" data-action="close-modal" aria-label="Close">×</button></div><div class="modal-body">${body}</div>${buttons ? `<div class="modal-footer">${buttons}</div>` : ""}</section></div>`;
    document.querySelector(".modal-backdrop").addEventListener("click", event => { if (event.target.classList.contains("modal-backdrop")) closeModal(); });
  }
  function closeModal() { document.getElementById("modal-root").innerHTML = ""; }
  function formButtons(label = "Save entry") { return `<button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button type="button" class="button button-primary" data-action="submit-modal-form">${label}</button>`; }
  function openTransactionForm(type, id = null, draft = null) {
    const existing = id ? state.transactions.find(item => item.id === id) : null;
    const data = { ...(existing || {}), ...(draft || {}) };
    const isIncome = type === "income";
    const form = `<form id="transaction-form" data-type="${type}" data-id="${id || ""}"><div class="form-grid">
      ${field(isIncome ? "Income name" : "Expense name", "name", data.name || "", "text", null, true)}
      ${isIncome ? field("Source", "source", data.source || "", "text", null, true) : field("Category", "category", data.category || "", "text", CATEGORIES.filter(x => x !== "Salary"), true)}
      ${field("Amount (₹)", "amount", data.amount ?? "", "number", null, true, 'min="0.01" step="0.01"')}
      ${field("Date", "date", data.date || today, "date", null, true)}
      ${field("Payment method", "payment", data.payment || "", "text", PAYMENT_METHODS, true)}
      ${!isIncome ? field("Shop / payee", "shop", data.shop || "") : field("Income category", "category", data.category || "Other income")}
      ${field("Description", "description", data.description || "", "textarea")}
      ${data.receiptData ? `<div class="field full"><label>Attached receipt</label><a class="receipt-link" href="${data.receiptData}" target="_blank" rel="noopener">${esc(data.receiptName || "View receipt")}</a></div>` : ""}
    </div></form>`;
    const buttons = (id ? `<button type="button" class="button button-secondary" style="color:var(--red);border-color:rgba(198,90,81,0.35);margin-right:auto;" data-action="delete-transaction" data-id="${esc(id)}">Delete</button>` : "") + formButtons(id ? "Save changes" : "Save entry");
    showModal(`${id ? "Edit" : "Add"} ${isIncome ? "income" : "expense"}`, "Saved entries update your journal, ledger and reports.", form, buttons);
  }
  function openPurchaseForm(id = null) {
    const item = id ? state.purchases.find(p => p.id === id) : null;
    const form = `<form id="purchase-form" data-id="${id || ""}"><div class="form-grid">
      ${field("Product name", "product", item?.product || "", "text", null, true)}
      ${field("Purchase category", "category", item?.category || "", "text", CATEGORIES, true)}
      ${field("Invoice number", "invoice", item?.invoice || "")}
      ${field("Invoice date", "date", item?.date || today, "date", null, true)}
      ${field("Supplier name", "supplier", item?.supplier || "")}
      ${field("Shop name", "shop", item?.shop || "")}
      ${field("Quantity", "quantity", item?.quantity ?? "", "number", null, true, 'min="0.001" step="any"')}
      ${field("Unit", "unit", item?.unit || "", "text", UNITS, true)}
      ${field("Rate per unit (₹)", "rate", item?.rate ?? "", "number", null, true, 'min="0" step="0.01"')}
      ${field("Discount (₹)", "discount", item?.discount ?? "0", "number", null, false, 'min="0" step="0.01"')}
      ${field("GST (₹)", "gst", item?.gst ?? "0", "number", null, false, 'min="0" step="0.01"')}
      ${field("Payment method", "payment", item?.payment || "", "text", PAYMENT_METHODS, true)}
    </div><p class="modal-note">Invoice total is calculated as quantity × rate − discount + GST.</p></form>`;
    showModal(`${id ? "Edit" : "Add"} purchase`, "Record a household product purchase and its invoice details.", form, formButtons(id ? "Save changes" : "Save purchase"));
  }
  function openProductForm(id = null) {
    const item = id ? state.products.find(p => p.id === id) : null;
    const form = `<form id="product-form" data-id="${id || ""}"><div class="form-grid">
      ${field("Product name", "name", item?.name || "", "text", null, true)}
      ${field("Category", "category", item?.category || "", "text", CATEGORIES, true)}
      ${field("Brand", "brand", item?.brand || "")}
      ${field("Unit", "unit", item?.unit || "", "text", UNITS, true)}
      ${field("Opening stock quantity", "openingQuantity", item?.openingQuantity ?? "0", "number", null, false, 'min="0" step="any"')}
      ${field("Used quantity", "usedQuantity", item?.usedQuantity ?? "0", "number", null, false, 'min="0" step="any"')}
      ${field("Purchase price (₹ / unit)", "price", item?.price ?? "", "number", null, false, 'min="0" step="0.01"')}
      ${field("Purchase date", "date", item?.date || today, "date")}
      ${field("Shop name", "shop", item?.shop || "")}
      ${field("Warranty details", "warranty", item?.warranty || "")}
    </div></form>`;
    showModal(`${id ? "Edit" : "Add"} product details`, "Product details are stored separately from invoices and can be edited anytime.", form, formButtons(id ? "Save changes" : "Save product"));
  }
  function settingsModal() {
    const s = state.settings;
    const form = `<form id="settings-form"><div class="form-grid">
      ${field("Monthly budget (₹)", "monthlyBudget", s.monthlyBudget, "number", null, false, 'min="0" step="0.01"')}
      ${field("Opening cash balance (₹)", "openingCash", s.openingCash, "number", null, false, 'min="0" step="0.01"')}
      ${field("Opening bank balance (₹)", "openingBank", s.openingBank, "number", null, false, 'min="0" step="0.01"')}
      ${field("Opening stock (₹)", "openingStock", s.openingStock, "number", null, false, 'min="0" step="0.01"')}
      ${field("Opening capital (₹)", "openingCapital", s.openingCapital, "number", null, false, 'min="0" step="0.01"')}
      ${field("Additional capital (₹)", "additionalCapital", s.additionalCapital, "number", null, false, 'min="0" step="0.01"')}
      ${field("Drawings (₹)", "drawings", s.drawings, "number", null, false, 'min="0" step="0.01"')}
      ${field("Liabilities (₹)", "liabilities", s.liabilities, "number", null, false, 'min="0" step="0.01"')}
      ${field("Opening working capital (₹)", "openingWorkingCapital", s.openingWorkingCapital, "number", null, false, 'step="0.01"')}
    </div></form>`;
    showModal("Budget & opening balances", "Set only balances you know. These values are not automatically assumed.", form, `${formButtons("Save settings")}<button class="button button-secondary" data-action="backup">Backup data</button>`);
  }
  function uploadModal(type) {
    const inputId = "bill-file-input";
    showModal(`Add ${type} from an image`, `Upload a receipt or proof to extract details with in-browser OCR.`, `<p class="modal-note">Files are processed in this browser and are not sent to an OCR service. OCR may miss or misread information; check every field before saving. No transaction is posted until you approve it.</p><div class="drop-zone"><div><span class="drop-icon">⇧</span><strong>Choose a receipt or proof</strong><small>JPG, JPEG, PNG or PDF · Multiple files supported</small></div><input id="${inputId}" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" multiple /></div><div id="ocr-status" class="ocr-status"></div>`, `<button type="button" class="button button-secondary" data-action="close-modal">Cancel</button>`);
    document.getElementById(inputId).addEventListener("change", event => processUploads([...event.target.files], type));
  }
  async function fileFingerprint(file) {
    const bytes = await file.arrayBuffer();
    if (crypto?.subtle) {
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, "0")).join("");
    }
    return `${file.name}:${file.size}:${file.lastModified}`;
  }
  async function pdfPages(file) {
    if (!window.pdfjsLib) throw new Error("PDF reader is unavailable. You can still add the entry manually.");
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const doc = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 5); i++) {
      const pageRef = await doc.getPage(i);
      const viewport = pageRef.getViewport({ scale: 1.7 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width; canvas.height = viewport.height;
      await pageRef.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      pages.push(canvas);
    }
    return pages;
  }
  function parseReceiptText(text, type) {
    const lines = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const amountMatches = [...text.matchAll(/(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi)]
      .map(match => Number(match[1].replace(/,/g, ""))).filter(value => Number.isFinite(value) && value > 0);
    const totalLine = lines.find(line => /\b(grand\s*total|net\s*amount|total\s*due|amount\s*paid|total)\b/i.test(line));
    let amount = "";
    if (totalLine) {
      const match = totalLine.match(/(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi);
      const last = match?.at(-1)?.match(/[0-9][0-9,]*(?:\.\d{1,2})?/);
      if (last) amount = last[0].replace(/,/g, "");
    } else if (amountMatches.length === 1) amount = String(amountMatches[0]);
    const dateMatch = text.match(/\b(20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]20\d{2})\b/);
    let date = "";
    if (dateMatch) {
      const parts = dateMatch[0].split(/[-/.]/);
      date = parts[0].length === 4 ? `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}` : `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
      if (Number.isNaN(new Date(`${date}T00:00:00`).getTime())) date = "";
    }
    const payment = /upi|gpay|phonepe|paytm/i.test(text) ? "UPI" : /\bvisa\b|\bmastercard\b|credit card|debit card/i.test(text) ? "Card" : /\bcash\b/i.test(text) ? "Cash" : "";
    const isIncomeText = /\bsalary credited\b|\bincome received\b|\bpayment received\b|\bcredit alert\b/i.test(text);
    const linesWithoutTotals = lines.filter(line => !/\b(total|subtotal|gst|tax|invoice|bill no|date)\b/i.test(line));
    return {
      name: linesWithoutTotals[0]?.slice(0, 70) || "",
      shop: linesWithoutTotals[0]?.slice(0, 70) || "",
      amount,
      date,
      payment,
      category: type === "expense" ? (/\belectricity\b|\bpower bill\b/i.test(text) ? "Electricity" : /\bwater bill\b/i.test(text) ? "Water" : /\bmilk\b/i.test(text) ? "Milk" : /\bgrocery|groceries|supermarket\b/i.test(text) ? "Groceries" : "") : "",
      source: type === "income" ? (isIncomeText ? "Salary" : "") : "",
      description: "",
      extractedText: text,
      needsReview: !amount || amountMatches.length > 1 || !date,
      unrecognized: !/\b(invoice|receipt|bill|total|amount|₹|rs\.?|inr)\b/i.test(text),
      duplicateHint: (text.match(/\b(?:invoice|bill)\s*(?:no\.?|number|#)?\s*[:\-]?\s*([a-z0-9-]{3,})/i) || [])[1] || ""
    };
  }
  async function processUploads(files, type) {
    const status = document.getElementById("ocr-status");
    if (!files.length) return;
    if (!window.Tesseract) {
      status.textContent = "OCR engine did not load. You can enter the details manually instead.";
      status.insertAdjacentHTML("beforeend", ` <button type="button" class="link-button" data-action="manual-from-upload" data-type="${type}">Open manual ${type} entry</button>`);
      return;
    }
    for (const file of files) {
      status.textContent = `Reading ${file.name}…`;
      try {
        const fingerprint = await fileFingerprint(file);
        const knownInvoice = state.purchases.some(item => item.invoice && item.invoice.toLowerCase() === file.name.toLowerCase());
        if (state.processedFiles.includes(fingerprint) || knownInvoice) {
          status.textContent = `${file.name} looks like a previously uploaded file. It was not added again.`;
          continue;
        }
        let sources;
        if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) sources = await pdfPages(file);
        else if (/^image\/(jpeg|png)$/.test(file.type) || /\.(jpe?g|png)$/i.test(file.name)) sources = [file];
        else throw new Error("Unsupported file. Upload JPG, JPEG, PNG or PDF.");
        let text = "";
        for (const source of sources) {
          const result = await window.Tesseract.recognize(source, "eng");
          text += `\n${result.data.text || ""}`;
        }
        const detectedType = /\bsalary credited\b|\bincome received\b|\bpayment received\b/i.test(text) ? "income" : "expense";
        if (detectedType !== type) {
          status.textContent = `This document looks more like ${detectedType}. Review the details below and choose the correct entry type.`;
        } else status.textContent = `OCR complete for ${file.name}. Review and correct every field before approving.`;
        const extracted = parseReceiptText(text, type);
        extracted.invoice = extracted.duplicateHint;
        const existingInvoice = extracted.invoice && (state.purchases.some(p => p.invoice.toLowerCase() === extracted.invoice.toLowerCase()) || state.transactions.some(t => t.invoice?.toLowerCase() === extracted.invoice.toLowerCase()));
        if (existingInvoice) {
          status.textContent = "Possible duplicate invoice number detected. This entry is flagged for review.";
          extracted.duplicate = true;
        }
        const dataUrl = await fileToDataUrl(file);
        openReviewForm(type, { ...extracted, receiptData: dataUrl, receiptName: file.name, fingerprint });
        return;
      } catch (error) {
        console.error("OCR processing failed.", error);
        status.textContent = `${error.message || "OCR could not read this file."} You can still enter the details manually.`;
        status.insertAdjacentHTML("beforeend", ` <button type="button" class="link-button" data-action="manual-from-upload" data-type="${type}">Open manual ${type} entry</button>`);
      }
    }
  }
  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Could not read uploaded receipt."));
      reader.readAsDataURL(file);
    });
  }
  function openReviewForm(type, draft) {
    const isIncome = type === "income";
    const duplicateNotice = draft.duplicate ? `<p class="modal-note" style="color:#a34a44;background:#fff3f2">Possible duplicate invoice number detected. Check your records before approving.</p>` : "";
    const statusNotice = draft.unrecognized ? `<p class="modal-note" style="color:#a34a44;background:#fff3f2">The document type is unclear. Confirm this is a ${type} proof before saving.</p>` : draft.needsReview ? `<p class="modal-note">Some important details could not be confidently read. Missing values are left blank; verify them against the original.</p>` : `<p class="modal-note">OCR suggested these details. Verify them against the original before approving; OCR may make mistakes.</p>`;
    const form = `<form id="transaction-form" data-type="${type}" data-review="true" data-fingerprint="${esc(draft.fingerprint)}"><div class="form-grid">
      ${field(isIncome ? "Income name" : "Expense name", "name", draft.name || "", "text", null, true)}
      ${isIncome ? field("Source", "source", draft.source || "", "text", null, true) : field("Category", "category", draft.category || "", "text", CATEGORIES.filter(c => c !== "Salary"), true)}
      ${field("Amount (₹)", "amount", draft.amount || "", "number", null, true, 'min="0.01" step="0.01"')}
      ${field("Date", "date", draft.date || "", "date", null, true)}
      ${field("Payment method", "payment", draft.payment || "", "text", PAYMENT_METHODS, true)}
      ${isIncome ? field("Income category", "category", draft.category || "") : field("Shop / payee", "shop", draft.shop || "")}
      ${field("Description", "description", draft.description || "", "textarea")}
      ${draft.invoice ? field("Detected bill / invoice number", "invoice", draft.invoice) : ""}
      <div class="field full"><label>Original upload</label><small>${esc(draft.receiptName)} · <a class="receipt-link" href="${draft.receiptData}" target="_blank" rel="noopener">View document</a></small></div>
      <div class="field full"><details><summary class="panel-subtitle">View OCR text for checking</summary><pre style="max-height:120px;overflow:auto;white-space:pre-wrap;color:#77867d;font:9px 'DM Sans',sans-serif">${esc(draft.extractedText)}</pre></details></div>
      <input type="hidden" name="receiptName" value="${esc(draft.receiptName)}" /><input type="hidden" name="receiptData" value="${esc(draft.receiptData)}" />
    </div></form>`;
    closeModal();
    showModal("Review before saving", "Nothing will be posted until you approve this entry.", `${duplicateNotice}${statusNotice}${form}`, `<button type="button" class="button button-danger" data-action="reject-upload">Reject</button><button type="submit" form="transaction-form" class="button button-primary">Approve &amp; save</button>`, true);
  }
  function exportCsv(kind = "transactions") {
    let headers, rows;
    if (kind === "journal") {
      headers = ["Date", "Voucher", "Particulars", "Ledger Account", "Debit INR", "Credit INR", "Narration"];
      rows = accountEntries().map(e => [e.date, e.voucher, e.particulars, e.account, e.debit, e.credit, e.narration]);
    } else if (kind === "purchases") {
      headers = ["Date", "Product", "Category", "Invoice", "Supplier", "Shop", "Quantity", "Unit", "Rate", "Discount", "GST", "Total", "Payment"];
      rows = state.purchases.map(p => [p.date, p.product, p.category, p.invoice, p.supplier, p.shop, p.quantity, p.unit, p.rate, p.discount, p.gst, p.total, p.payment]);
    } else {
      headers = ["Date", "Type", "Name", "Category", "Source", "Shop", "Amount INR", "Payment", "Description"];
      rows = state.transactions.map(t => [t.date, t.type, t.name, t.category, t.source, t.shop, t.amount, t.payment, t.description]);
    }
    const csv = [headers, ...rows].map(row => row.map(cell => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    download(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }), `hearth-${kind}-${today}.csv`);
    toast("CSV export downloaded.");
  }
  function download(blob, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob); link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function backup() {
    download(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }), `hearth-backup-${today}.json`);
    toast("Backup downloaded.");
  }
  function restorePicker() {
    const input = document.createElement("input");
    input.type = "file"; input.accept = ".json,application/json";
    input.addEventListener("change", async () => {
      const file = input.files[0]; if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!Array.isArray(parsed.transactions) || !Array.isArray(parsed.purchases) || !parsed.settings) throw new Error("This file is not a valid Hearth backup.");
        if (!confirm("Restore this backup? Current data in this browser will be replaced.")) return;
        state = { ...initialState(), ...parsed, settings: { ...initialState().settings, ...parsed.settings } };
        if (saveState()) { render(); closeModal(); toast("Backup restored."); }
      } catch (error) { toast(error.message || "Could not restore this backup.", true); }
    });
    input.click();
  }
  function newId() { return crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
  function values(form) { return Object.fromEntries(new FormData(form).entries()); }
  function handleSubmit(event) {
    event.preventDefault();
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id === "transaction-form") {
      const data = values(form), type = form.dataset.type;
      const amount = num(data.amount);
      if (amount <= 0) { toast("Enter an amount greater than zero.", true); return; }
      const id = form.dataset.id || newId();
      const old = state.transactions.find(t => t.id === id);
      const transaction = { ...old, ...data, id, type, amount, date: data.date, createdAt: old?.createdAt || new Date().toISOString(), approved: true };
      if (data.receiptData) { transaction.receiptData = data.receiptData; transaction.receiptName = data.receiptName; }
      if (form.dataset.review === "true") {
        const fingerprint = form.dataset.fingerprint;
        if (state.processedFiles.includes(fingerprint)) { toast("This file was already processed.", true); return; }
        if (data.invoice && state.transactions.some(t => t.invoice?.toLowerCase() === data.invoice.toLowerCase())) { toast("This invoice number is already recorded.", true); return; }
        transaction.invoice = data.invoice || "";
        state.processedFiles.push(fingerprint);
      }
      state.transactions = old ? state.transactions.map(t => t.id === id ? transaction : t) : [transaction, ...state.transactions];
      if (saveState()) { closeModal(); render(); toast(`${type === "income" ? "Income" : "Expense"} ${old ? "updated" : "approved and saved"}.`); }
    } else if (form.id === "purchase-form") {
      const data = values(form), quantity = num(data.quantity), rate = num(data.rate), discount = num(data.discount), gst = num(data.gst);
      if (quantity <= 0 || rate < 0 || discount < 0 || gst < 0) { toast("Check quantity, rate, discount and GST values.", true); return; }
      const total = quantity * rate - discount + gst;
      if (total < 0) { toast("Discount cannot make the purchase total negative.", true); return; }
      const id = form.dataset.id || newId(), old = state.purchases.find(p => p.id === id);
      const purchase = { ...old, ...data, id, quantity, rate, discount, gst, total, createdAt: old?.createdAt || new Date().toISOString() };
      state.purchases = old ? state.purchases.map(p => p.id === id ? purchase : p) : [purchase, ...state.purchases];
      if (saveState()) { closeModal(); render(); toast(`Purchase ${old ? "updated" : "saved"}.`); }
    } else if (form.id === "product-form") {
      const data = values(form), id = form.dataset.id || newId(), old = state.products.find(p => p.id === id);
      const product = { ...old, ...data, id, openingQuantity: num(data.openingQuantity), usedQuantity: num(data.usedQuantity) };
      if (product.usedQuantity > product.openingQuantity + state.purchases.filter(p => p.product.toLowerCase() === product.name.toLowerCase()).reduce((s, p) => s + num(p.quantity), 0)) { toast("Used quantity cannot be greater than available stock.", true); return; }
      state.products = old ? state.products.map(p => p.id === id ? product : p) : [product, ...state.products];
      if (saveState()) { closeModal(); render(); toast(`Product ${old ? "updated" : "saved"}.`); }
    } else if (form.id === "settings-form") {
      const data = values(form);
      state.settings = Object.fromEntries(Object.keys(initialState().settings).map(key => [key, num(data[key])]));
      if (saveState()) { closeModal(); render(); toast("Settings saved."); }
    }
  }
  function deleteRecord(collection, id, label) {
    if (!confirm(`Delete this ${label}? Related journal entries and reports will update automatically.`)) return;
    state[collection] = state[collection].filter(item => item.id !== id);
    if (saveState()) { render(); toast(`${label[0].toUpperCase()}${label.slice(1)} deleted.`); }
  }
  function action(event) {
    const target = event.target.closest("[data-action], [data-page], [data-account-tab]");
    if (!target) return;
    if (target.dataset.page) { setPage(target.dataset.page); return; }
    if (target.dataset.accountTab) { accountTab = target.dataset.accountTab; render(); return; }
    const { action: act, id } = target.dataset;
    switch (act) {
      case "close-modal": closeModal(); break;
      case "submit-modal-form": { const form = document.querySelector("#modal-root form"); if (form) form.requestSubmit(); break; }
      case "add-income": openTransactionForm("income"); break;
      case "add-expense": openTransactionForm("expense"); break;
      case "upload-income": uploadModal("income"); break;
      case "upload-expense": uploadModal("expense"); break;
      case "manual-from-upload": closeModal(); openTransactionForm(target.dataset.type); break;
      case "add-purchase": openPurchaseForm(); break;
      case "add-product": openProductForm(); break;
      case "edit-transaction": { const item = state.transactions.find(x => x.id === id); if (item) openTransactionForm(item.type, id); break; }
      case "delete-transaction": closeModal(); deleteRecord("transactions", id, "transaction"); break;
      case "edit-purchase": openPurchaseForm(id); break;
      case "delete-purchase": deleteRecord("purchases", id, "purchase"); break;
      case "edit-product": openProductForm(id); break;
      case "delete-product": deleteRecord("products", id, "product"); break;
      case "settings": settingsModal(); break;
      case "backup": backup(); break;
      case "restore": restorePicker(); break;
      case "export-csv": exportCsv("transactions"); break;
      case "export-purchases": exportCsv("purchases"); break;
      case "export-journal": exportCsv("journal"); break;
      case "print": window.print(); break;
      case "reject-upload": closeModal(); toast("Upload rejected. No entry was saved."); break;
      case "backdrop-close": if (event.target === target) closeModal(); break;
    }
  }
  document.addEventListener("click", action);
  document.addEventListener("submit", handleSubmit);
  document.addEventListener("input", event => {
    if (event.target.id === "transaction-search") {
      transactionSearch = event.target.value;
      const position = event.target.selectionStart;
      render();
      const input = document.getElementById("transaction-search");
      input.focus(); input.setSelectionRange(position, position);
    }
  });
  document.addEventListener("change", event => {
    if (event.target.id === "transaction-filter") { transactionTypeFilter = event.target.value; render(); }
    if (event.target.id === "report-period") { reportPeriod = event.target.value; render(); }
    if (event.target.id === "report-category") { reportCategory = event.target.value; render(); }
    if (event.target.classList.contains("used-input")) {
      const product = state.products.find(p => p.id === event.target.dataset.id);
      const quantity = num(event.target.value);
      if (!product) return;
      const purchased = state.purchases.filter(p => p.product.toLowerCase() === product.name.toLowerCase()).reduce((s, p) => s + num(p.quantity), 0);
      if (quantity < 0 || quantity > purchased) { toast("Used quantity must be between zero and purchased stock.", true); render(); return; }
      product.usedQuantity = quantity;
      if (saveState()) render();
    }
    if (event.target.id === "dashboard-month") {
      toast(event.target.value === "all" ? "Dashboard cards show monthly totals; use Reports for all-time breakdowns." : "Showing current month.");
    }
  });
  document.getElementById("mobile-menu").addEventListener("click", () => document.getElementById("sidebar").classList.toggle("open"));
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeModal(); });
  window.addEventListener("resize", () => { if (page === "dashboard") drawChart(); });
  render();
})();
