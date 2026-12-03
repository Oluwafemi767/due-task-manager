const firebaseConfig = {
    apiKey: "AIzaSyCYK6uKMB-8iSU6GBanRJ5cacIQte6wcJA",
    authDomain: "due-task-manager-7a264.firebaseapp.com",
    projectId: "due-task-manager-7a264",
    storageBucket: "due-task-manager-7a264.firebasestorage.app",
    messagingSenderId: "895100927398",
    appId: "1:895100927398:web:4112b3ced74dfd652d2367",
    measurementId: "G-C8MEEX9XPC"
};

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged }
    from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, where, serverTimestamp }
    from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);

let user = null, tasks = [], filter = "all", editingId = null, unsub = null, isRegister = false;

$("authSwitch").onclick = () => {
    isRegister = !isRegister;
    $("authBtn").textContent = isRegister ? "Create account" : "Log in";
    $("authTitle").textContent = isRegister ? "Create your account." : "Log in to see your tasks.";
    $("authSwitch").textContent = isRegister ? "Have an account? Log in" : "New here? Create an account";
    $("msg").textContent = "";
};

$("authBtn").onclick = async () => {
    const email = $("email").value.trim(), pass = $("password").value;
    $("msg").textContent = "";
    try {
        if (isRegister) await createUserWithEmailAndPassword(auth, email, pass);
        else await signInWithEmailAndPassword(auth, email, pass);
    } catch (e) {
        const map = {
            "auth/invalid-email": "That email address isn't valid.",
            "auth/weak-password": "Password must be at least 6 characters.",
            "auth/email-already-in-use": "That email is already registered. Try logging in.",
            "auth/invalid-credential": "Wrong email or password.",
            "auth/missing-password": "Enter a password."
        };
        $("msg").textContent = map[e.code] || "Something went wrong: " + e.code;
    }
};

$("logout").onclick = () => signOut(auth);

onAuthStateChanged(auth, u => {
    user = u;
    if (unsub) { unsub(); unsub = null; }
    if (u) {
        $("auth").classList.add("hidden");
        $("app").classList.remove("hidden");
        $("who").textContent = u.email;
        const q = query(collection(db, "tasks"), where("uid", "==", u.uid));
        unsub = onSnapshot(q, snap => {
            tasks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            render();
        });
    } else {
        $("app").classList.add("hidden");
        $("auth").classList.remove("hidden");
        tasks = [];
    }
});

const today = () => new Date().toISOString().slice(0, 10);
const isOverdue = t => !t.completed && t.deadline < today();
const fmt = d => new Date(d + "T00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const seen = new Set();            // ids already on screen (so only NEW tasks animate in)
function countTo(el, to, suffix = "") {   // smooth count-up for the stat numbers
    const from = parseInt(el.textContent) || 0, start = performance.now();
    if (from === to) { el.textContent = to + suffix; return; }
    (function step(now) {
        const k = Math.min((now - start) / 600, 1);
        el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))) + suffix;
        if (k < 1) requestAnimationFrame(step);
    })(start);
}
const esc = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));


$("taskForm").onsubmit = async e => {
    e.preventDefault();
    const data = {
        title: $("title").value.trim(),
        deadline: $("deadline").value,
        priority: $("priority").value
    };
    if (!data.title) return;
    if (editingId) {
        await updateDoc(doc(db, "tasks", editingId), data);
    } else {
        await addDoc(collection(db, "tasks"), { ...data, completed: false, uid: user.uid, createdAt: serverTimestamp() });
    }
    resetForm();
};

function resetForm() {
    editingId = null;
    $("taskForm").reset();
    $("priority").value = "medium";
    $("saveBtn").textContent = "Add task";
    $("cancelEdit").classList.add("hidden");
}
$("cancelEdit").onclick = resetForm;

/* ---------- FILTERS ---------- */
$("filters").onclick = e => {
    if (!e.target.dataset.f) return;
    filter = e.target.dataset.f;
    seen.clear();   // replay the entrance when switching filters
    document.querySelectorAll("#filters button").forEach(b => b.classList.toggle("on", b === e.target));
    render();
};


function render() {
    // statistics
    const total = tasks.length;
    const done = tasks.filter(t => t.completed).length;
    const over = tasks.filter(isOverdue).length;
    const pct = total ? Math.round(done / total * 100) : 0;
    countTo($("sTotal"), total);
    countTo($("sDone"), done);
    countTo($("sPending"), total - done);
    countTo($("sOver"), over);
    countTo($("sPct"), pct, "%");
    $("ringFill").style.strokeDashoffset = 276.46 * (1 - pct / 100);


    const shown = tasks
        .filter(t => filter === "all" ? true
            : filter === "completed" ? t.completed
                : filter === "pending" ? !t.completed
                    : isOverdue(t))
        .sort((a, b) => a.deadline.localeCompare(b.deadline));

    $("list").innerHTML = shown.length ? shown.map((t, i) => `
    <div class="task ${t.priority} ${t.completed ? "done" : ""} ${seen.has(t.id) ? "" : "enter"}" style="--i:${i}">
      <input type="checkbox" data-toggle="${t.id}" ${t.completed ? "checked" : ""} aria-label="Mark complete">
      <div class="body">
        <h3>${esc(t.title)}</h3>
        <div class="meta">
          <span class="pill ${t.priority}">${t.priority}</span>
          <span class="due ${isOverdue(t) ? "overdue" : ""}">${isOverdue(t) ? "Overdue · " : "Due "}${fmt(t.deadline)}</span>
        </div>
      </div>
      <div class="btns">
        <button class="small" data-edit="${t.id}">Edit</button>
        <button class="danger" data-del="${t.id}">Delete</button>
      </div>
    </div>`).join("")
        : `<div class="empty">No tasks here yet. Add one above.</div>`;
    shown.forEach(t => seen.add(t.id));
}


$("list").onclick = async e => {
    const { toggle, edit, del } = e.target.dataset;
    if (toggle) {
        await updateDoc(doc(db, "tasks", toggle), { completed: e.target.checked });
    } else if (edit) {
        const t = tasks.find(x => x.id === edit);
        editingId = edit;
        $("title").value = t.title;
        $("deadline").value = t.deadline;
        $("priority").value = t.priority;
        $("saveBtn").textContent = "Save changes";
        $("cancelEdit").classList.remove("hidden");
        $("title").focus();
    } else if (del) {
        if (confirm("Delete this task?")) {
            e.target.closest(".task").classList.add("leaving");      // play the exit animation first
            await new Promise(r => setTimeout(r, 280));
            await deleteDoc(doc(db, "tasks", del));
        }
    }
};