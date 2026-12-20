/**
 * Layout JavaScript - Gà Rán ChipChip
 * Quản lý Header Mobile Drawer & Đánh dấu Active Navigation
 */

// Link cũ /#ve-chipchip (trước kia cuộn xuống section giới thiệu ở trang chủ) nay chuyển sang trang /gioi-thieu  
if (
  (window.location.pathname === "/" || window.location.pathname === "") &&
  window.location.hash === "#ve-chipchip"
) {
  window.location.replace("/gioi-thieu");
}

document.addEventListener("DOMContentLoaded", () => {
  initMobileDrawer();
  initUserMenu();
  initActiveNav();
  initMenuFilters();
  initCart();
  initPasswordToggles();
});

function initPasswordToggles() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".password-toggle-btn");
    if (!btn) return;
    const targetId = btn.dataset.target;
    const input = targetId ? document.getElementById(targetId) : btn.parentElement?.querySelector("input");
    if (!input) return;

    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    btn.setAttribute("aria-label", isHidden ? "Ẩn mật khẩu" : "Hiện mật khẩu");
    btn.setAttribute("aria-pressed", String(isHidden));

    const icon = btn.querySelector("i");
    if (icon) {
      icon.classList.toggle("fa-eye", !isHidden);
      icon.classList.toggle("fa-eye-slash", isHidden);
    }
  });
}

/**
 * Khởi tạo logic mở/đóng Mobile Drawer (dưới 1280px)
 */
function initMobileDrawer() {
  const toggleBtn = document.getElementById("site-header-toggle");
  const drawer = document.getElementById("site-header-drawer");
  const backdrop = document.getElementById("site-header-backdrop");
  const closeBtn = document.getElementById("site-header-drawer-close");

  if (!toggleBtn || !drawer) return;

  function openDrawer() {
    drawer.classList.add("is-open");
    if (backdrop) backdrop.classList.add("is-open");
    toggleBtn.setAttribute("aria-expanded", "true");
    drawer.setAttribute("aria-hidden", "false");
    if (backdrop) backdrop.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeDrawer() {
    drawer.classList.remove("is-open");
    if (backdrop) backdrop.classList.remove("is-open");
    toggleBtn.setAttribute("aria-expanded", "false");
    drawer.setAttribute("aria-hidden", "true");
    if (backdrop) backdrop.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  toggleBtn.addEventListener("click", () => {
    const isOpen = drawer.classList.contains("is-open");
    if (isOpen) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", closeDrawer);
  }

  if (backdrop) {
    backdrop.addEventListener("click", closeDrawer);
  }

  // Đóng khi bấm link bên trong drawer
  const drawerLinks = drawer.querySelectorAll("a");
  drawerLinks.forEach((link) => {
    link.addEventListener("click", () => {
      closeDrawer();
    });
  });

  // Đóng khi nhấn phím Escape
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer.classList.contains("is-open")) {
      closeDrawer();
    }
  });

  // Tự động đóng drawer nếu resize màn hình >= 1280px
  window.addEventListener("resize", () => {
    if (window.innerWidth >= 1280 && drawer.classList.contains("is-open")) {
      closeDrawer();
    }
  });
}

/**
 * Bảng menu tài khoản khi đã đăng nhập: bấm tên để mở/đóng,
 * tự đóng khi bấm ra ngoài hoặc nhấn Escape
 */
function initUserMenu() {
  const wrapper = document.getElementById("site-header-user");
  const btn = document.getElementById("site-header-user-btn");
  const menu = document.getElementById("site-header-user-menu");

  if (!wrapper || !btn || !menu) return;

  function openMenu() {
    menu.hidden = false;
    btn.setAttribute("aria-expanded", "true");
  }

  function closeMenu() {
    menu.hidden = true;
    btn.setAttribute("aria-expanded", "false");
  }

  btn.addEventListener("click", () => {
    if (menu.hidden) {
      openMenu();
    } else {
      closeMenu();
    }
  });

  // Bấm ra ngoài khu vực tài khoản thì đóng
  document.addEventListener("click", (e) => {
    if (!menu.hidden && !wrapper.contains(e.target)) {
      closeMenu();
    }
  });

  // Nhấn Escape thì đóng và trả focus về nút tên
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menu.hidden) {
      closeMenu();
      btn.focus();
    }
  });
}

/**
 * Đánh dấu link điều hướng đang xem (Active Navigation)
 */
function initActiveNav() {
  const navLinks = document.querySelectorAll(
    ".site-header__link, .site-header__drawer-link",
  );
  if (!navLinks.length) return;

  function updateActiveLink() {
    const currentPath = window.location.pathname;
    const currentHash = window.location.hash;

    navLinks.forEach((link) => {
      const href = link.getAttribute("href");
      if (!href) return;

      let isActive = false;

      // Trang con (ví dụ /auth/dang-nhap)
      if (href !== "/" && !href.startsWith("/#") && !href.startsWith("#")) {
        isActive = currentPath.startsWith(href);
      } else if (currentPath === "/" || currentPath === "") {
        // Đang ở trang chủ
        if (currentHash) {
          isActive = href === "/" + currentHash || href === currentHash;
        } else {
          // Mặc định không có hash là Trang chủ
          isActive =
            href === "/" || href === "/#trang-chu" || href === "#trang-chu";
        }
      }

      if (isActive) {
        link.classList.add("is-active", "active");
      } else {
        link.classList.remove("is-active", "active");
      }
    });
  }

  // Cập nhật khi tải trang và khi hash thay đổi
  updateActiveLink();
  window.addEventListener("hashchange", updateActiveLink);

  // Cuộn trang mượt mà và cập nhật active theo section trên trang chủ
  if (window.location.pathname === "/" || window.location.pathname === "") {
    const sections = document.querySelectorAll("section[id]");
    if (sections.length && "IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && entry.intersectionRatio >= 0.25) {
              const id = entry.target.getAttribute("id");
              const targetHash = id === "trang-chu" ? "" : `#${id}`;

              navLinks.forEach((link) => {
                const href = link.getAttribute("href");
                let match = false;
                if (!targetHash && (href === "/" || href === "/#trang-chu")) {
                  match = true;
                } else if (
                  targetHash &&
                  (href === `/${targetHash}` || href === targetHash)
                ) {
                  match = true;
                }

                if (match) {
                  link.classList.add("is-active", "active");
                } else {
                  link.classList.remove("is-active", "active");
                }
              });
            }
          });
        },
        {
          rootMargin: "-80px 0px -50% 0px",
          threshold: [0.25, 0.5],
        },
      );

      sections.forEach((section) => observer.observe(section));
    }
  }
}
// Khi trang web tải xong
document.addEventListener("DOMContentLoaded", () => {
  const urlParams = new URLSearchParams(window.location.search);

  if (urlParams.get("dangNhap") === "thanhcong") {
    // Thông báo Toast nhỏ gọn, trượt từ góc phải màn hình
    Swal.fire({
      toast: true,
      width: "300px",
      position: "top-end",
      icon: "success",
      title:
        '<span style="font-size: 12px; font-weight: 600;">Đăng nhập thành công!</span>',
      html: '<span style="font-size: 10px;">Chào mừng bạn quay lại với ChipChip 🍗</span>',
      showCloseButton: true,
      showConfirmButton: false,
      timer: 3000,
      timerProgressBar: true,
    });

    // Xóa tham số trên thanh URL để F5 không bị lặp lại
    window.history.replaceState({}, document.title, window.location.pathname);
  }
});



/**
 * Tương tác chuyển tab bộ lọc trong Thực đơn
 */
function initMenuFilters() {
  const filterButtons = document.querySelectorAll(".menu__filter-btn");
  const cards = document.querySelectorAll(".menu__card");
  if (!filterButtons.length) return;

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterButtons.forEach((b) => {
        b.classList.remove("menu__filter-btn--active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("menu__filter-btn--active");
      btn.setAttribute("aria-selected", "true");

      const category = btn.getAttribute("data-category");
      if (!category || category === "tat-ca") {
        cards.forEach((card) => (card.style.display = ""));
      } else {
        cards.forEach((card) => {
          const cardCat = card.getAttribute("data-category");
          if (!cardCat || cardCat === category) {
            card.style.display = "";
          } else {
            card.style.display = "none";
          }
        });
      }
    });
  });
}
// ==========================================
// QUẢN LÝ GIỎ HÀNG TOÀN CỤC (CART DRAWER)
// ==========================================

const CART_GUEST_KEY = "chipchip_cart_guest";

function layUserIdHienTai() {
  return (document.body && document.body.dataset && document.body.dataset.userId)
    ? document.body.dataset.userId.trim()
    : "";
}

function layCartStorageKey() {
  const userId = layUserIdHienTai();
  return userId ? `chipchip_cart_${userId}` : CART_GUEST_KEY;
}

function docGioHang(key = layCartStorageKey()) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function dongBoGioHangLenServer(cart) {
  const userId = layUserIdHienTai();
  if (!userId) return;
  fetch("/tai-khoan/gio-hang", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gioHang: Array.isArray(cart) ? cart : [] }),
    keepalive: true,
  }).catch(() => {});
}

function gopGioHang(baseCart, extraCart) {
  const result = Array.isArray(baseCart) ? baseCart.map((item) => ({ ...item })) : [];
  (Array.isArray(extraCart) ? extraCart : []).forEach((guestItem) => {
    const idx = result.findIndex(
      (u) =>
        u.id === guestItem.id &&
        (u.khauPhan || "Tiêu chuẩn") === (guestItem.khauPhan || "Tiêu chuẩn") &&
        (u.doCay || "Tiêu chuẩn") === (guestItem.doCay || "Tiêu chuẩn") &&
        (u.ghiChu || "") === (guestItem.ghiChu || "")
    );
    const guestQty = Math.max(1, Number(guestItem.soLuong) || 1);
    if (idx > -1) {
      const tonKho = result[idx].soLuongTon ?? guestItem.soLuongTon ?? null;
      let mergedQty = (Number(result[idx].soLuong) || 0) + guestQty;
      if (tonKho !== null && !Number.isNaN(Number(tonKho))) {
        mergedQty = Math.min(mergedQty, Math.max(1, Number(tonKho)));
        result[idx].soLuongTon = Number(tonKho);
      }
      result[idx].soLuong = mergedQty;
    } else {
      result.push({ ...guestItem, soLuong: guestQty });
    }
  });
  return result;
}

function luuGioHang(cart, key = layCartStorageKey(), skipRemoteSync = false) {
  if (Array.isArray(cart) && cart.length > 0) {
    localStorage.setItem(key, JSON.stringify(cart));
  } else {
    localStorage.removeItem(key);
  }
  if (!skipRemoteSync && key === layCartStorageKey()) {
    dongBoGioHangLenServer(cart);
  }
}

window.chipchipCartSyncDone = false;

async function dongBoGioHangTheoTaiKhoan() {
  // Dọn key cũ dùng chung giữa mọi tài khoản để tránh rò rỉ giỏ hàng
  if (localStorage.getItem("chipchip_cart") !== null) {
    localStorage.removeItem("chipchip_cart");
  }

  const userId = layUserIdHienTai();
  if (!userId) {
    window.chipchipCartSyncDone = true;
    window.__chipchipCartSyncDone = true;
    window.dispatchEvent(new CustomEvent("chipchip:cart-synced", { detail: docGioHang() }));
    return;
  }

  window.chipchipCartSyncDone = false;
  window.__chipchipCartSyncDone = false;
  const userKey = `chipchip_cart_${userId}`;
  const guestCart = docGioHang(CART_GUEST_KEY);

  // Gộp tạm ở local ngay để badge không bị trễ
  if (guestCart.length > 0) {
    const mergedLocal = gopGioHang(docGioHang(userKey), guestCart);
    luuGioHang(mergedLocal, userKey, true);
  }

  let finalCart = docGioHang(userKey);
  try {
    const res = await fetch("/tai-khoan/gio-hang", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      if (data.thanhCong && Array.isArray(data.gioHang)) {
        finalCart = data.gioHang;
        if (guestCart.length > 0) {
          finalCart = gopGioHang(finalCart, guestCart);
          localStorage.removeItem(CART_GUEST_KEY);
          luuGioHang(finalCart, userKey, false);
        } else {
          luuGioHang(finalCart, userKey, true);
        }
      }
    }
  } catch (err) {
    console.error("Lỗi đồng bộ giỏ hàng từ server:", err);
  } finally {
    window.chipchipCartSyncDone = true;
    window.__chipchipCartSyncDone = true;
    capNhatBadgeGioHang();
    const cartEl = document.getElementById("cartOffcanvas");
    if (cartEl && cartEl.classList.contains("show")) {
      hienThiGioHangDrawer();
    }
    window.dispatchEvent(new CustomEvent("chipchip:cart-synced", { detail: finalCart }));
  }
}

window.layCartStorageKey = layCartStorageKey;
window.docGioHang = docGioHang;
window.luuGioHang = luuGioHang;

/**
 * Khởi tạo sự kiện Giỏ hàng & Cập nhật Badge khi tải trang
 */
function initCart() {
  dongBoGioHangTheoTaiKhoan();
  capNhatBadgeGioHang();

  const moGioHangDrawer = () => {
    hienThiGioHangDrawer();
    dongBoTonKhoGioHang();
    const cartEl = document.getElementById("cartOffcanvas");
    if (cartEl && window.bootstrap) {
      const bsOffcanvas = bootstrap.Offcanvas.getOrCreateInstance(cartEl);
      bsOffcanvas.show();
    }
  };

  const btnOpenCart = document.getElementById("btn-open-cart");
  if (btnOpenCart) {
    btnOpenCart.addEventListener("click", moGioHangDrawer);
  }

  const btnOpenCartMobile = document.getElementById("btn-open-cart-mobile");
  if (btnOpenCartMobile) {
    btnOpenCartMobile.addEventListener("click", () => {
      const closeMenuBtn = document.getElementById("site-header-drawer-close");
      if (closeMenuBtn) closeMenuBtn.click();
      moGioHangDrawer();
    });
  }

  const selectAllCb = document.getElementById("cart-select-all");
  if (selectAllCb) {
    selectAllCb.addEventListener("change", () => {
      const cart = docGioHang();
      cart.forEach((item) => {
        item.selected = selectAllCb.checked;
      });
      luuGioHang(cart);
      hienThiGioHangDrawer();
    });
  }

  const btnCheckout = document.getElementById("btn-checkout");
  if (btnCheckout) {
    btnCheckout.addEventListener("click", (e) => {
      const cart = docGioHang();
      const selectedItems = cart.filter((item) => item.selected !== false);
      if (selectedItems.length === 0) {
        e.preventDefault();
        hienCanhBaoGioHang(
          "Chưa chọn món nào",
          "Vui lòng tích chọn ít nhất 1 món trong giỏ hàng để tiến hành thanh toán."
        );
      }
    });
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-quick-add, .menu__btn-add");
    if (!btn) return;
    e.preventDefault();
    const mon = {
      id: btn.dataset.id,
      tenSanPham: btn.dataset.name,
      slug: btn.dataset.slug,
      hinhAnh: btn.dataset.image,
      gia: Number(btn.dataset.price) || 0,
      khauPhan: btn.dataset.portion || "Tiêu chuẩn",
      doCay: "Tiêu chuẩn",
      ghiChu: "",
      soLuong: 1,
      soLuongTon: btn.dataset.stock !== undefined && btn.dataset.stock !== "" ? Number(btn.dataset.stock) : null,
      selected: true,
    };
    themNhanhVaoGioHang(mon);
  });
}

function hienCanhBaoGioHang(tieuDe, noiDung) {
  if (window.Swal) {
    Swal.fire({
      icon: "warning",
      title: tieuDe,
      text: noiDung,
      confirmButtonText: "Đã hiểu",
      confirmButtonColor: "#b02d21",
    });
  } else {
    alert(`${tieuDe}: ${noiDung}`);
  }
}

async function dongBoTonKhoGioHang() {
  try {
    const cart = docGioHang();
    const ids = [...new Set(cart.map((item) => item.id).filter(Boolean))];
    if (ids.length === 0) return;

    const res = await fetch(`/san-pham/api/ton-kho?ids=${encodeURIComponent(ids.join(","))}`);
    if (!res.ok) return;
    const data = await res.json();
    if (!data.thanhCong || !data.tonKho) return;

    let changed = false;
    let canRenderLai = false;
    cart.forEach((item) => {
      if (item.id && Object.prototype.hasOwnProperty.call(data.tonKho, item.id)) {
        const stock = Number(data.tonKho[item.id]);
        if (item.soLuongTon !== stock) {
          item.soLuongTon = stock;
          changed = true;
        }
        // Nếu món hết hàng -> tự bỏ chọn thanh toán; nếu vượt tồn kho -> điều chỉnh lại cho khớp
        if (stock <= 0 && item.selected !== false) {
          item.selected = false;
          changed = true;
          canRenderLai = true;
        } else if (stock > 0 && Number(item.soLuong) > stock) {
          item.soLuong = stock;
          changed = true;
          canRenderLai = true;
        }
      }
    });
    if (changed) {
      luuGioHang(cart);
      capNhatBadgeGioHang();
      if (canRenderLai) {
        hienThiGioHangDrawer();
      }
    }
  } catch (err) {
    console.error("Lỗi đồng bộ tồn kho giỏ hàng:", err);
  }
}

function tinhTongSoLuongSanPham(cart, productId, excludeIndex = -1) {
  return cart.reduce((sum, item, idx) => {
    if (idx === excludeIndex || item.id !== productId) return sum;
    return sum + (Number(item.soLuong) || 0);
  }, 0);
}

/**
 * Cập nhật số lượng trên icon Giỏ hàng ở Header
 */
function capNhatBadgeGioHang() {
  try {
    const cart = docGioHang();
    const tongSoLuong = cart.reduce((tong, item) => tong + (Number(item.soLuong) || 0), 0);
    const badge = document.getElementById("cart-badge");
    if (badge) {
      badge.textContent = tongSoLuong;
    }
    const badgeMobile = document.getElementById("cart-badge-mobile");
    if (badgeMobile) {
      badgeMobile.textContent = tongSoLuong;
    }
  } catch (err) {
    console.error("Lỗi đọc giỏ hàng từ localStorage:", err);
  }
}
window.capNhatBadgeGioHang = capNhatBadgeGioHang;

function escapeHtmlCart(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Render dữ liệu giỏ hàng vào Offcanvas Drawer
 */
function hienThiGioHangDrawer() {
  const cart = docGioHang();
  const emptyView = document.getElementById("cart-empty-view");
  const itemsView = document.getElementById("cart-items-view");
  const itemsList = document.getElementById("cart-items-list");
  const footerView = document.getElementById("cart-footer-view");
  const drawerCount = document.getElementById("drawer-cart-count");
  const totalPriceEl = document.getElementById("cart-total-price");
  const selectAllCb = document.getElementById("cart-select-all");
  const selectedCountEl = document.getElementById("cart-selected-count");

  if (!itemsList) return;

  const tongSoLuong = cart.reduce((sum, item) => sum + (Number(item.soLuong) || 0), 0);
  if (drawerCount) drawerCount.textContent = `${tongSoLuong} món`;

  // Giỏ hàng trống
  if (cart.length === 0) {
    if (emptyView) emptyView.style.display = "block";
    if (itemsView) itemsView.style.display = "none";
    if (footerView) footerView.style.display = "none";
    itemsList.innerHTML = "";
    return;
  }

  // Có món trong giỏ
  if (emptyView) emptyView.style.display = "none";
  if (itemsView) itemsView.style.display = "block";
  if (footerView) footerView.style.display = "block";

  let tongTien = 0;
  let soMonDaChon = 0;
  let tatCaDaChon = true;
  itemsList.innerHTML = "";

  cart.forEach((item, index) => {
    const gia = Number(item.gia) || 0;
    const soLuong = Number(item.soLuong) || 1;
    const thanhTien = gia * soLuong;
    const isSelected = item.selected !== false;

    if (isSelected) {
      tongTien += thanhTien;
      soMonDaChon += soLuong;
    } else {
      tatCaDaChon = false;
    }

    const safeTen = escapeHtmlCart(item.tenSanPham);
    const safeAnh = escapeHtmlCart(item.hinhAnh);
    const safeKp = escapeHtmlCart(item.khauPhan || "Tiêu chuẩn");
    const safeCay = item.doCay && item.doCay !== "Tiêu chuẩn" ? escapeHtmlCart(item.doCay) : "";
    const safeGhiChu = item.ghiChu ? escapeHtmlCart(item.ghiChu) : "";

    const itemEl = document.createElement("div");
    itemEl.className = `cart-item p-2 p-sm-3 rounded-4 bg-light d-flex gap-2 align-items-center shadow-sm${isSelected ? "" : " opacity-75"}`;
    itemEl.innerHTML = `
      <input
        type="checkbox"
        class="form-check-input cart-checkbox cart-item-select flex-shrink-0 m-0"
        data-index="${index}"
        ${isSelected ? "checked" : ""}
        aria-label="Chọn ${safeTen} để thanh toán"
      >
      <img src="${safeAnh}" alt="${safeTen}" class="rounded-3 object-fit-cover flex-shrink-0 cart-item__img">
      <div class="cart-item__body">
        <div class="cart-item__head mb-1">
          <h6 class="fw-bold text-dark mb-0 cart-item__title">${safeTen}</h6>
          <button class="btn btn-link text-muted p-0 flex-shrink-0 btn-cart-delete" type="button" data-index="${index}" title="Xóa món" style="text-decoration: none; line-height: 1;">
            <i class="fas fa-times text-secondary"></i>
          </button>
        </div>
        <div class="d-flex flex-wrap gap-1 mb-1">
          <span class="badge bg-white text-secondary border small">${safeKp}</span>
          ${safeCay ? `<span class="badge bg-danger-subtle text-danger border border-danger-subtle small">${safeCay}</span>` : ""}
        </div>
        ${safeGhiChu ? `<p class="text-muted small fst-italic mb-1 text-truncate" title="${safeGhiChu}"><i class="fas fa-pen me-1"></i>${safeGhiChu}</p>` : ""}
        <div class="d-flex justify-content-between align-items-center mt-2 gap-1">
          <span class="fw-bold text-danger cart-item__price">${thanhTien.toLocaleString("vi-VN")}đ</span>
          <div class="d-flex align-items-center border rounded-pill bg-white px-2 py-1 shadow-sm flex-shrink-0">
            <button class="btn btn-sm p-0 border-0 text-secondary btn-cart-minus" type="button" data-index="${index}" style="width: 20px; height: 20px;">
              <i class="fas fa-minus small"></i>
            </button>
            <input
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              class="form-control form-control-sm border-0 text-center fw-semibold p-0 cart-qty-input"
              data-index="${index}"
              value="${soLuong}"
              style="width: 28px; box-shadow: none;"
              aria-label="Số lượng ${safeTen}"
            >
            <button class="btn btn-sm p-0 border-0 text-secondary btn-cart-plus" type="button" data-index="${index}" style="width: 20px; height: 20px;">
              <i class="fas fa-plus small"></i>
            </button>
          </div>
        </div>
      </div>
    `;
    itemsList.appendChild(itemEl);
  });

  if (selectAllCb) selectAllCb.checked = tatCaDaChon;
  if (selectedCountEl) selectedCountEl.textContent = `${soMonDaChon} món đã chọn`;
  if (totalPriceEl) totalPriceEl.textContent = tongTien.toLocaleString('vi-VN') + 'đ';

  ganSuKienCartItems();
}

function ganSuKienCartItems() {
  document.querySelectorAll(".cart-item-select").forEach((cb) => {
    cb.addEventListener("change", (e) => {
      const idx = Number(e.currentTarget.dataset.index);
      const cart = docGioHang();
      if (!cart[idx]) return;
      cart[idx].selected = e.currentTarget.checked;
      luuGioHang(cart);
      hienThiGioHangDrawer();
    });
  });

  document.querySelectorAll(".btn-cart-plus").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      capNhatSoLuongCart(Number(e.currentTarget.dataset.index), 1);
    });
  });

  document.querySelectorAll(".btn-cart-minus").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      capNhatSoLuongCart(Number(e.currentTarget.dataset.index), -1);
    });
  });

  document.querySelectorAll(".cart-qty-input").forEach((input) => {
    input.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const allowed = ["Backspace", "Delete", "Tab", "Escape", "Enter", "ArrowLeft", "ArrowRight", "Home", "End"];
      if (allowed.includes(e.key)) {
        if (e.key === "Enter") e.currentTarget.blur();
        return;
      }
      if (!/^[0-9]$/.test(e.key)) e.preventDefault();
    });

    input.addEventListener("input", (e) => {
      const digitsOnly = e.currentTarget.value.replace(/\D+/g, "");
      if (e.currentTarget.value !== digitsOnly) {
        e.currentTarget.value = digitsOnly;
      }
    });

    let daXuLy = false;
    const xuLyNhapSoLuong = (e) => {
      if (daXuLy) return;
      daXuLy = true;
      const idx = Number(e.currentTarget.dataset.index);
      const digitsOnly = e.currentTarget.value.replace(/\D+/g, "");
      let parsed = parseInt(digitsOnly, 10);
      if (Number.isNaN(parsed) || parsed < 1) parsed = 1;
      datSoLuongCart(idx, parsed);
    };

    input.addEventListener("change", xuLyNhapSoLuong);
    input.addEventListener("blur", xuLyNhapSoLuong);
  });

  document.querySelectorAll(".btn-cart-delete").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      xoaMonCart(Number(e.currentTarget.dataset.index));
    });
  });
}

function datSoLuongCart(index, newQty) {
  let cart = docGioHang();
  const item = cart[index];
  if (!item) return;

  const tonKho = item.soLuongTon !== undefined && item.soLuongTon !== null ? Number(item.soLuongTon) : null;
  if (tonKho !== null && !Number.isNaN(tonKho)) {
    const daCoKhacBienThe = tinhTongSoLuongSanPham(cart, item.id, index);
    const toiDaChoDong = Math.max(0, tonKho - daCoKhacBienThe);
    if (newQty > toiDaChoDong) {
      hienCanhBaoGioHang(
        "Vượt quá số lượng tồn kho",
        `Món "${item.tenSanPham}" chỉ còn tối đa ${tonKho} phần trong kho.`
      );
      newQty = Math.max(1, toiDaChoDong);
    }
  }

  item.soLuong = Math.max(1, newQty);
  luuGioHang(cart);
  capNhatBadgeGioHang();
  hienThiGioHangDrawer();
}

function capNhatSoLuongCart(index, delta) {
  let cart = docGioHang();
  const item = cart[index];
  if (!item) return;

  const nextQty = (Number(item.soLuong) || 1) + delta;
  if (nextQty <= 0) {
    cart.splice(index, 1);
    luuGioHang(cart);
    capNhatBadgeGioHang();
    hienThiGioHangDrawer();
    return;
  }

  if (delta > 0) {
    const tonKho = item.soLuongTon !== undefined && item.soLuongTon !== null ? Number(item.soLuongTon) : null;
    if (tonKho !== null && !Number.isNaN(tonKho)) {
      const tongSanPham = tinhTongSoLuongSanPham(cart, item.id);
      if (tongSanPham + delta > tonKho) {
        hienCanhBaoGioHang(
          "Vượt quá số lượng tồn kho",
          `Món "${item.tenSanPham}" chỉ còn tối đa ${tonKho} phần trong kho.`
        );
        return;
      }
    }
  }

  item.soLuong = nextQty;
  luuGioHang(cart);
  capNhatBadgeGioHang();
  hienThiGioHangDrawer();
}

function xoaMonCart(index) {
  let cart = docGioHang();
  cart.splice(index, 1);
  luuGioHang(cart);
  capNhatBadgeGioHang();
  hienThiGioHangDrawer();
}
/**
 * Thêm nhanh món vào giỏ hàng và tự động mở Drawer
 */
function themNhanhVaoGioHang(mon) {
  let cart = docGioHang();
  const themSoLuong = Number(mon.soLuong) || 1;
  const tonKho = mon.soLuongTon !== undefined && mon.soLuongTon !== null ? Number(mon.soLuongTon) : null;

  if (tonKho !== null && !Number.isNaN(tonKho)) {
    const tongHienTai = tinhTongSoLuongSanPham(cart, mon.id);
    if (tongHienTai + themSoLuong > tonKho) {
      hienCanhBaoGioHang(
        "Vượt quá số lượng tồn kho",
        `Món "${mon.tenSanPham}" chỉ còn tối đa ${tonKho} phần trong kho.`
      );
      return;
    }
  }

  const kpMoi = String(mon.khauPhan || "Tiêu chuẩn").trim();
  const dcMoi = String(mon.doCay || "Tiêu chuẩn").trim();
  const gcMoi = String(mon.ghiChu || "").trim();

  const viTriTrung = cart.findIndex(
    (item) =>
      item.id === mon.id &&
      String(item.khauPhan || "Tiêu chuẩn").trim() === kpMoi &&
      String(item.doCay || "Tiêu chuẩn").trim() === dcMoi &&
      String(item.ghiChu || "").trim() === gcMoi
  );

  if (viTriTrung > -1) {
    cart[viTriTrung].soLuong += themSoLuong;
    if (tonKho !== null && !Number.isNaN(tonKho)) cart[viTriTrung].soLuongTon = tonKho;
    cart[viTriTrung].selected = true;
  } else {
    cart.push({
      id: mon.id,
      tenSanPham: mon.tenSanPham,
      slug: mon.slug,
      hinhAnh: mon.hinhAnh,
      gia: Number(mon.gia) || 0,
      khauPhan: mon.khauPhan || "Tiêu chuẩn",
      doCay: mon.doCay || "Tiêu chuẩn",
      ghiChu: mon.ghiChu || "",
      soLuong: themSoLuong,
      soLuongTon: tonKho,
      selected: true,
    });
  }
  luuGioHang(cart);
  capNhatBadgeGioHang();

  // Hiện Toast thông báo nảy lên ở góc màn hình (không tự mở Drawer)
  hienThiToastThanhCong(mon.tenSanPham, mon.khauPhan);
} // <--- Dấu đóng ngoặc nhọn kết thúc hàm themNhanhVaoGioHang

/**
 * Hiển thị Toast thông báo thêm món thành công
 */
function hienThiToastThanhCong(tenMon, khauPhan) {
  const toastMsg = document.getElementById("toast-message");
  if (toastMsg) {
    toastMsg.textContent = khauPhan && khauPhan !== "Tiêu chuẩn"
      ? `Đã thêm 1x ${tenMon} (${khauPhan})`
      : `Đã thêm 1x ${tenMon}`;
  }

  const toastEl = document.getElementById("cart-toast");
  if (toastEl && window.bootstrap) {
    const toast = bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 3000 });
    toast.show();
  }
}

// ==========================================
// XUẤT CÁC HÀM TOÀN CỤC
// ==========================================
window.capNhatBadgeGioHang = capNhatBadgeGioHang;
window.hienThiGioHangDrawer = hienThiGioHangDrawer;
window.themNhanhVaoGioHang = themNhanhVaoGioHang;
window.hienThiToastThanhCong = hienThiToastThanhCong;