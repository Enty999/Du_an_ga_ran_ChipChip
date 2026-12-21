/**
 * JavaScript cho trang Quản trị Admin ChipChip
 */

document.addEventListener("DOMContentLoaded", () => {
  initSidebarToggle();
  initDeleteConfirm();
  initImagePreview();
  initFlashToast();
  initAutoOpenModal();
});

/**
 * Tự động mở Popup Modal khi trên URL có tham số ?openModal=them
 */
function initAutoOpenModal() {
  const urlParams = new URLSearchParams(window.location.search);
  const openModal = urlParams.get("openModal");
  if (!openModal) return;

  if (openModal === "them") {
    const firstAddModal = document.querySelector(".modal-overlay[id^='modalThem']");
    if (firstAddModal) {
      window.openAdminModal(firstAddModal.id);
    }
  } else {
    window.openAdminModal(openModal);
  }

  // Làm sạch query openModal trên thanh địa chỉ
  urlParams.delete("openModal");
  const cleanSearch = urlParams.toString();
  const newUrl = window.location.pathname + (cleanSearch ? `?${cleanSearch}` : "");
  window.history.replaceState({}, document.title, newUrl);
}

/**
 * Đóng mở Sidebar trên thiết bị di động
 */
function initSidebarToggle() {
  const toggleBtn = document.getElementById("admin-sidebar-toggle");
  const sidebar = document.getElementById("admin-sidebar");
  const backdrop = document.getElementById("admin-sidebar-backdrop");

  if (!toggleBtn || !sidebar) return;

  function openSidebar() {
    sidebar.classList.add("is-open");
    if (backdrop) backdrop.classList.remove("d-none");
  }

  function closeSidebar() {
    sidebar.classList.remove("is-open");
    if (backdrop) backdrop.classList.add("d-none");
  }

  toggleBtn.addEventListener("click", () => {
    if (sidebar.classList.contains("is-open")) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  if (backdrop) {
    backdrop.addEventListener("click", closeSidebar);
  }
}

/**
 * ==========================================================================
 * RESTFUL API CLIENT ĐỒNG BỘ CHO TOÀN BỘ PHÂN HỆ ADMIN
 * ==========================================================================
 */
window.adminApi = {
  _taoLoi(res, data) {
    const err = new Error(data.message || `Lỗi HTTP ${res.status}`);
    err.status = res.status;
    return err;
  },

  async get(url) {
    const res = await fetch(url, {
      headers: { "Accept": "application/json" },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw this._taoLoi(res, data);
    return data;
  },

  async post(url, body) {
    const isFormData = body instanceof FormData;
    const res = await fetch(url, {
      method: "POST",
      headers: isFormData ? { "Accept": "application/json" } : { "Content-Type": "application/json", "Accept": "application/json" },
      body: isFormData ? body : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw this._taoLoi(res, data);
    return data;
  },

  async put(url, body) {
    const isFormData = body instanceof FormData;
    const res = await fetch(url, {
      method: "PUT",
      headers: isFormData ? { "Accept": "application/json" } : { "Content-Type": "application/json", "Accept": "application/json" },
      body: isFormData ? body : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw this._taoLoi(res, data);
    return data;
  },

  async patch(url, body) {
    const isFormData = body instanceof FormData;
    const res = await fetch(url, {
      method: "PATCH",
      headers: isFormData ? { "Accept": "application/json" } : { "Content-Type": "application/json", "Accept": "application/json" },
      body: isFormData ? body : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw this._taoLoi(res, data);
    return data;
  },

  async delete(url) {
    const res = await fetch(url, {
      method: "DELETE",
      headers: { "Accept": "application/json" },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw this._taoLoi(res, data);
    return data;
  },
};

/**
 * Hộp thoại SweetAlert2 xác nhận xóa an toàn - Chuẩn RESTful DELETE không tải lại trang
 */
function initDeleteConfirm() {
  const deleteForms = document.querySelectorAll(".form-xac-nhan-xoa");
  deleteForms.forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const tenMuc = form.getAttribute("data-ten-muc") || "mục này";
      const submitBtn = form.querySelector('button[type="submit"]');
      const row = form.closest("tr");
      const url = form.getAttribute("action") || form.action;

      if (typeof Swal !== "undefined") {
        const result = await Swal.fire({
          title: "Xác nhận xóa?",
          text: `Bạn có chắc chắn muốn xóa "${tenMuc}" không? Thao tác này không thể hoàn tác!`,
          icon: "warning",
          showCancelButton: true,
          confirmButtonColor: "#C98F91",
          cancelButtonColor: "#8D7B6F",
          confirmButtonText: "Đồng ý xóa",
          cancelButtonText: "Hủy bỏ",
        });

        if (!result.isConfirmed) return;
      } else {
        if (!confirm(`Bạn có chắc chắn muốn xóa "${tenMuc}"?`)) return;
      }

      if (submitBtn) submitBtn.disabled = true;

      try {
        // Gửi RESTful DELETE tới API endpoint (Chỉ fallback POST khi 404/405, giữ nguyên lỗi nghiệp vụ 400)
        let res;
        try {
          res = await window.adminApi.delete(url);
        } catch (delErr) {
          if (delErr && (delErr.status === 404 || delErr.status === 405)) {
            res = await window.adminApi.post(url, {});
          } else {
            throw delErr;
          }
        }

        if (typeof Swal !== "undefined") {
          Swal.fire({
            toast: true,
            position: "top-end",
            icon: "success",
            title: res.message || `Đã xóa "${tenMuc}" thành công!`,
            showConfirmButton: false,
            timer: 2000,
            timerProgressBar: true,
          });
        }

        // Ẩn mượt mà hàng vừa xóa
        if (row) {
          row.style.transition = "all 0.35s ease";
          row.style.opacity = "0";
          row.style.transform = "translateX(25px)";
          setTimeout(() => {
            row.remove();
            // Cập nhật lại số lượng trong badge
            const countBadge = document.querySelector(".realtime-count-badge");
            if (countBadge) {
              const rows = document.querySelectorAll(".table-custom tbody tr:not(.empty-row):not(.realtime-empty-row)");
              countBadge.innerHTML = `<i class="fa-solid fa-filter" style="font-size: 10px; color: #8E9F8E;"></i> Hiển thị <b>${rows.length}</b>`;
            }
          }, 350);
        } else {
          // Nếu xóa từ trang chi tiết hoặc chỉnh sửa, chuyển hướng về trang danh sách
          const redirectUrl = form.getAttribute("data-redirect-url") || window.location.pathname.split("/").slice(0, 3).join("/");
          setTimeout(() => {
            window.location.href = redirectUrl;
          }, 1200);
        }
      } catch (err) {
        console.error("Lỗi xóa RESTful:", err);
        if (typeof Swal !== "undefined") {
          Swal.fire({
            icon: "error",
            title: "Lỗi xóa dữ liệu!",
            text: err.message || "Không thể xóa mục này do có ràng buộc dữ liệu.",
            confirmButtonColor: "#C98F91",
          });
        } else {
          alert("Lỗi: " + err.message);
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });
}

/**
 * Xem trước ảnh khi người dùng nhập URL ảnh hoặc chọn file
 */
function initImagePreview() {
  const urlInput = document.getElementById("input-hinh-anh");
  const previewImg = document.getElementById("img-preview");

  if (!urlInput || !previewImg) return;

  urlInput.addEventListener("input", (e) => {
    const val = e.target.value.trim();
    if (val) {
      previewImg.src = val;
    }
  });
}

/**
 * Hiển thị SweetAlert2 Toast cho thông báo hoặc lỗi
 */
function initFlashToast() {
  const urlParams = new URLSearchParams(window.location.search);
  const thongBao = urlParams.get("thongBao");
  const loi = urlParams.get("loi");

  if (typeof Swal === "undefined") return;

  if (thongBao) {
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: "success",
      title: decodeURIComponent(thongBao),
      showConfirmButton: false,
      timer: 3500,
      timerProgressBar: true,
    });
    // Làm sạch URL
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  if (loi) {
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: "error",
      title: decodeURIComponent(loi),
      showConfirmButton: false,
      timer: 4500,
      timerProgressBar: true,
    });
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

/**
 * ==========================================================================
 * HỆ THỐNG ĐIỀU KHIỂN POPUP MODAL (CHUẨN BATHBOOM)
 * ==========================================================================
 */

/**
 * Mở modal theo ID
 */
window.openAdminModal = function (modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.add("is-open");
  modal.classList.add("active");
  document.body.style.overflow = "hidden";
};

/**
 * Đóng modal theo ID
 */
window.closeAdminModal = function (modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.remove("is-open");
  modal.classList.remove("active");

  // Kiểm tra xem còn modal nào mở không
  const anyOpen = document.querySelector(".modal-overlay.is-open, .modal-overlay.active");
  if (!anyOpen) {
    document.body.style.overflow = "";
  }
};

/**
 * Bắt sự kiện click ra vùng nền tối để đóng modal
 */
window.handleBackdropClick = function (event, modalId) {
  if (event.target && event.target.id === modalId) {
    window.closeAdminModal(modalId);
  }
};

/**
 * Lắng nghe phím ESC để đóng nhanh bất kỳ modal nào đang mở
 */
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const openModals = document.querySelectorAll(".modal-overlay.is-open, .modal-overlay.active");
    openModals.forEach((m) => {
      m.classList.remove("is-open", "active");
    });
    document.body.style.overflow = "";
  }
});

/**
 * Gán sự kiện xem trước ảnh linh hoạt cho từng modal
 */
window.bindModalImagePreview = function (inputId, imgId) {
  const input = document.getElementById(inputId);
  const img = document.getElementById(imgId);
  if (!input || !img) return;

  function update() {
    const val = input.value.trim();
    if (val) {
      img.src = val;
    }
  }

  input.addEventListener("input", update);
  input.addEventListener("change", update);
};

/**
 * Nén ảnh trực tiếp trên trình duyệt (HTML5 Canvas -> WebP/JPEG nhẹ mượt)
 * sau đó đẩy lên RESTful API (/admin/api/upload-anh -> Local hoặc Cloudinary)
 */
window.nenAnhClient = function (file, { maxWidth = 800, maxHeight = 800, quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      return reject(new Error("Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP)!"));
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        // Ưu tiên nén sang chuẩn WebP siêu nhẹ, fallback JPEG
        let dataUrl = canvas.toDataURL("image/webp", quality);
        if (!dataUrl.startsWith("data:image/webp")) {
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }

        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error("Không thể đọc dữ liệu ảnh!"));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error("Lỗi khi đọc tệp từ máy tính!"));
    reader.readAsDataURL(file);
  });
};

/**
 * Xử lý chọn file ảnh -> Nén nhẹ -> Upload lên API -> Gán URL vào input và hiển thị Preview
 */
window.xuLiTaiAnhNen = async function (fileInput, targetInputId, previewImgId, thuMuc = "san-pham") {
  const file = fileInput.files && fileInput.files[0];
  if (!file) return;

  const targetInput = document.getElementById(targetInputId);
  const previewImg = document.getElementById(previewImgId);
  const labelBtn = fileInput.closest("label");
  const originalLabelHtml = labelBtn ? labelBtn.innerHTML : "";

  try {
    if (labelBtn) {
      labelBtn.classList.add("disabled");
      labelBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang nén & tải...</span>`;
    }

    // 1. Nén ảnh ngay trên trình duyệt để tránh lag
    const duLieuBase64 = await window.nenAnhClient(file, {
      maxWidth: 800,
      maxHeight: 800,
      quality: 0.82,
    });

    // Hiển thị ảnh xem trước tức thì
    if (previewImg) {
      previewImg.src = duLieuBase64;
    }

    // 2. Gửi lên API Router (/admin/api/upload-anh)
    const res = await window.adminApi.post("/admin/api/upload-anh", {
      duLieuBase64,
      tenFile: file.name,
      thuMuc,
    });

    const urlAnhMoi = res.data && res.data.url ? res.data.url : "";
    if (urlAnhMoi) {
      if (targetInput) {
        targetInput.value = urlAnhMoi;
      }
      if (previewImg) {
        previewImg.src = urlAnhMoi;
      }
    }

    if (typeof Swal !== "undefined") {
      const kb = res.data && res.data.kichThuoc ? Math.round(res.data.kichThuoc / 1024) : 45;
      const nguon = res.data && res.data.nguon === "cloudinary" ? "Cloudinary" : "Máy chủ";
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: `Đã nén (${kb}KB) & tải lên ${nguon}!`,
        showConfirmButton: false,
        timer: 2200,
        timerProgressBar: true,
      });
    }
  } catch (err) {
    console.error("Lỗi upload ảnh:", err);
    if (typeof Swal !== "undefined") {
      Swal.fire({
        icon: "error",
        title: "Không thể tải ảnh!",
        text: err.message || "Vui lòng kiểm tra lại định dạng ảnh.",
        confirmButtonColor: "#C98F91",
      });
    } else {
      alert("Lỗi tải ảnh: " + err.message);
    }
  } finally {
    fileInput.value = "";
    if (labelBtn) {
      labelBtn.classList.remove("disabled");
      labelBtn.innerHTML = originalLabelHtml;
    }
  }
};

/**
 * Chọn nhanh ảnh từ kho ảnh mẫu có sẵn trên hệ thống
 */
window.chonNhanhAnhMau = function (selectEl, targetInputId, previewImgId) {
  const val = selectEl.value;
  if (!val) return;
  const targetInput = document.getElementById(targetInputId);
  const previewImg = document.getElementById(previewImgId);
  if (targetInput) targetInput.value = val;
  if (previewImg) previewImg.src = val;
};

/**
 * ==========================================================================
 * XỬ LÝ SUBMIT FORM MODAL BẰNG RESTFUL API (POST / PUT)
 * ==========================================================================
 */
window.xuLiSubmitModalRestful = async function (formEl, options = {}) {
  const {
    method = "POST",
    url = formEl.action,
    modalId = null,
    onSuccess = null,
  } = options;

  const submitBtn = formEl.querySelector('button[type="submit"]');
  const originalHtml = submitBtn ? submitBtn.innerHTML : "";

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang lưu...</span>`;
  }

  try {
    const formData = new FormData(formEl);
    const body = {};

    formData.forEach((value, key) => {
      body[key] = value;
    });

    // Quét tất cả checkbox để gửi boolean chính xác
    formEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      if (cb.name) {
        body[cb.name] = cb.checked;
      }
    });

    let res;
    const httpMethod = method.toUpperCase();
    if (httpMethod === "PUT") {
      res = await window.adminApi.put(url, body);
    } else if (httpMethod === "PATCH") {
      res = await window.adminApi.patch(url, body);
    } else {
      res = await window.adminApi.post(url, body);
    }

    if (modalId) {
      window.closeAdminModal(modalId);
    }

    if (typeof window.pushAdminNotification === "function") {
      window.pushAdminNotification({
        titleHtml: `<strong>Bạn</strong> vừa cập nhật dữ liệu thành công: <strong>${res.message || "Đã lưu thay đổi"}</strong>`,
        category: "he-thong",
        type: "admin_action",
      });
    }

    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: res.message || "Thao tác thành công!",
        showConfirmButton: false,
        timer: 1500,
        timerProgressBar: true,
      });
    }

    setTimeout(() => {
      if (typeof onSuccess === "function") {
        onSuccess(res);
      } else {
        window.location.reload();
      }
    }, 1000);
  } catch (err) {
    console.error("Lỗi submit modal RESTful:", err);
    if (typeof Swal !== "undefined") {
      Swal.fire({
        icon: "error",
        title: "Không thể lưu!",
        text: err.message || "Đã xảy ra lỗi khi gửi yêu cầu lên máy chủ.",
        confirmButtonColor: "#C98F91",
      });
    } else {
      alert("Lỗi: " + err.message);
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHtml;
    }
  }
};

/**
 * ==========================================================================
 * CÔNG TẮC BẬT/TẮT TRẠNG THÁI RESTFUL API (AJAX PATCH TỨC THÌ)
 * ==========================================================================
 */
window.toggleTrangThaiApi = async function (checkbox, url, activeText, inactiveText, activeVal, inactiveVal) {
  const isChecked = checkbox.checked;
  const newVal = isChecked ? activeVal : inactiveVal;
  const switchBox = checkbox.closest(".switch, .bb-switch") || checkbox.parentElement;
  const cellEl = checkbox.closest("td");
  const labelEl = (cellEl ? cellEl.querySelector(".switch-status-label, .bb-switch-label") : null) || checkbox.parentElement.querySelector(".bb-switch-label");
  const rowEl = checkbox.closest("tr");

  // Vô hiệu hóa tạm thời để tránh bấm liên tục khi đang gửi request
  checkbox.disabled = true;
  if (switchBox) switchBox.classList.add("is-disabled");

  try {
    let res;
    // Thử gọi chuẩn RESTful PATCH trước (Chỉ fallback POST nếu 404/405, giữ nguyên lỗi 400)
    try {
      res = await window.adminApi.patch(url, { trangThai: newVal });
    } catch (e1) {
      if (e1 && (e1.status === 404 || e1.status === 405)) {
        res = await window.adminApi.post(url, { trangThai: newVal, isAjax: true });
      } else {
        throw e1;
      }
    }

    // Cập nhật nhãn chữ
    if (labelEl) {
      labelEl.textContent = isChecked ? activeText : inactiveText;
      labelEl.style.color = isChecked ? "#2e7d32" : "#888888";
    }

    // Cập nhật giao diện hàng
    if (rowEl) {
      if (!isChecked) {
        rowEl.classList.add("row-disabled", "is-disabled");
      } else {
        rowEl.classList.remove("row-disabled", "is-disabled");
      }
    }

    // Hiển thị toast thành công
    if (typeof window.pushAdminNotification === "function") {
      window.pushAdminNotification({
        titleHtml: `Đã chuyển trạng thái công tắc sang <strong>${isChecked ? activeText : inactiveText}</strong>.`,
        category: "he-thong",
        type: "admin_action",
      });
    }
    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: isChecked ? `Đã kích hoạt: ${activeText}` : `Đã tạm ẩn: ${inactiveText}`,
        showConfirmButton: false,
        timer: 1800,
        timerProgressBar: true,
      });
    }
  } catch (err) {
    console.error("Lỗi toggle API:", err);
    // Hoàn tác checkbox
    checkbox.checked = !isChecked;
    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "error",
        title: err.message || "Lỗi khi cập nhật trạng thái!",
        showConfirmButton: false,
        timer: 3000,
      });
    }
  } finally {
    checkbox.disabled = false;
    if (switchBox) switchBox.classList.remove("is-disabled");
  }
};

/**
 * ==========================================================================
 * CẬP NHẬT TRẠNG THÁI ĐƠN HÀNG TỨC THÌ (RESTFUL AJAX PATCH API)
 * ==========================================================================
 */
window.LUONG_CHUYEN_DON_HOP_LE = {
  "cho-xac-nhan": ["cho-xac-nhan", "da-xac-nhan", "dang-che-bien", "da-huy"],
  "da-xac-nhan": ["da-xac-nhan", "dang-che-bien", "dang-giao", "da-huy"],
  "dang-che-bien": ["dang-che-bien", "dang-giao", "da-giao", "da-huy"],
  "dang-giao": ["dang-giao", "da-giao", "da-huy"],
  "da-giao": ["da-giao"],
  "da-huy": ["da-huy"],
};

window.khoaOptionTrangThaiDon = function (selectEl, trangThaiHienTai) {
  if (!selectEl) return;
  const st = trangThaiHienTai || selectEl.value;
  const hopLe = window.LUONG_CHUYEN_DON_HOP_LE[st] || [st];
  Array.from(selectEl.options).forEach((opt) => {
    if (!opt.dataset.origLabel) {
      opt.dataset.origLabel = opt.textContent.trim();
    }
    const choPhep = hopLe.includes(opt.value);
    opt.disabled = !choPhep;
    if (!choPhep) {
      const chuSach = opt.dataset.origLabel.replace(/^[^\p{L}\p{N}]+/u, "").trim();
      opt.textContent = `🔒 ${chuSach}`;
      opt.style.color = "#A69D95";
      opt.style.backgroundColor = "#F6F3EF";
    } else {
      opt.textContent = opt.dataset.origLabel;
      opt.style.color = "";
      opt.style.backgroundColor = "";
    }
  });
  if (st === "da-giao" || st === "da-huy") {
    selectEl.disabled = true;
    selectEl.title = st === "da-giao" ? "Đơn đã giao thành công — không thể thay đổi hoặc hủy" : "Đơn đã hủy — không thể thay đổi trạng thái";
  } else {
    selectEl.disabled = false;
    selectEl.title = "";
  }
};

window.capNhatTrangThaiDonHangApi = async function (selectEl, donId) {
  const newVal = selectEl.value;
  const rowEl = selectEl.closest("tr");
  const oldVal = selectEl.getAttribute("data-current-val") || selectEl.value;

  if (newVal === oldVal) return;

  const hopLe = window.LUONG_CHUYEN_DON_HOP_LE[oldVal] || [];
  if (!hopLe.includes(newVal)) {
    selectEl.value = oldVal;
    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "warning",
        title: "Không thể chuyển sang trạng thái này! Vui lòng đi đúng quy trình.",
        showConfirmButton: false,
        timer: 2800,
      });
    }
    return;
  }

  let lyDoHuy = "";
  if (newVal === "da-huy" && typeof Swal !== "undefined") {
    const confirm = await Swal.fire({
      title: "Xác nhận hủy đơn hàng?",
      text: "Tồn kho các món trong đơn sẽ tự động được hoàn lại và đơn sẽ khóa trạng thái.",
      input: "text",
      inputPlaceholder: "Nhập lý do hủy (VD: Khách yêu cầu hủy, Không liên lạc được...)",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Xác nhận hủy đơn",
      cancelButtonText: "Giữ lại đơn",
      confirmButtonColor: "#D32F2F",
      cancelButtonColor: "#8D7B6F",
    });
    if (!confirm.isConfirmed) {
      selectEl.value = oldVal;
      return;
    }
    lyDoHuy = (confirm.value || "Quản trị viên hủy đơn").trim();
  }

  selectEl.disabled = true;

  try {
    const payload = { trangThaiDonHang: newVal };
    if (lyDoHuy) payload.lyDoHuy = lyDoHuy;

    const res = await window.adminApi.patch(`/admin/api/don-hang/${donId}/trang-thai`, payload);

    selectEl.setAttribute("data-current-val", newVal);
    window.khoaOptionTrangThaiDon(selectEl, newVal);

    if (rowEl) {
      rowEl.setAttribute("data-trangthaidh", newVal);
      if (newVal === "da-huy") {
        rowEl.classList.add("row-disabled", "is-disabled");
      } else {
        rowEl.classList.remove("row-disabled", "is-disabled");
      }
    }

    const tipWrap = selectEl.closest("[data-bb-tip]") || selectEl.parentElement;
    if (tipWrap) {
      if (newVal === "da-giao") {
        tipWrap.setAttribute("data-bb-tip", "Đơn đã giao thành công — đã khóa không thể hủy hoặc đổi ngược");
      } else if (newVal === "da-huy") {
        tipWrap.setAttribute("data-bb-tip", "Đơn đã hủy và hoàn tồn kho — không thể đổi trạng thái");
      }
    }

    if (typeof window.pushAdminNotification === "function") {
      window.pushAdminNotification({
        titleHtml: `Đã cập nhật trạng thái đơn hàng sang <strong>${newVal}</strong>.`,
        category: "don-hang",
        type: newVal === "da-huy" ? "order_cancel" : newVal === "da-giao" ? "order_done" : "order_confirmed",
      });
    }

    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: res.message || "Đã cập nhật trạng thái đơn hàng!",
        showConfirmButton: false,
        timer: 2000,
        timerProgressBar: true,
      });
    }

    // Nếu chuyển sang trạng thái chốt cuối (Hoàn tất / Đã hủy), làm mới nhẹ để đồng bộ nút Xóa, huy hiệu Thanh toán & badge sidebar
    if (newVal === "da-giao" || newVal === "da-huy") {
      setTimeout(() => window.location.reload(), 1000);
    }
  } catch (err) {
    console.error("Lỗi cập nhật trạng thái đơn:", err);
    if (oldVal) selectEl.value = oldVal;
    window.khoaOptionTrangThaiDon(selectEl, oldVal);
    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "error",
        title: err.message || "Không thể cập nhật trạng thái đơn hàng!",
        showConfirmButton: false,
        timer: 3200,
      });
    }
  }
};

/**
 * ==========================================================================
 * BỘ LỌC TỰ ĐỘNG REALTIME CHO TOÀN BỘ BẢNG QUẢN TRỊ (KHÔNG CẦN BẤM NÚT LỌC)
 * ==========================================================================
 */
window.initRealtimeTableFilter = function ({
  tableSelector = ".table-custom",
  searchInputId = "realtime-search-input",
  clearBtnId = "realtime-search-clear",
  selectIds = [],
  countBadgeId = "realtime-count-badge",
  pageSizeDefault = 20,
  customRowFilter = null,
  onFilterChange = null,
}) {
  const table = document.querySelector(tableSelector);
  const searchInput = document.getElementById(searchInputId);
  const clearBtn = document.getElementById(clearBtnId);
  const countBadge = document.getElementById(countBadgeId);
  const selects = selectIds.map((id) => document.getElementById(id)).filter(Boolean);

  if (!table) return;

  let currentPage = 1;
  let pageSize = Number(pageSizeDefault) || 20;

  // Tạo thanh phân trang thông minh gắn ngay dưới bảng (.bb-card)
  const cardWrap = table.closest(".bb-card") || table.parentElement;
  let pagerEl = cardWrap ? cardWrap.querySelector(".bb-smart-pager") : null;
  if (cardWrap && !pagerEl) {
    pagerEl = document.createElement("div");
    pagerEl.className = "bb-smart-pager";
    cardWrap.appendChild(pagerEl);
  }

  function layDanhSachHang() {
    return Array.from(table.querySelectorAll("tbody tr")).filter(
      (r) => !r.classList.contains("empty-row") && !r.classList.contains("realtime-empty-row") && r.querySelectorAll("td").length > 1
    );
  }

  function veThanhPhanTrang(matchedCount, totalRows, startIdx, endIdx, totalPages) {
    if (!pagerEl) return;
    if (totalRows === 0) {
      pagerEl.style.display = "none";
      return;
    }
    pagerEl.style.display = "flex";

    const hienTu = matchedCount === 0 ? 0 : startIdx + 1;
    const hienDen = Math.min(endIdx, matchedCount);

    let pageBtnsHtml = "";
    if (totalPages > 1) {
      pageBtnsHtml += `<button type="button" class="bb-sp-btn" ${currentPage <= 1 ? "disabled" : ""} data-page="${currentPage - 1}" title="Trang trước"><i class="fa-solid fa-chevron-left"></i></button>`;
      for (let p = 1; p <= totalPages; p++) {
        if (totalPages <= 7 || p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1) {
          pageBtnsHtml += `<button type="button" class="bb-sp-btn ${p === currentPage ? "is-active" : ""}" data-page="${p}">${p}</button>`;
        } else if (Math.abs(p - currentPage) === 2) {
          pageBtnsHtml += `<span class="bb-sp-dots">…</span>`;
        }
      }
      pageBtnsHtml += `<button type="button" class="bb-sp-btn" ${currentPage >= totalPages ? "disabled" : ""} data-page="${currentPage + 1}" title="Trang sau"><i class="fa-solid fa-chevron-right"></i></button>`;
    }

    pagerEl.innerHTML = `
      <div class="bb-sp-left">
        <span>Hiển thị <strong>${hienTu}–${hienDen}</strong> trên <strong>${matchedCount}</strong> mục${matchedCount < totalRows ? ` (lọc từ ${totalRows})` : ""}</span>
        <select class="bb-sp-size" title="Số dòng mỗi trang">
          <option value="10" ${pageSize === 10 ? "selected" : ""}>10 dòng / trang</option>
          <option value="20" ${pageSize === 20 ? "selected" : ""}>20 dòng / trang</option>
          <option value="50" ${pageSize === 50 ? "selected" : ""}>50 dòng / trang</option>
        </select>
      </div>
      <div class="bb-sp-right">${pageBtnsHtml}</div>
    `;

    const sizeSel = pagerEl.querySelector(".bb-sp-size");
    if (sizeSel) {
      sizeSel.addEventListener("change", () => {
        pageSize = Number(sizeSel.value) || 20;
        currentPage = 1;
        locDuLieu(false);
      });
    }

    pagerEl.querySelectorAll(".bb-sp-btn[data-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = Number(btn.getAttribute("data-page"));
        if (target >= 1 && target <= totalPages && target !== currentPage) {
          currentPage = target;
          locDuLieu(false);
          const topEl = table.closest(".bb-card");
          if (topEl) topEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    });
  }

  function locDuLieu(resetPage = true) {
    if (resetPage) currentPage = 1;

    const rows = layDanhSachHang();
    const totalRows = rows.length;
    const keyword = searchInput ? searchInput.value.trim().toLowerCase() : "";

    if (clearBtn) {
      clearBtn.style.display = keyword ? "inline-block" : "none";
    }

    const selectValues = selects.map((sel) => ({
      filterKey: sel.getAttribute("data-filter-key") || "",
      val: sel.value,
    }));

    const matchedRows = [];

    rows.forEach((row) => {
      const text = row.textContent.toLowerCase();
      let matchKeyword = !keyword || text.includes(keyword);

      let matchSelects = true;
      for (const s of selectValues) {
        if (s.val && s.val !== "tat-ca") {
          const rowDataVal = row.getAttribute(`data-${s.filterKey}`);
          if (rowDataVal) {
            if (rowDataVal !== s.val) {
              matchSelects = false;
              break;
            }
          } else if (!text.includes(s.val.toLowerCase())) {
            matchSelects = false;
            break;
          }
        }
      }

      let matchCustom = true;
      if (typeof customRowFilter === "function") {
        matchCustom = Boolean(customRowFilter(row));
      }

      if (matchKeyword && matchSelects && matchCustom) {
        matchedRows.push(row);
      } else {
        row.style.display = "none";
      }
    });

    const visibleCount = matchedRows.length;
    const totalPages = Math.max(1, Math.ceil(visibleCount / pageSize));
    if (currentPage > totalPages) currentPage = totalPages;

    const startIdx = (currentPage - 1) * pageSize;
    const endIdx = startIdx + pageSize;

    matchedRows.forEach((row, idx) => {
      row.style.display = idx >= startIdx && idx < endIdx ? "" : "none";
    });

    if (countBadge) {
      countBadge.innerHTML = `<i class="fa-solid fa-filter" style="font-size: 10px; color: #8E9F8E;"></i> Hiển thị <b>${visibleCount}</b> / ${totalRows}`;
    }

    if (typeof onFilterChange === "function") {
      onFilterChange({ matchedRows, totalRows, visibleCount });
    }

    veThanhPhanTrang(visibleCount, totalRows, startIdx, endIdx, totalPages);

    let emptyRow = table.querySelector(".realtime-empty-row");
    if (visibleCount === 0 && totalRows > 0) {
      if (!emptyRow) {
        emptyRow = document.createElement("tr");
        emptyRow.className = "realtime-empty-row";
        const cols = table.querySelectorAll("thead th").length || 8;
        emptyRow.innerHTML = `
          <td colspan="${cols}" style="text-align: center; padding: 40px 20px; color: #888;">
            <i class="fa-solid fa-magnifying-glass" style="font-size: 28px; color: #DCD4CC; margin-bottom: 8px; display: block;"></i>
            <strong style="color: #554845;">Không tìm thấy mục nào phù hợp với bộ lọc hiện tại.</strong>
            <p class="small text-muted mb-0">Thử xóa từ khóa hoặc chọn "Tất cả" để xem lại dữ liệu.</p>
          </td>
        `;
        table.querySelector("tbody").appendChild(emptyRow);
      } else {
        emptyRow.style.display = "";
      }
    } else if (emptyRow) {
      emptyRow.style.display = "none";
    }
  }

  window.refreshAdminTablePagination = (resetPage = false) => locDuLieu(resetPage);

  if (searchInput) {
    searchInput.addEventListener("input", () => locDuLieu(true));
  }

  if (clearBtn && searchInput) {
    clearBtn.addEventListener("click", () => {
      searchInput.value = "";
      locDuLieu(true);
      searchInput.focus();
    });
  }

  selects.forEach((sel) => {
    sel.addEventListener("change", () => locDuLieu(true));
  });

  locDuLieu(true);
};

/**
 * ==========================================================================
 * HÀM TẠO SLUG TIẾNG VIỆT CHUẨN CLIENT-SIDE (TỰ ĐỘNG ĐỒNG BỘ TỪ TÊN)
 * ==========================================================================
 */
window.taoSlug = function (chuoi) {
  if (!chuoi) return "";
  let str = chuoi.toString().toLowerCase().trim();
  str = str
    .replace(/[áàảãạăắằẳẵặâấầẩẫậ]/g, "a")
    .replace(/[éèẻẽẹêếềểễệ]/g, "e")
    .replace(/[íìỉĩị]/g, "i")
    .replace(/[óòỏõọôốồổỗộơớờởỡợ]/g, "o")
    .replace(/[úùủũụưứừửữự]/g, "u")
    .replace(/[ýỳỷỹỵ]/g, "y")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
  return str;
};

// Tự động kết nối tất cả các trường slug với nguồn tên tương ứng
document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll("[data-slug-source]").forEach(function (slugTarget) {
    const sourceSelector = slugTarget.getAttribute("data-slug-source");
    const sourceEl = document.querySelector(sourceSelector);
    if (sourceEl) {
      sourceEl.addEventListener("input", function () {
        slugTarget.value = window.taoSlug(this.value);
      });
    }
  });
});

/**
 * ==========================================================================
 * LIGHTBOX XEM ẢNH PHÓNG TO 1:1 (1024x1024) CHO TRANG SẢN PHẨM & AI RENDER
 * ==========================================================================
 */
window.openImageLightbox = function (src, caption = "Xem trước ảnh sản phẩm 1:1 (1024x1024)") {
  if (!src) return;
  let overlay = document.getElementById("bbImageLightbox");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "bbImageLightbox";
    overlay.style.cssText =
      "display:none;position:fixed;inset:0;z-index:99999;background:rgba(28,22,20,0.84);backdrop-filter:blur(6px);align-items:center;justify-content:center;padding:24px;cursor:zoom-out;";
    overlay.innerHTML = `
      <div style="position:relative;max-width:560px;width:100%;background:#FFFDFB;border-radius:18px;padding:14px;box-shadow:0 25px 70px rgba(0,0,0,0.45);border:3px solid #6E5D53;cursor:default;" onclick="event.stopPropagation()">
        <button type="button" onclick="window.closeImageLightbox()" style="position:absolute;top:-14px;right:-14px;width:36px;height:36px;border-radius:50%;border:2px solid #6E5D53;background:#FFFDFB;color:#4A3E3D;font-size:20px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.2);display:flex;align-items:center;justify-content:center;" title="Đóng (ESC)">&times;</button>
        <div style="width:100%;aspect-ratio:1/1;border-radius:12px;overflow:hidden;background:#F9F5F0;border:1.5px solid #E6DCD2;display:flex;align-items:center;justify-content:center;">
          <img id="bbLightboxImg" src="" alt="Preview 1:1" style="width:100%;height:100%;object-fit:cover;display:block;">
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px;padding:0 4px;gap:10px;">
          <span id="bbLightboxCaption" style="font-size:12.5px;font-weight:700;color:#4A3E3D;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
          <span style="font-size:11px;font-weight:700;color:#6E5536;background:#FDF3E7;border:1px solid #E5C185;padding:2px 9px;border-radius:20px;white-space:nowrap;">1:1 • 1024×1024</span>
        </div>
      </div>
    `;
    overlay.addEventListener("click", () => window.closeImageLightbox());
    document.body.appendChild(overlay);
  }

  const img = document.getElementById("bbLightboxImg");
  const cap = document.getElementById("bbLightboxCaption");
  if (img) img.src = src;
  if (cap) cap.textContent = caption;
  overlay.style.display = "flex";
};

window.closeImageLightbox = function () {
  const overlay = document.getElementById("bbImageLightbox");
  if (overlay) overlay.style.display = "none";
};

/**
 * ==========================================================================
 * AI GỢI Ý MÔ TẢ MÓN ĂN & AI RENDER ẢNH STUDIO 1:1 (9ROUTER + CLOUDINARY)
 * ==========================================================================
 */
window.taoMoTaAiSanPham = async function (btnEl, opts = {}) {
  const form = btnEl.closest("form") || document;
  const tenEl = opts.tenSelector ? document.querySelector(opts.tenSelector) : form.querySelector('[name="tenSanPham"]');
  const dmEl = opts.danhMucSelector ? document.querySelector(opts.danhMucSelector) : form.querySelector('[name="maDanhMuc"]');
  const giaEl = opts.giaSelector ? document.querySelector(opts.giaSelector) : form.querySelector('[name="giaGoc"]');
  const khauPhanEl = opts.khauPhanSelector ? document.querySelector(opts.khauPhanSelector) : form.querySelector('[name="khauPhan"]');
  const moTaEl = opts.moTaSelector ? document.querySelector(opts.moTaSelector) : form.querySelector('[name="moTa"]');
  const promptEl = opts.promptSelector ? document.querySelector(opts.promptSelector) : null;

  const tenSanPham = tenEl ? tenEl.value.trim() : "";
  if (!tenSanPham) {
    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "warning",
        title: "Vui lòng nhập Tên món ăn trước khi gọi AI viết mô tả!",
        showConfirmButton: false,
        timer: 2600,
      });
    }
    if (tenEl) tenEl.focus();
    return;
  }

  let tenDanhMuc = "";
  if (dmEl && dmEl.options && dmEl.selectedIndex >= 0) {
    tenDanhMuc = dmEl.options[dmEl.selectedIndex].text.replace(/^--.*--$/, "").trim();
  }

  const oldHtml = btnEl.innerHTML;
  btnEl.disabled = true;
  btnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang viết...</span>`;

  try {
    const res = await window.adminApi.post("/admin/api/ai/mo-ta", {
      tenSanPham,
      tenDanhMuc,
      giaGoc: giaEl ? Number(giaEl.value || 0) : 0,
      khauPhan: khauPhanEl ? khauPhanEl.value.trim() : "1 phần",
      moTaHienTai: moTaEl ? moTaEl.value.trim() : "",
      yeuCauThem: promptEl ? promptEl.value.trim() : "",
    });

    const moTaMoi = res.moTa || res.description || (res.data && res.data.moTa) || "";
    if (moTaEl && moTaMoi) {
      moTaEl.value = moTaMoi;
      moTaEl.style.transition = "box-shadow 0.3s ease, border-color 0.3s ease";
      moTaEl.style.borderColor = "#D4AF37";
      moTaEl.style.boxShadow = "0 0 0 3px rgba(212, 175, 55, 0.22)";
      setTimeout(() => {
        moTaEl.style.borderColor = "";
        moTaEl.style.boxShadow = "";
      }, 1500);
    }

    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: "✨ AI đã viết xong mô tả hương vị món ăn!",
        showConfirmButton: false,
        timer: 2200,
      });
    }
  } catch (err) {
    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "error",
        title: err.message || "Không thể tạo mô tả AI lúc này",
        showConfirmButton: false,
        timer: 3000,
      });
    }
  } finally {
    btnEl.disabled = false;
    btnEl.innerHTML = oldHtml;
  }
};

window.renderAnhAiSanPham = async function (btnEl, opts = {}) {
  const form = btnEl.closest("form") || document;
  const tenEl = opts.tenSelector ? document.querySelector(opts.tenSelector) : form.querySelector('[name="tenSanPham"]');
  const dmEl = opts.danhMucSelector ? document.querySelector(opts.danhMucSelector) : form.querySelector('[name="maDanhMuc"]');
  const moTaEl = opts.moTaSelector ? document.querySelector(opts.moTaSelector) : form.querySelector('[name="moTa"]');
  const promptEl = opts.promptSelector ? document.querySelector(opts.promptSelector) : null;
  const inputUrlEl = opts.inputUrlId ? document.getElementById(opts.inputUrlId) : form.querySelector('[name="hinhAnh"]');
  const previewImgEl = opts.previewImgId ? document.getElementById(opts.previewImgId) : null;

  const tenSanPham = tenEl ? tenEl.value.trim() : "";
  if (!tenSanPham) {
    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "warning",
        title: "Vui lòng nhập Tên món ăn trước khi Render ảnh AI!",
        showConfirmButton: false,
        timer: 2600,
      });
    }
    if (tenEl) tenEl.focus();
    return;
  }

  let tenDanhMuc = "";
  if (dmEl && dmEl.options && dmEl.selectedIndex >= 0) {
    tenDanhMuc = dmEl.options[dmEl.selectedIndex].text.replace(/^--.*--$/, "").trim();
  }

  const oldHtml = btnEl.innerHTML;
  const studioBox = btnEl.closest(".bb-media-studio-box");
  const thumbBox = previewImgEl ? previewImgEl.closest(".bb-media-thumb-1x1") : null;

  // Tạo lớp phủ hiệu ứng quét Laser & LED holographic trên khung ảnh 1:1
  let scanOverlay = null;
  if (thumbBox) {
    thumbBox.classList.add("is-ai-rendering");
    scanOverlay = document.createElement("div");
    scanOverlay.className = "bb-ai-scan-overlay";
    scanOverlay.innerHTML = `
      <div class="bb-ai-scan-beam"></div>
      <div class="bb-ai-scan-grid"></div>
      <div class="bb-ai-scan-badge"><i class="fa-solid fa-wand-magic-sparkles"></i></div>
    `;
    thumbBox.appendChild(scanOverlay);
  }
  if (studioBox) studioBox.classList.add("is-ai-rendering");

  btnEl.disabled = true;
  btnEl.classList.add("is-ai-led-loading");

  const buocTai = [
    "Đang đọc prompt AI...",
    "Đang phác thảo bố cục 1:1...",
    "Đang vẽ chi tiết & ánh sáng...",
    "Đang tối ưu & lưu Cloudinary...",
  ];
  let idxBuoc = 0;
  btnEl.innerHTML = `<i class="fa-solid fa-sparkles fa-spin"></i> <span>${buocTai[0]}</span>`;
  const stepTimer = setInterval(() => {
    idxBuoc = (idxBuoc + 1) % buocTai.length;
    btnEl.innerHTML = `<i class="fa-solid fa-sparkles fa-spin"></i> <span>${buocTai[idxBuoc]}</span>`;
  }, 2400);

  try {
    const res = await window.adminApi.post("/admin/api/ai/render-anh", {
      tenSanPham,
      tenDanhMuc,
      moTa: moTaEl ? moTaEl.value.trim() : "",
      yeuCauThem: promptEl ? promptEl.value.trim() : "",
    });

    const urlMoi = res.url || (res.data && res.data.url);
    if (!urlMoi) throw new Error("Không nhận được đường dẫn ảnh từ AI.");

    if (inputUrlEl) inputUrlEl.value = urlMoi;
    if (previewImgEl) {
      previewImgEl.src = urlMoi;
      previewImgEl.style.opacity = "1";
    }
    if (thumbBox) {
      thumbBox.classList.add("is-ai-flash");
      setTimeout(() => thumbBox.classList.remove("is-ai-flash"), 900);
    }

    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: `✨ Đã Render ảnh AI 1:1 (${res.nguonLuu === "cloudinary" ? "Cloudinary" : "Local Studio"})!`,
        showConfirmButton: false,
        timer: 2600,
      });
    }
  } catch (err) {
    if (previewImgEl) previewImgEl.style.opacity = "1";
    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "error",
        title: err.message || "Lỗi khi Render ảnh AI",
        showConfirmButton: false,
        timer: 3200,
      });
    }
  } finally {
    clearInterval(stepTimer);
    if (scanOverlay && scanOverlay.parentNode) scanOverlay.parentNode.removeChild(scanOverlay);
    if (thumbBox) thumbBox.classList.remove("is-ai-rendering");
    if (studioBox) studioBox.classList.remove("is-ai-rendering");
    btnEl.classList.remove("is-ai-led-loading");
    btnEl.disabled = false;
    btnEl.innerHTML = oldHtml;
  }
};

window.goiYVoucherAi = async function (btnEl, formId = "modalThemKhuyenMai") {
  const container = document.getElementById(formId) || btnEl.closest("form") || document;
  const promptEl = container.querySelector(".ai-voucher-prompt");
  const mucTieu = promptEl ? promptEl.value.trim() : "";

  const oldHtml = btnEl.innerHTML;
  btnEl.disabled = true;
  btnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>AI đang tính toán...</span>`;

  try {
    const res = await window.adminApi.post("/admin/api/ai/goi-y-voucher", { mucTieu });
    const v = res.voucher || (res.data && res.data.voucher);
    if (v) {
      const setVal = (name, val) => {
        const el = container.querySelector(`[name="${name}"]`);
        if (el && val !== undefined) el.value = val;
      };
      setVal("maCode", v.maCode);
      setVal("tieuDe", v.tieuDe);
      setVal("loaiGiamGia", v.loaiGiamGia);
      setVal("giaTriGiam", v.giaTriGiam);
      setVal("giamToiDa", v.giamToiDa);
      setVal("donHangToiThieu", v.donHangToiThieu);
      setVal("soLuong", v.soLuong);
      setVal("moTa", v.moTa);
      if (typeof window.dongBoLoaiGiamGiaUI === "function") {
        window.dongBoLoaiGiamGiaUI(formId === "modalSuaKhuyenMai" ? "edit" : "add");
      }

      if (typeof Swal !== "undefined") {
        Swal.fire({
          toast: true,
          position: "top-end",
          icon: "success",
          title: `✨ AI đã điền đề xuất mã ${v.maCode}!`,
          showConfirmButton: false,
          timer: 2400,
        });
      }
    }
  } catch (err) {
    if (typeof Swal !== "undefined") {
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "error",
        title: err.message || "Không thể gọi AI đề xuất voucher",
        showConfirmButton: false,
        timer: 3000,
      });
    }
  } finally {
    btnEl.disabled = false;
    btnEl.innerHTML = oldHtml;
  }
};



