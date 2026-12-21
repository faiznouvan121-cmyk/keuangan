"use strict";

const STORAGE_KEY = "rapi-finance-transactions-v1";
const money = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const shortDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" });
const monthFormat = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" });
const categoryOptions = {
  income: ["Gaji", "Freelance", "Penjualan", "Hadiah", "Lainnya"],
  expense: ["Makanan", "Transportasi", "Belanja", "Tagihan", "Kesehatan", "Lainnya"],
};

const transactionDialog = document.getElementById("transactionDialog");
const transactionForm = document.getElementById("transactionForm");
const transactionRows = document.getElementById("transactionRows");
const monthFilter = document.getElementById("monthFilter");
const emptyState = document.getElementById("emptyState");
const toast = document.getElementById("toast");
let transactions = loadTransactions();
let activeFilter = "all";
let toastTimer;

function loadTransactions() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return [];
  const parsed = JSON.parse(stored);
  if (!Array.isArray(parsed)) throw new Error("Data transaksi tersimpan tidak valid.");
  return parsed.filter((item) =>
    item && typeof item.id === "string" &&
    ["income", "expense", "transfer"].includes(item.type) &&
    typeof item.name === "string" && Number.isFinite(item.amount) && item.amount > 0 &&
    typeof item.date === "string" && typeof item.category === "string"
  );
}

function persistTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function localDateString(date = new Date()) {
  return `${dateKey(date)}-${String(date.getDate()).padStart(2, "0")}`;
}

function selectedMonth() {
  return monthFilter.value;
}

function transactionDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function makeId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function updateMonthOptions() {
  const previous = monthFilter.value;
  const monthKeys = new Set([dateKey(new Date())]);
  transactions.forEach((item) => monthKeys.add(item.date.slice(0, 7)));
  const sorted = Array.from(monthKeys).sort().reverse();
  monthFilter.replaceChildren();
  sorted.forEach((key) => {
    const [year, month] = key.split("-").map(Number);
    const option = document.createElement("option");
    option.value = key;
    option.textContent = monthFormat.format(new Date(year, month - 1, 1));
    monthFilter.append(option);
  });
  if (sorted.includes(previous)) monthFilter.value = previous;
}

function updateSummary() {
  const currentMonth = dateKey(new Date());
  const monthTransactions = transactions.filter((item) => item.date.startsWith(currentMonth));
  const income = monthTransactions.filter((item) => item.type === "income");
  const expenses = monthTransactions.filter((item) => item.type !== "income");
  const balance = transactions.reduce((total, item) => {
    return total + (item.type === "income" ? item.amount : -item.amount);
  }, 0);

  document.getElementById("balanceAmount").textContent = money.format(balance);
  document.getElementById("incomeAmount").textContent = money.format(income.reduce((sum, item) => sum + item.amount, 0));
  document.getElementById("expenseAmount").textContent = money.format(expenses.reduce((sum, item) => sum + item.amount, 0));
  document.getElementById("incomeCount").textContent = `${income.length} transaksi`;
  document.getElementById("expenseCount").textContent = `${expenses.length} transaksi`;
}

function chartElement(name, attributes, text) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
  if (text !== undefined) element.textContent = text;
  return element;
}

function compactChartAmount(amount) {
  if (amount >= 1_000_000_000) return `${(amount / 1_000_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (amount >= 1_000) return `${(amount / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} rb`;
  return String(Math.round(amount));
}

function renderCashflowChart() {
  const svg = document.getElementById("cashflowChart");
  const emptyNote = document.getElementById("chartEmpty");
  if (!svg || !emptyNote) return;

  const now = new Date();
  const recentMonths = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const key = dateKey(date);
    const monthTransactions = transactions.filter((item) => item.date.startsWith(key));
    return {
      date,
      key,
      income: monthTransactions.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0),
      expense: monthTransactions.filter((item) => item.type !== "income").reduce((sum, item) => sum + item.amount, 0),
    };
  });

  const peak = Math.max(0, ...recentMonths.map((month) => Math.max(month.income, month.expense)));
  const rawStep = Math.max(1000, peak) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalizedStep = rawStep / magnitude;
  const niceStep = normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 2.5 ? 2.5 : normalizedStep <= 5 ? 5 : 10;
  const topValue = niceStep * magnitude * 4;
  const chartWidth = 760;
  const chartHeight = 260;
  const left = 60;
  const right = 12;
  const top = 14;
  const bottom = 40;
  const plotHeight = chartHeight - top - bottom;
  const plotWidth = chartWidth - left - right;
  const groupWidth = plotWidth / recentMonths.length;
  const barWidth = 21;
  const barGap = 7;
  const shortMonth = new Intl.DateTimeFormat("id-ID", { month: "short" });

  svg.replaceChildren();
  svg.setAttribute("aria-labelledby", "cashflowSvgTitle cashflowSvgDescription");
  svg.append(
    chartElement("title", { id: "cashflowSvgTitle" }, "Grafik pemasukan dan pengeluaran selama enam bulan"),
    chartElement("desc", { id: "cashflowSvgDescription" }, "Grafik batang membandingkan jumlah uang masuk dan uang keluar setiap bulan.")
  );

  for (let tick = 0; tick <= 4; tick += 1) {
    const y = top + plotHeight - (tick / 4) * plotHeight;
    const value = (topValue / 4) * tick;
    svg.append(
      chartElement("line", { class: "chart-grid-line", x1: left, x2: chartWidth - right, y1: y, y2: y }),
      chartElement("text", { class: "chart-axis-label", x: left - 8, y: y + 3, "text-anchor": "end" }, compactChartAmount(value))
    );
  }

  recentMonths.forEach((month, index) => {
    const center = left + groupWidth * index + groupWidth / 2;
    const firstBarX = center - (barWidth * 2 + barGap) / 2;
    const bars = [
      { amount: month.income, x: firstBarX, className: "income-bar", label: "Pemasukan" },
      { amount: month.expense, x: firstBarX + barWidth + barGap, className: "expense-bar", label: "Pengeluaran" },
    ];

    bars.forEach((bar) => {
      const height = (bar.amount / topValue) * plotHeight;
      const rect = chartElement("rect", {
        class: bar.className,
        x: bar.x,
        y: top + plotHeight - height,
        width: barWidth,
        height: Math.max(0, height),
        rx: 4,
      });
      rect.append(chartElement("title", {}, `${bar.label} ${shortMonth.format(month.date)}: ${money.format(bar.amount)}`));
      svg.append(rect);
    });

    svg.append(chartElement("text", {
      class: "chart-month-label",
      x: center,
      y: chartHeight - 12,
      "text-anchor": "middle",
    }, shortMonth.format(month.date)));
  });

  emptyNote.hidden = peak > 0;
}

function visibleTransactions() {
  const month = selectedMonth();
  return transactions
    .filter((item) => item.date.startsWith(month))
    .filter((item) => activeFilter === "all" || item.type === activeFilter)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

function renderTransactions() {
  const visible = visibleTransactions();
  transactionRows.replaceChildren();
  emptyState.classList.toggle("visible", visible.length === 0);
  document.querySelector("table").hidden = visible.length === 0;
  document.getElementById("transactionCount").textContent = `${visible.length} transaksi`;

  visible.forEach((item) => {
    const row = document.createElement("tr");
    const titleCell = document.createElement("td");
    const title = document.createElement("div");
    title.className = "transaction-title";
    const icon = document.createElement("span");
    icon.className = `transaction-icon ${item.type}`;
    icon.textContent = item.type === "income" ? "↙" : item.type === "transfer" ? "D" : "↗";
    const name = document.createElement("span");
    name.textContent = item.name;
    title.append(icon, name);
    titleCell.append(title);

    const categoryCell = document.createElement("td");
    const category = document.createElement("span");
    category.className = "category-tag";
    category.textContent = item.category;
    categoryCell.append(category);

    const dateCell = document.createElement("td");
    dateCell.textContent = shortDate.format(transactionDate(item.date));

    const amountCell = document.createElement("td");
    amountCell.className = `amount-cell ${item.type === "income" ? "income-text" : item.type === "transfer" ? "transfer-text" : ""}`;
    amountCell.textContent = `${item.type === "income" ? "+" : "−"}${money.format(item.amount)}`;

    const actionCell = document.createElement("td");
    const removeButton = document.createElement("button");
    removeButton.className = "delete-transaction";
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", `Hapus transaksi ${item.name}`);
    removeButton.addEventListener("click", () => removeTransaction(item.id));
    actionCell.append(removeButton);
    row.append(titleCell, categoryCell, dateCell, amountCell, actionCell);
    transactionRows.append(row);
  });
}

function refresh() {
  updateMonthOptions();
  updateSummary();
  renderCashflowChart();
  renderTransactions();
}

function removeTransaction(id) {
  const item = transactions.find((transaction) => transaction.id === id);
  if (!item || !window.confirm(`Hapus transaksi "${item.name}"?`)) return;
  transactions = transactions.filter((transaction) => transaction.id !== id);
  persistTransactions();
  refresh();
  showToast("Transaksi berhasil dihapus.");
}

function updateCategories(type) {
  const categorySelect = document.getElementById("categorySelect");
  categorySelect.replaceChildren();
  categoryOptions[type].forEach((label) => {
    const option = document.createElement("option");
    option.value = label;
    option.textContent = label;
    categorySelect.append(option);
  });
}

function openTransactionForm() {
  transactionForm.reset();
  document.getElementById("formError").textContent = "";
  transactionForm.elements.type.value = "income";
  transactionForm.elements.date.value = localDateString();
  updateCategories("income");
  transactionDialog.showModal();
  transactionForm.elements.name.focus();
}

function saveTransaction({ name, amount, date, category, type }) {
  transactions.push({
    id: makeId(),
    name,
    amount,
    date,
    category,
    type,
    createdAt: Date.now(),
  });
  persistTransactions();
  refresh();
}

document.querySelectorAll("[data-open-transaction]").forEach((button) => {
  button.addEventListener("click", openTransactionForm);
});

document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});

transactionForm.querySelectorAll('input[name="type"]').forEach((radio) => {
  radio.addEventListener("change", () => updateCategories(radio.value));
});

transactionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(transactionForm);
  const amount = Number(form.get("amount"));
  const date = String(form.get("date"));
  const name = String(form.get("name")).trim();
  const error = document.getElementById("formError");
  if (!name || !Number.isSafeInteger(amount) || amount <= 0 || !date || Number.isNaN(transactionDate(date).getTime())) {
    error.textContent = "Periksa kembali nama, jumlah, dan tanggal transaksi.";
    return;
  }
  saveTransaction({ name, amount, date, category: String(form.get("category")), type: String(form.get("type")) });
  transactionDialog.close();
  showToast("Transaksi berhasil disimpan.");
});

document.querySelectorAll("[data-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach((filterButton) => {
      filterButton.classList.toggle("selected", filterButton === button);
    });
    renderTransactions();
  });
});

monthFilter.addEventListener("change", renderTransactions);
document.getElementById("clearFilters").addEventListener("click", () => {
  activeFilter = "all";
  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.classList.toggle("selected", button.dataset.filter === "all");
  });
  monthFilter.value = dateKey(new Date());
  renderTransactions();
});

document.getElementById("exportButton").addEventListener("click", () => {
  if (transactions.length === 0) {
    showToast("Belum ada transaksi untuk diunduh.");
    return;
  }
  const escapeCsv = (value) => `"${String(value).replace(/"/g, '""')}"`;
  const rows = [
    ["Tanggal", "Nama transaksi", "Jenis", "Kategori", "Jumlah (IDR)"],
    ...transactions.slice().sort((a, b) => a.date.localeCompare(b.date)).map((item) => [
      item.date,
      item.name,
      item.type === "income" ? "Masuk" : item.type === "transfer" ? "Setoran" : "Keluar",
      item.category,
      item.amount,
    ]),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `rapi-transaksi-${localDateString()}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
  showToast("File transaksi berhasil diunduh.");
});

document.getElementById("todayLabel").textContent = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "numeric",
  month: "short",
}).format(new Date());
document.getElementById("currentYear").textContent = String(new Date().getFullYear());
refresh();
