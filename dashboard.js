// -----------------------------------------------------------
// ADMIN DASHBOARD JAVASCRIPT & FIREBASE LOGIC (CRUD) - FINAL
// -----------------------------------------------------------

// Import modul Firebase
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInWithCustomToken, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, collection, query, onSnapshot, doc, deleteDoc, updateDoc, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Library Eksternal untuk Chart (Simulasi Data Visual)
import Chart from 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';

// Variabel Lingkungan Global
const APP_ID = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const FIREBASE_CONFIG = JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');
const AUTH_TOKEN = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

let db;
let auth;
let editingTestimonialId = null;
let editingProjectId = null;

// Helper Firestore
const increment = (value) => ({ '__op': 'Increment', 'value': value });

// ===================================
// INISIALISASI & AUTENTIKASI
// ===================================

window.initDashboard = async () => {
    try {
        const app = initializeApp(FIREBASE_CONFIG);
        db = getFirestore(app);
        auth = getAuth(app);

        // Otorisasi Admin menggunakan Custom Token/Token Sistem
        if (AUTH_TOKEN) {
            await signInWithCustomToken(auth, AUTH_TOKEN);
        } else {
            renderAccessDenied();
            return;
        }

        onAuthStateChanged(auth, (user) => {
            if (user && user.uid) {
                // Admin Berhasil Login
                document.getElementById('user-id-display').textContent = user.uid.substring(0, 10) + '...';
                setupListeners();
                renderSimulatedChart(); // Panggil chart setelah semua siap
            } else {
                // Admin Logout
                window.location.href = 'index.html'; 
            }
        });

    } catch (error) {
        console.error("Error initializing Dashboard Firebase:", error);
        renderAccessDenied("Gagal inisialisasi layanan Firebase.");
    }
};

function setupListeners() {
    setupConsultationListener();
    setupTestimonialListenerAdmin();
    setupProjectListenerAdmin();
}

// Fungsi Peringatan Akses Ditolak
function renderAccessDenied(message = "Anda harus login sebagai Admin Tim. Token tidak valid.") {
    document.getElementById('dashboard-content').innerHTML = `
        <div class="text-center p-8 bg-gray-900 rounded-xl border-4 border-red-900 shadow-xl">
            <h2 class="text-4xl text-red-500 font-extrabold mb-4">AKSES DITOLAK</h2>
            <p class="text-gray-400">${message}</p>
            <a href="index.html" class="mt-6 inline-block bg-yellow-600 text-black px-4 py-2 rounded-lg hover:bg-yellow-500 transition font-bold">Kembali ke Home</a>
        </div>
    `;
}

window.logoutAdmin = () => {
    if (auth) {
        signOut(auth).then(() => { console.log("Admin logged out."); });
    }
};


// ===================================
// 1. KONSULTASI MANAGEMENT (READ & DELETE)
// ===================================

function setupConsultationListener() {
    const path = `/artifacts/${APP_ID}/public/data/consultations`;
    const tableBody = document.getElementById('consultation-table-body');
    const totalCount = document.getElementById('total-consultation-count');

    onSnapshot(query(collection(db, path)), (snapshot) => {
        tableBody.innerHTML = '';
        totalCount.textContent = snapshot.size;

        if (snapshot.empty) {
            tableBody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-gray-500">Belum ada permintaan konsultasi.</td></tr>';
            return;
        }
        
        snapshot.forEach((doc) => {
            const data = doc.data();
            const time = data.timestamp ? new Date(data.timestamp.toDate()).toLocaleString('id-ID') : 'N/A';
            const row = `
                <tr class="border-b border-gray-700 hover:bg-gray-800 transition duration-150">
                    <td class="p-4 text-sm font-medium gold-text">${data.name}</td>
                    <td class="p-4 text-sm text-gray-400">${data.phone}</td>
                    <td class="p-4 text-sm text-red-400">${data.service}</td>
                    <td class="p-4 text-xs text-gray-500">${time}</td>
                    <td class="p-4 text-center">
                        <button onclick="deleteConsultation('${doc.id}')" class="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-gray-700">
                            <i data-lucide="trash-2" class="w-5 h-5 inline-block"></i>
                        </button>
                    </td>
                </tr>
                <tr class="bg-gray-900/50">
                    <td colspan="5" class="p-4 pt-0 text-xs text-gray-500 italic border-b border-gray-800">
                        <span class="font-bold text-gray-400">Pesan:</span> ${data.message}
                    </td>
                </tr>
            `;
            tableBody.innerHTML += row;
        });
        lucide.createIcons();
    });
}

window.deleteConsultation = async (docId) => {
    if (!confirm("Yakin ingin menghapus permintaan konsultasi ini?")) return;
    try {
        const path = `/artifacts/${APP_ID}/public/data/consultations`;
        await deleteDoc(doc(db, path, docId));
    } catch (e) {
        console.error("Error deleting document:", e);
    }
};

// ===================================
// 2. TESTIMONIAL MANAGEMENT (CRUD)
// ===================================

function setupTestimonialListenerAdmin() {
    const path = `/artifacts/${APP_ID}/public/data/testimonials`;
    const tableBody = document.getElementById('testimonial-table-body');
    const totalCount = document.getElementById('total-testimonial-count');

    onSnapshot(query(collection(db, path)), (snapshot) => {
        tableBody.innerHTML = '';
        totalCount.textContent = snapshot.size;

        if (snapshot.empty) {
            tableBody.innerHTML = '<tr><td colspan="4" class="text-center py-4 text-gray-500">Belum ada testimoni.</td></tr>';
            return;
        }

        snapshot.forEach((doc) => {
            const data = doc.data();
            const reactions = data.reactions || { fire: 0, thumbsup: 0, star: 0 };
            // Sanitasi kutipan agar aman dimasukkan ke dalam fungsi onclick
            const cleanQuote = data.quote.replace(/'/g, "\\'").replace(/"/g, '&quot;');
            
            const row = `
                <tr class="border-b border-gray-700 hover:bg-gray-800 transition duration-150">
                    <td class="p-4 text-sm font-medium gold-text">${data.name}</td>
                    <td class="p-4 text-sm text-gray-400 max-w-xs truncate">${data.quote}</td>
                    <td class="p-4 text-sm text-red-400">
                        <span class="mr-2">🔥${reactions.fire}</span>
                        <span class="mr-2">👍${reactions.thumbsup}</span>
                        <span>⭐${reactions.star}</span>
                    </td>
                    <td class="p-4 text-center space-x-2">
                        <button onclick="editTestimonial('${doc.id}', '${data.name}', '${cleanQuote}', '${data.clientSince || ''}')" class="text-yellow-500 hover:text-yellow-300 p-1 rounded-full hover:bg-gray-700">
                            <i data-lucide="edit" class="w-5 h-5 inline-block"></i>
                        </button>
                        <button onclick="deleteTestimonial('${doc.id}')" class="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-gray-700">
                            <i data-lucide="trash-2" class="w-5 h-5 inline-block"></i>
                        </button>
                    </td>
                </tr>
            `;
            tableBody.innerHTML += row;
        });
        lucide.createIcons();
    });
}

window.handleTestimonialSubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    
    submitBtn.disabled = true;
    submitBtn.textContent = "Menyimpan Data...";

    const formData = {
        name: form.elements.name.value,
        quote: form.elements.quote.value,
        clientSince: form.elements.clientSince.value,
        timestamp: serverTimestamp(),
    };

    const path = `/artifacts/${APP_ID}/public/data/testimonials`;

    try {
        if (editingTestimonialId) {
            await updateDoc(doc(db, path, editingTestimonialId), formData);
        } else {
            await addDoc(collection(db, path), { ...formData, reactions: {fire: 0, thumbsup: 0, star: 0} });
        }
        cancelEdit();
    } catch (e) {
        console.error("Error submitting testimonial:", e);
        alert("Gagal menyimpan testimoni.");
    } finally {
        submitBtn.disabled = false;
    }
};

window.editTestimonial = (id, name, quote, clientSince) => {
    editingTestimonialId = id;
    document.getElementById('form-title-testi').textContent = `EDIT TESTIMONI: ${name}`;
    document.getElementById('testi-name').value = name;
    document.getElementById('testi-quote').value = quote;
    document.getElementById('testi-clientSince').value = clientSince;
    document.querySelector('#testimonial-form button[type="submit"]').textContent = 'UPDATE TESTIMONI';
    document.getElementById('testimonial-form-section').scrollIntoView({ behavior: 'smooth' });
};

window.cancelEdit = () => {
    editingTestimonialId = null;
    document.getElementById('form-title-testi').textContent = 'TAMBAH TESTIMONI BARU';
    document.getElementById('testimonial-form').reset();
    document.querySelector('#testimonial-form button[type="submit"]').textContent = 'SIMPAN TESTIMONI';
};

window.deleteTestimonial = async (docId) => {
    if (!confirm("Yakin ingin menghapus testimoni ini secara permanen?")) return;
    try {
        const path = `/artifacts/${APP_ID}/public/data/testimonials`;
        await deleteDoc(doc(db, path, docId));
    } catch (e) {
        console.error("Error deleting document:", e);
        alert("Gagal menghapus data.");
    }
};

// ===================================
// 3. PROJECT TRACKER (CRUD) - BARU
// ===================================

function setupProjectListenerAdmin() {
    const path = `/artifacts/${APP_ID}/public/data/projects`;
    const tableBody = document.getElementById('project-table-body');
    const totalCount = document.getElementById('total-project-count');

    onSnapshot(query(collection(db, path)), (snapshot) => {
        tableBody.innerHTML = '';
        totalCount.textContent = snapshot.size;

        if (snapshot.empty) {
            tableBody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-gray-500">Belum ada proyek aktif.</td></tr>';
            return;
        }

        snapshot.forEach((doc) => {
            const data = doc.data();
            const statusClass = {
                'Active': 'bg-green-500', 
                'Review': 'bg-yellow-500', 
                'Completed': 'bg-red-500'
            }[data.status] || 'bg-gray-500';

            const row = `
                <tr class="border-b border-gray-700 hover:bg-gray-800 transition duration-150">
                    <td class="p-4 text-sm font-medium gold-text">${data.clientName}</td>
                    <td class="p-4 text-sm text-gray-400">${data.serviceType}</td>
                    <td class="p-4 text-sm">
                        <span class="px-3 py-1 text-xs font-semibold rounded-full text-black ${statusClass}">${data.status}</span>
                    </td>
                    <td class="p-4 text-sm text-red-400">${data.manager}</td>
                    <td class="p-4 text-center space-x-2">
                        <button onclick="editProject('${doc.id}', '${data.clientName}', '${data.serviceType}', '${data.manager}', '${data.status}')" class="text-yellow-500 hover:text-yellow-300 p-1 rounded-full hover:bg-gray-700">
                            <i data-lucide="edit" class="w-5 h-5 inline-block"></i>
                        </button>
                        <button onclick="deleteProject('${doc.id}')" class="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-gray-700">
                            <i data-lucide="trash-2" class="w-5 h-5 inline-block"></i>
                        </button>
                    </td>
                </tr>
            `;
            tableBody.innerHTML += row;
        });
        lucide.createIcons();
    });
}

window.handleProjectSubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    
    submitBtn.disabled = true;
    submitBtn.textContent = "Menyimpan Data...";

    const formData = {
        clientName: form.elements.clientName.value,
        serviceType: form.elements.serviceType.value,
        manager: form.elements.manager.value,
        status: form.elements.status.value,
        timestamp: serverTimestamp(),
    };

    const path = `/artifacts/${APP_ID}/public/data/projects`;

    try {
        if (editingProjectId) {
            await updateDoc(doc(db, path, editingProjectId), formData);
        } else {
            await addDoc(collection(db, path), formData);
        }
        cancelEditProject();
    } catch (e) {
        console.error("Error submitting project:", e);
        alert("Gagal menyimpan proyek.");
    } finally {
        submitBtn.disabled = false;
    }
};

window.editProject = (id, clientName, serviceType, manager, status) => {
    editingProjectId = id;
    document.getElementById('form-title-project').textContent = `EDIT PROYEK: ${clientName}`;
    document.getElementById('project-clientName').value = clientName;
    document.getElementById('project-serviceType').value = serviceType;
    document.getElementById('project-manager').value = manager;
    document.getElementById('project-status').value = status;
    document.querySelector('#project-form button[type="submit"]').textContent = 'UPDATE PROYEK';
    document.getElementById('project-form-section').scrollIntoView({ behavior: 'smooth' });
};

window.cancelEditProject = () => {
    editingProjectId = null;
    document.getElementById('form-title-project').textContent = 'TAMBAH PROYEK BARU';
    document.getElementById('project-form').reset();
    document.querySelector('#project-form button[type="submit"]').textContent = 'SIMPAN PROYEK';
};

window.deleteProject = async (docId) => {
    if (!confirm("Yakin ingin menghapus proyek ini?")) return;
    try {
        const path = `/artifacts/${APP_ID}/public/data/projects`;
        await deleteDoc(doc(db, path, docId));
    } catch (e) {
        console.error("Error deleting project:", e);
    }
};

// ===================================
// 4. DATA VISUALIZATION (CHART)
// ===================================

function renderSimulatedChart() {
    const ctx = document.getElementById('myChart');

    if (!ctx) return;
    
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Okt', 'Nov', 'Des', 'Jan', 'Feb', 'Mar'],
            datasets: [{
                label: 'Permintaan Konsultasi / Bulan (Simulasi)',
                data: [12, 19, 15, 22, 18, 25],
                backgroundColor: 'rgba(255, 215, 0, 0.7)', // Gold
                borderColor: 'rgba(255, 215, 0, 1)',
                borderWidth: 1,
            },
            {
                label: 'Proyek Selesai / Bulan (Simulasi)',
                data: [8, 12, 10, 15, 12, 18],
                backgroundColor: 'rgba(107, 10, 10, 0.9)', // Maroon
                borderColor: 'rgba(107, 10, 10, 1)',
                borderWidth: 1,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255, 255, 255, 0.1)' },
                    ticks: { color: '#E5E7EB' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#E5E7EB' }
                }
            },
            plugins: {
                legend: {
                    labels: { color: '#E5E7EB' }
                }
            }
        }
    });
}


window.addEventListener('load', window.initDashboard);