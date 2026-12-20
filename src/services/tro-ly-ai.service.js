const crypto = require("crypto");
const SanPham = require("../models/san-pham.model");
const DanhMuc = require("../models/danh-muc.model");
const DonHang = require("../models/don-hang.model");
const KhuyenMai = require("../models/khuyen-mai.model");
const NguoiDung = require("../models/nguoi-dung.model");
const CauHinhAi = require("../models/cau-hinh-ai.model");

const sanPhamService = require("./san-pham.service");
const danhMucService = require("./danh-muc.service");
const donHangService = require("./don-hang.service");
const khuyenMaiService = require("./khuyen-mai.service");
const nguoiDungService = require("./nguoi-dung.service");
const uploadAnhService = require("./upload-anh.service");

const { dinhDangTien, dinhDangNgay, layDauNgayVN, layDauThangVN } = require("../utils/dinh-dang.util");

/**
 * Bộ nhớ tạm lưu các thao tác CRUD chờ Admin bấm nút Xác nhận (Human-in-the-loop)
 * và ngữ cảnh đối tượng vừa tương tác theo từng Admin ID.
 */
const khoThaoTacChoDuyet = new Map();
const khoNguCanhGanNhat = new Map();
const THOI_GIAN_HET_HAN_ACTION_MS = 30 * 60 * 1000; // 30 phút

function donDepKhoTam() {
  const bayGio = Date.now();
  for (const [maAction, duLieu] of khoThaoTacChoDuyet.entries()) {
    if (bayGio - (duLieu.createdAt || 0) > THOI_GIAN_HET_HAN_ACTION_MS) {
      khoThaoTacChoDuyet.delete(maAction);
    }
  }
}

let boNhoCauHinhAi = null;
const khoCooldownKeyAiStudio = new Map();
let chiSoKeyAiStudio = 0;
const AI_STUDIO_OPENAI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const THOI_GIAN_COOLDOWN_KEY_MS = 60 * 1000; // 60 giây tạm nghỉ nếu key dính 429/403

function anApiKey(key = "") {
  const s = String(key || "").trim();
  if (s.length <= 10) return s ? "***" : "Chưa cấu hình";
  return `${s.slice(0, 7)}••••${s.slice(-4)}`;
}

function layCauHinhAi() {
  const geminiFallbackKeys = String(process.env.GEMINI_FALLBACK_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter((k, idx, arr) => k && arr.indexOf(k) === idx);

  const geminiFallbackModels = String(process.env.GEMINI_FALLBACK_MODELS || "gemini-2.5-flash,gemini-2.5-flash-lite")
    .split(",")
    .map((m) => m.trim())
    .filter((m, idx, arr) => m && arr.indexOf(m) === idx);

  return {
    apiKey: (process.env.AI_API_KEY || "sk-656311fcdb6648af-zp87wj-792424a4").trim(),
    proxyEndpoint: (
      process.env.AI_PROXY_ENDPOINT || "https://api-trikun.up.railway.app/v1/chat/completions"
    ).trim(),
    proxyModel: (
      boNhoCauHinhAi?.proxyModel ||
      process.env.AI_PROXY_MODEL ||
      "ag/gemini-3-flash"
    ).trim(),
    proxyBackupModel: (
      boNhoCauHinhAi?.proxyBackupModel ||
      process.env.AI_PROXY_BACKUP_MODEL ||
      "ag/gemini-2.5-flash"
    ).trim(),
    imageModel: (
      boNhoCauHinhAi?.imageModel ||
      process.env.AI_IMAGE_MODEL ||
      "ag/gemini-3.1-flash-image"
    ).trim(),
    studioModel: (process.env.AI_STUDIO_MODEL || "gemini-2.5-flash").trim(),
    geminiFallbackKeys,
    geminiFallbackModels:
      geminiFallbackModels.length > 0 ? geminiFallbackModels : ["gemini-2.5-flash", "gemini-2.5-flash-lite"],
  };
}

async function taiCauHinhAiTuDb() {
  try {
    const doc = await CauHinhAi.findOne({ khoa: "mac-dinh" }).lean();
    if (doc) {
      boNhoCauHinhAi = {
        proxyModel: doc.proxyModel,
        proxyBackupModel: doc.proxyBackupModel,
        imageModel: doc.imageModel,
        nguoiCapNhat: doc.nguoiCapNhat || "Quản trị viên",
        updatedAt: doc.updatedAt,
      };
    }
  } catch (err) {
    console.warn("[CauHinhAi] Không thể đọc cấu hình từ DB, dùng mặc định .env:", err.message);
  }
  const cfg = layCauHinhAi();
  return {
    proxyModel: cfg.proxyModel,
    proxyBackupModel: cfg.proxyBackupModel,
    imageModel: cfg.imageModel,
    proxyEndpoint: cfg.proxyEndpoint,
    apiKeyAn: anApiKey(cfg.apiKey),
    nguoiCapNhat: boNhoCauHinhAi?.nguoiCapNhat || "Mặc định hệ thống (.env)",
    updatedAt: boNhoCauHinhAi?.updatedAt || null,
  };
}

async function capNhatCauHinhAi({ proxyModel, proxyBackupModel, imageModel, nguoiCapNhat = "Quản trị viên" }) {
  const hienTai = layCauHinhAi();
  const duLieu = {
    proxyModel: (proxyModel || hienTai.proxyModel).trim(),
    proxyBackupModel: (proxyBackupModel || hienTai.proxyBackupModel).trim(),
    imageModel: (imageModel || hienTai.imageModel).trim(),
    nguoiCapNhat: String(nguoiCapNhat || "Quản trị viên").trim(),
  };

  const doc = await CauHinhAi.findOneAndUpdate(
    { khoa: "mac-dinh" },
    { $set: duLieu },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();

  boNhoCauHinhAi = {
    proxyModel: doc.proxyModel,
    proxyBackupModel: doc.proxyBackupModel,
    imageModel: doc.imageModel,
    nguoiCapNhat: doc.nguoiCapNhat,
    updatedAt: doc.updatedAt,
  };

  return {
    proxyModel: doc.proxyModel,
    proxyBackupModel: doc.proxyBackupModel,
    imageModel: doc.imageModel,
    proxyEndpoint: hienTai.proxyEndpoint,
    apiKeyAn: anApiKey(hienTai.apiKey),
    nguoiCapNhat: doc.nguoiCapNhat,
    updatedAt: doc.updatedAt,
  };
}

async function layDanhSachModelTu9Router() {
  const cfg = layCauHinhAi();
  const baseUrl = cfg.proxyEndpoint.replace(/\/chat\/completions\/?$/, "");
  const goiYMacDinh = [
    "oc/nemotron-3.5-super-vl-free",
    "oc/mimo-v2.6-flash-free",
    "oc/deepseek-v4.1-flash-free",
    "ag/gemini-3-flash",
    "ag/gemini-4-hydrogen-low",
    "ag/gemini-4-hydrogen-medium",
    "ag/gemini-4-carbon-low",
    "ag/gemini-4-carbon-medium",
    "ag/gemini-4-neon-low",
    "ag/gemini-4-neon-medium",
    "ag/claude-sonnet-5-5-low",
    "ag/claude-sonnet-5-5-medium",
    "ag/claude-opus-5-5-low",
    "ag/gemini-3.1-flash-image",
    "cf/@cf/black-forest-labs/flux-1-schnell",
  ];

  try {
    const res = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const rawIds = (json.data || []).map((m) => m.id).filter(Boolean);
    const hopNhat = Array.from(new Set([...goiYMacDinh, ...rawIds]));
    return {
      nguon: "9router-live",
      tongSo: hopNhat.length,
      danhSach: hopNhat,
    };
  } catch (err) {
    return {
      nguon: "mac-dinh",
      tongSo: goiYMacDinh.length,
      danhSach: goiYMacDinh,
      canhBao: `Không thể tải trực tiếp từ 9Router (${err.message}), đang hiển thị danh sách gợi ý chuẩn.`,
    };
  }
}

async function kiemTraModelAi(tenModel) {
  const model = String(tenModel || "").trim();
  if (!model) {
    throw new Error("Vui lòng chọn hoặc nhập tên model cần kiểm tra!");
  }
  const cfg = layCauHinhAi();
  const laAnh = /image|imagen|flux|dall/i.test(model);
  const t0 = Date.now();
  try {
    let res;
    if (laAnh) {
      const imageEndpoint = cfg.proxyEndpoint.includes("/chat/completions")
        ? cfg.proxyEndpoint.replace(/\/chat\/completions\/?$/, "/images/generations")
        : `${cfg.proxyEndpoint.replace(/\/+$/, "")}/images/generations`;
      res = await fetch(imageEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model,
          prompt: "A crispy fried chicken drumstick on a white plate, studio food photo",
          n: 1,
          size: "1024x1024",
        }),
        signal: AbortSignal.timeout(30000),
      });
    } else {
      res = await fetch(cfg.proxyEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "user",
              content: "Trả lời ngắn gọn đúng 3 chữ: ChipChip sẵn sàng",
            },
          ],
          max_tokens: 40,
          stream: false,
        }),
        signal: AbortSignal.timeout(20000),
      });
    }
    const thoiGianMs = Date.now() - t0;
    const rawText = await res.text();
    if (!res.ok) {
      return {
        model,
        hoatDong: false,
        status: res.status,
        thoiGianMs,
        thongBao: `Model không khả dụng (HTTP ${res.status}). Nên chọn model khác.`,
        chiTiet: rawText.slice(0, 180),
      };
    }
    return {
      model,
      hoatDong: true,
      status: res.status,
      thoiGianMs,
      thongBao: laAnh
        ? `Hoạt động tốt! Render ảnh thành công trong ${(thoiGianMs / 1000).toFixed(2)} giây.`
        : `Hoạt động tốt! Phản hồi nhanh trong ${(thoiGianMs / 1000).toFixed(2)} giây.`,
    };
  } catch (err) {
    return {
      model,
      hoatDong: false,
      status: 0,
      thoiGianMs: Date.now() - t0,
      thongBao: `Không thể kết nối tới model (${err.message}).`,
    };
  }
}

function luuNguCanhGanNhat(adminKey, loai, duLieu) {
  if (!adminKey) return;
  const hienTai = khoNguCanhGanNhat.get(String(adminKey)) || {};
  hienTai[loai] = {
    ...duLieu,
    thoiGian: new Date().toLocaleTimeString("vi-VN"),
  };
  khoNguCanhGanNhat.set(String(adminKey), hienTai);
}

function layChuoiNguCanhGanNhat(adminKey) {
  const ctx = khoNguCanhGanNhat.get(String(adminKey));
  if (!ctx || Object.keys(ctx).length === 0) return "";

  const dong = [];
  if (ctx.san_pham) {
    dong.push(
      `- Món ăn vừa nhắc tới: "${ctx.san_pham.tenSanPham || ""}" (ID: ${ctx.san_pham.id || ""}${
        ctx.san_pham.giaGoc ? `, Giá: ${dinhDangTien(ctx.san_pham.giaGoc)}` : ""
      })`
    );
  }
  if (ctx.danh_muc) {
    dong.push(
      `- Danh mục vừa nhắc tới: "${ctx.danh_muc.tenDanhMuc || ""}" (ID: ${ctx.danh_muc.id || ""})`
    );
  }
  if (ctx.don_hang) {
    dong.push(
      `- Đơn hàng vừa nhắc tới: #${ctx.don_hang.maDonHang || ""} (ID: ${ctx.don_hang.id || ""}, Khách: ${
        ctx.don_hang.tenNguoiNhan || ""
      })`
    );
  }
  if (ctx.voucher) {
    dong.push(
      `- Voucher vừa nhắc tới: Mã "${ctx.voucher.maCode || ""}" (ID: ${ctx.voucher.id || ""})`
    );
  }
  if (ctx.nguoi_dung) {
    dong.push(
      `- Tài khoản vừa nhắc tới: "${ctx.nguoi_dung.hoTen || ""}" (ID: ${
        ctx.nguoi_dung.id || ""
      }, Email: ${ctx.nguoi_dung.email || ""})`
    );
  }

  return dong.length > 0 ? "\n[ĐỐI TƯỢNG VỪA TƯƠNG TÁC GẦN ĐÂY]:\n" + dong.join("\n") : "";
}

/**
 * 1. LẤY SỐ LIỆU THỜI GIAN THỰC TỪ MONGODB (100% DỮ LIỆU THẬT)
 */
async function laySoLieuThoiGianThuc() {
  const bayGio = new Date();
  const dauNgayHomNay = layDauNgayVN(bayGio, 0);
  const dauNgayHomQua = layDauNgayVN(bayGio, -1);
  const bayNgayTruoc = layDauNgayVN(bayGio, -6);
  const dauThangNay = layDauThangVN(bayGio);

  const [
    danhSachDonHang,
    tongSanPham,
    spDangBan,
    spSapHet,
    topBanChay,
    danhSachDanhMuc,
    danhSachVoucher,
    tongKhachHang,
    tongNhanVien,
    tongAdmin,
  ] = await Promise.all([
    DonHang.find()
      .select(
        "maDonHang thongTinNguoiNhan tongThanhToan trangThaiDonHang trangThaiThanhToan phuongThucThanhToan createdAt"
      )
      .sort({ createdAt: -1 })
      .lean(),
    SanPham.countDocuments(),
    SanPham.countDocuments({ trangThai: "dang-ban" }),
    SanPham.find({ soLuongTon: { $lte: 5 } })
      .select("tenSanPham soLuongTon giaGoc trangThai")
      .sort({ soLuongTon: 1 })
      .limit(10)
      .lean(),
    SanPham.find()
      .select("tenSanPham daBan giaGoc giaKhuyenMai soLuongTon")
      .sort({ daBan: -1 })
      .limit(5)
      .lean(),
    DanhMuc.find().select("tenDanhMuc trangThai thuTu").sort({ thuTu: 1 }).lean(),
    KhuyenMai.find({ trangThai: "hoat-dong" })
      .select("maCode tieuDe loaiGiamGia giaTriGiam donHangToiThieu soLuong daSuDung")
      .limit(8)
      .lean(),
    NguoiDung.countDocuments({ vaiTro: "khach-hang" }),
    NguoiDung.countDocuments({ vaiTro: "nhan-vien" }),
    NguoiDung.countDocuments({ vaiTro: "admin" }),
  ]);

  let doanhThuTatCa = 0;
  let doanhThuHomNay = 0;
  let doanhThuHomQua = 0;
  let doanhThu7Ngay = 0;
  let doanhThuThangNay = 0;

  let donChoXacNhan = 0;
  let donDaXacNhan = 0;
  let donDangCheBien = 0;
  let donDangGiao = 0;
  let donDaGiao = 0;
  let donDaHuy = 0;
  let donHomNay = 0;

  for (const dh of danhSachDonHang) {
    const ngayTao = new Date(dh.createdAt);
    const tien = Number(dh.tongThanhToan || 0);
    const hopLeDoanhThu =
      dh.trangThaiDonHang === "da-giao" ||
      (dh.trangThaiThanhToan === "da-thanh-toan" && dh.trangThaiDonHang !== "da-huy");

    if (ngayTao >= dauNgayHomNay) donHomNay++;

    if (dh.trangThaiDonHang === "cho-xac-nhan") donChoXacNhan++;
    else if (dh.trangThaiDonHang === "da-xac-nhan") donDaXacNhan++;
    else if (dh.trangThaiDonHang === "dang-che-bien") donDangCheBien++;
    else if (dh.trangThaiDonHang === "dang-giao") donDangGiao++;
    else if (dh.trangThaiDonHang === "da-giao") donDaGiao++;
    else if (dh.trangThaiDonHang === "da-huy") donDaHuy++;

    if (hopLeDoanhThu) {
      doanhThuTatCa += tien;
      if (ngayTao >= dauNgayHomNay) doanhThuHomNay += tien;
      else if (ngayTao >= dauNgayHomQua && ngayTao < dauNgayHomNay) doanhThuHomQua += tien;
      if (ngayTao >= bayNgayTruoc) doanhThu7Ngay += tien;
      if (ngayTao >= dauThangNay) doanhThuThangNay += tien;
    }
  }

  return {
    doanhThuTatCa,
    doanhThuHomNay,
    doanhThuHomQua,
    doanhThu7Ngay,
    doanhThuThangNay,
    tongDonHang: danhSachDonHang.length,
    donHomNay,
    donChoXacNhan,
    donDaXacNhan,
    donDangCheBien,
    donDangGiao,
    donDaGiao,
    donDaHuy,
    tongSanPham,
    spDangBan,
    spSapHet,
    topBanChay,
    danhSachDanhMuc,
    danhSachVoucher,
    tongKhachHang,
    tongNhanVien,
    tongAdmin,
    donMoiNhat: danhSachDonHang.slice(0, 5),
  };
}

/**
 * 2. KHAI BÁO BỘ CÔNG CỤ (FUNCTION CALLING TOOLS) CHO AGENT
 */
function layDanhSachCongCu() {
  return [
    // NHÓM 1: TRA CỨU DỮ LIỆU THẬT TỪ MONGODB (TỰ ĐỘNG CHẠY)
    {
      name: "tra_cuu_san_pham",
      description:
        "Tìm kiếm hoặc liệt kê món ăn/sản phẩm trong thực đơn Gà Rán ChipChip theo tên, danh mục, trạng thái hoặc kiểm tra tồn kho.",
      parameters: {
        type: "OBJECT",
        properties: {
          tu_khoa: { type: "STRING", description: "Từ khóa tên món ăn (bỏ trống nếu lấy tất cả)" },
          sap_het_hang: {
            type: "BOOLEAN",
            description: "Đặt true nếu chỉ muốn lọc các món sắp hết hoặc hết hàng (tồn <= 10)",
          },
          gioi_han: { type: "INTEGER", description: "Số lượng kết quả tối đa (mặc định 15)" },
        },
      },
    },
    {
      name: "tra_cuu_danh_muc",
      description: "Liệt kê tất cả danh mục thực đơn hiện có kèm số lượng món ăn trong từng danh mục.",
      parameters: { type: "OBJECT", properties: {} },
    },
    {
      name: "tra_cuu_don_hang",
      description:
        "Tra cứu danh sách đơn hàng theo mã đơn (#CC-...), tên khách, SĐT hoặc trạng thái đơn hàng.",
      parameters: {
        type: "OBJECT",
        properties: {
          tu_khoa: { type: "STRING", description: "Mã đơn hàng, tên khách hoặc SĐT" },
          trang_thai: {
            type: "STRING",
            description:
              "Trạng thái đơn: cho-xac-nhan, da-xac-nhan, dang-che-bien, dang-giao, da-giao, da-huy",
          },
          gioi_han: { type: "INTEGER", description: "Số đơn tối đa (mặc định 10)" },
        },
      },
    },
    {
      name: "tra_cuu_voucher",
      description: "Liệt kê danh sách mã khuyến mãi / voucher giảm giá trong hệ thống.",
      parameters: {
        type: "OBJECT",
        properties: {
          tu_khoa: { type: "STRING", description: "Mã code hoặc tiêu đề voucher" },
        },
      },
    },
    {
      name: "tra_cuu_nguoi_dung",
      description: "Tra cứu danh sách tài khoản khách hàng, nhân viên hoặc quản trị viên theo tên, email, SĐT.",
      parameters: {
        type: "OBJECT",
        properties: {
          tu_khoa: { type: "STRING", description: "Họ tên, email hoặc SĐT" },
          vai_tro: { type: "STRING", description: "khach-hang, nhan-vien hoặc admin" },
        },
      },
    },
    {
      name: "thong_ke_doanh_thu",
      description:
        "Lấy báo cáo doanh thu, số lượng đơn hàng theo trạng thái, top món bán chạy theo khoảng thời gian.",
      parameters: {
        type: "OBJECT",
        properties: {
          khoang_thoi_gian: {
            type: "STRING",
            description: "hom_nay, hom_qua, 7_ngay, thang_nay, tat_ca",
          },
        },
      },
    },

    // NHÓM 2: ĐIỀU HƯỚNG TRANG & MỞ POPUP MODAL TẠI CHỖ
    {
      name: "dieu_huong_trang_admin",
      description:
        "Chuyển hướng màn hình Admin sang một trang quản lý hoặc mở trực tiếp Popup Modal Thêm/Sửa ngay trên màn hình.",
      parameters: {
        type: "OBJECT",
        properties: {
          trang_dich: {
            type: "STRING",
            description:
              "Mã trang đích: tong_quan, san_pham, them_san_pham, sua_san_pham, danh_muc, them_danh_muc, sua_danh_muc, don_hang, chi_tiet_don_hang, voucher, them_voucher, sua_voucher, nguoi_dung, them_nguoi_dung, sua_nguoi_dung, cau_hinh_ai, trang_chu_client",
          },
          id_doi_tuong: {
            type: "STRING",
            description: "ID hoặc mã đơn hàng nếu mở popup sửa / xem chi tiết",
          },
          ly_do: { type: "STRING", description: "Mô tả ngắn thao tác điều hướng" },
        },
        required: ["trang_dich"],
      },
    },

    // NHÓM 3: THAO TÁC CRUD (TẠO THẺ XÁC NHẬN HUMAN-IN-THE-LOOP)
    // --- 3.1 SẢN PHẨM ---
    {
      name: "them_san_pham",
      description: "Tạo món ăn mới vào thực đơn Gà Rán ChipChip (sẽ hiện thẻ xác nhận cho Admin duyệt).",
      parameters: {
        type: "OBJECT",
        properties: {
          ten_san_pham: { type: "STRING", description: "Tên món ăn (bắt buộc)" },
          ten_tieng_anh: { type: "STRING", description: "Tên tiếng Anh phụ (tùy chọn)" },
          gia_goc: { type: "NUMBER", description: "Giá bán gốc VNĐ (bắt buộc)" },
          gia_khuyen_mai: { type: "NUMBER", description: "Giá khuyến mãi VNĐ (nếu có)" },
          so_luong_ton: { type: "INTEGER", description: "Số lượng tồn kho (mặc định 100)" },
          khau_phan: { type: "STRING", description: "Khẩu phần (ví dụ: 1 phần, 2 miếng, 1 combo)" },
          ten_danh_muc: { type: "STRING", description: "Tên danh mục hoặc ID danh mục" },
          mo_ta: { type: "STRING", description: "Mô tả hương vị món ăn" },
          noi_bat: { type: "BOOLEAN", description: "Ghim vào món ăn nổi bật" },
        },
        required: ["ten_san_pham", "gia_goc"],
      },
    },
    {
      name: "sua_san_pham",
      description: "Cập nhật thông tin món ăn (giá bán, giá khuyến mãi, tồn kho, tên, mô tả, trạng thái).",
      parameters: {
        type: "OBJECT",
        properties: {
          id_hoac_ten_cu: { type: "STRING", description: "ID hoặc tên món ăn cần sửa (bắt buộc)" },
          ten_moi: { type: "STRING", description: "Tên mới (nếu đổi)" },
          gia_goc_moi: { type: "NUMBER", description: "Giá gốc mới VNĐ" },
          gia_khuyen_mai_moi: { type: "NUMBER", description: "Giá khuyến mãi mới VNĐ" },
          so_luong_ton_moi: { type: "INTEGER", description: "Số lượng tồn kho mới" },
          mo_ta_moi: { type: "STRING", description: "Mô tả mới" },
          trang_thai_moi: { type: "STRING", description: "dang-ban, het-hang, hoặc ngung-ban" },
        },
        required: ["id_hoac_ten_cu"],
      },
    },
    {
      name: "bat_tat_san_pham",
      description: "Đổi nhanh trạng thái kinh doanh của món ăn (dang-ban / ngung-ban / het-hang).",
      parameters: {
        type: "OBJECT",
        properties: {
          id_hoac_ten: { type: "STRING", description: "ID hoặc tên món ăn" },
          trang_thai: { type: "STRING", description: "dang-ban, ngung-ban, hoặc het-hang" },
        },
        required: ["id_hoac_ten", "trang_thai"],
      },
    },
    {
      name: "xoa_san_pham",
      description: "Xóa món ăn khỏi thực đơn (sẽ hỏi xác nhận Admin).",
      parameters: {
        type: "OBJECT",
        properties: {
          id_hoac_ten: { type: "STRING", description: "ID hoặc tên món ăn cần xóa" },
        },
        required: ["id_hoac_ten"],
      },
    },

    // --- 3.2 DANH MỤC ---
    {
      name: "them_danh_muc",
      description: "Thêm danh mục thực đơn mới.",
      parameters: {
        type: "OBJECT",
        properties: {
          ten_danh_muc: { type: "STRING", description: "Tên danh mục mới" },
          mo_ta: { type: "STRING", description: "Mô tả danh mục" },
          thu_tu: { type: "INTEGER", description: "Thứ tự hiển thị" },
        },
        required: ["ten_danh_muc"],
      },
    },
    {
      name: "sua_danh_muc",
      description: "Đổi tên hoặc mô tả danh mục thực đơn.",
      parameters: {
        type: "OBJECT",
        properties: {
          id_hoac_ten_cu: { type: "STRING", description: "ID hoặc tên danh mục cần sửa" },
          ten_moi: { type: "STRING", description: "Tên danh mục mới" },
          mo_ta_moi: { type: "STRING", description: "Mô tả mới" },
        },
        required: ["id_hoac_ten_cu"],
      },
    },
    {
      name: "bat_tat_danh_muc",
      description: "Ẩn hoặc hiển thị danh mục thực đơn (hien-thi / an).",
      parameters: {
        type: "OBJECT",
        properties: {
          id_hoac_ten: { type: "STRING", description: "ID hoặc tên danh mục" },
          trang_thai: { type: "STRING", description: "hien-thi hoặc an" },
        },
        required: ["id_hoac_ten", "trang_thai"],
      },
    },
    {
      name: "xoa_danh_muc",
      description: "Xóa danh mục thực đơn (chỉ xóa được khi danh mục chưa có món ăn).",
      parameters: {
        type: "OBJECT",
        properties: {
          id_hoac_ten: { type: "STRING", description: "ID hoặc tên danh mục cần xóa" },
        },
        required: ["id_hoac_ten"],
      },
    },

    // --- 3.3 ĐƠN HÀNG ---
    {
      name: "cap_nhat_trang_thai_don_hang",
      description:
        "Chuyển trạng thái đơn hàng: cho-xac-nhan, da-xac-nhan, dang-che-bien, dang-giao, da-giao, da-huy.",
      parameters: {
        type: "OBJECT",
        properties: {
          ma_hoac_id_don: { type: "STRING", description: "Mã đơn hàng (#CC-...) hoặc ID đơn hàng" },
          trang_thai_moi: {
            type: "STRING",
            description: "cho-xac-nhan, da-xac-nhan, dang-che-bien, dang-giao, da-giao, da-huy",
          },
        },
        required: ["ma_hoac_id_don", "trang_thai_moi"],
      },
    },
    {
      name: "xac_nhan_thanh_toan_don_hang",
      description: "Cập nhật trạng thái thanh toán của đơn hàng (da-thanh-toan hoặc chua-thanh-toan).",
      parameters: {
        type: "OBJECT",
        properties: {
          ma_hoac_id_don: { type: "STRING", description: "Mã đơn hàng (#CC-...) hoặc ID đơn hàng" },
          trang_thai_thanh_toan: {
            type: "STRING",
            description: "da-thanh-toan hoặc chua-thanh-toan",
          },
        },
        required: ["ma_hoac_id_don", "trang_thai_thanh_toan"],
      },
    },
    {
      name: "xoa_don_hang",
      description: "Xóa đơn hàng khỏi hệ thống (tự động hoàn kho).",
      parameters: {
        type: "OBJECT",
        properties: {
          ma_hoac_id_don: { type: "STRING", description: "Mã đơn hàng (#CC-...) hoặc ID đơn hàng cần xóa" },
        },
        required: ["ma_hoac_id_don"],
      },
    },

    // --- 3.4 MÃ KHUYẾN MÃI / VOUCHER ---
    {
      name: "them_voucher",
      description: "Tạo mã khuyến mãi / voucher giảm giá mới.",
      parameters: {
        type: "OBJECT",
        properties: {
          ma_code: { type: "STRING", description: "Mã voucher in hoa (ví dụ: CHIPCHIP30)" },
          tieu_de: { type: "STRING", description: "Tiêu đề chương trình khuyến mãi" },
          loai_giam_gia: { type: "STRING", description: "phan-tram hoặc tien-mat" },
          gia_tri_giam: { type: "NUMBER", description: "Giá trị giảm (% hoặc số tiền VNĐ)" },
          giam_toi_da: { type: "NUMBER", description: "Mức giảm tối đa VNĐ (nếu giảm theo %)" },
          don_hang_toi_thieu: { type: "NUMBER", description: "Giá trị đơn hàng tối thiểu VNĐ" },
          so_luong: { type: "INTEGER", description: "Số lượt phát hành (mặc định 100)" },
        },
        required: ["ma_code", "tieu_de", "gia_tri_giam"],
      },
    },
    {
      name: "sua_voucher",
      description: "Chỉnh sửa thông tin mã khuyến mãi (mức giảm, đơn tối thiểu, số lượng, tiêu đề).",
      parameters: {
        type: "OBJECT",
        properties: {
          ma_code_hoac_id: { type: "STRING", description: "Mã code hoặc ID voucher cần sửa" },
          tieu_de_moi: { type: "STRING", description: "Tiêu đề mới" },
          gia_tri_giam_moi: { type: "NUMBER", description: "Giá trị giảm mới" },
          don_hang_toi_thieu_moi: { type: "NUMBER", description: "Đơn tối thiểu mới" },
          so_luong_moi: { type: "INTEGER", description: "Số lượng phát hành mới" },
        },
        required: ["ma_code_hoac_id"],
      },
    },
    {
      name: "bat_tat_voucher",
      description: "Bật hoặc tạm dừng mã khuyến mãi (hoat-dong / tam-dung).",
      parameters: {
        type: "OBJECT",
        properties: {
          ma_code_hoac_id: { type: "STRING", description: "Mã code hoặc ID voucher" },
          trang_thai: { type: "STRING", description: "hoat-dong hoặc tam-dung" },
        },
        required: ["ma_code_hoac_id", "trang_thai"],
      },
    },
    {
      name: "xoa_voucher",
      description: "Xóa mã khuyến mãi khỏi hệ thống.",
      parameters: {
        type: "OBJECT",
        properties: {
          ma_code_hoac_id: { type: "STRING", description: "Mã code hoặc ID voucher cần xóa" },
        },
        required: ["ma_code_hoac_id"],
      },
    },

    // --- 3.5 NGƯỜI DÙNG / TÀI KHOẢN ---
    {
      name: "them_nguoi_dung",
      description: "Tạo tài khoản khách hàng, nhân viên hoặc quản trị viên mới.",
      parameters: {
        type: "OBJECT",
        properties: {
          ho_ten: { type: "STRING", description: "Họ và tên người dùng" },
          email: { type: "STRING", description: "Địa chỉ Email đăng nhập" },
          mat_khau: { type: "STRING", description: "Mật khẩu (mặc định 123456)" },
          so_dien_thoai: { type: "STRING", description: "Số điện thoại" },
          vai_tro: { type: "STRING", description: "khach-hang, nhan-vien, hoặc admin" },
        },
        required: ["ho_ten", "email"],
      },
    },
    {
      name: "sua_nguoi_dung",
      description: "Cập nhật họ tên, SĐT, địa chỉ hoặc phân quyền vai trò của tài khoản người dùng.",
      parameters: {
        type: "OBJECT",
        properties: {
          id_hoac_email: { type: "STRING", description: "ID, email hoặc họ tên người dùng cần sửa" },
          ho_ten_moi: { type: "STRING", description: "Họ tên mới" },
          so_dien_thoai_moi: { type: "STRING", description: "SĐT mới" },
          vai_tro_moi: { type: "STRING", description: "khach-hang, nhan-vien, hoặc admin" },
        },
        required: ["id_hoac_email"],
      },
    },
    {
      name: "khoa_mo_nguoi_dung",
      description: "Khóa hoặc mở khóa tài khoản người dùng (hoat-dong hoặc khoa).",
      parameters: {
        type: "OBJECT",
        properties: {
          id_hoac_email: { type: "STRING", description: "ID, email hoặc họ tên người dùng" },
          trang_thai: { type: "STRING", description: "hoat-dong (mở khóa) hoặc khoa (khóa tài khoản)" },
        },
        required: ["id_hoac_email", "trang_thai"],
      },
    },
    {
      name: "xoa_nguoi_dung",
      description: "Xóa tài khoản người dùng khỏi hệ thống.",
      parameters: {
        type: "OBJECT",
        properties: {
          id_hoac_email: { type: "STRING", description: "ID, email hoặc họ tên người dùng cần xóa" },
        },
        required: ["id_hoac_email"],
      },
    },
  ];
}

const DANH_SACH_CONG_CU_DOC = new Set([
  "tra_cuu_san_pham",
  "tra_cuu_danh_muc",
  "tra_cuu_don_hang",
  "tra_cuu_voucher",
  "tra_cuu_nguoi_dung",
  "thong_ke_doanh_thu",
]);

/**
 * Các hàm tìm kiếm đối tượng thông minh theo ID hoặc tên/mã gần đúng
 */
async function timSanPhamTheoIdHoacTen(idHoacTen) {
  const q = String(idHoacTen || "").trim();
  if (!q) return null;
  if (/^[0-9a-fA-F]{24}$/.test(q)) {
    const spById = await SanPham.findById(q).populate("maDanhMuc", "tenDanhMuc").lean();
    if (spById) return spById;
  }
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let sp = await SanPham.findOne({ tenSanPham: new RegExp(`^${escaped}$`, "i") })
    .populate("maDanhMuc", "tenDanhMuc")
    .lean();
  if (sp) return sp;

  return SanPham.findOne({ tenSanPham: new RegExp(escaped, "i") })
    .populate("maDanhMuc", "tenDanhMuc")
    .lean();
}

async function timDanhMucTheoIdHoacTen(idHoacTen) {
  const q = String(idHoacTen || "").trim();
  if (!q) return null;
  if (/^[0-9a-fA-F]{24}$/.test(q)) {
    const dm = await DanhMuc.findById(q).lean();
    if (dm) return dm;
  }
  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return DanhMuc.findOne({ tenDanhMuc: regex }).lean();
}

async function timDonHangTheoMaHoacId(maHoacId) {
  const q = String(maHoacId || "")
    .trim()
    .replace(/^#/, "");
  if (!q) return null;
  if (/^[0-9a-fA-F]{24}$/.test(q)) {
    const dh = await DonHang.findById(q).lean();
    if (dh) return dh;
  }
  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return DonHang.findOne({
    $or: [
      { maDonHang: regex },
      { "thongTinNguoiNhan.hoTen": regex },
      { "thongTinNguoiNhan.soDienThoai": regex },
    ],
  }).lean();
}

async function timVoucherTheoCodeHoacId(maHoacId) {
  const q = String(maHoacId || "").trim();
  if (!q) return null;
  if (/^[0-9a-fA-F]{24}$/.test(q)) {
    const km = await KhuyenMai.findById(q).lean();
    if (km) return km;
  }
  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return KhuyenMai.findOne({ $or: [{ maCode: regex }, { tieuDe: regex }] }).lean();
}

async function timNguoiDungTheoEmailHoacId(tuKhoa, adminKey = "") {
  const q = String(tuKhoa || "").trim();
  // Nếu Admin nói "khóa acc đó đi" hoặc để trống, ưu tiên lấy người dùng vừa nhắc tới trong ngữ cảnh
  if (!q || /^(đó|này|ấy|acc đó|tài khoản đó|người đó)$/i.test(q)) {
    const ctx = khoNguCanhGanNhat.get(String(adminKey));
    if (ctx?.nguoi_dung?.id) {
      const ndCtx = await NguoiDung.findById(ctx.nguoi_dung.id).lean();
      if (ndCtx) return ndCtx;
    }
  }
  if (!q) return null;
  if (/^[0-9a-fA-F]{24}$/.test(q)) {
    const nd = await NguoiDung.findById(q).lean();
    if (nd) return nd;
  }
  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return NguoiDung.findOne({
    $or: [{ email: regex }, { hoTen: regex }, { SDT: regex }],
  }).lean();
}

/**
 * Chuẩn hóa giá trị trạng thái người dùng (chấp nhận cả "bi-khoa", "khoa", "lock" -> "khoa")
 */
function chuanHoaTrangThaiNguoiDung(raw) {
  const s = String(raw || "")
    .trim()
    .toLowerCase();
  if (s === "khoa" || s === "bi-khoa" || s === "locked" || s === "lock" || s === "off") {
    return "khoa";
  }
  return "hoat-dong";
}

/**
 * 3. THỰC THI CÁC CÔNG CỤ ĐỌC DỮ LIỆU (READ TOOLS)
 */
async function thucThiCongCuDoc(tenCongCu, thamSo = {}, adminKey = "") {
  try {
    if (tenCongCu === "tra_cuu_san_pham") {
      const tuKhoa = String(thamSo.tu_khoa || "").trim();
      const sapHetHang = Boolean(thamSo.sap_het_hang);
      const gioiHan = Math.min(30, Math.max(1, Number(thamSo.gioi_han || 15)));

      const boLoc = {};
      if (tuKhoa) {
        const regex = new RegExp(tuKhoa.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        boLoc.$or = [{ tenSanPham: regex }, { tenTiengAnh: regex }, { moTa: regex }];
      }
      if (sapHetHang) {
        boLoc.soLuongTon = { $lte: 10 };
      }

      const danhSach = await SanPham.find(boLoc)
        .populate("maDanhMuc", "tenDanhMuc")
        .sort({ daBan: -1, createdAt: -1 })
        .limit(gioiHan)
        .lean();

      if (danhSach.length >= 1) {
        luuNguCanhGanNhat(adminKey, "san_pham", {
          id: String(danhSach[0]._id),
          tenSanPham: danhSach[0].tenSanPham,
          giaGoc: danhSach[0].giaGoc,
        });
      }

      return {
        so_luong_tim_thay: danhSach.length,
        danh_sach_mon: danhSach.map((sp) => ({
          id: String(sp._id),
          ten_mon: sp.tenSanPham,
          danh_muc: sp.maDanhMuc ? sp.maDanhMuc.tenDanhMuc : "Chưa phân loại",
          gia_goc: sp.giaGoc,
          gia_khuyen_mai: sp.giaKhuyenMai || 0,
          ton_kho: sp.soLuongTon,
          da_ban: sp.daBan || 0,
          trang_thai: sp.trangThai,
          noi_bat: Boolean(sp.noiBat),
        })),
      };
    }

    if (tenCongCu === "tra_cuu_danh_muc") {
      const danhSach = await danhMucService.layTatCa();
      if (danhSach.length >= 1) {
        luuNguCanhGanNhat(adminKey, "danh_muc", {
          id: String(danhSach[0]._id),
          tenDanhMuc: danhSach[0].tenDanhMuc,
        });
      }
      return {
        tong_danh_muc: danhSach.length,
        danh_sach_danh_muc: danhSach.map((dm) => ({
          id: String(dm._id),
          ten_danh_muc: dm.tenDanhMuc,
          so_mon_an: dm.soLuongMon || 0,
          trang_thai: dm.trangThai,
          thu_tu: dm.thuTu,
        })),
      };
    }

    if (tenCongCu === "tra_cuu_don_hang") {
      const tuKhoa = String(thamSo.tu_khoa || "")
        .trim()
        .replace(/^#/, "");
      const trangThai = String(thamSo.trang_thai || "").trim();
      const gioiHan = Math.min(20, Math.max(1, Number(thamSo.gioi_han || 10)));

      const boLoc = {};
      if (tuKhoa) {
        const regex = new RegExp(tuKhoa.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        boLoc.$or = [
          { maDonHang: regex },
          { "thongTinNguoiNhan.hoTen": regex },
          { "thongTinNguoiNhan.soDienThoai": regex },
        ];
      }
      if (trangThai && trangThai !== "tat-ca") {
        boLoc.trangThaiDonHang = trangThai;
      }

      const danhSach = await DonHang.find(boLoc).sort({ createdAt: -1 }).limit(gioiHan).lean();
      if (danhSach.length >= 1) {
        luuNguCanhGanNhat(adminKey, "don_hang", {
          id: String(danhSach[0]._id),
          maDonHang: danhSach[0].maDonHang,
          tenNguoiNhan: danhSach[0].thongTinNguoiNhan?.hoTen || "Khách hàng",
        });
      }

      return {
        so_don_tim_thay: danhSach.length,
        danh_sach_don: danhSach.map((dh) => ({
          id: String(dh._id),
          ma_don: dh.maDonHang,
          khach_hang: dh.thongTinNguoiNhan?.hoTen || "Khách vãng lai",
          so_dien_thoai: dh.thongTinNguoiNhan?.soDienThoai || "",
          dia_chi: dh.thongTinNguoiNhan?.diaChi || "",
          tong_tien: dh.tongThanhToan,
          trang_thai_don: dh.trangThaiDonHang,
          trang_thai_thanh_toan: dh.trangThaiThanhToan,
          phuong_thuc: dh.phuongThucThanhToan,
          mon_dat: (dh.danhSachMon || []).map((m) => `${m.soLuong}x ${m.tenSanPham}`).join(", "),
          ngay_dat: dinhDangNgay(dh.createdAt),
        })),
      };
    }

    if (tenCongCu === "tra_cuu_voucher") {
      const tuKhoa = String(thamSo.tu_khoa || "").trim();
      const dieuKien = {};
      if (tuKhoa) {
        const regex = new RegExp(tuKhoa.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        dieuKien.$or = [{ maCode: regex }, { tieuDe: regex }];
      }
      const danhSach = await khuyenMaiService.layDanhSach(dieuKien);
      if (danhSach.length >= 1) {
        luuNguCanhGanNhat(adminKey, "voucher", {
          id: String(danhSach[0]._id),
          maCode: danhSach[0].maCode,
        });
      }
      return {
        tong_voucher: danhSach.length,
        danh_sach_voucher: danhSach.map((km) => ({
          id: String(km._id),
          ma_code: km.maCode,
          tieu_de: km.tieuDe,
          loai_giam: km.loaiGiamGia,
          gia_tri_giam: km.giaTriGiam,
          giam_toi_da: km.giamToiDa || 0,
          don_toi_thieu: km.donHangToiThieu || 0,
          da_dung: `${km.daSuDung}/${km.soLuong}`,
          trang_thai: km.trangThai,
        })),
      };
    }

    if (tenCongCu === "tra_cuu_nguoi_dung") {
      const tuKhoa = String(thamSo.tu_khoa || "").trim();
      const vaiTro = String(thamSo.vai_tro || "").trim();
      const kq = await nguoiDungService.layDanhSach({ tuKhoa, vaiTro, gioiHan: 20 });
      const danhSach = kq.danhSach || [];
      if (danhSach.length >= 1) {
        luuNguCanhGanNhat(adminKey, "nguoi_dung", {
          id: String(danhSach[0]._id),
          hoTen: danhSach[0].hoTen,
          email: danhSach[0].email,
        });
      }
      return {
        tong_tai_khoan: kq.tongSo || danhSach.length,
        danh_sach_nguoi_dung: danhSach.map((nd) => ({
          id: String(nd._id),
          ho_ten: nd.hoTen,
          email: nd.email,
          so_dien_thoai: nd.SDT || "",
          dia_chi: nd.diaChi || "",
          vai_tro: nd.vaiTro,
          trang_thai: nd.trangThai,
        })),
      };
    }

    if (tenCongCu === "thong_ke_doanh_thu") {
      const soLieu = await laySoLieuThoiGianThuc();
      return {
        doanh_thu_hom_nay: soLieu.doanhThuHomNay,
        doanh_thu_hom_qua: soLieu.doanhThuHomQua,
        doanh_thu_7_ngay: soLieu.doanhThu7Ngay,
        doanh_thu_thang_nay: soLieu.doanhThuThangNay,
        tong_doanh_thu_luy_ke: soLieu.doanhThuTatCa,
        tong_so_don: soLieu.tongDonHang,
        don_cho_xac_nhan: soLieu.donChoXacNhan,
        don_dang_che_bien: soLieu.donDangCheBien,
        don_dang_giao: soLieu.donDangGiao,
        don_da_giao: soLieu.donDaGiao,
        don_da_huy: soLieu.donDaHuy,
        top_mon_ban_chay: soLieu.topBanChay.map((m) => ({
          ten_mon: m.tenSanPham,
          da_ban: m.daBan,
          gia_goc: m.giaGoc,
        })),
      };
    }

    return { loi: `Chưa hỗ trợ công cụ đọc: ${tenCongCu}` };
  } catch (err) {
    return { loi: err.message || "Lỗi khi truy vấn dữ liệu" };
  }
}

/**
 * 4. CHUẨN BỊ THẺ XÁC NHẬN CRUD (HUMAN-IN-THE-LOOP) HOẶC ĐIỀU HƯỚNG
 */
async function chuanBiThaoTacCrudHoacDieuHuong(tenCongCu, thamSo = {}, adminKey = "") {
  donDepKhoTam();

  if (tenCongCu === "dieu_huong_trang_admin") {
    const trangDich = String(thamSo.trang_dich || "tong_quan").trim();
    const idDoiTuong = String(thamSo.id_doi_tuong || "").trim();

    const banDoUrl = {
      tong_quan: { url: "/admin", label: "Bảng điều khiển Tổng quan" },
      san_pham: { url: "/admin/san-pham", label: "Quản lý Thực đơn & Món ăn" },
      them_san_pham: { url: "/admin/san-pham?openModal=them", label: "Mở form Thêm món ăn mới" },
      sua_san_pham: {
        url: idDoiTuong ? `/admin/san-pham?openEdit=${idDoiTuong}` : "/admin/san-pham",
        label: "Mở form Chỉnh sửa món ăn",
      },
      danh_muc: { url: "/admin/danh-muc", label: "Quản lý Danh mục thực đơn" },
      them_danh_muc: { url: "/admin/danh-muc?openModal=them", label: "Mở form Thêm danh mục mới" },
      sua_danh_muc: {
        url: idDoiTuong ? `/admin/danh-muc?openEdit=${idDoiTuong}` : "/admin/danh-muc",
        label: "Mở form Sửa danh mục",
      },
      don_hang: { url: "/admin/don-hang", label: "Quản lý Đơn hàng" },
      chi_tiet_don_hang: {
        url: idDoiTuong ? `/admin/don-hang?openOrder=${idDoiTuong}` : "/admin/don-hang",
        label: "Xem chi tiết Đơn hàng",
      },
      voucher: { url: "/admin/khuyen-mai", label: "Quản lý Mã khuyến mãi" },
      them_voucher: { url: "/admin/khuyen-mai?openModal=them", label: "Mở form Tạo Voucher mới" },
      sua_voucher: {
        url: idDoiTuong ? `/admin/khuyen-mai?openEdit=${idDoiTuong}` : "/admin/khuyen-mai",
        label: "Mở form Sửa Voucher",
      },
      nguoi_dung: { url: "/admin/nguoi-dung", label: "Quản lý Tài khoản người dùng" },
      them_nguoi_dung: {
        url: "/admin/nguoi-dung?openModal=them",
        label: "Mở form Thêm người dùng mới",
      },
      sua_nguoi_dung: {
        url: idDoiTuong ? `/admin/nguoi-dung?openEdit=${idDoiTuong}` : "/admin/nguoi-dung",
        label: "Mở form Sửa người dùng",
      },
      cau_hinh_ai: { url: "/admin/cau-hinh-ai", label: "Trung tâm Cấu hình Model AI" },
      trang_chu_client: { url: "/", label: "Trang chủ Website Gà Rán ChipChip" },
    };

    const muc = banDoUrl[trangDich] || banDoUrl.tong_quan;
    return {
      loai: "NAVIGATE",
      navigate: {
        url: muc.url,
        label: muc.label,
        reason: thamSo.ly_do || `Đang mở ${muc.label}...`,
      },
    };
  }

  const actionId = "act_" + crypto.randomBytes(8).toString("hex");
  let theXacNhan = null;

  // --- SẢN PHẨM ---
  if (tenCongCu === "them_san_pham") {
    let dm = null;
    if (thamSo.ten_danh_muc) {
      dm = await timDanhMucTheoIdHoacTen(thamSo.ten_danh_muc);
    }
    if (!dm) {
      dm = await DanhMuc.findOne().sort({ thuTu: 1 }).lean();
    }

    const giaGoc = Number(thamSo.gia_goc || 45000);
    const giaKM = Number(thamSo.gia_khuyen_mai || 0);
    const soLuongTon = Number(thamSo.so_luong_ton ?? 100);

    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "create",
      title: "Xác nhận thêm món ăn mới",
      summary: `Thêm món "${thamSo.ten_san_pham}" vào nhóm "${dm ? dm.tenDanhMuc : "Thực đơn"}"`,
      details: [
        `Tên món: ${thamSo.ten_san_pham}`,
        `Danh mục: ${dm ? dm.tenDanhMuc : "Mặc định"}`,
        `Giá bán: ${dinhDangTien(giaGoc)}${giaKM > 0 ? ` (KM: ${dinhDangTien(giaKM)})` : ""}`,
        `Khẩu phần: ${thamSo.khau_phan || "1 phần"} • Tồn kho: ${soLuongTon}`,
      ],
      payload: {
        tenSanPham: thamSo.ten_san_pham,
        tenTiengAnh: thamSo.ten_tieng_anh || "",
        maDanhMuc: dm ? String(dm._id) : "",
        khauPhan: thamSo.khau_phan || "1 phần",
        giaGoc,
        giaKhuyenMai: giaKM,
        soLuongTon,
        moTa:
          thamSo.mo_ta ||
          `${thamSo.ten_san_pham} chế biến nóng hổi giòn rụm chuẩn công thức Gà Rán ChipChip.`,
        hinhAnh: "/images/trang-chu/thuc-don-01.jpg",
        trangThai: "dang-ban",
        noiBat: Boolean(thamSo.noi_bat),
      },
    };
  } else if (tenCongCu === "sua_san_pham") {
    const sp = await timSanPhamTheoIdHoacTen(thamSo.id_hoac_ten_cu);
    if (!sp) {
      return {
        loai: "ERROR",
        error: `Không tìm thấy món ăn nào khớp với "${thamSo.id_hoac_ten_cu}".`,
      };
    }

    const thayDoi = [];
    if (thamSo.ten_moi && thamSo.ten_moi !== sp.tenSanPham) {
      thayDoi.push(`Tên món: ${sp.tenSanPham} ➔ ${thamSo.ten_moi}`);
    }
    if (thamSo.gia_goc_moi !== undefined && Number(thamSo.gia_goc_moi) !== sp.giaGoc) {
      thayDoi.push(
        `Giá gốc: ${dinhDangTien(sp.giaGoc)} ➔ ${dinhDangTien(Number(thamSo.gia_goc_moi))}`
      );
    }
    if (thamSo.gia_khuyen_mai_moi !== undefined) {
      thayDoi.push(
        `Giá KM: ${dinhDangTien(sp.giaKhuyenMai || 0)} ➔ ${dinhDangTien(
          Number(thamSo.gia_khuyen_mai_moi)
        )}`
      );
    }
    if (thamSo.so_luong_ton_moi !== undefined) {
      thayDoi.push(`Tồn kho: ${sp.soLuongTon} ➔ ${Number(thamSo.so_luong_ton_moi)}`);
    }
    if (thamSo.trang_thai_moi) {
      thayDoi.push(`Trạng thái: ${sp.trangThai} ➔ ${thamSo.trang_thai_moi}`);
    }
    if (thamSo.mo_ta_moi) {
      thayDoi.push(`Cập nhật mô tả hương vị mới`);
    }

    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: "Xác nhận cập nhật món ăn",
      summary: `Chỉnh sửa thông tin món "${sp.tenSanPham}"`,
      details: thayDoi.length > 0 ? thayDoi : [`Cập nhật món "${sp.tenSanPham}"`],
      payload: {
        id: String(sp._id),
        duLieu: {
          tenSanPham: thamSo.ten_moi || sp.tenSanPham,
          tenTiengAnh: sp.tenTiengAnh || "",
          maDanhMuc: String(sp.maDanhMuc?._id || sp.maDanhMuc),
          khauPhan: sp.khauPhan || "1 phần",
          giaGoc: thamSo.gia_goc_moi !== undefined ? Number(thamSo.gia_goc_moi) : sp.giaGoc,
          giaKhuyenMai:
            thamSo.gia_khuyen_mai_moi !== undefined
              ? Number(thamSo.gia_khuyen_mai_moi)
              : sp.giaKhuyenMai || 0,
          soLuongTon:
            thamSo.so_luong_ton_moi !== undefined
              ? Number(thamSo.so_luong_ton_moi)
              : sp.soLuongTon,
          moTa: thamSo.mo_ta_moi || sp.moTa,
          hinhAnh: sp.hinhAnh,
          huyHieu: sp.huyHieu || "",
          trangThai: thamSo.trang_thai_moi || sp.trangThai,
          noiBat: sp.noiBat ? "true" : "",
        },
      },
    };
  } else if (tenCongCu === "bat_tat_san_pham") {
    const sp = await timSanPhamTheoIdHoacTen(thamSo.id_hoac_ten);
    if (!sp) {
      return { loai: "ERROR", error: `Không tìm thấy món ăn "${thamSo.id_hoac_ten}".` };
    }
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: "Xác nhận đổi trạng thái món ăn",
      summary: `Chuyển trạng thái món "${sp.tenSanPham}" sang "${thamSo.trang_thai}"`,
      details: [
        `Món ăn: ${sp.tenSanPham}`,
        `Trạng thái: ${sp.trangThai} ➔ ${thamSo.trang_thai}`,
      ],
      payload: { id: String(sp._id), trangThai: thamSo.trang_thai },
    };
  } else if (tenCongCu === "xoa_san_pham") {
    const sp = await timSanPhamTheoIdHoacTen(thamSo.id_hoac_ten);
    if (!sp) {
      return { loai: "ERROR", error: `Không tìm thấy món ăn "${thamSo.id_hoac_ten}".` };
    }
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "delete",
      title: "Xác nhận xóa món ăn",
      summary: `Xóa món "${sp.tenSanPham}" khỏi thực đơn`,
      details: [
        `Tên món: ${sp.tenSanPham}`,
        `Giá bán: ${dinhDangTien(sp.giaGoc)} • Đã bán: ${sp.daBan || 0}`,
      ],
      payload: { id: String(sp._id), tenSanPham: sp.tenSanPham },
    };
  }

  // --- DANH MỤC ---
  else if (tenCongCu === "them_danh_muc") {
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "create",
      title: "Xác nhận thêm danh mục mới",
      summary: `Tạo danh mục thực đơn "${thamSo.ten_danh_muc}"`,
      details: [
        `Tên danh mục: ${thamSo.ten_danh_muc}`,
        `Mô tả: ${thamSo.mo_ta || "Danh mục món ngon ChipChip"}`,
      ],
      payload: {
        tenDanhMuc: thamSo.ten_danh_muc,
        moTa: thamSo.mo_ta || "",
        thuTu: Number(thamSo.thu_tu || 0),
        trangThai: "hien-thi",
      },
    };
  } else if (tenCongCu === "sua_danh_muc") {
    const dm = await timDanhMucTheoIdHoacTen(thamSo.id_hoac_ten_cu);
    if (!dm) {
      return { loai: "ERROR", error: `Không tìm thấy danh mục "${thamSo.id_hoac_ten_cu}".` };
    }
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: "Xác nhận sửa danh mục",
      summary: `Cập nhật danh mục "${dm.tenDanhMuc}"`,
      details: [
        `Tên: ${dm.tenDanhMuc} ➔ ${thamSo.ten_moi || dm.tenDanhMuc}`,
        `Mô tả: ${thamSo.mo_ta_moi || dm.moTa || "Giữ nguyên"}`,
      ],
      payload: {
        id: String(dm._id),
        duLieu: {
          tenDanhMuc: thamSo.ten_moi || dm.tenDanhMuc,
          moTa: thamSo.mo_ta_moi !== undefined ? thamSo.mo_ta_moi : dm.moTa,
          hinhAnh: dm.hinhAnh,
          thuTu: dm.thuTu,
          trangThai: dm.trangThai,
        },
      },
    };
  } else if (tenCongCu === "bat_tat_danh_muc") {
    const dm = await timDanhMucTheoIdHoacTen(thamSo.id_hoac_ten);
    if (!dm) {
      return { loai: "ERROR", error: `Không tìm thấy danh mục "${thamSo.id_hoac_ten}".` };
    }
    const ttMoi = thamSo.trang_thai === "an" ? "an" : "hien-thi";
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: "Xác nhận ẩn/hiện danh mục",
      summary: `Chuyển danh mục "${dm.tenDanhMuc}" sang "${ttMoi === "hien-thi" ? "Hiển thị" : "Tạm ẩn"}"`,
      details: [`Danh mục: ${dm.tenDanhMuc}`, `Trạng thái: ${dm.trangThai} ➔ ${ttMoi}`],
      payload: { id: String(dm._id), tenDanhMuc: dm.tenDanhMuc, trangThai: ttMoi },
    };
  } else if (tenCongCu === "xoa_danh_muc") {
    const dm = await timDanhMucTheoIdHoacTen(thamSo.id_hoac_ten);
    if (!dm) {
      return { loai: "ERROR", error: `Không tìm thấy danh mục "${thamSo.id_hoac_ten}".` };
    }
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "delete",
      title: "Xác nhận xóa danh mục",
      summary: `Xóa danh mục "${dm.tenDanhMuc}"`,
      details: [`Tên danh mục: ${dm.tenDanhMuc}`],
      payload: { id: String(dm._id), tenDanhMuc: dm.tenDanhMuc },
    };
  }

  // --- ĐƠN HÀNG ---
  else if (tenCongCu === "cap_nhat_trang_thai_don_hang") {
    const dh = await timDonHangTheoMaHoacId(thamSo.ma_hoac_id_don);
    if (!dh) {
      return { loai: "ERROR", error: `Không tìm thấy đơn hàng "${thamSo.ma_hoac_id_don}".` };
    }
    const luongHopLe = {
      "cho-xac-nhan": ["da-xac-nhan", "dang-che-bien", "da-huy"],
      "da-xac-nhan": ["dang-che-bien", "dang-giao", "da-huy"],
      "dang-che-bien": ["dang-giao", "da-giao", "da-huy"],
      "dang-giao": ["da-giao", "da-huy"],
      "da-giao": [],
      "da-huy": [],
    };
    const ttCu = dh.trangThaiDonHang;
    const ttMoi = thamSo.trang_thai_moi;
    if (ttCu === "da-giao") {
      return {
        loai: "ERROR",
        error: `Đơn hàng #${dh.maDonHang} đã giao thành công nên đã được khóa, không thể hủy hoặc đổi ngược trạng thái!`,
      };
    }
    if (ttCu === "da-huy") {
      return {
        loai: "ERROR",
        error: `Đơn hàng #${dh.maDonHang} đã bị hủy và hoàn tồn kho nên không thể chuyển sang trạng thái khác!`,
      };
    }
    if (ttMoi !== ttCu && !(luongHopLe[ttCu] || []).includes(ttMoi)) {
      return {
        loai: "ERROR",
        error: `Đơn #${dh.maDonHang} đang ở trạng thái "${ttCu}", không thể nhảy trực tiếp sang "${ttMoi}". Vui lòng chuyển theo đúng quy trình!`,
      };
    }
    const tenKhach = dh.thongTinNguoiNhan?.hoTen || "Khách hàng";
    const sdtKhach = dh.thongTinNguoiNhan?.soDienThoai || "";
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: "Xác nhận cập nhật trạng thái đơn hàng",
      summary: `Chuyển đơn #${dh.maDonHang} sang trạng thái "${thamSo.trang_thai_moi}"`,
      details: [
        `Mã đơn: #${dh.maDonHang} (${tenKhach}${sdtKhach ? " - " + sdtKhach : ""})`,
        `Tổng tiền: ${dinhDangTien(dh.tongThanhToan)}`,
        `Trạng thái: ${dh.trangThaiDonHang} ➔ ${thamSo.trang_thai_moi}`,
      ],
      payload: {
        id: String(dh._id),
        maDonHang: dh.maDonHang,
        trangThaiDonHang: thamSo.trang_thai_moi,
      },
    };
  } else if (tenCongCu === "xac_nhan_thanh_toan_don_hang") {
    const dh = await timDonHangTheoMaHoacId(thamSo.ma_hoac_id_don);
    if (!dh) {
      return { loai: "ERROR", error: `Không tìm thấy đơn hàng "${thamSo.ma_hoac_id_don}".` };
    }
    if (dh.trangThaiDonHang === "da-giao" && thamSo.trang_thai_thanh_toan !== "da-thanh-toan") {
      return {
        loai: "ERROR",
        error: `Đơn #${dh.maDonHang} đã giao thành công nên không thể đổi về chưa thanh toán!`,
      };
    }
    const tenKhach = dh.thongTinNguoiNhan?.hoTen || "Khách hàng";
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: "Xác nhận cập nhật thanh toán đơn hàng",
      summary: `Đánh dấu đơn #${dh.maDonHang} là "${
        thamSo.trang_thai_thanh_toan === "da-thanh-toan" ? "Đã thanh toán" : "Chưa thanh toán"
      }"`,
      details: [
        `Mã đơn: #${dh.maDonHang} (${tenKhach})`,
        `Tổng tiền: ${dinhDangTien(dh.tongThanhToan)} (${dh.phuongThucThanhToan})`,
        `Thanh toán: ${dh.trangThaiThanhToan} ➔ ${thamSo.trang_thai_thanh_toan}`,
      ],
      payload: {
        id: String(dh._id),
        maDonHang: dh.maDonHang,
        trangThaiThanhToan: thamSo.trang_thai_thanh_toan,
      },
    };
  } else if (tenCongCu === "xoa_don_hang") {
    const dh = await timDonHangTheoMaHoacId(thamSo.ma_hoac_id_don);
    if (!dh) {
      return { loai: "ERROR", error: `Không tìm thấy đơn hàng "${thamSo.ma_hoac_id_don}".` };
    }
    if (dh.trangThaiDonHang === "da-giao") {
      return {
        loai: "ERROR",
        error: `Đơn #${dh.maDonHang} đã giao thành công nên không thể xóa để bảo toàn báo cáo doanh thu!`,
      };
    }
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "delete",
      title: "Xác nhận xóa đơn hàng",
      summary: `Xóa đơn hàng #${dh.maDonHang} và hoàn lại tồn kho`,
      details: [
        `Mã đơn: #${dh.maDonHang} (${dh.thongTinNguoiNhan?.hoTen || "Khách hàng"})`,
        `Tổng tiền: ${dinhDangTien(dh.tongThanhToan)}`,
      ],
      payload: { id: String(dh._id), maDonHang: dh.maDonHang },
    };
  }

  // --- VOUCHER ---
  else if (tenCongCu === "them_voucher") {
    const maCode = String(thamSo.ma_code || "CHIPCHIP").toUpperCase().trim();
    const loaiGiam = thamSo.loai_giam_gia === "tien-mat" ? "tien-mat" : "phan-tram";
    const giaTriGiam = Number(thamSo.gia_tri_giam || 20);
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "create",
      title: "Xác nhận phát hành Voucher mới",
      summary: `Phát hành mã "${maCode}" - ${thamSo.tieu_de}`,
      details: [
        `Mã Code: ${maCode}`,
        `Tiêu đề: ${thamSo.tieu_de}`,
        `Mức giảm: ${
          loaiGiam === "phan-tram" ? `${giaTriGiam}%` : dinhDangTien(giaTriGiam)
        } (Đơn tối thiểu: ${dinhDangTien(Number(thamSo.don_hang_toi_thieu || 0))})`,
      ],
      payload: {
        maCode,
        tieuDe: thamSo.tieu_de,
        loaiGiamGia: loaiGiam,
        giaTriGiam,
        giamToiDa: Number(thamSo.giam_toi_da || 0),
        donHangToiThieu: Number(thamSo.don_hang_toi_thieu || 0),
        soLuong: Number(thamSo.so_luong || 100),
        trangThai: "hoat-dong",
      },
    };
  } else if (tenCongCu === "sua_voucher") {
    const km = await timVoucherTheoCodeHoacId(thamSo.ma_code_hoac_id);
    if (!km) {
      return { loai: "ERROR", error: `Không tìm thấy voucher "${thamSo.ma_code_hoac_id}".` };
    }
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: "Xác nhận cập nhật mã khuyến mãi",
      summary: `Cập nhật thông tin mã "${km.maCode}"`,
      details: [
        `Mã Code: ${km.maCode}`,
        `Tiêu đề: ${thamSo.tieu_de_moi || km.tieuDe}`,
        `Mức giảm: ${thamSo.gia_tri_giam_moi !== undefined ? thamSo.gia_tri_giam_moi : km.giaTriGiam}`,
      ],
      payload: {
        id: String(km._id),
        maCode: km.maCode,
        duLieu: {
          tieuDe: thamSo.tieu_de_moi || km.tieuDe,
          giaTriGiam:
            thamSo.gia_tri_giam_moi !== undefined ? Number(thamSo.gia_tri_giam_moi) : km.giaTriGiam,
          donHangToiThieu:
            thamSo.don_hang_toi_thieu_moi !== undefined
              ? Number(thamSo.don_hang_toi_thieu_moi)
              : km.donHangToiThieu,
          soLuong: thamSo.so_luong_moi !== undefined ? Number(thamSo.so_luong_moi) : km.soLuong,
        },
      },
    };
  } else if (tenCongCu === "bat_tat_voucher") {
    const km = await timVoucherTheoCodeHoacId(thamSo.ma_code_hoac_id);
    if (!km) {
      return { loai: "ERROR", error: `Không tìm thấy voucher "${thamSo.ma_code_hoac_id}".` };
    }
    const ttMoi = thamSo.trang_thai === "tam-dung" ? "tam-dung" : "hoat-dong";
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: "Xác nhận bật/tắt mã khuyến mãi",
      summary: `Chuyển mã "${km.maCode}" sang "${ttMoi === "hoat-dong" ? "Đang áp dụng" : "Tạm dừng"}"`,
      details: [`Mã: ${km.maCode} (${km.tieuDe})`, `Trạng thái mới: ${ttMoi}`],
      payload: { id: String(km._id), maCode: km.maCode, trangThai: ttMoi },
    };
  } else if (tenCongCu === "xoa_voucher") {
    const km = await timVoucherTheoCodeHoacId(thamSo.ma_code_hoac_id);
    if (!km) {
      return { loai: "ERROR", error: `Không tìm thấy voucher "${thamSo.ma_code_hoac_id}".` };
    }
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "delete",
      title: "Xác nhận xóa mã khuyến mãi",
      summary: `Xóa mã voucher "${km.maCode}"`,
      details: [`Mã Code: ${km.maCode}`, `Tiêu đề: ${km.tieuDe}`],
      payload: { id: String(km._id), maCode: km.maCode },
    };
  }

  // --- NGƯỜI DÙNG ---
  else if (tenCongCu === "them_nguoi_dung") {
    const vaiTro = ["khach-hang", "nhan-vien", "admin"].includes(thamSo.vai_tro)
      ? thamSo.vai_tro
      : "khach-hang";
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "create",
      title: "Xác nhận tạo tài khoản mới",
      summary: `Thêm tài khoản "${thamSo.ho_ten}" (${thamSo.email})`,
      details: [
        `Họ tên: ${thamSo.ho_ten}`,
        `Email: ${thamSo.email}`,
        `Vai trò: ${vaiTro}`,
      ],
      payload: {
        hoTen: thamSo.ho_ten,
        email: thamSo.email,
        password: thamSo.mat_khau || "123456",
        SDT: thamSo.so_dien_thoai || "",
        vaiTro,
        trangThai: "hoat-dong",
      },
    };
  } else if (tenCongCu === "sua_nguoi_dung") {
    const nd = await timNguoiDungTheoEmailHoacId(thamSo.id_hoac_email, adminKey);
    if (!nd) {
      return { loai: "ERROR", error: `Không tìm thấy tài khoản "${thamSo.id_hoac_email}".` };
    }
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: "Xác nhận cập nhật tài khoản",
      summary: `Cập nhật thông tin tài khoản "${nd.hoTen}" (${nd.email})`,
      details: [
        `Họ tên: ${thamSo.ho_ten_moi || nd.hoTen}`,
        `Vai trò: ${thamSo.vai_tro_moi || nd.vaiTro}`,
      ],
      payload: {
        id: String(nd._id),
        hoTen: nd.hoTen,
        duLieu: {
          hoTen: thamSo.ho_ten_moi || nd.hoTen,
          SDT: thamSo.so_dien_thoai_moi !== undefined ? thamSo.so_dien_thoai_moi : nd.SDT,
          vaiTro: thamSo.vai_tro_moi || nd.vaiTro,
        },
      },
    };
  } else if (tenCongCu === "khoa_mo_nguoi_dung") {
    const nd = await timNguoiDungTheoEmailHoacId(thamSo.id_hoac_email, adminKey);
    if (!nd) {
      return { loai: "ERROR", error: `Không tìm thấy người dùng "${thamSo.id_hoac_email}".` };
    }
    const ttChuan = chuanHoaTrangThaiNguoiDung(thamSo.trang_thai);
    const nhanTrangThai = ttChuan === "khoa" ? "Đã khóa (Tạm ngưng)" : "Đang hoạt động";
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "update",
      title: ttChuan === "khoa" ? "Xác nhận khóa tài khoản" : "Xác nhận mở khóa tài khoản",
      summary: `${ttChuan === "khoa" ? "Khóa" : "Mở khóa"} tài khoản "${nd.hoTen}" (${nd.email})`,
      details: [
        `Họ tên: ${nd.hoTen} (${nd.email})`,
        `Trạng thái mới: ${nhanTrangThai}`,
      ],
      payload: { id: String(nd._id), hoTen: nd.hoTen, trangThai: ttChuan },
    };
  } else if (tenCongCu === "xoa_nguoi_dung") {
    const nd = await timNguoiDungTheoEmailHoacId(thamSo.id_hoac_email, adminKey);
    if (!nd) {
      return { loai: "ERROR", error: `Không tìm thấy người dùng "${thamSo.id_hoac_email}".` };
    }
    theXacNhan = {
      id: actionId,
      tool: tenCongCu,
      type: "delete",
      title: "Xác nhận xóa tài khoản",
      summary: `Xóa tài khoản "${nd.hoTen}" (${nd.email})`,
      details: [`Họ tên: ${nd.hoTen}`, `Email: ${nd.email} • Vai trò: ${nd.vaiTro}`],
      payload: { id: String(nd._id), hoTen: nd.hoTen },
    };
  }

  if (!theXacNhan) {
    return { loai: "ERROR", error: `Chưa hỗ trợ thao tác: ${tenCongCu}` };
  }

  khoThaoTacChoDuyet.set(actionId, {
    ...theXacNhan,
    adminKey: String(adminKey),
    createdAt: Date.now(),
  });

  return {
    loai: "PENDING_ACTION",
    pendingAction: theXacNhan,
  };
}

/**
 * 5. THỰC THI THAO TÁC CRUD SAU KHI ADMIN BẤM "✅ ĐỒNG Ý THỰC HIỆN"
 * (Đồng bộ 100% với tên phương thức thật trong 5 Service của ChipChip)
 */
async function xacNhanVaThucThiCrud(actionId, adminIdOrUser, tuyChon = null) {
  donDepKhoTam();
  const action = khoThaoTacChoDuyet.get(String(actionId));
  if (!action) {
    throw new Error("Yêu cầu thao tác đã hết hạn hoặc đã được xử lý trước đó.");
  }

  // Chuẩn hóa adminId & thông tin người thao tác (hỗ trợ cả string ID lẫn object user)
  const adminId =
    typeof adminIdOrUser === "object" && adminIdOrUser !== null
      ? String(adminIdOrUser._id || adminIdOrUser.id || "admin")
      : String(adminIdOrUser || "admin");

  const vaiTroThaoTac =
    (typeof adminIdOrUser === "object" && adminIdOrUser?.vaiTro) ||
    tuyChon?.vaiTro ||
    action.adminVaiTro ||
    null;

  const nguoiThaoTac = vaiTroThaoTac
    ? { _id: adminId, vaiTro: vaiTroThaoTac }
    : adminId;

  // Chống việc tài khoản khác bấm xác nhận actionId không phải của mình tạo ra
  if (action.adminKey && adminId && action.adminKey !== "admin" && action.adminKey !== adminId) {
    throw new Error("Bạn không có quyền xác nhận thao tác do phiên quản trị khác tạo ra!");
  }

  // Bảo vệ phân quyền: 4 thao tác quản lý người dùng chỉ dành cho Admin cấp cao
  const nhomToolNguoiDung = ["them_nguoi_dung", "sua_nguoi_dung", "khoa_mo_nguoi_dung", "xoa_nguoi_dung"];
  if (nhomToolNguoiDung.includes(action.tool) && vaiTroThaoTac && vaiTroThaoTac !== "admin") {
    throw new Error("Chỉ Quản trị viên cấp cao (Admin) mới được thực hiện thao tác quản lý tài khoản!");
  }

  khoThaoTacChoDuyet.delete(String(actionId));
  const { tool, payload } = action;

  // 1. SẢN PHẨM
  if (tool === "them_san_pham") {
    const spMoi = await sanPhamService.taoMoi(payload);
    luuNguCanhGanNhat(adminId, "san_pham", {
      id: String(spMoi._id),
      tenSanPham: spMoi.tenSanPham,
      giaGoc: spMoi.giaGoc,
    });
    return {
      message: `Đã thêm món "${spMoi.tenSanPham}" vào thực đơn thành công!`,
      reload: true,
    };
  }

  if (tool === "sua_san_pham") {
    const spCapNhat = await sanPhamService.capNhat(payload.id, payload.duLieu);
    luuNguCanhGanNhat(adminId, "san_pham", {
      id: String(spCapNhat._id),
      tenSanPham: spCapNhat.tenSanPham,
      giaGoc: spCapNhat.giaGoc,
    });
    return {
      message: `Đã cập nhật thông tin món "${spCapNhat.tenSanPham}" thành công!`,
      reload: true,
    };
  }

  if (tool === "bat_tat_san_pham") {
    const sp = await sanPhamService.doiTrangThai(payload.id, payload.trangThai);
    return {
      message: `Đã chuyển trạng thái món "${sp.tenSanPham}" sang "${sp.trangThai}"!`,
      reload: true,
    };
  }

  if (tool === "xoa_san_pham") {
    await sanPhamService.xoa(payload.id);
    return {
      message: `Đã xóa món "${payload.tenSanPham}" khỏi thực đơn!`,
      reload: true,
    };
  }

  // 2. DANH MỤC
  if (tool === "them_danh_muc") {
    const dm = await danhMucService.taoMoi(payload);
    luuNguCanhGanNhat(adminId, "danh_muc", {
      id: String(dm._id),
      tenDanhMuc: dm.tenDanhMuc,
    });
    return {
      message: `Đã tạo danh mục "${dm.tenDanhMuc}" thành công!`,
      reload: true,
    };
  }

  if (tool === "sua_danh_muc") {
    const dm = await danhMucService.capNhat(payload.id, payload.duLieu);
    return {
      message: `Đã cập nhật danh mục "${dm.tenDanhMuc}" thành công!`,
      reload: true,
    };
  }

  if (tool === "bat_tat_danh_muc") {
    await danhMucService.doiTrangThai(payload.id, payload.trangThai);
    return {
      message: `Đã chuyển trạng thái danh mục "${payload.tenDanhMuc}" thành công!`,
      reload: true,
    };
  }

  if (tool === "xoa_danh_muc") {
    await danhMucService.xoa(payload.id);
    return {
      message: `Đã xóa danh mục "${payload.tenDanhMuc}" thành công!`,
      reload: true,
    };
  }

  // 3. ĐƠN HÀNG
  if (tool === "cap_nhat_trang_thai_don_hang") {
    await donHangService.capNhatTrangThai(payload.id, {
      trangThaiDonHang: payload.trangThaiDonHang,
    });
    return {
      message: `Đã chuyển trạng thái đơn #${payload.maDonHang} sang "${payload.trangThaiDonHang}"!`,
      reload: true,
    };
  }

  if (tool === "xac_nhan_thanh_toan_don_hang") {
    await donHangService.capNhatTrangThai(payload.id, {
      trangThaiThanhToan: payload.trangThaiThanhToan,
    });
    return {
      message: `Đã cập nhật thanh toán đơn #${payload.maDonHang} thành công!`,
      reload: true,
    };
  }

  if (tool === "xoa_don_hang") {
    await donHangService.xoa(payload.id);
    return {
      message: `Đã xóa đơn hàng #${payload.maDonHang} và hoàn kho thành công!`,
      reload: true,
    };
  }

  // 4. MÃ KHUYẾN MÃI / VOUCHER
  if (tool === "them_voucher") {
    const km = await khuyenMaiService.taoMoi(payload);
    luuNguCanhGanNhat(adminId, "voucher", {
      id: String(km._id),
      maCode: km.maCode,
    });
    return {
      message: `Đã phát hành mã khuyến mãi "${km.maCode}" thành công!`,
      reload: true,
    };
  }

  if (tool === "sua_voucher") {
    await khuyenMaiService.capNhat(payload.id, payload.duLieu);
    return {
      message: `Đã cập nhật mã khuyến mãi "${payload.maCode}" thành công!`,
      reload: true,
    };
  }

  if (tool === "bat_tat_voucher") {
    await khuyenMaiService.doiTrangThai(payload.id, payload.trangThai);
    return {
      message: `Đã đổi trạng thái mã "${payload.maCode}" thành công!`,
      reload: true,
    };
  }

  if (tool === "xoa_voucher") {
    await khuyenMaiService.xoa(payload.id);
    return {
      message: `Đã xóa mã khuyến mãi "${payload.maCode}"!`,
      reload: true,
    };
  }

  // 5. NGƯỜI DÙNG
  if (tool === "them_nguoi_dung") {
    const nd = await nguoiDungService.taoMoi(payload, nguoiThaoTac);
    return {
      message: `Đã tạo tài khoản "${nd.hoTen}" (${nd.email}) thành công!`,
      reload: true,
    };
  }

  if (tool === "sua_nguoi_dung") {
    await nguoiDungService.capNhat(payload.id, payload.duLieu, nguoiThaoTac);
    return {
      message: `Đã cập nhật tài khoản "${payload.hoTen}" thành công!`,
      reload: true,
    };
  }

  if (tool === "khoa_mo_nguoi_dung") {
    const trangThaiChuan = chuanHoaTrangThaiNguoiDung(payload.trangThai);
    await nguoiDungService.doiTrangThai(payload.id, trangThaiChuan, nguoiThaoTac);
    return {
      message: `Đã ${
        trangThaiChuan === "khoa" ? "khóa" : "mở khóa"
      } tài khoản "${payload.hoTen}" thành công!`,
      reload: true,
    };
  }

  if (tool === "xoa_nguoi_dung") {
    await nguoiDungService.xoa(payload.id, nguoiThaoTac);
    return {
      message: `Đã xóa tài khoản "${payload.hoTen}" thành công!`,
      reload: true,
    };
  }

  throw new Error(`Chưa hỗ trợ thực thi công cụ: ${tool}`);
}

function huyBoCrud(actionId) {
  if (actionId && khoThaoTacChoDuyet.has(String(actionId))) {
    khoThaoTacChoDuyet.delete(String(actionId));
    return true;
  }
  return false;
}

/**
 * Phân tích phản hồi từ 9Router Proxy (hỗ trợ cả JSON chuẩn và SSE Stream `data: {...}`)
 */
function phanTichPhanHoi9Router(rawText = "") {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("{")) {
    try {
      const data = JSON.parse(trimmed);
      const msg = data?.choices?.[0]?.message;
      if (msg) return msg;
    } catch {
      // fallthrough to SSE parser
    }
  }

  let fullContent = "";
  const toolCallsMap = new Map();

  const lines = trimmed.split(/\r?\n/);
  for (const line of lines) {
    const clean = line.trim();
    if (!clean.startsWith("data:")) continue;
    const payloadStr = clean.slice(5).trim();
    if (!payloadStr || payloadStr === "[DONE]") continue;

    try {
      const chunk = JSON.parse(payloadStr);
      const choice = chunk?.choices?.[0];
      if (!choice) continue;

      if (choice.message) {
        if (typeof choice.message.content === "string") {
          fullContent += choice.message.content;
        }
        if (Array.isArray(choice.message.tool_calls)) {
          choice.message.tool_calls.forEach((tc, idx) => {
            toolCallsMap.set(idx, tc);
          });
        }
      }

      const delta = choice.delta;
      if (delta) {
        if (typeof delta.content === "string") {
          fullContent += delta.content;
        }
        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            if (!toolCallsMap.has(idx)) {
              toolCallsMap.set(idx, {
                id: tc.id || "call_" + crypto.randomBytes(4).toString("hex"),
                type: "function",
                function: {
                  name: tc.function?.name || "",
                  arguments: tc.function?.arguments || "",
                },
              });
            } else {
              const cur = toolCallsMap.get(idx);
              if (tc.id) cur.id = tc.id;
              if (tc.function?.name) cur.function.name += tc.function.name;
              if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
            }
          }
        }
      }
    } catch {
      // ignore invalid SSE line
    }
  }

  const mergedToolCalls = Array.from(toolCallsMap.values()).filter((tc) => tc?.function?.name);
  if (!fullContent && mergedToolCalls.length === 0) return null;

  const msgResult = {
    role: "assistant",
    content: fullContent || null,
  };
  if (mergedToolCalls.length > 0) {
    msgResult.tool_calls = mergedToolCalls;
  }
  return msgResult;
}

/**
/**
 * Tầng 2 (Dự phòng tự động): Gọi trực tiếp Google AI Studio (OpenAI-compatible endpoint)
 * với cơ chế xoay vòng nhiều API Key + Cooldown 60s khi gặp 429/403 (hỗ trợ đầy đủ Function Calling)
 */
async function goiGoogleAiStudioFallback({ messages, openAiTools = [], timeoutMs = 18000 }) {
  const cauHinh = layCauHinhAi();
  const tatCaKeys = cauHinh.geminiFallbackKeys || [];
  if (tatCaKeys.length === 0) {
    return { thanhCong: false, loi: "Chưa cấu hình GEMINI_FALLBACK_KEYS dự phòng" };
  }

  const bayGio = Date.now();
  // Xoay vòng bắt đầu từ chiSoKeyAiStudio để chia đều tải giữa các key
  const danhSachXoay = tatCaKeys.map((_, idx) => tatCaKeys[(chiSoKeyAiStudio + idx) % tatCaKeys.length]);
  chiSoKeyAiStudio = (chiSoKeyAiStudio + 1) % tatCaKeys.length;

  // Ưu tiên các key đang không bị cooldown (nếu tất cả đều đang cooldown thì thử lại hết để không bỏ lỡ)
  const keyKhoe = danhSachXoay.filter((k) => (khoCooldownKeyAiStudio.get(k) || 0) <= bayGio);
  const thuTuKey = keyKhoe.length > 0 ? keyKhoe : danhSachXoay;
  const danhSachModel = cauHinh.geminiFallbackModels || ["gemini-2.5-flash", "gemini-2.5-flash-lite"];

  // Làm sạch messages chuẩn OpenAI trước khi gửi sang Google AI Studio
  const cleanMessages = (messages || []).map((m) => {
    const item = { role: m.role, content: m.content ?? "" };
    if (m.role === "assistant" && Array.isArray(m.tool_calls) && m.tool_calls.length > 0) {
      item.tool_calls = m.tool_calls;
    }
    if (m.role === "tool") {
      if (m.tool_call_id) item.tool_call_id = m.tool_call_id;
      if (m.name) item.name = m.name;
    }
    return item;
  });

  let loiCuoi = null;

  for (const model of danhSachModel) {
    for (const apiKey of thuTuKey) {
      const thucHienGoi = async (coTools) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const payload = {
            model,
            messages: cleanMessages,
            stream: false,
            temperature: 0.35,
            max_tokens: 1800,
          };
          if (coTools && openAiTools.length > 0) {
            payload.tools = openAiTools;
            payload.tool_choice = "auto";
          }

          const res = await fetch(AI_STUDIO_OPENAI_ENDPOINT, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          clearTimeout(timer);
          return res;
        } catch (err) {
          clearTimeout(timer);
          throw err;
        }
      };

      try {
        let phanHoi = await thucHienGoi(openAiTools.length > 0);

        // Nếu AI Studio báo 400 do schema tools không tương thích với turn hiện tại -> thử lại không kèm tools
        if (phanHoi.status === 400 && openAiTools.length > 0) {
          phanHoi = await thucHienGoi(false);
        }

        if (phanHoi.status === 429 || phanHoi.status === 403 || phanHoi.status === 401) {
          khoCooldownKeyAiStudio.set(apiKey, Date.now() + THOI_GIAN_COOLDOWN_KEY_MS);
          loiCuoi = new Error(`AI Studio HTTP ${phanHoi.status} (${anApiKey(apiKey)} / ${model})`);
          continue;
        }

        if (!phanHoi.ok) {
          loiCuoi = new Error(`AI Studio HTTP ${phanHoi.status} từ model ${model}`);
          continue;
        }

        const rawText = await phanHoi.text();
        const msg = phanTichPhanHoi9Router(rawText);
        if (!msg) {
          loiCuoi = new Error(`AI Studio trả về phản hồi rỗng từ ${model}`);
          continue;
        }

        const toolCalls = [];
        if (Array.isArray(msg.tool_calls)) {
          for (const tc of msg.tool_calls) {
            if (tc?.function?.name) {
              let parsedArgs = {};
              try {
                parsedArgs = JSON.parse(tc.function.arguments || "{}");
              } catch {
                parsedArgs = {};
              }
              toolCalls.push({
                id: tc.id || "call_" + crypto.randomBytes(4).toString("hex"),
                name: tc.function.name,
                args: parsedArgs,
              });
            }
          }
        }

        console.log(`[AI FALLBACK] Đã chuyển dự phòng mượt sang Google AI Studio (${model}, key ${anApiKey(apiKey)})`);
        return {
          thanhCong: true,
          provider: "google-ai-studio",
          model: `ai-studio/${model}`,
          text: typeof msg.content === "string" ? msg.content : "",
          toolCalls,
          rawAssistantMessage: msg,
        };
      } catch (err) {
        loiCuoi = err;
      }
    }
  }

  return {
    thanhCong: false,
    loi: loiCuoi ? loiCuoi.message : "Tất cả Google AI Studio keys dự phòng đều bận",
  };
}

/**
 * 6. GỌI AI THÔNG MINH 2 TẦNG (OPENAI-COMPATIBLE CHAT COMPLETIONS CÓ FUNCTION CALLING & VISION)
 * - Tầng 1 (Ưu tiên cao nhất): 9Router Proxy (ag/gemini-3-flash -> ag/gemini-2.5-flash -> ag/gemini-3.1-flash-lite...)
 * - Tầng 2 (Dự phòng tự động khi 9Router lỗi/quá tải): Xoay vòng đa key Google AI Studio (gemini-2.5-flash / flash-lite)
 */
async function goi9RouterChatCompletions({
  messages,
  tools = [],
  modelOverride = "",
  timeoutMs = 24000,
  choPhepFallbackAiStudio = true,
}) {
  const cauHinh = layCauHinhAi();
  const danhSachModel = modelOverride
    ? [modelOverride]
    : [
        cauHinh.proxyModel,
        cauHinh.proxyBackupModel,
        "ag/gemini-3-flash",
        "ag/gemini-2.5-flash",
        "ag/gemini-3.1-flash-lite",
        "ag/gemini-2.5-flash-lite",
        "oc/nemotron-3.5-super-vl-free",
        "oc/mimo-v2.6-flash-free",
        "oc/deepseek-v4.1-flash-free",
      ].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

  const openAiTools = (tools || []).map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: {
        type: "object",
        properties: Object.fromEntries(
          Object.entries(t.parameters?.properties || {}).map(([k, v]) => [
            k,
            {
              type: String(v.type || "string").toLowerCase(),
              description: v.description || "",
            },
          ])
        ),
        required: t.parameters?.required || [],
      },
    },
  }));

  let loiCuoi = null;

  // TẦNG 1: ƯU TIÊN GỌI 9ROUTER PROXY TRƯỚC (Model thông minh nhất)
  for (const model of danhSachModel) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const payload = {
        model,
        messages,
        stream: false,
        temperature: 0.35,
        max_tokens: 1800,
      };
      if (openAiTools.length > 0) {
        payload.tools = openAiTools;
        payload.tool_choice = "auto";
      }

      const phanHoi = await fetch(cauHinh.proxyEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cauHinh.apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!phanHoi.ok) {
        loiCuoi = new Error(`HTTP ${phanHoi.status} từ model ${model}`);
        continue;
      }

      const rawText = await phanHoi.text();
      const msg = phanTichPhanHoi9Router(rawText);
      if (!msg) {
        loiCuoi = new Error(`Phản hồi rỗng từ model ${model}`);
        continue;
      }

      const toolCalls = [];
      if (Array.isArray(msg.tool_calls)) {
        for (const tc of msg.tool_calls) {
          if (tc?.function?.name) {
            let parsedArgs = {};
            try {
              parsedArgs = JSON.parse(tc.function.arguments || "{}");
            } catch {
              parsedArgs = {};
            }
            toolCalls.push({
              id: tc.id || "call_" + crypto.randomBytes(4).toString("hex"),
              name: tc.function.name,
              args: parsedArgs,
            });
          }
        }
      }

      return {
        thanhCong: true,
        provider: "9router",
        model,
        text: typeof msg.content === "string" ? msg.content : "",
        toolCalls,
        rawAssistantMessage: msg,
      };
    } catch (err) {
      clearTimeout(timer);
      loiCuoi = err;
    }
  }

  // TẦNG 2: TỰ ĐỘNG DỰ PHÒNG SANG GOOGLE AI STUDIO (XOAY VÒNG ĐA KEY) KHI 9ROUTER LỖI
  if (!modelOverride && choPhepFallbackAiStudio && cauHinh.geminiFallbackKeys.length > 0) {
    console.warn(`[AI ROUTER] Tầng 1 (9Router) gặp sự cố (${loiCuoi?.message || "unknown"}) -> Tự động chuyển sang Google AI Studio...`);
    const kqDuPhong = await goiGoogleAiStudioFallback({
      messages,
      openAiTools,
      timeoutMs: Math.min(timeoutMs, 18000),
    });
    if (kqDuPhong.thanhCong) {
      return kqDuPhong;
    }
    loiCuoi = new Error(`${loiCuoi?.message || "9Router lỗi"} | Fallback AI Studio: ${kqDuPhong.loi}`);
  }

  return {
    thanhCong: false,
    loi: loiCuoi ? loiCuoi.message : "Không thể kết nối AI Proxy",
  };
}

/**
 * Làm sạch câu trả lời của AI và tách thẻ <goi_y>Nhãn|Lệnh</goi_y>
 */
function lamSachVaTachGoiY(vanBanGoc = "") {
  let text = String(vanBanGoc || "");
  const suggestions = [];

  text = text.replace(/<goi_y>([\s\S]*?)<\/goi_y>/gi, (_, noiDung) => {
    const phan = String(noiDung || "")
      .trim()
      .split("|");
    const label = (phan[0] || "").trim();
    const prompt = (phan[1] || phan[0] || "").trim();
    if (label && prompt && suggestions.length < 4) {
      suggestions.push({ label, prompt });
    }
    return "";
  });

  text = text
    .replace(/<default_api[\s\S]*?<\/default_api[^>]*>/gi, "")
    .replace(/<\/?default_api[^>]*>/gi, "")
    .replace(/<call:[\s\S]*?<\/call:[^>]*>/gi, "")
    .replace(/<\/?call:[^>]*>/gi, "")
    .replace(/<tool_call[\s\S]*?<\/tool_call>/gi, "")
    .replace(/<function_call[\s\S]*?<\/function_call>/gi, "")
    .replace(/<thought[\s\S]*?<\/thought>/gi, "")
    .replace(
      /\b(tra_cuu_\w+|them_\w+|sua_\w+|xoa_\w+|bat_tat_\w+|khoa_mo_\w+|dieu_huong_trang_admin|default_api|trang_dich|ly_do:|MongoDB|CRUD|Database|payload|tool_call)\b/gi,
      ""
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text, suggestions };
}

/**
 * Bộ xử lý Agentic thông minh nội bộ (Smart Local Agentic Fallback)
 * Đảm bảo khi máy chủ AI Proxy (Railway) tạm ngủ hoặc bận, Trợ lý AI vẫn hiểu chính xác
 * các lệnh Tra cứu, Điều hướng và Thao tác CRUD (Khóa/Mở tài khoản, Duyệt đơn, Thêm/Sửa/Xóa món...)
 */
async function xuLyThongMinhNoiBo({ message = "", adminKey = "", soLieu }) {
  const raw = String(message || "").trim();
  const q = raw.toLowerCase();
  const pendingActions = [];
  let navigateObj = null;
  let reply = "";

  // 1. LỆNH KHÓA / MỞ KHÓA TÀI KHOẢN NGƯỜI DÙNG
  if (/\b(khóa|mở khóa|khoa|mo khoa)\b/i.test(q) && /\b(acc|tài khoản|user|người dùng|khách|email|đó|này)\b/i.test(q)) {
    const laMoKhoa = /\b(mở khóa|mo khoa|mở lại)\b/i.test(q);
    const trangThai = laMoKhoa ? "hoat-dong" : "khoa";

    // Trích xuất email hoặc tên trong câu lệnh
    let mucTieu = "";
    const emailMatch = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (emailMatch) {
      mucTieu = emailMatch[0];
    } else {
      const cleaned = raw
        .replace(/\b(ok|ừ|ờ|hãy|giúp|mình|em|anh|chị|sếp|đi|nhé|nha|với|cho|mở khóa|khóa|khoa|mo khoa|tài khoản|acc|user|người dùng|khách hàng|của)\b/gi, " ")
        .trim();
      mucTieu = cleaned || "đó";
    }

    // Nếu không tìm thấy trong ngữ cảnh thì lấy khách hàng mới nhất không phải admin
    let kq = await chuanBiThaoTacCrudHoacDieuHuong(
      "khoa_mo_nguoi_dung",
      { id_hoac_email: mucTieu, trang_thai: trangThai },
      adminKey
    );
    if (kq.loai === "ERROR") {
      const khachMoi = await NguoiDung.findOne({ vaiTro: { $ne: "admin" } }).sort({ createdAt: -1 }).lean();
      if (khachMoi) {
        kq = await chuanBiThaoTacCrudHoacDieuHuong(
          "khoa_mo_nguoi_dung",
          { id_hoac_email: String(khachMoi._id), trang_thai: trangThai },
          adminKey
        );
      }
    }

    if (kq.loai === "PENDING_ACTION") {
      pendingActions.push(kq.pendingAction);
      reply = `🔒 Em đã chuẩn bị sẵn thẻ xác nhận **${kq.pendingAction.summary}** trên màn hình rồi ạ!\n- ✨ Sếp kiểm tra thông tin và bấm nút **Đồng ý thực hiện** bên dưới để hoàn tất nhé!`;
    } else {
      reply = `⚠️ ${kq.error || "Chưa tìm thấy tài khoản cần thao tác. Bạn vui lòng kèm theo tên hoặc email nhé!"}`;
    }
    return { reply, pendingActions, navigate: null };
  }

  // 2. LỆNH DUYỆT ĐƠN / CẬP NHẬT TRẠNG THÁI ĐƠN HÀNG
  const maDonMatch = raw.match(/#?(CC-[A-Z0-9-]+)/i);
  if (maDonMatch && /\b(duyệt|xác nhận|chiên|chế biến|giao|hoàn tất|hủy|cho-xac-nhan|da-xac-nhan|dang-che-bien|dang-giao|da-giao|da-huy)\b/i.test(q)) {
    const maDon = maDonMatch[1].toUpperCase();
    let ttMoi = "da-xac-nhan";
    if (/\b(chiên|chế biến|dang-che-bien)\b/i.test(q)) ttMoi = "dang-che-bien";
    else if (/\b(đang giao|dang-giao)\b/i.test(q)) ttMoi = "dang-giao";
    else if (/\b(hoàn tất|đã giao|da-giao)\b/i.test(q)) ttMoi = "da-giao";
    else if (/\b(hủy|da-huy)\b/i.test(q)) ttMoi = "da-huy";

    const kq = await chuanBiThaoTacCrudHoacDieuHuong(
      "cap_nhat_trang_thai_don_hang",
      { ma_hoac_id_don: maDon, trang_thai_moi: ttMoi },
      adminKey
    );
    if (kq.loai === "PENDING_ACTION") {
      pendingActions.push(kq.pendingAction);
      reply = `📦 Em đã tạo thẻ xác nhận **${kq.pendingAction.summary}**.\n- ✅ Mời sếp bấm **Đồng ý thực hiện** để cập nhật đơn hàng ngay nhé!`;
    } else {
      reply = `⚠️ ${kq.error}`;
    }
    return { reply, pendingActions, navigate: null };
  }

  // 3. LỆNH TRA CỨU NGƯỜI DÙNG / TÀI KHOẢN
  if (/\b(người dùng|tài khoản|khách hàng|nhân viên|user|acc)\b/i.test(q) && !/\b(mở trang|chuyển)\b/i.test(q)) {
    const duLieu = await thucThiCongCuDoc("tra_cuu_nguoi_dung", {}, adminKey);
    const ds = (duLieu.danh_sach_nguoi_dung || []).slice(0, 6);
    const dong = ds.map(
      (u) => `- 👤 **${u.ho_ten}** (\`${u.email}\`) • Vai trò: **${u.vai_tro}** • Trạng thái: **${u.trang_thai === "khoa" ? "🔴 Đã khóa" : "🟢 Hoạt động"}**`
    );
    reply =
      `👥 **Danh sách tài khoản trên hệ thống (${duLieu.tong_tai_khoan} tài khoản):**\n` +
      dong.join("\n") +
      `\n<goi_y>🔒 Khóa tài khoản ${ds[0]?.ho_ten || "khách"}|Khóa tài khoản ${ds[0]?.email || ""}</goi_y>` +
      `<goi_y>👥 Mở trang Người dùng|Mở trang quản lý người dùng</goi_y>`;
    return { reply, pendingActions, navigate: null };
  }

  // 4. LỆNH TRA CỨU ĐƠN HÀNG
  if (/\b(đơn hàng|đơn chờ|chờ duyệt|chờ xác nhận|kiểm tra đơn)\b/i.test(q)) {
    const chiChoDuyet = /\b(chờ duyệt|chờ xác nhận|đơn mới)\b/i.test(q);
    const duLieu = await thucThiCongCuDoc(
      "tra_cuu_don_hang",
      { trang_thai: chiChoDuyet ? "cho-xac-nhan" : "" },
      adminKey
    );
    const ds = (duLieu.danh_sach_don || []).slice(0, 5);
    if (ds.length === 0) {
      reply = `📦 Hiện tại không có đơn hàng nào ở trạng thái này ạ!`;
    } else {
      const dong = ds.map(
        (d) =>
          `- 🧾 **#${d.ma_don}** — Khách: **${d.khach_hang}** • Món: ${d.mon_dat} • **${dinhDangTien(d.tong_tien)}** (*${d.trang_thai_don}*)`
      );
      reply =
        `📦 **Danh sách đơn hàng (${duLieu.so_don_tim_thay} đơn):**\n` +
        dong.join("\n") +
        (ds[0]
          ? `\n<goi_y>✅ Duyệt đơn #${ds[0].ma_don}|Duyệt đơn hàng #${ds[0].ma_don}</goi_y>`
          : "") +
        `<goi_y>📦 Mở trang Đơn hàng|Mở trang quản lý đơn hàng</goi_y>`;
    }
    return { reply, pendingActions, navigate: null };
  }

  // 5. LỆNH TRA CỨU MÓN ĂN / THỰC ĐƠN / TỒN KHO
  if (/\b(thực đơn|món ăn|gà rán|bán chạy|tồn kho|sắp hết)\b/i.test(q)) {
    const sapHet = /\b(sắp hết|hết hàng)\b/i.test(q);
    const duLieu = await thucThiCongCuDoc("tra_cuu_san_pham", { sap_het_hang: sapHet, gioi_han: 6 }, adminKey);
    const ds = duLieu.danh_sach_mon || [];
    const dong = ds.map(
      (m) => `- 🍗 **${m.ten_mon}** — Giá: **${dinhDangTien(m.gia_goc)}** • Đã bán: **${m.da_ban}** • Tồn: **${m.ton_kho}**`
    );
    reply =
      `🍗 **Thực đơn Gà Rán ChipChip (${soLieu.spDangBan}/${soLieu.tongSanPham} món đang bán):**\n` +
      (dong.length > 0 ? dong.join("\n") : "- Tất cả các món đều còn đầy đủ tồn kho trong bếp!") +
      `\n<goi_y>➕ Thêm món mới|Mở bảng thêm món ăn mới</goi_y>` +
      `<goi_y>🍗 Mở trang Sản phẩm|Mở trang quản lý sản phẩm</goi_y>`;
    return { reply, pendingActions, navigate: null };
  }

  // 6. LỆNH TRA CỨU MÃ GIẢM GIÁ / VOUCHER
  if (/\b(voucher|khuyến mãi|mã giảm giá)\b/i.test(q)) {
    const duLieu = await thucThiCongCuDoc("tra_cuu_voucher", {}, adminKey);
    const ds = (duLieu.danh_sach_voucher || []).slice(0, 6);
    const dong = ds.map(
      (v) =>
        `- 🎟️ **\`${v.ma_code}\`** — ${v.tieu_de} (Đã dùng: **${v.da_dung}** • *${v.trang_thai}*)`
    );
    reply =
      `🎟️ **Danh sách Mã giảm giá (${duLieu.tong_voucher} mã):**\n` +
      dong.join("\n") +
      `\n<goi_y>🎟️ Mở trang Khuyến mãi|Mở trang quản lý khuyến mãi</goi_y>`;
    return { reply, pendingActions, navigate: null };
  }

  // 7. LỆNH ĐIỀU HƯỚNG / MỞ FORM
  if (/\b(mở bảng thêm món|mở form thêm món|thêm món ăn mới)\b/i.test(q)) {
    const kq = await chuanBiThaoTacCrudHoacDieuHuong("dieu_huong_trang_admin", { trang_dich: "them_san_pham" }, adminKey);
    navigateObj = kq.navigate;
    reply = `🚀 Đang mở **${navigateObj.label}** ngay cho bạn...`;
    return { reply, pendingActions, navigate: navigateObj };
  }
  if (/\b(mở trang|chuyển đến|chuyển qua)\b/i.test(q)) {
    let dich = "tong_quan";
    if (q.includes("đơn hàng")) dich = "don_hang";
    else if (q.includes("sản phẩm") || q.includes("thực đơn") || q.includes("món")) dich = "san_pham";
    else if (q.includes("danh mục")) dich = "danh_muc";
    else if (q.includes("khuyến mãi") || q.includes("voucher") || q.includes("giảm giá")) dich = "voucher";
    else if (q.includes("người dùng") || q.includes("tài khoản") || q.includes("khách")) dich = "nguoi_dung";
    else if (q.includes("cấu hình") || q.includes("model ai") || q.includes("cài đặt ai")) dich = "cau_hinh_ai";
    const kq = await chuanBiThaoTacCrudHoacDieuHuong("dieu_huong_trang_admin", { trang_dich: dich }, adminKey);
    navigateObj = kq.navigate;
    reply = `🚀 Đang chuyển tới **${navigateObj.label}** ngay cho bạn...`;
    return { reply, pendingActions, navigate: navigateObj };
  }

  return null;
}
function kiemTraCauHoiNgoaiLuong(tinNhan = "") {
  const q = String(tinNhan || "").trim().toLowerCase();
  if (!q) return null;

  const mauNgoaiLuong = [
    /\b(code|lập trình|viết hàm|source code|php|python|java|javascript|nodejs|html|css|sql|mysql|laravel|react|nextjs|c\+\+|c#)\b/i,
    /\b(giải phương trình|đạo hàm|tích phân|vật lý|hóa học|lịch sử thế giới|dịch sang tiếng|viết văn|làm thơ|kể chuyện cổ tích)\b/i,
    /\b(thời tiết hôm nay|giá vàng|giá bitcoin|chứng khoán|kết quả xổ số|bóng đá ngoại hạng)\b/i,
  ];

  const tuKhoaCuaHang =
    /\b(gà|món|đơn hàng|doanh thu|khuyến mãi|voucher|khách hàng|danh mục|tồn kho|chipchip|giá bán|thực đơn|tài khoản|acc|user)\b/i;

  if (!tuKhoaCuaHang.test(q) && mauNgoaiLuong.some((regex) => regex.test(q))) {
    return {
      reply:
        "Dạ em chỉ là **Trợ lý Quản lý Cửa hàng Gà Rán ChipChip**, chuyên hỗ trợ mình xử lý các nghiệp vụ trong quán thôi ạ! 🍗✨\n\nHiện em có thể giúp mình:\n- 📊 **Báo cáo doanh thu** & thống kê bán hàng\n- 📦 **Kiểm tra & duyệt đơn hàng** (`#CC-...`)\n- 🍗 **Quản lý thực đơn & danh mục** (thêm món, đổi giá, bật/tắt món)\n- 🎟️ **Phát hành mã giảm giá** & quản lý tài khoản khách hàng",
      pendingActions: [],
      navigate: null,
      suggestions: [
        { label: "📊 Doanh thu hôm nay", prompt: "Báo cáo doanh thu và đơn hàng hôm nay" },
        { label: "📦 Đơn chờ duyệt", prompt: "Kiểm tra các đơn hàng đang chờ xác nhận" },
        { label: "🍗 Xem thực đơn", prompt: "Liệt kê các món ăn bán chạy nhất của quán" },
      ],
    };
  }

  return null;
}

/**
 * 7. LUỒNG XỬ LÝ CHAT AGENT ĐỆ QUY (RECURSIVE AGENTIC LOOP)
 */
async function xuLyChatAgent({
  message = "",
  history = [],
  currentPage = "/admin",
  imageBase64 = "",
  adminUser = null,
}) {
  if (!imageBase64) {
    const chanNgoaiLuong = kiemTraCauHoiNgoaiLuong(message);
    if (chanNgoaiLuong) return chanNgoaiLuong;
  }

  const adminKey = String(adminUser?._id || adminUser?.id || "admin_default");
  const soLieu = await laySoLieuThoiGianThuc();
  const nguCanhGanNhat = layChuoiNguCanhGanNhat(adminKey);

  const danhMucTomTat = soLieu.danhSachDanhMuc.map((d) => d.tenDanhMuc).join(", ");
  const topMonTomTat = soLieu.topBanChay
    .map((m) => `${m.tenSanPham} (${dinhDangTien(m.giaGoc)}, đã bán ${m.daBan || 0})`)
    .join("; ");
  const spSapHetTomTat =
    soLieu.spSapHet.length > 0
      ? soLieu.spSapHet.map((s) => `${s.tenSanPham} (còn ${s.soLuongTon})`).join(", ")
      : "Không có món nào sắp hết hàng";

  const donMoiNhatTomTat =
    Array.isArray(soLieu.donMoiNhat) && soLieu.donMoiNhat.length > 0
      ? soLieu.donMoiNhat
          .map(
            (d) =>
              `#${d.maDonHang} (${d.thongTinNguoiNhan?.hoTen || "Khách"} - ${dinhDangTien(d.tongThanhToan || 0)} - ${d.trangThaiDonHang})`
          )
          .join("; ")
      : "Chưa có đơn hàng nào";

  const systemPrompt = `Bạn là **Trợ lý Cửa hàng Gà Rán ChipChip** — trợ lý quản lý nội bộ thông minh, lịch sự, trả lời cực kỳ ngắn gọn và đúng trọng tâm.

[THÔNG TIN CỬA HÀNG HIỆN TẠI]:
- Trang đang mở: ${currentPage}
- Doanh thu hôm nay: ${dinhDangTien(soLieu.doanhThuHomNay)} (${soLieu.donHomNay} đơn hôm nay)
- Doanh thu 7 ngày qua: ${dinhDangTien(soLieu.doanhThu7Ngay)} | Tháng này: ${dinhDangTien(soLieu.doanhThuThangNay)} | Tổng doanh thu: ${dinhDangTien(soLieu.doanhThuTatCa)}
- Tổng đơn hàng: ${soLieu.tongDonHang} đơn (Chờ duyệt: ${soLieu.donChoXacNhan}, Đã nhận: ${soLieu.donDaXacNhan}, Đang chiên gà: ${soLieu.donDangCheBien}, Đang giao: ${soLieu.donDangGiao}, Hoàn tất: ${soLieu.donDaGiao}, Đã hủy: ${soLieu.donDaHuy})
- 5 đơn hàng gần nhất: ${donMoiNhatTomTat}
- Thực đơn quán: ${soLieu.tongSanPham} món (${soLieu.spDangBan} món đang bán) thuộc các nhóm: ${danhMucTomTat}
- Món bán chạy nhất: ${topMonTomTat}
- Món sắp hết trong bếp (<= 5): ${spSapHetTomTat}
- Tài khoản: ${soLieu.tongKhachHang} khách hàng, ${soLieu.tongNhanVien} nhân viên, ${soLieu.tongAdmin} quản trị viên.${nguCanhGanNhat}

[7 CHỨC NĂNG DUY NHẤT CỦA HỆ THỐNG WEB CHIPCHIP]:
1. Báo cáo & Thống kê doanh thu (/admin)
2. Quản lý món ăn / Thực đơn (/admin/san-pham): Xem, thêm món mới, sửa giá/tồn kho, bật/tắt bán, xóa món (chặn xóa món đang có đơn chưa giao; giá khuyến mãi phải nhỏ hơn giá gốc; hết tồn kho 0 thì không bật bán).
3. Quản lý danh mục thực đơn (/admin/danh-muc): Xem, thêm, sửa, ẩn/hiện, xóa danh mục (chặn xóa danh mục đang còn món ăn).
4. Quản lý đơn hàng (/admin/don-hang): Tra cứu đơn #CC-..., chuyển trạng thái theo quy trình (Chờ xác nhận → Đã xác nhận → Đang chiên gà → Đang giao → Đã giao; đơn Đã giao/Đã hủy đã chốt cứng không thể hủy/đổi ngược; chỉ được xóa đơn Đã hủy).
5. Quản lý mã khuyến mãi / Voucher (/admin/khuyen-mai): Xem, tạo mã mới, sửa mã, bật/tắt, xóa mã (chặn xóa mã đã có khách sử dụng).
6. Quản lý người dùng (/admin/nguoi-dung): Tra cứu, thêm tài khoản, sửa thông tin/vai trò, khóa/mở khóa (chặn tự khóa hoặc tự hạ quyền chính mình).
7. Trung tâm Cấu hình & Model AI (/admin/cau-hinh-ai): Mở trang quản lý model AI, xem model đang chạy hoặc chuyển hướng quản trị viên sang cài đặt model AI khi được yêu cầu.

[QUY TẮC BẮT BUỘC TUYỆT ĐỐI]:
1. **CHỈ TRẢ LỜI TRONG 7 CHỨC NĂNG CỦA QUÁN**: Nếu người dùng hỏi bất kỳ chủ đề nào ngoài 7 chức năng quản lý cửa hàng Gà Rán ChipChip (ví dụ: hỏi chuyện vui bên ngoài, con bò ăn gì, viết code, thời tiết...), hãy trả lời **thật duyên dáng, hài hước, thân thiện kèm emoji dễ thương** (😄🍗✨) trong 1-2 câu ngắn rồi khéo léo rủ người dùng quay lại xem thực đơn gà rán hoặc đơn hàng của quán. Khi vừa gọi công cụ chuyển trang điều hướng, hãy xác nhận thân thiện rằng đã mở đúng trang đó giúp quản trị viên.
2. **NGẮN GỌN, THÂN THIỆN & LUÔN CÓ EMOJI / ICON SINH ĐỘNG**:
   - Trả lời ngắn gọn (3-5 dòng), giọng điệu lễ phép, gần gũi, nhiệt tình.
   - Luôn chèn các icon/emoji phù hợp ở đầu câu và đầu mỗi dòng (👋, 🍗, 🍔, 🍟, 📊, 📦, 🎟️, 💰, ✨, 🔥, ✅).
   - Dùng gạch đầu dòng \`- \` rõ ràng, in đậm \`**số tiền**\`, \`**tên món**\`, \`**mã đơn**\`.
3. **KHÔNG DÙNG TỪ KỸ THUẬT**: Không bao giờ nhắc từ "MongoDB", "CRUD", "Database", "Payload", "ID", "Function", "Tool".
4. **THAO TÁC THÊM / SỬA / XÓA / DUYỆT ĐƠN / KHÓA TÀI KHOẢN**: Gọi ngay công cụ tương ứng để hiện **Thẻ xác nhận** cho người dùng bấm nút "✅ Đồng ý thực hiện".
5. **TRẢ KẾT QUẢ THẬT NGAY — TUYỆT ĐỐI KHÔNG HỨA SUÔNG**: Không bao giờ chỉ trả lời "Dạ để em kiểm tra ngay..." mà không kèm dữ liệu! Khi khách/admin hỏi có đơn hàng mới hay không, hãy liệt kê ngay số lượng và danh sách đơn thật từ dữ liệu cửa hàng (hoặc gọi công cụ tra cứu trước khi trả lời).
6. **NÚT GỢI Ý LUÔN CÓ EMOJI Ở ĐẦU**: Cuối mỗi câu trả lời luôn đính kèm 2-3 nút gợi ý ngắn gọn và **bắt buộc có emoji ở đầu nhãn**:
<goi_y>🍗 Xem thực đơn|Liệt kê các món gà rán bán chạy nhất</goi_y>
<goi_y>📦 Kiểm tra đơn hàng|Kiểm tra các đơn hàng đang chờ xác nhận</goi_y>`;

  const messages = [{ role: "system", content: systemPrompt }];

  if (Array.isArray(history)) {
    for (const h of history.slice(-10)) {
      const noiDungHist = h && (h.text || h.content);
      if (!noiDungHist) continue;
      messages.push({
        role: h.role === "user" ? "user" : "assistant",
        content: String(noiDungHist).slice(0, 1500),
      });
    }
  }

  if (imageBase64 && String(imageBase64).startsWith("data:image/")) {
    messages.push({
      role: "user",
      content: [
        {
          type: "text",
          text:
            message ||
            "Hãy phân tích hình ảnh này và đối chiếu với thực đơn / đơn hàng của Gà Rán ChipChip.",
        },
        {
          type: "image_url",
          image_url: { url: imageBase64 },
        },
      ],
    });
  } else {
    messages.push({
      role: "user",
      content: message || "Báo cáo tổng quan tình hình cửa hàng hôm nay.",
    });
  }

  const tools = layDanhSachCongCu();
  const pendingActions = [];
  let navigateObj = null;
  let phanHoiCuoi = "";

  // Lưu ngữ cảnh từ lịch sử chat nếu tin nhắn trước vừa nhắc tới email hoặc mã đơn
  if (Array.isArray(history)) {
    for (const h of history.slice(-4)) {
      const txt = String(h?.text || h?.content || "");
      const emailInHist = txt.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      if (emailInHist) {
        const ndFound = await NguoiDung.findOne({ email: emailInHist[0].toLowerCase() }).lean();
        if (ndFound) {
          luuNguCanhGanNhat(adminKey, "nguoi_dung", {
            id: String(ndFound._id),
            hoTen: ndFound.hoTen,
            email: ndFound.email,
          });
        }
      }
    }
  }

  for (let vong = 0; vong < 4; vong++) {
    const kqAi = await goi9RouterChatCompletions({ messages, tools });

    if (!kqAi.thanhCong) {
      break;
    }

    if (!kqAi.toolCalls || kqAi.toolCalls.length === 0) {
      phanHoiCuoi = kqAi.text || "";
      break;
    }

    messages.push(kqAi.rawAssistantMessage);

    for (const tc of kqAi.toolCalls) {
      if (DANH_SACH_CONG_CU_DOC.has(tc.name)) {
        const duLieuDoc = await thucThiCongCuDoc(tc.name, tc.args, adminKey);
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          name: tc.name,
          content: JSON.stringify(duLieuDoc),
        });
      } else {
        const kqCrud = await chuanBiThaoTacCrudHoacDieuHuong(tc.name, tc.args, adminKey);
        if (kqCrud.loai === "NAVIGATE") {
          navigateObj = kqCrud.navigate;
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            name: tc.name,
            content: JSON.stringify({
              status: "READY_TO_NAVIGATE",
              target: kqCrud.navigate.label,
            }),
          });
        } else if (kqCrud.loai === "PENDING_ACTION") {
          pendingActions.push(kqCrud.pendingAction);
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            name: tc.name,
            content: JSON.stringify({
              status: "WAITING_ADMIN_CONFIRMATION",
              summary: kqCrud.pendingAction.summary,
              instruction:
                "Đã tạo thẻ xác nhận trên màn hình. Hãy mời người dùng kiểm tra thông tin và bấm nút 'Đồng ý thực hiện'.",
            }),
          });
        } else {
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            name: tc.name,
            content: JSON.stringify({ error: kqCrud.error || "Không thể chuẩn bị thao tác" }),
          });
        }
      }
    }
  }

  // Nếu AI trả về văn bản nhưng quên gọi tool_calls cho các lệnh CRUD/Điều hướng rõ ràng (hoặc in ra <call:...>), tự động bổ sung từ bộ xử lý thông minh nội bộ
  if (pendingActions.length === 0 && !navigateObj) {
    const kqBoSung = await xuLyThongMinhNoiBo({ message, adminKey, soLieu });
    if (kqBoSung && (kqBoSung.pendingActions?.length > 0 || kqBoSung.navigate)) {
      if (kqBoSung.pendingActions?.length > 0) {
        pendingActions.push(...kqBoSung.pendingActions);
      }
      if (kqBoSung.navigate) {
        navigateObj = kqBoSung.navigate;
      }
      if (!phanHoiCuoi || /<(call:|default_api|tool_call|function_call)/i.test(phanHoiCuoi)) {
        phanHoiCuoi = kqBoSung.reply;
      }
    }
  }

  if (!phanHoiCuoi) {
    if (pendingActions.length > 0) {
      phanHoiCuoi = `✨ Mình đã chuẩn bị xong thẻ xác nhận: **${pendingActions[0].summary}**.\n- Bạn kiểm tra thông tin bên dưới và bấm **Đồng ý thực hiện** để lưu thay đổi nhé!`;
    } else if (navigateObj) {
      phanHoiCuoi = `🚀 Đang mở **${navigateObj.label}** ngay cho bạn...`;
    } else {
      // Sử dụng Bộ xử lý Agentic thông minh nội bộ trên dữ liệu thật của MongoDB
      const kqNoiBo = await xuLyThongMinhNoiBo({ message, adminKey, soLieu });
      if (kqNoiBo) {
        phanHoiCuoi = kqNoiBo.reply;
        if (Array.isArray(kqNoiBo.pendingActions)) {
          pendingActions.push(...kqNoiBo.pendingActions);
        }
        if (kqNoiBo.navigate) {
          navigateObj = kqNoiBo.navigate;
        }
      } else {
        phanHoiCuoi =
          `📊 **Báo cáo nhanh Gà Rán ChipChip:**\n` +
          `- 💰 **Doanh thu hôm nay:** ${dinhDangTien(soLieu.doanhThuHomNay)} (${soLieu.donHomNay} đơn)\n` +
          `- 📈 **Doanh thu tháng này:** ${dinhDangTien(soLieu.doanhThuThangNay)} (Tổng lũy kế: ${dinhDangTien(soLieu.doanhThuTatCa)})\n` +
          `- 📦 **Đơn hàng cần xử lý:** **${soLieu.donChoXacNhan}** đơn chờ duyệt, **${soLieu.donDangCheBien}** đơn đang chiên gà, **${soLieu.donDangGiao}** đơn đang giao.\n` +
          `- 🍗 **Thực đơn:** **${soLieu.spDangBan}/${soLieu.tongSanPham}** món đang mở bán.\n` +
          `<goi_y>📦 Kiểm tra đơn chờ duyệt|Tra cứu các đơn hàng đang chờ xác nhận</goi_y>` +
          `<goi_y>🍗 Top món bán chạy|Liệt kê 5 món gà rán bán chạy nhất</goi_y>` +
          `<goi_y>➕ Thêm món ăn mới|Mở form thêm món ăn mới</goi_y>`;
      }
    }
  }

  const { text, suggestions } = lamSachVaTachGoiY(phanHoiCuoi);

  if (suggestions.length === 0) {
    suggestions.push(
      { label: "📊 Doanh thu hôm nay", prompt: "Báo cáo chi tiết doanh thu và đơn hàng hôm nay" },
      { label: "📦 Đơn chờ duyệt", prompt: "Liệt kê các đơn hàng đang chờ xác nhận" },
      { label: "🍗 Kiểm tra tồn kho", prompt: "Kiểm tra các món ăn sắp hết hàng trong thực đơn" }
    );
  }

  return {
    reply: text,
    pendingActions,
    navigate: navigateObj,
    suggestions,
  };
}

/**
 * 8. AI GỢI Ý MÔ TẢ MÓN ĂN CHUẨN PHONG CÁCH CHIPCHIP (1-2 CÂU NGẮN GỌN HẤP DẪN)
 */
async function taoMoTaSanPham({
  tenSanPham = "",
  tenDanhMuc = "",
  giaGoc = 0,
  khauPhan = "1 phần",
  moTaHienTai = "",
  yeuCauThem = "",
}) {
  const ten = String(tenSanPham || "").trim();
  if (!ten) {
    throw new Error("Vui lòng nhập Tên món ăn trước khi dùng AI gợi ý mô tả.");
  }

  const mauSanPham = await SanPham.find({ moTa: { $exists: true, $ne: "" } })
    .select("tenSanPham moTa")
    .limit(5)
    .lean();

  const danhSachMau = mauSanPham.map((m) => `- ${m.tenSanPham}: "${m.moTa}"`).join("\n");

  const prompt = `Bạn là Copywriter ẩm thực của chuỗi cửa hàng **Gà Rán ChipChip**.
Hãy viết mô tả hương vị & nguyên liệu cho món ăn sau:
- Tên món: "${ten}"
- Danh mục: "${tenDanhMuc || "Thực đơn chính"}"
- Khẩu phần: "${khauPhan || "1 phần"}"
- Giá bán: ${giaGoc ? dinhDangTien(Number(giaGoc)) : "Hợp lý"}
${moTaHienTai ? `- Mô tả nháp hiện tại: "${moTaHienTai}"` : ""}
${yeuCauThem ? `- Yêu cầu đặc biệt: "${yeuCauThem}"` : ""}

[MẪU VĂN PHONG HIỆN TẠI]:
${danhSachMau || '- Gà Rán Giòn Rụm: "Lớp vỏ vàng ươm giòn tan bọc lấy thịt gà tươi mềm mọng nước, chấm kèm tương ớt cay nồng."'}

[QUY TẮC BẮT BUỘC]:
1. Chỉ viết **1 đến 2 câu ngắn gọn** (khoảng 22 - 42 từ), kích thích vị giác (giòn rụm, mọng nước, sốt đậm đà, nóng hổi...).
2. Trả về **DUY NHẤT nội dung mô tả**, không có dấu ngoặc kép, không có lời dẫn.`;

  const kq = await goi9RouterChatCompletions({
    messages: [{ role: "user", content: prompt }],
    timeoutMs: 15000,
  });

  if (kq.thanhCong && kq.text) {
    const moTaSach = kq.text.replace(/^["'\s]+|["'\s]+$/g, "").trim();
    if (moTaSach) return moTaSach;
  }

  return `${ten} (${khauPhan || "1 phần"}) được chế biến nóng hổi với lớp vỏ vàng giòn rụm, thịt mềm mọng nước hòa quyện cùng sốt đặc trưng đậm đà của Gà Rán ChipChip.`;
}

/**
 * 9. AI RENDER ẢNH MÓN ĂN STUDIO 1:1 (1024x1024) QUA 9ROUTER GEMINI IMAGE + CLOUDINARY / LOCAL
 */
async function renderAnhSanPham({
  tenSanPham = "",
  tenDanhMuc = "",
  moTa = "",
  yeuCauThem = "",
}) {
  const ten = String(tenSanPham || "").trim();
  if (!ten) {
    throw new Error("Vui lòng nhập Tên món ăn trước khi tạo ảnh bằng AI.");
  }

  const cauHinh = layCauHinhAi();

  const yeuCauSach = String(yeuCauThem || "").trim();

  // Nếu người dùng nhập Prompt cụ thể -> ưu tiên thể hiện CHÍNH XÁC yêu cầu của người dùng lên hàng đầu
  const imagePrompt = yeuCauSach
    ? `Create a high-resolution 1:1 square (1024x1024) photorealistic image.
PRIMARY REQUIREMENT (MUST FOLLOW EXACTLY AND CLEARLY SHOW IN THE IMAGE):
${yeuCauSach}

Context (secondary reference only, blend naturally if compatible with the primary requirement above): Menu item "${ten}" (${tenDanhMuc || "ChipChip Food"}). ${moTa ? `Details: ${moTa}.` : ""}
Visual quality: crisp focus, vibrant natural lighting, rich detail, 8k photorealistic, NO text, NO watermark, NO logos.`
    : `Professional commercial food photography of "${ten}" (${
        tenDanhMuc || "Crispy Fried Chicken / Fast Food"
      }). ${moTa ? `Dish details: ${moTa}.` : ""}
STRICT VISUAL STYLE (MATCHING CHIPCHIP FRIED CHICKEN MENU):
- Aspect ratio: 1:1 square (1024x1024), centered hero food shot.
- Appetizing golden-brown crispy texture, juicy tender meat, glossy signature sauce or fresh garnish.
- Served on a clean warm ceramic plate or wooden board on a cozy warm restaurant table background with soft natural studio rim lighting.
- High-end food advertisement photography, 85mm macro lens, f/2.8, ultra-detailed, photorealistic, 8k.
- STRICTLY NO text, NO watermark, NO logos, NO human hands, NO collage.`;

  let base64DataUri = null;
  let modelDaDung = cauHinh.imageModel;
  let loiGanNhat = "";

  // Bước 1: Ưu tiên chuẩn /v1/images/generations (thử model chính + fallback Cloudflare Flux nếu có)
  const imageEndpoint = cauHinh.proxyEndpoint.includes("/chat/completions")
    ? cauHinh.proxyEndpoint.replace(/\/chat\/completions\/?$/, "/images/generations")
    : `${cauHinh.proxyEndpoint.replace(/\/+$/, "")}/images/generations`;

  const dsImageModels = [cauHinh.imageModel, "cf/@cf/black-forest-labs/flux-1-schnell"].filter(
    (m, idx, arr) => m && arr.indexOf(m) === idx
  );

  for (const imgModel of dsImageModels) {
    if (base64DataUri) break;
    try {
      const resImg = await fetch(imageEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cauHinh.apiKey}`,
        },
        body: JSON.stringify({
          model: imgModel,
          prompt: imagePrompt,
          n: 1,
          size: "1024x1024",
        }),
        signal: AbortSignal.timeout(45000),
      });

      if (resImg.ok) {
        const jsonImg = await resImg.json().catch(() => ({}));
        const itemImg = Array.isArray(jsonImg.data) ? jsonImg.data[0] : null;
        if (itemImg && itemImg.b64_json) {
          const mime = itemImg.b64_json.startsWith("/9j/") ? "jpeg" : "png";
          base64DataUri = `data:image/${mime};base64,${itemImg.b64_json}`;
          modelDaDung = imgModel;
        } else if (itemImg && itemImg.url && itemImg.url.startsWith("data:image/")) {
          base64DataUri = itemImg.url;
          modelDaDung = imgModel;
        }
      } else {
        const errTxt = await resImg.text().catch(() => "");
        loiGanNhat = `HTTP ${resImg.status}: ${errTxt.slice(0, 180)}`;
        console.warn(`[AI Render Ảnh /images/generations] ${imgModel} lỗi:`, loiGanNhat);
      }
    } catch (err) {
      loiGanNhat = err.message || "Lỗi kết nối /images/generations";
      console.warn(`[AI Render Ảnh /images/generations] ${imgModel} lỗi:`, loiGanNhat);
    }
  }

  // Bước 2: Fallback sang /v1/chat/completions nếu endpoint /images/generations chưa trả ảnh
  if (!base64DataUri) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const phanHoi = await fetch(cauHinh.proxyEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cauHinh.apiKey}`,
        },
        body: JSON.stringify({
          model: cauHinh.imageModel,
          messages: [{ role: "user", content: imagePrompt }],
          modalities: ["image", "text"],
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const rawText = await phanHoi.text();
      if (phanHoi.ok) {
        const match = rawText.match(/data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)/);
        if (match && match[2] && match[2].length > 1000) {
          base64DataUri = `data:image/${match[1]};base64,${match[2]}`;
        } else {
          loiGanNhat = "Model không trả về dữ liệu hình ảnh hợp lệ.";
        }
      } else {
        loiGanNhat = `HTTP ${phanHoi.status}: ${rawText.slice(0, 200)}`;
        console.warn(`[AI Render Ảnh] Model ${cauHinh.imageModel} lỗi:`, loiGanNhat);
      }
    } catch (err) {
      clearTimeout(timer);
      loiGanNhat = err.message || "Hết thời gian chờ kết nối";
      console.warn(`[AI Render Ảnh] Lỗi kết nối model ${cauHinh.imageModel}:`, loiGanNhat);
    }
  }

  if (!base64DataUri) {
    throw new Error(
      `Model tạo ảnh AI (${cauHinh.imageModel}) hiện đang quá tải từ máy chủ Google. Bạn vui lòng bấm thử lại sau vài giây hoặc dùng "Kho ảnh mẫu" / "Tải ảnh" nhé!`
    );
  }

  // Bước 3: Lưu ảnh qua uploadAnhService (Tự động đẩy lên Cloudinary vào thư mục chipchip/san-pham-ai)
  const ketQuaLuu = await uploadAnhService.taiAnhLen({
    duLieuBase64: base64DataUri,
    tenFile: `ai-${ten}`,
    thuMuc: "san-pham-ai",
  });

  return {
    url: ketQuaLuu.url,
    nguonLuu: ketQuaLuu.nguon,
    dimensions: "1024x1024 (1:1)",
    model: modelDaDung,
  };
}

/**
 * 10. AI ĐỀ XUẤT CHIẾN DỊCH VOUCHER KHUYẾN MÃI THÔNG MINH
 */
async function goiYVoucher({ mucTieu = "" }) {
  const soLieu = await laySoLieuThoiGianThuc();
  const prompt = `Bạn là Chuyên gia Marketing của chuỗi Gà Rán ChipChip.
Dựa trên số liệu thực tế:
- Doanh thu hôm nay: ${dinhDangTien(soLieu.doanhThuHomNay)}
- Tổng đơn hàng: ${soLieu.tongDonHang}
- Yêu cầu chiến dịch: "${mucTieu || "Kích cầu đơn hàng combo gà rán cuối tuần"}"

Hãy đề xuất 1 mã Voucher khuyến mãi hợp lý và trả về DUY NHẤT định dạng JSON (không bọc markdown):
{
  "maCode": "CHIPCHIP...",
  "tieuDe": "...",
  "loaiGiamGia": "phan-tram",
  "giaTriGiam": 20,
  "giamToiDa": 40000,
  "donHangToiThieu": 120000,
  "soLuong": 100,
  "moTa": "..."
}`;

  const kq = await goi9RouterChatCompletions({
    messages: [{ role: "user", content: prompt }],
    timeoutMs: 15000,
  });

  if (kq.thanhCong && kq.text) {
    try {
      const jsonMatch = kq.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          maCode: String(parsed.maCode || "CHIPCHIP20").toUpperCase().replace(/[^A-Z0-9]/g, ""),
          tieuDe: parsed.tieuDe || "Ưu đãi Giảm 20% Combo Gà Rán ChipChip",
          loaiGiamGia: parsed.loaiGiamGia === "tien-mat" ? "tien-mat" : "phan-tram",
          giaTriGiam: Number(parsed.giaTriGiam || 20),
          giamToiDa: Number(parsed.giamToiDa || 35000),
          donHangToiThieu: Number(parsed.donHangToiThieu || 100000),
          soLuong: Number(parsed.soLuong || 100),
          moTa:
            parsed.moTa ||
            "Áp dụng cho tất cả đơn hàng Gà Rán & Combo từ 100.000đ tại ChipChip.",
        };
      }
    } catch {
      // fallback below
    }
  }

  return {
    maCode: "CHIPCHIP25",
    tieuDe: "Giảm 25% Tiệc Gà Giòn ChipChip",
    loaiGiamGia: "phan-tram",
    giaTriGiam: 25,
    giamToiDa: 40000,
    donHangToiThieu: 120000,
    soLuong: 100,
    moTa: "Ưu đãi giảm 25% (tối đa 40.000đ) cho đơn hàng từ 120.000đ.",
  };
}

function xoaNguCanhChat(adminId) {
  if (adminId) {
    khoNguCanhGanNhat.delete(String(adminId));
  }
}

module.exports = {
  laySoLieuThoiGianThuc,
  goi9RouterChatCompletions,
  xuLyChatAgent,
  xacNhanVaThucThiCrud,
  huyBoCrud,
  taoMoTaSanPham,
  renderAnhSanPham,
  goiYVoucher,
  xoaNguCanhChat,
  taiCauHinhAiTuDb,
  capNhatCauHinhAi,
  layDanhSachModelTu9Router,
  kiemTraModelAi,
};
