// -----------------------------------------------------------
// FIRBASE FIREBASE INIT & CRUD LOGIC
// -----------------------------------------------------------

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, addDoc, onSnapshot, collection, query, serverTimestamp, updateDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Global Environment Variables (Provided by Canvas/Hosting)
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

let db;
let auth;
let userId = null;

// Helper for Firestore increment (for reactions)
const increment = (value) => ({
    '__op': 'Increment',
    'value': value
});

// Inisialisasi Firebase & Otentikasi
window.initFirebase = async () => {
    try {
        const app = initializeApp(firebaseConfig);
        db = getFirestore(app);
        auth = getAuth(app);
        window.db = db;

        // Otentikasi Awal
        if (initialAuthToken) {
            await signInWithCustomToken(auth, initialAuthToken);
        } else {
            await signInAnonymously(auth);
        }

        onAuthStateChanged(auth, (user) => {
            if (user) {
                userId = user.uid;
                console.log("Firebase Auth Ready. User ID:", userId);
                setupTestimonialListener();
            } else {
                console.log("User signed out or anonymous.");
                userId = null;
            }
            // Set language based on local storage preference after auth
            setLanguage(localStorage.getItem('language') || 'id');
        });

    } catch (error) {
        console.error("Error initializing Firebase:", error);
        const formMessage = document.getElementById('form-message');
        if (formMessage) {
            formMessage.textContent = "Terjadi kesalahan pada inisialisasi layanan (Firebase).";
        }
    }
};

// CRUD: Mengirimkan Pesan Kontak (Create)
window.handleContactSubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const messageElement = document.getElementById('form-message');
    
    submitBtn.disabled = true;
    submitBtn.textContent = "Mengirim...";
    messageElement.textContent = "Mengirim permintaan...";
    messageElement.classList.remove('text-green-500', 'text-red-500');

    if (!db) {
        messageElement.textContent = "Layanan database belum siap. Coba lagi.";
        messageElement.classList.add('text-red-500');
        submitBtn.disabled = false;
        submitBtn.textContent = "KIRIM PERMINTAAN KONSULTASI";
        return;
    }

    const formData = {
        name: form.elements.name.value,
        email: form.elements.email.value,
        phone: form.elements.phone.value,
        service: form.elements.service.value,
        message: form.elements.message.value,
        timestamp: serverTimestamp(),
        senderId: userId || 'anonymous', 
    };

    try {
        const path = `/artifacts/${appId}/public/data/consultations`;
        await addDoc(collection(db, path), formData);
        messageElement.textContent = "✅ Permintaan konsultasi berhasil dikirim! Tim kami akan segera menghubungimu. ZA WARUDO!";
        messageElement.classList.add('text-green-500');
        form.reset();
    } catch (e) {
        console.error("Error adding document: ", e);
        messageElement.textContent = "❌ Gagal mengirim permintaan. Silakan coba lagi.";
        messageElement.classList.add('text-red-500');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "KIRIM PERMINTAAN KONSULTASI";
    }
};

// CRUD: Reaction Logic (Update)
window.handleReactionClick = (id, reactionType) => {
    if (!db) {
        console.warn("Database not ready.");
        return;
    }

    const path = `/artifacts/${appId}/public/data/testimonials`;
    const docRef = doc(db, path, id);
    
    const reactedKey = `reacted_${id}_${reactionType}`;
    if (localStorage.getItem(reactedKey)) {
        console.log("Already reacted.");
        return;
    }
    
    // Optimistic update
    const button = document.querySelector(`[data-id="${id}"][data-reaction="${reactionType}"]`);
    if (button) {
         const countSpan = button.querySelector('span');
         countSpan.textContent = parseInt(countSpan.textContent) + 1;
         button.classList.add('gold-text', 'bg-red-900');
    }

    // Update Firestore
    updateDoc(docRef, {
        [`reactions.${reactionType}`]: increment(1)
    }).then(() => {
        localStorage.setItem(reactedKey, 'true');
    }).catch(e => {
        console.error("Error updating reaction:", e);
        // Rollback optimistic update jika gagal
        if (button) {
            countSpan.textContent = parseInt(countSpan.textContent) - 1;
            button.classList.remove('gold-text', 'bg-red-900');
        }
    });
};

// READ: Listener untuk Testimoni (Dynamic Content)
function setupTestimonialListener() {
    if (!db) return;
    const path = `/artifacts/${appId}/public/data/testimonials`;
    const testiContainer = document.getElementById('testimonial-grid');
    const q = query(collection(db, path));
    
    // Data statis sebagai fallback
    const staticTestimonials = [
        { id: 'static1', name: 'Toko Anugerah', clientSince: '2023', quote: 'Penjualan meningkat setelah dibantu optimasi dan iklan!', avatar: 'https://placehold.co/100x100/6B0A0A/FFD700?text=TA', reactions: { fire: 15, thumbsup: 30, star: 5 } },
        { id: 'static2', name: 'UMKM Batik Raya', clientSince: '2024', quote: 'Desain promosi mereka profesional banget, cocok buat branding.', avatar: 'https://placehold.co/100x100/6B0A0A/FFD700?text=BR', reactions: { fire: 22, thumbsup: 18, star: 10 } },
        { id: 'static3', name: 'Kopi Surya', clientSince: '2024', quote: 'Tim responsif dan hasilnya nyata. Recommended banget buat UMKM.', avatar: 'https://placehold.co/100x100/6B0A0A/FFD700?text=KS', reactions: { fire: 8, thumbsup: 45, star: 7 } },
        { id: 'static4', name: 'Ratu Digital', clientSince: '2024', quote: 'Sangat teliti dalam data, strategi yang diberikan selalu berhasil meningkatkan ROI.', avatar: 'https://placehold.co/100x100/6B0A0A/FFD700?text=RD', reactions: { fire: 30, thumbsup: 10, star: 15 } },
    ];

    onSnapshot(q, (snapshot) => {
        const testimonials = [];
        snapshot.forEach((doc) => {
            testimonials.push({ id: doc.id, ...doc.data(), isDynamic: true });
        });
        
        const finalTestimonials = testimonials.length > 0 ? testimonials : staticTestimonials;
        
        // Render Testimonials
        testiContainer.innerHTML = '';
        finalTestimonials.slice(0, 4).forEach(t => { 
            const reactions = t.reactions || {fire: 0, thumbsup: 0, star: 0};
            const card = `
                <div class="p-6 rounded-xl bg-gray-900 border border-red-900/50 shadow-lg relative transition duration-300 transform hover:-translate-y-1">
                    <p class="text-gray-300 italic mb-4">"${t.quote}"</p>
                    <div class="flex items-center mb-4">
                        <img src="${t.avatar || 'https://placehold.co/50x50/444/999?text=C'}" alt="Client Avatar" class="w-10 h-10 rounded-full mr-3 object-cover border border-yellow-600">
                        <div>
                            <strong class="gold-text">${t.name}</strong>
                            <span class="block text-xs text-gray-500">Klien sejak ${t.clientSince}</span>
                        </div>
                    </div>
                    <!-- Reaction Buttons -->
                    <div class="flex space-x-3 text-sm">
                        <button data-id="${t.id}" data-reaction="fire" onclick="handleReactionClick('${t.id}', 'fire')" class="flex items-center px-2 py-1 rounded-full bg-gray-800 text-gray-400 hover:text-red-500 transition duration-150">
                            🔥 <span class="ml-1">${reactions.fire}</span>
                        </button>
                        <button data-id="${t.id}" data-reaction="thumbsup" onclick="handleReactionClick('${t.id}', 'thumbsup')" class="flex items-center px-2 py-1 rounded-full bg-gray-800 text-gray-400 hover:text-green-500 transition duration-150">
                            👍 <span class="ml-1">${reactions.thumbsup}</span>
                        </button>
                        <button data-id="${t.id}" data-reaction="star" onclick="handleReactionClick('${t.id}', 'star')" class="flex items-center px-2 py-1 rounded-full bg-gray-800 text-gray-400 hover:text-yellow-500 transition duration-150">
                            ⭐ <span class="ml-1">${reactions.star}</span>
                        </button>
                    </div>
                </div>
            `;
            testiContainer.innerHTML += card;
        });

    }, (error) => {
        console.error("Error fetching testimonials:", error);
    });
}

// -----------------------------------------------------------
// UX & INTERACTION SCRIPTS
// -----------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    // 1. Inisialisasi Lucide Icons
    lucide.createIcons();

    // 2. Mobile Menu Toggle
    document.getElementById('mobile-menu-button').addEventListener('click', function() {
        document.getElementById('mobile-menu').classList.toggle('hidden');
    });

    // 3. Smooth Scrolling
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            const targetId = this.getAttribute('href');
            document.querySelector(targetId).scrollIntoView({ behavior: 'smooth' });
            document.getElementById('mobile-menu').classList.add('hidden');
        });
    });

    // 4. Section Fade-In Animation (Intersection Observer)
    const faders = document.querySelectorAll('.section-fade-in');
    const appearOptions = { threshold: 0.1 };

    const appearOnScroll = new IntersectionObserver(function(entries, appearOnScroll) {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('section-visible');
            appearOnScroll.unobserve(entry.target);
        });
    }, appearOptions);

    faders.forEach(fader => {
        appearOnScroll.observe(fader);
    });

    // 5. FAQ Toggle Functionality
    document.querySelectorAll('.faq-toggle').forEach(button => {
        button.addEventListener('click', () => {
            const answer = button.nextElementSibling;
            const icon = button.querySelector('i');

            document.querySelectorAll('.faq-answer.open').forEach(openAnswer => {
                if (openAnswer !== answer) {
                    openAnswer.classList.remove('open');
                    openAnswer.previousElementSibling.querySelector('i').classList.remove('rotate-180');
                }
            });

            answer.classList.toggle('open');
            icon.classList.toggle('rotate-180');
        });
    });

    // 6. Scroll Progress Indicator & Parallax Scroll
    const heroContainer = document.getElementById('hero-container');
    const mainContent = document.getElementById('main-content');

    function updateScrollProgress() {
         const totalHeight = mainContent.scrollHeight;
         const currentScroll = heroContainer.scrollTop + window.scrollY;
         const viewportHeight = window.innerHeight;
         
         const totalScrollableHeight = totalHeight + viewportHeight;
         const progress = (currentScroll / (totalScrollableHeight - viewportHeight)) * 100;
         
         if (progress > 100) {
             document.getElementById("scroll-progress").style.width = "100%";
         } else if (progress > 0) {
            document.getElementById("scroll-progress").style.width = progress + "%";
         }
    }
    
    if (heroContainer) {
        heroContainer.addEventListener('scroll', updateScrollProgress);
    }
    window.addEventListener('scroll', updateScrollProgress);
    window.addEventListener('resize', updateScrollProgress);


    // 7. Quick Service Finder Logic
    window.filterServices = () => {
        const goal = document.getElementById('service-goal').value;
        const cards = document.querySelectorAll('.service-card');
        const recommendationEl = document.getElementById('service-recommendation');
        
        let recommendationText = "Pilih tujuanmu!";

        cards.forEach(card => {
            const tags = card.getAttribute('data-tags');
            if (goal === 'all' || tags.includes(goal)) {
                card.style.display = 'block';
                card.classList.add('section-visible');
            } else {
                card.style.display = 'none';
                card.classList.remove('section-visible');
            }
        });

        if (goal === 'promosi') {
            recommendationText = "Rekomendasi: <b>Desain Promosi</b> dan <b>Manajemen Iklan</b>.";
        } else if (goal === 'optimisasi') {
            recommendationText = "Rekomendasi: <b>Optimisasi Produk</b> dan <b>Analisis Data</b>.";
        } else if (goal === 'branding') {
            recommendationText = "Rekomendasi: <b>Desain Promosi</b> dan <b>Strategi Marketing</b>.";
        }

        recommendationEl.innerHTML = recommendationText;
    };

    // 8. Real-time Form Validation (Email)
    window.validateEmail = (input) => {
        const errorEl = document.getElementById('email-error');
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        
        if (!emailRegex.test(input.value) && input.value !== "") {
            errorEl.classList.remove('hidden');
            input.setCustomValidity("Format email tidak valid.");
        } else {
            errorEl.classList.add('hidden');
            input.setCustomValidity("");
        }
    };

    // 9. Easter Egg (Klik Logo 5x)
    let clickCount = 0;
    document.getElementById('logo-link').addEventListener('click', (e) => {
        e.preventDefault(); 
        clickCount++;
        if (clickCount >= 5) {
            document.getElementById('easter-egg-modal').classList.remove('hidden');
            clickCount = 0;
        }
        setTimeout(() => { clickCount = 0; }, 2000); 
    });

    // 10. Language Toggle (Placeholder Logic)
    window.setLanguage = (lang) => {
        localStorage.setItem('language', lang);
        document.getElementById('lang-id')?.classList.toggle('text-yellow-400', lang === 'id');
        document.getElementById('lang-id')?.classList.toggle('text-gray-500', lang === 'en');
        document.getElementById('lang-en')?.classList.toggle('text-yellow-400', lang === 'en');
        document.getElementById('lang-en')?.classList.toggle('text-gray-500', lang === 'id');
         
        document.getElementById('lang-id-mobile')?.classList.toggle('text-yellow-400', lang === 'id');
        document.getElementById('lang-id-mobile')?.classList.toggle('text-gray-500', lang === 'en');
        document.getElementById('lang-en-mobile')?.classList.toggle('text-yellow-400', lang === 'en');
        document.getElementById('lang-en-mobile')?.classList.toggle('text-gray-500', lang === 'id');

        console.log(`Language set to: ${lang}`);
    };

    // 11. Share Button Logic
    window.sharePage = (platform) => {
        const url = window.location.href;
        const text = "Cek DIO Agency! Jasa digital premium dengan nuansa Dio Brando. ZA WARUDO!";
        
        if (platform === 'WhatsApp') {
            window.open(`https://api.whatsapp.com/send?text=${text} ${url}`, '_blank');
        } else if (platform === 'Twitter') {
            window.open(`https://twitter.com/intent/tweet?text=${text}&url=${url}`, '_blank');
        } else {
            alert(`Fitur share ke ${platform} sedang disiapkan. Link website sudah disalin!`);
            document.execCommand('copy');
        }
    };

    // 12. ZA WARUDO Login Modal & Auth Logic
    window.toggleLoginModal = (show) => {
        const modal = document.getElementById('login-modal');
        modal.classList.toggle('hidden', !show);
        document.body.style.overflow = show ? 'hidden' : '';
    };

    window.handleAdminLogin = async (event) => {
        event.preventDefault();
        const messageElement = document.getElementById('login-message');
        messageElement.textContent = "Memverifikasi akses...";
        messageElement.classList.remove('text-green-500', 'text-red-500');

        if (auth && auth.currentUser) {
            // Success (using Canvas provided auth)
            messageElement.textContent = "✅ Akses terverifikasi. ZA WARUDO! User ID: " + auth.currentUser.uid;
            messageElement.classList.add('text-green-500');
            // Next step: Redirect to dashboard.html 
        } else {
            messageElement.textContent = "❌ Akses ditolak. Autentikasi gagal.";
            messageElement.classList.add('text-red-500');
        }
    };

});

// Panggil inisialisasi Firebase saat window dimuat
window.addEventListener('load', window.initFirebase);