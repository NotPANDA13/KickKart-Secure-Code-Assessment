console.log("Script Connected ✅");

// ADD TO CART
async function addToCart(productId) {
  const token = localStorage.getItem("token");

  if (!token) {
    alert("Please login first");
    window.location.href = "login.html";
    return;
  }

  try {
    const res = await fetch("http://localhost:5000/api/cart/add", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
      },
      body: JSON.stringify({ product_id: productId })
    });

    const data = await res.json();

    if (!res.ok) {
      alert(data.message || "Error adding to cart");
      return;
    }

    alert(data.message);
    loadCartCount();

  } catch (error) {
    console.error("Add to cart error:", error);
    alert("Server error");
  }
}

// CART COUNT
async function loadCartCount() {
  const token = localStorage.getItem("token");
  if (!token) return;

  try {
    const res = await fetch("http://localhost:5000/api/cart/count", {
      headers: { Authorization: "Bearer " + token }
    });

    if (!res.ok) return;

    const data = await res.json();

    const el = document.getElementById("cart-count");
    if (el) {
      el.innerText = data.count;
    }

  } catch (err) {
    console.error("Cart count error:", err);
  }
}

// USER UI
async function loadUserUI() {
  const token = localStorage.getItem("token");

  // 🔴 Not logged in
  if (!token) {
    const userButtons = document.getElementById("user-buttons");
    if (userButtons) userButtons.remove();
    return;
  }

  try {
    const res = await fetch("http://localhost:5000/api/auth/me", {
      headers: { Authorization: "Bearer " + token }
    });

    // ❌ Invalid token
    if (!res.ok) {
      console.log("Session expired");
      localStorage.removeItem("token");
      location.reload();
      return;
    }

    const user = await res.json();

    if (!user || !user.name) return;

    // ✅ Remove guest UI
    const loginLink = document.getElementById("loginLink");
    if (loginLink) loginLink.remove();

    const signupLink = document.getElementById("signupLink");
    if (signupLink) signupLink.remove();

    const guestButtons = document.getElementById("guest-buttons");
    if (guestButtons) guestButtons.remove();

    // ✅ Show username
    const userInfo = document.getElementById("userInfo");
    if (userInfo) {
      userInfo.innerHTML = `👤 ${user.name} <button onclick="logout()">Logout</button>`;
    }

    // ✅ Show user buttons safely
    const userButtons = document.getElementById("user-buttons");
    if (userButtons) {
      userButtons.style.display = "block";
    }

    // ✅ Toggle sections
    const guestSection = document.getElementById("guest-section");
    if (guestSection) guestSection.remove();

    const userSection = document.getElementById("user-section");
    if (userSection) {
      userSection.style.display = "block";
    }

  } catch (err) {
    console.error("User UI error:", err);
  }
}

// LOGOUT
function logout() {
  localStorage.removeItem("token");
  alert("Logged out successfully");
  window.location.href = "index.html";
}

// INIT
document.addEventListener("DOMContentLoaded", () => {
  console.log("DOM READY ✅");
  loadCartCount();
  loadUserUI();
});