/**
 * Helper gọi API Hành chính Việt Nam (esgoo.net, fallback provinces.open-api.vn)
 * Gắn 3 ô chọn liên hoàn: Tỉnh/Thành -> Quận/Huyện -> Phường/Xã
 * Kèm custom searchable dropdown đồng bộ giao diện ChipChip (bỏ popup xanh mặc định của OS)
 */
(function (global) {
  const ESGOO_BASE = "https://esgoo.net/api-tinhthanh";
  const OPEN_API_BASE = "https://provinces.open-api.vn/api";

  let cacheProvinces = null;
  const cacheDistricts = new Map();
  const cacheWards = new Map();

  async function fetchJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function layDanhSachTinh() {
    if (cacheProvinces) return cacheProvinces;
    try {
      const json = await fetchJson(`${ESGOO_BASE}/1/0.htm`);
      if (json && json.error === 0 && Array.isArray(json.data)) {
        cacheProvinces = json.data.map((p) => ({
          code: String(p.id),
          name: p.full_name || p.name,
          source: "esgoo",
        }));
        return cacheProvinces;
      }
    } catch (_) {}

    const list = await fetchJson(`${OPEN_API_BASE}/?depth=1`);
    cacheProvinces = (Array.isArray(list) ? list : []).map((p) => ({
      code: String(p.code),
      name: p.name,
      source: "openapi",
    }));
    return cacheProvinces;
  }

  async function layDanhSachQuan(tinhCode, source = "esgoo") {
    const key = `${source}:${tinhCode}`;
    if (cacheDistricts.has(key)) return cacheDistricts.get(key);

    if (source === "esgoo") {
      try {
        const json = await fetchJson(`${ESGOO_BASE}/2/${encodeURIComponent(tinhCode)}.htm`);
        if (json && json.error === 0 && Array.isArray(json.data)) {
          const data = json.data.map((d) => ({
            code: String(d.id),
            name: d.full_name || d.name,
            source: "esgoo",
          }));
          cacheDistricts.set(key, data);
          return data;
        }
      } catch (_) {}
    }

    const detail = await fetchJson(`${OPEN_API_BASE}/p/${encodeURIComponent(tinhCode)}?depth=2`);
    const data = (detail && Array.isArray(detail.districts) ? detail.districts : []).map((d) => ({
      code: String(d.code),
      name: d.name,
      source: "openapi",
    }));
    cacheDistricts.set(key, data);
    return data;
  }

  async function layDanhSachPhuong(quanCode, source = "esgoo") {
    const key = `${source}:${quanCode}`;
    if (cacheWards.has(key)) return cacheWards.get(key);

    if (source === "esgoo") {
      try {
        const json = await fetchJson(`${ESGOO_BASE}/3/${encodeURIComponent(quanCode)}.htm`);
        if (json && json.error === 0 && Array.isArray(json.data)) {
          const data = json.data.map((w) => ({
            code: String(w.id),
            name: w.full_name || w.name,
          }));
          cacheWards.set(key, data);
          return data;
        }
      } catch (_) {}
    }

    const detail = await fetchJson(`${OPEN_API_BASE}/d/${encodeURIComponent(quanCode)}?depth=2`);
    const data = (detail && Array.isArray(detail.wards) ? detail.wards : []).map((w) => ({
      code: String(w.code),
      name: w.name,
    }));
    cacheWards.set(key, data);
    return data;
  }

  function boDauTiengViet(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase();
  }

  /**
   * Tạo custom dropdown có ô tìm kiếm bọc ngoài thẻ <select> gốc
   */
  function taoCustomSelect(selectEl, placeholder) {
    if (!selectEl) return null;

    // Ẩn select gốc nhưng vẫn giữ trong DOM để submit form
    selectEl.style.display = "none";

    const wrapper = document.createElement("div");
    wrapper.className = "dropdown chip-vn-select";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip-vn-select__btn is-placeholder";
    btn.setAttribute("data-bs-toggle", "dropdown");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = `<span class="text-truncate chip-vn-select__label">${placeholder}</span><i class="fas fa-chevron-down chip-vn-select__caret"></i>`;

    const menu = document.createElement("div");
    menu.className = "dropdown-menu chip-vn-select__menu";

    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.className = "chip-vn-select__search";
    searchInput.placeholder = "Gõ để tìm nhanh...";
    searchInput.autocomplete = "off";

    const listEl = document.createElement("div");
    listEl.className = "chip-vn-select__list";

    menu.appendChild(searchInput);
    menu.appendChild(listEl);
    wrapper.appendChild(btn);
    wrapper.appendChild(menu);
    selectEl.parentNode.insertBefore(wrapper, selectEl.nextSibling);

    // Ngăn click vào ô search làm đóng Bootstrap dropdown
    searchInput.addEventListener("click", (e) => e.stopPropagation());
    btn.addEventListener("shown.bs.dropdown", () => {
      searchInput.value = "";
      renderList("");
      setTimeout(() => searchInput.focus(), 10);
    });

    let currentItems = [];
    let currentPlaceholder = placeholder;

    function renderList(keyword) {
      const kw = boDauTiengViet(keyword.trim());
      const filtered = kw
        ? currentItems.filter((item) => boDauTiengViet(item.name).includes(kw))
        : currentItems;

      listEl.innerHTML = "";
      if (filtered.length === 0) {
        const empty = document.createElement("div");
        empty.className = "chip-vn-select__empty";
        empty.textContent = "Không tìm thấy kết quả phù hợp";
        listEl.appendChild(empty);
        return;
      }

      filtered.forEach((item) => {
        const optBtn = document.createElement("button");
        optBtn.type = "button";
        const isActive = selectEl.value === item.code;
        optBtn.className = `chip-vn-select__option${isActive ? " active" : ""}`;
        optBtn.innerHTML = `<span class="text-truncate">${item.name}</span>${isActive ? '<i class="fas fa-check small"></i>' : ""}`;
        optBtn.addEventListener("click", () => {
          selectEl.value = item.code;
          updateButtonLabel();
          selectEl.dispatchEvent(new Event("change", { bubbles: true }));
          if (window.bootstrap) {
            const dd = window.bootstrap.Dropdown.getInstance(btn);
            if (dd) dd.hide();
          }
        });
        listEl.appendChild(optBtn);
      });
    }

    searchInput.addEventListener("input", () => {
      renderList(searchInput.value);
    });

    function updateButtonLabel() {
      const labelSpan = btn.querySelector(".chip-vn-select__label");
      const opt = selectEl.options[selectEl.selectedIndex];
      const hasValue = Boolean(selectEl.value && opt);
      if (labelSpan) {
        labelSpan.textContent = hasValue ? opt.textContent.trim() : currentPlaceholder;
      }
      btn.classList.toggle("is-placeholder", !hasValue);
      btn.disabled = selectEl.disabled;
    }

    return {
      setItems(items, ph) {
        currentItems = Array.isArray(items) ? items : [];
        if (ph) currentPlaceholder = ph;
        selectEl.innerHTML = `<option value="">${currentPlaceholder}</option>`;
        currentItems.forEach((item) => {
          const opt = document.createElement("option");
          opt.value = item.code;
          opt.textContent = item.name;
          if (item.source) opt.dataset.source = item.source;
          selectEl.appendChild(opt);
        });
        renderList("");
        updateButtonLabel();
      },
      setDisabled(disabled) {
        selectEl.disabled = Boolean(disabled);
        btn.disabled = Boolean(disabled);
        updateButtonLabel();
      },
    };
  }

  function layTenOptionDangChon(selectEl) {
    if (!selectEl || !selectEl.value) return "";
    const opt = selectEl.options[selectEl.selectedIndex];
    return opt ? opt.textContent.trim() : "";
  }

  /**
   * Khởi tạo bộ 3 select Tỉnh/Thành -> Quận/Huyện -> Phường/Xã
   */
  async function khoiTaoBoChonDiaChi({
    provinceEl,
    districtEl,
    wardEl,
    provinceNameEl,
    districtNameEl,
    wardNameEl,
    onChange,
  }) {
    if (!provinceEl || !districtEl || !wardEl) return;

    const provinceUI = taoCustomSelect(provinceEl, "-- Chọn Tỉnh / Thành phố --");
    const districtUI = taoCustomSelect(districtEl, "-- Chọn Quận / Huyện --");
    const wardUI = taoCustomSelect(wardEl, "-- Chọn Phường / Xã --");

    function dongBoTenVaCallback() {
      const tinhTen = layTenOptionDangChon(provinceEl);
      const quanTen = layTenOptionDangChon(districtEl);
      const phuongTen = layTenOptionDangChon(wardEl);
      if (provinceNameEl) provinceNameEl.value = tinhTen;
      if (districtNameEl) districtNameEl.value = quanTen;
      if (wardNameEl) wardNameEl.value = phuongTen;
      if (typeof onChange === "function") {
        onChange({
          tinhThanhCode: provinceEl.value,
          tinhThanhTen: tinhTen,
          quanHuyenCode: districtEl.value,
          quanHuyenTen: quanTen,
          phuongXaCode: wardEl.value,
          phuongXaTen: phuongTen,
        });
      }
    }

    districtUI.setItems([], "-- Chọn Quận / Huyện --");
    wardUI.setItems([], "-- Chọn Phường / Xã --");
    districtUI.setDisabled(true);
    wardUI.setDisabled(true);

    try {
      const provinces = await layDanhSachTinh();
      provinceUI.setItems(provinces, "-- Chọn Tỉnh / Thành phố --");
      provinceUI.setDisabled(false);
    } catch (err) {
      console.error("Không tải được danh sách Tỉnh/Thành:", err);
      provinceUI.setItems([], "Không tải được Tỉnh/Thành");
    }

    provinceEl.addEventListener("change", async () => {
      const code = provinceEl.value;
      const opt = provinceEl.options[provinceEl.selectedIndex];
      const source = (opt && opt.dataset.source) || "esgoo";

      districtUI.setItems([], "-- Chọn Quận / Huyện --");
      wardUI.setItems([], "-- Chọn Phường / Xã --");
      districtUI.setDisabled(!code);
      wardUI.setDisabled(true);

      if (code) {
        try {
          const districts = await layDanhSachQuan(code, source);
          districtUI.setItems(districts, "-- Chọn Quận / Huyện --");
          districtUI.setDisabled(false);
        } catch (err) {
          console.error("Lỗi tải Quận/Huyện:", err);
        }
      }
      dongBoTenVaCallback();
    });

    districtEl.addEventListener("change", async () => {
      const code = districtEl.value;
      const opt = districtEl.options[districtEl.selectedIndex];
      const source = (opt && opt.dataset.source) || "esgoo";

      wardUI.setItems([], "-- Chọn Phường / Xã --");
      wardUI.setDisabled(!code);

      if (code) {
        try {
          const wards = await layDanhSachPhuong(code, source);
          wardUI.setItems(wards, "-- Chọn Phường / Xã --");
          wardUI.setDisabled(false);
        } catch (err) {
          console.error("Lỗi tải Phường/Xã:", err);
        }
      }
      dongBoTenVaCallback();
    });

    wardEl.addEventListener("change", dongBoTenVaCallback);
  }

  global.ChipChipDiaChiVN = {
    khoiTaoBoChonDiaChi,
  };
})(window);
