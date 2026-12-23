import { db } from "./firebase-config.js";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  increment,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const MY_PASSES_KEY = "sympohub_my_pass_ids";

let state = {
  view: "events",
  day: "Day 1",
  search: "",
  category: "All",
  events: [],
  registrations: [],
  myPassIds: JSON.parse(localStorage.getItem(MY_PASSES_KEY) || "[]")
};

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 3000);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function generateQRSVG(codeText) {
  let hash = 2166136261;
  for (let i = 0; i < codeText.length; i++) {
    hash ^= codeText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const size = 15;
  let rects = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const finder = (r < 5 && c < 5) || (r < 5 && c >= 10) || (r >= 10 && c < 5);
      let fill = false;
      if (finder) {
        const lr = r >= 10 ? r - 10 : r;
        const lc = c >= 10 ? c - 10 : c;
        fill = lr === 0 || lr === 4 || lc === 0 || lc === 4 || (lr === 2 && lc === 2);
      } else {
        fill = (((hash >>> ((r * 7 + c * 13) % 29)) ^ (r * 31 + c * 17)) & 1) === 1;
      }
      if (fill) {
        rects += `<rect x="${c * 6 + 6}" y="${r * 6 + 6}" width="6" height="6" rx="1" fill="#0f172a"/>`;
      }
    }
  }
  return `<svg viewBox="0 0 102 102" class="w-20 h-20 rounded-lg border border-slate-200 bg-white shrink-0">${rects}</svg>`;
}

// Live Firestore Listeners
onSnapshot(collection(db, "events"), (snapshot) => {
  state.events = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  renderAll();
});

onSnapshot(collection(db, "registrations"), (snapshot) => {
  state.registrations = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  renderAll();
});

function switchView(view) {
  state.view = view;
  ["events", "schedule", "passes", "admin"].forEach((v) => {
    document.getElementById(`view-${v}`).classList.toggle("hidden", v !== view);
  });
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const active = btn.dataset.nav === view;
    btn.classList.toggle("tab-active", active);
    btn.classList.toggle("tab-inactive", !active);
  });
  renderAll();
}

function renderEvents() {
  const grid = document.getElementById("events-grid");
  const q = state.search.toLowerCase();
  const list = state.events.filter((e) => {
    if (state.category !== "All" && e.category !== state.category) return false;
    if (q && !`${e.title} ${e.department} ${e.venue}`.toLowerCase().includes(q)) return false;
    return true;
  });

  if (list.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white p-8 rounded-2xl border border-dashed border-slate-300 text-center text-sm text-slate-500">No events found. Open the <strong>Organizer</strong> tab and click <strong>Seed Sample Events</strong> to get started.</div>`;
    return;
  }

  grid.innerHTML = list.map((evt) => {
    const left = Math.max(0, (evt.maxSeats || 50) - (evt.registeredCount || 0));
    const feeLabel = Number(evt.fee) === 0 ? "Free" : `₹${evt.fee}`;
    return `
      <article class="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col gap-3 shadow-sm">
        <div class="flex items-center justify-between text-xs">
          <span class="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">${escapeHtml(evt.category)} • ${escapeHtml(evt.department)}</span>
          <span class="font-bold text-slate-900">${feeLabel}</span>
        </div>
        <h3 class="text-base font-bold text-slate-900">${escapeHtml(evt.title)}</h3>
        <p class="text-xs text-slate-500">${escapeHtml(evt.description)}</p>
        <div class="text-xs text-slate-600 space-y-1 mt-auto pt-2">
          <div><strong>When:</strong> ${escapeHtml(evt.day)} • ${escapeHtml(evt.time)}</div>
          <div><strong>Venue:</strong> ${escapeHtml(evt.venue)}</div>
          <div><strong>Seats Left:</strong> ${left} / ${evt.maxSeats}</div>
        </div>
        <button type="button" data-register="${evt.id}" ${left === 0 ? "disabled" : ""} class="mt-2 w-full py-2 rounded-xl text-xs font-semibold ${left === 0 ? "bg-slate-200 text-slate-500" : "bg-indigo-600 hover:bg-indigo-700 text-white"}">
          ${left === 0 ? "Sold Out" : "Register Now"}
        </button>
      </article>
    `;
  }).join("");
}

function renderSchedule() {
  const list = document.getElementById("schedule-list");
  const dayEvents = state.events.filter((e) => e.day === state.day);
  list.innerHTML = dayEvents.length
    ? dayEvents.map((e) => `
        <div class="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span class="text-xs font-bold text-indigo-600">${escapeHtml(e.time)}</span>
            <h3 class="font-bold text-slate-900">${escapeHtml(e.title)}</h3>
            <p class="text-xs text-slate-500">${escapeHtml(e.venue)} • ${escapeHtml(e.department)}</p>
          </div>
          <button type="button" data-register="${e.id}" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">Register</button>
        </div>
      `).join("")
    : `<div class="bg-white p-6 rounded-2xl border border-slate-200 text-center text-sm text-slate-500">No events scheduled for ${state.day}.</div>`;
}

function renderPasses() {
  const myRegs = state.registrations.filter((r) => state.myPassIds.includes(r.passId));
  document.getElementById("pass-count").textContent = String(myRegs.length);

  const grid = document.getElementById("passes-grid");
  if (myRegs.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white p-8 rounded-2xl border border-dashed border-slate-300 text-center text-sm text-slate-500">Register for an event to generate your QR e-pass.</div>`;
    return;
  }

  grid.innerHTML = myRegs.map((r) => {
    const evt = state.events.find((e) => e.id === r.eventId);
    return `
      <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div class="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
          <span class="font-bold text-sm">${escapeHtml(evt ? evt.title : "Symposium Event")}</span>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${r.checkedIn ? "bg-emerald-500 text-white" : "bg-indigo-500 text-white"}">
            ${r.checkedIn ? "Checked In" : "Confirmed"}
          </span>
        </div>
        <div class="p-5 flex items-center gap-4">
          ${generateQRSVG(r.passId)}
          <div class="text-xs space-y-1">
            <p class="font-mono font-bold text-sm text-slate-900">${escapeHtml(r.passId)}</p>
            <p><strong>Name:</strong> ${escapeHtml(r.name)} (${escapeHtml(r.roll)})</p>
            <p><strong>College:</strong> ${escapeHtml(r.college)}</p>
            ${r.teamName ? `<p><strong>Team:</strong> ${escapeHtml(r.teamName)}</p>` : ""}
            <p class="text-slate-500">${evt ? `${escapeHtml(evt.day)} • ${escapeHtml(evt.venue)}` : ""}</p>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function renderAdmin() {
  const tbody = document.getElementById("admin-reg-tbody");
  if (state.registrations.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-xs text-slate-500">No registrations yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = state.registrations.map((r) => {
    const evt = state.events.find((e) => e.id === r.eventId);
    return `
      <tr>
        <td class="p-3.5 font-mono text-xs font-semibold">${escapeHtml(r.passId)}</td>
        <td class="p-3.5 text-xs"><strong>${escapeHtml(r.name)}</strong><div class="text-slate-500">${escapeHtml(r.roll)}</div></td>
        <td class="p-3.5 text-xs">${escapeHtml(evt ? evt.title : "Event")}</td>
        <td class="p-3.5 text-xs">${escapeHtml(r.college)}</td>
        <td class="p-3.5 text-xs">
          <span class="px-2 py-0.5 rounded-full font-semibold ${r.checkedIn ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}">
            ${r.checkedIn ? "Checked In" : "Pending"}
          </span>
        </td>
        <td class="p-3.5 text-right">
          <button type="button" data-checkin="${r.id}" data-status="${r.checkedIn ? "1" : "0"}" class="px-3 py-1 rounded-lg text-xs font-semibold ${r.checkedIn ? "bg-slate-100 text-slate-700" : "bg-emerald-600 text-white"}">
            ${r.checkedIn ? "Undo" : "Check In"}
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function renderAll() {
  renderEvents();
  renderSchedule();
  renderPasses();
  renderAdmin();
  if (window.lucide) window.lucide.createIcons();
}

// Event Listeners
document.getElementById("brand-btn").addEventListener("click", () => switchView("events"));
document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.nav)));
document.querySelectorAll(".day-tab").forEach((b) => b.addEventListener("click", () => {
  state.day = b.dataset.day;
  document.querySelectorAll(".day-tab").forEach((t) => {
    const active = t.dataset.day === state.day;
    t.classList.toggle("tab-active", active);
    t.classList.toggle("tab-inactive", !active);
  });
  renderSchedule();
}));

document.getElementById("search-input").addEventListener("input", (e) => {
  state.search = e.target.value;
  renderEvents();
});
document.getElementById("category-filter").addEventListener("change", (e) => {
  state.category = e.target.value;
  renderEvents();
});
document.getElementById("print-btn").addEventListener("click", () => window.print());
document.getElementById("open-create-btn").addEventListener("click", () => {
  document.getElementById("create-modal").classList.remove("hidden");
});
document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => document.getElementById(btn.dataset.close).classList.add("hidden"));
});

// Delegated clicks for Register & Check-In
document.querySelector("main").addEventListener("click", async (e) => {
  const regBtn = e.target.closest("[data-register]");
  if (regBtn) {
    const evt = state.events.find((x) => x.id === regBtn.dataset.register);
    if (!evt) return;
    document.getElementById("reg-event-id").value = evt.id;
    document.getElementById("reg-modal-title").textContent = `Register: ${evt.title}`;
    document.getElementById("register-modal").classList.remove("hidden");
    return;
  }

  const checkBtn = e.target.closest("[data-checkin]");
  if (checkBtn) {
    const nextStatus = checkBtn.dataset.status !== "1";
    await updateDoc(doc(db, "registrations", checkBtn.dataset.checkin), { checkedIn: nextStatus });
    showToast(nextStatus ? "Participant checked in!" : "Check-in undone.");
  }
});

// Submit Registration to Firestore
document.getElementById("register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const eventId = document.getElementById("reg-event-id").value;
  const passId = `SYM26-${Math.floor(10000 + Math.random() * 90000)}`;

  await addDoc(collection(db, "registrations"), {
    passId,
    eventId,
    name: document.getElementById("reg-name").value.trim(),
    roll: document.getElementById("reg-roll").value.trim().toUpperCase(),
    email: document.getElementById("reg-email").value.trim(),
    college: document.getElementById("reg-college").value.trim(),
    teamName: document.getElementById("reg-team").value.trim(),
    checkedIn: false,
    createdAt: serverTimestamp()
  });

  await updateDoc(doc(db, "events", eventId), { registeredCount: increment(1) });

  state.myPassIds.push(passId);
  localStorage.setItem(MY_PASSES_KEY, JSON.stringify(state.myPassIds));

  e.target.reset();
  document.getElementById("register-modal").classList.add("hidden");
  switchView("passes");
  showToast(`Registered! Pass ID: ${passId}`);
});

// Publish New Event to Firestore
document.getElementById("create-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "events"), {
    title: document.getElementById("evt-title").value.trim(),
    category: document.getElementById("evt-category").value,
    department: document.getElementById("evt-dept").value.trim(),
    day: document.getElementById("evt-day").value,
    time: document.getElementById("evt-time").value.trim(),
    venue: document.getElementById("evt-venue").value.trim(),
    fee: Number(document.getElementById("evt-fee").value) || 0,
    maxSeats: Number(document.getElementById("evt-seats").value) || 50,
    registeredCount: 0,
    description: document.getElementById("evt-desc").value.trim(),
    createdAt: serverTimestamp()
  });
  e.target.reset();
  document.getElementById("create-modal").classList.add("hidden");
  showToast("New event published to Firestore!");
});

// Seed Sample Events
document.getElementById("seed-btn").addEventListener("click", async () => {
  const samples = [
    { title: "24-Hour Campus Buildathon", category: "Hackathon", department: "CSE", day: "Day 1", time: "09:30 AM", venue: "Innovation Hub", fee: 250, maxSeats: 40, registeredCount: 0, description: "Build a working prototype solving real campus challenges." },
    { title: "AI & LLM Agents Workshop", category: "Workshop", department: "AI & DS", day: "Day 1", time: "10:00 AM", venue: "Seminar Hall B", fee: 150, maxSeats: 60, registeredCount: 0, description: "Hands-on lab building RAG and tool-using AI assistants." },
    { title: "AlgoRush Competitive Coding", category: "Technical", department: "IT", day: "Day 2", time: "10:30 AM", venue: "CS Lab 3", fee: 100, maxSeats: 50, registeredCount: 0, description: "Two-round DSA and rapid debugging contest." }
  ];
  for (const item of samples) {
    await addDoc(collection(db, "events"), { ...item, createdAt: serverTimestamp() });
  }
  showToast("Sample events added to Firestore!");
});

// Export CSV
document.getElementById("export-csv-btn").addEventListener("click", () => {
  const rows = [["Pass ID", "Name", "Roll", "Email", "College", "Team", "Checked In"]];
  state.registrations.forEach((r) => {
    rows.push([r.passId, r.name, r.roll, r.email, r.college, r.teamName || "Solo", r.checkedIn ? "Yes" : "No"]);
  });
  const csv = rows.map((row) => row.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "sympohub_registrations.csv";
  a.click();
});