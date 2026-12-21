"use strict";

const GOALS_STORAGE_KEY = "novan-savings-goals-v1";
const goalMoney = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const goalsGrid = document.getElementById("goalsGrid");
const goalsEmpty = document.getElementById("goalsEmpty");
const goalDialog = document.getElementById("goalDialog");
const goalForm = document.getElementById("goalForm");
const goalImageInput = document.getElementById("goalImage");
const goalImagePreview = document.getElementById("goalImagePreview");
let goals = loadGoals();
let previewObjectUrl = null;
let toastTimer;

function loadGoals() {
  const saved = localStorage.getItem(GOALS_STORAGE_KEY);
  if (!saved) return [];
  const parsed = JSON.parse(saved);
  if (!Array.isArray(parsed)) throw new Error("Data tujuan tersimpan tidak valid.");
  return parsed.filter((goal) =>
    goal && typeof goal.id === "string" &&
    typeof goal.title === "string" &&
    typeof goal.description === "string" &&
    Number.isSafeInteger(goal.target) && goal.target > 0 &&
    Number.isSafeInteger(goal.saved) && goal.saved >= 0 &&
    typeof goal.image === "string" &&
    (goal.targetDate === "" || typeof goal.targetDate === "string")
  );
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function persistGoals(nextGoals) {
  try {
    localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(nextGoals));
  } catch (error) {
    if (error instanceof DOMException) {
      const message = error.name === "QuotaExceededError"
        ? "Penyimpanan browser penuh. Hapus tujuan atau gunakan foto yang lebih kecil."
        : "Browser tidak dapat menyimpan tujuan ini.";
      showToast(message);
      return false;
    }
    throw error;
  }
  goals = nextGoals;
  renderGoals();
  return true;
}

function formatTargetDate(value) {
  if (!value) return "Tanpa tanggal target";
  const [year, month, day] = value.split("-").map(Number);
  return `Target ${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date(year, month - 1, day))}`;
}

function makeGoalCard(goal) {
  const card = document.createElement("article");
  card.className = "goal-card";

  const imageArea = document.createElement("div");
  imageArea.className = "goal-image";
  if (goal.image) {
    const image = document.createElement("img");
    image.src = goal.image;
    image.alt = `Foto tujuan ${goal.title}`;
    imageArea.append(image);
  } else {
    const placeholder = document.createElement("span");
    placeholder.className = "goal-placeholder";
    placeholder.setAttribute("aria-hidden", "true");
    placeholder.textContent = "◎";
    imageArea.append(placeholder);
  }

  const content = document.createElement("div");
  content.className = "goal-content";
  const heading = document.createElement("div");
  heading.className = "goal-card-heading";
  const titleBlock = document.createElement("div");
  const title = document.createElement("h2");
  title.textContent = goal.title;
  const date = document.createElement("span");
  date.className = "goal-date";
  date.textContent = formatTargetDate(goal.targetDate);
  titleBlock.append(title, date);

  const actions = document.createElement("div");
  actions.className = "goal-menu";
  const edit = document.createElement("button");
  edit.className = "goal-action";
  edit.type = "button";
  edit.textContent = "Edit";
  edit.setAttribute("aria-label", `Edit tujuan ${goal.title}`);
  edit.addEventListener("click", () => openGoalForm(goal));
  const remove = document.createElement("button");
  remove.className = "goal-action delete-goal";
  remove.type = "button";
  remove.textContent = "Hapus";
  remove.setAttribute("aria-label", `Hapus tujuan ${goal.title}`);
  remove.addEventListener("click", () => deleteGoal(goal));
  actions.append(edit, remove);
  heading.append(titleBlock, actions);

  const description = document.createElement("p");
  description.className = "goal-description";
  description.textContent = goal.description || "Belum ada deskripsi.";

  const percentage = Math.min(100, Math.round((goal.saved / goal.target) * 100));
  const progressLabel = document.createElement("div");
  progressLabel.className = "goal-progress-label";
  const progressText = document.createElement("span");
  progressText.textContent = "Progres tabungan";
  const progressPercent = document.createElement("strong");
  progressPercent.textContent = `${percentage}%`;
  progressLabel.append(progressText, progressPercent);

  const progressTrack = document.createElement("div");
  progressTrack.className = "goal-progress-track";
  progressTrack.setAttribute("role", "progressbar");
  progressTrack.setAttribute("aria-label", `Progres ${goal.title}`);
  progressTrack.setAttribute("aria-valuemin", "0");
  progressTrack.setAttribute("aria-valuemax", "100");
  progressTrack.setAttribute("aria-valuenow", String(percentage));
  const progressValue = document.createElement("div");
  progressValue.className = "goal-progress-value";
  progressValue.style.width = `${percentage}%`;
  progressTrack.append(progressValue);

  const moneyRow = document.createElement("div");
  moneyRow.className = "goal-money-row";
  const saved = document.createElement("strong");
  saved.textContent = goalMoney.format(goal.saved);
  const target = document.createElement("span");
  target.textContent = `dari ${goalMoney.format(goal.target)}`;
  moneyRow.append(saved, target);

  content.append(heading, description, progressLabel, progressTrack, moneyRow);
  card.append(imageArea, content);
  return card;
}

function renderGoals() {
  goalsGrid.replaceChildren();
  const sortedGoals = goals.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  sortedGoals.forEach((goal) => goalsGrid.append(makeGoalCard(goal)));
  goalsGrid.hidden = sortedGoals.length === 0;
  goalsEmpty.hidden = sortedGoals.length > 0;
  document.getElementById("goalsCount").textContent = `${goals.length} tujuan`;
}

function setImagePreview(source, placeholder) {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }
  goalImagePreview.replaceChildren();
  if (!source) {
    goalImagePreview.classList.add("placeholder");
    goalImagePreview.textContent = placeholder ? "◎" : "";
    return;
  }
  goalImagePreview.classList.remove("placeholder");
  const image = document.createElement("img");
  image.alt = "Pratinjau foto tujuan";
  image.src = source;
  goalImagePreview.append(image);
}

function openGoalForm(goal = null) {
  goalForm.reset();
  document.getElementById("goalFormStatus").textContent = "";
  document.getElementById("goalDialogTitle").textContent = goal ? "Edit tujuan" : "Buat tujuan";
  document.getElementById("saveGoal").innerHTML = goal
    ? 'Simpan perubahan <span>→</span>'
    : 'Simpan tujuan <span>→</span>';
  goalForm.elements.id.value = goal ? goal.id : "";
  goalForm.elements.title.value = goal ? goal.title : "";
  goalForm.elements.description.value = goal ? goal.description : "";
  goalForm.elements.target.value = goal ? String(goal.target) : "";
  goalForm.elements.saved.value = goal ? String(goal.saved) : "0";
  goalForm.elements.targetDate.value = goal ? goal.targetDate : "";
  goalForm.elements.removeImage.checked = false;
  document.getElementById("removeImageOption").hidden = !goal || !goal.image;
  setImagePreview(goal ? goal.image : "", !goal || !goal.image);
  goalDialog.showModal();
  goalForm.elements.title.focus();
}

async function optimizeImage(file) {
  if (!file.type.startsWith("image/")) throw new Error("Pilih file gambar yang valid.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Ukuran gambar maksimal 8 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const maxDimension = 1000;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Gambar tidak dapat diproses di browser ini.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    bitmap.close();
  }
}

function deleteGoal(goal) {
  if (!window.confirm(`Hapus tujuan "${goal.title}"?`)) return;
  const nextGoals = goals.filter((item) => item.id !== goal.id);
  if (persistGoals(nextGoals)) showToast("Tujuan berhasil dihapus.");
}

document.getElementById("todayLabel").textContent = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "numeric",
  month: "short",
}).format(new Date());
document.getElementById("currentYear").textContent = String(new Date().getFullYear());
document.getElementById("addGoal").addEventListener("click", () => openGoalForm());
document.getElementById("addFirstGoal").addEventListener("click", () => openGoalForm());

document.querySelectorAll("[data-close-goal]").forEach((button) => {
  button.addEventListener("click", () => goalDialog.close());
});

goalImageInput.addEventListener("change", () => {
  const file = goalImageInput.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    document.getElementById("goalFormStatus").textContent = "Pilih file gambar yang valid.";
    goalImageInput.value = "";
    return;
  }
  const imageUrl = URL.createObjectURL(file);
  setImagePreview(imageUrl, false);
  previewObjectUrl = imageUrl;
});

goalForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("goalFormStatus");
  status.textContent = "";
  const form = new FormData(goalForm);
  const id = String(form.get("id"));
  const title = String(form.get("title")).trim();
  const description = String(form.get("description")).trim();
  const target = Number(form.get("target"));
  const saved = Number(form.get("saved"));
  const targetDate = String(form.get("targetDate"));
  const existing = goals.find((goal) => goal.id === id);

  if (!title || !Number.isSafeInteger(target) || target <= 0 ||
      !Number.isSafeInteger(saved) || saved < 0 ||
      (targetDate && Number.isNaN(new Date(`${targetDate}T00:00:00`).getTime()))) {
    status.textContent = "Periksa kembali nama, nominal, dan tanggal tujuan.";
    return;
  }

  const saveButton = document.getElementById("saveGoal");
  saveButton.disabled = true;
  saveButton.textContent = "Memproses foto…";
  try {
    let image = existing ? existing.image : "";
    if (form.get("removeImage")) image = "";
    if (goalImageInput.files[0]) image = await optimizeImage(goalImageInput.files[0]);
    const goal = {
      id: existing ? existing.id : (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`),
      title,
      description,
      target,
      saved,
      targetDate,
      image,
      updatedAt: Date.now(),
    };
    const nextGoals = existing
      ? goals.map((item) => item.id === existing.id ? goal : item)
      : [...goals, goal];
    if (persistGoals(nextGoals)) {
      goalDialog.close();
      showToast(existing ? "Tujuan berhasil diperbarui." : "Tujuan berhasil ditambahkan.");
    }
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Foto tujuan gagal diproses.";
  } finally {
    saveButton.disabled = false;
    saveButton.innerHTML = existing ? 'Simpan perubahan <span>→</span>' : 'Simpan tujuan <span>→</span>';
  }
});

renderGoals();
