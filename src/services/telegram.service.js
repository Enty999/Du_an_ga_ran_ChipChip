// Service Bot Telegram ChipChip:
// 1. Thông báo realtime đơn hàng, thanh toán VietQR, cảnh báo tồn kho & duyệt đơn 1 chạm
// 2. AI Chatbot 2 chiều tích hợp 9Router + MongoDB thật:
//    - Chế độ Admin (TELEGRAM_CHAT_ID): Chat tự nhiên tra cứu DB, báo cáo, đề xuất CRUD kèm nút Xác nhận/Hủy
//    - Chế độ Khách hàng (Public Customer AI): Tư vấn thực đơn, combo, mã giảm giá & tra cứu trạng thái đơn hàng
const DonHang = require("../models/don-hang.model");
const SanPham = require("../models/san-pham.model");
const DanhMuc = require("../models/danh-muc.model");
const KhuyenMai = require("../models/khuyen-mai.model");
const { dinhDangTien, dinhDangNgay, layDauNgayVN } = require("../utils/dinh-dang.util");

const NHAN_TRANG_THAI_DON = {
  "cho-xac-nhan": "🟡 Chờ xác nhận",
  "da-xac-nhan": "🔵 Đã xác nhận",
  "dang-che-bien": "🍳 Đang chiên gà",
  "dang-giao": "🛵 Đang giao hàng",
  "da-giao": "🟢 Giao thành công",
  "da-huy": "🔴 Đã hủy",
};

const NHAN_THANH_TOAN = {
  "tien-mat": "Tiền mặt (COD)",
  "chuyen-khoan": "Chuyển khoản",
  payos: "VietQR / PayOS",
  momo: "Ví MoMo",
  vnpay: "VNPay",
};

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * Chuyển đổi Markdown cơ bản từ AI (**, *, `, tiêu đề #) sang HTML hợp lệ cho Telegram parse_mode="HTML"
 */
const markdownSangTelegramHtml = (md = "") => {
  let text = escapeHtml(String(md || "").trim());
  // Link Markdown: [nhãn](https://...) -> <a href="https://...">nhãn</a>
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
  // Code inline: `code`
  text = text.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  // In đậm: **text**
  text = text.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
  // Tiêu đề Markdown: ### Tiêu đề
  text = text.replace(/^#{1,6}\s+(.+)$/gm, "<b>$1</b>");
  // In nghiêng nhẹ: *text* (không đụng dấu * đầu dòng bullet)
  text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<i>$1</i>");
  return text;
};

class TelegramService {
  constructor() {
    this.dangChayPolling = false;
    this.updateOffset = 0;
    this.timerPolling = null;
    this.thongTinBot = null;
    // Lưu lịch sử hội thoại AI ngắn theo từng chatId (tối đa 10 tin gần nhất)
    this.lichSuChat = new Map();
  }

  layToken() {
    return (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  }

  layDanhSachChatId() {
    const raw = (process.env.TELEGRAM_CHAT_ID || "").trim();
    if (!raw) return [];
    return raw
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
  }

  layWebsiteUrl() {
    return (process.env.WEBSITE_URL || `http://localhost:${process.env.PORT || 3000}`).trim().replace(/\/+$/, "");
  }

  choPhepAiKhachHang() {
    return process.env.TELEGRAM_PUBLIC_CUSTOMER_AI !== "false";
  }

  daCauHinh() {
    return Boolean(this.layToken() && this.layDanhSachChatId().length > 0);
  }

  layLichSuChat(chatId) {
    return this.lichSuChat.get(String(chatId)) || [];
  }

  luuLichSuChat(chatId, role, content) {
    const key = String(chatId);
    const cu = this.lichSuChat.get(key) || [];
    cu.push({ role, content: String(content || "").slice(0, 1200) });
    if (cu.length > 10) cu.splice(0, cu.length - 10);
    this.lichSuChat.set(key, cu);
  }

  xoaLichSuChat(chatId) {
    this.lichSuChat.delete(String(chatId));
  }

  /**
   * Gọi trực tiếp Telegram Bot API bằng fetch có sẵn của Node 20+
   */
  async goiApi(phuongThuc, payload = {}, timeoutMs = 15000) {
    const token = this.layToken();
    if (!token) {
      return { ok: false, description: "Chưa cấu hình TELEGRAM_BOT_TOKEN trong .env" };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/${phuongThuc}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = await res.json();
      return data;
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error(`[TELEGRAM API LỖI - ${phuongThuc}]:`, error.message);
      }
      return { ok: false, description: error.message };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Gửi trạng thái "đang nhập..." (typing) để người dùng thấy AI đang trả lời
   */
  async guiTrangThaiDangNhap(chatId) {
    if (!this.layToken() || !chatId) return;
    await this.goiApi("sendChatAction", { chat_id: String(chatId), action: "typing" }, 5000).catch(() => {});
  }

  /**
   * Gửi tin nhắn HTML tới 1 chat_id hoặc toàn bộ danh sách TELEGRAM_CHAT_ID (tự chia nhỏ nếu > 3900 ký tự)
   */
  async guiTinNhan(noiDungHtml, { chatId = null, replyMarkup = null } = {}) {
    if (!this.layToken()) return false;
    const danhSachDich = chatId ? [String(chatId)] : this.layDanhSachChatId();
    if (danhSachDich.length === 0) return false;

    const str = String(noiDungHtml || "").trim();
    if (!str) return false;

    // Chia nhỏ nếu tin nhắn quá dài (giới hạn Telegram 4096 ký tự)
    const cacDoan = [];
    const MAX_LEN = 3800;
    for (let i = 0; i < str.length; i += MAX_LEN) {
      cacDoan.push(str.slice(i, i + MAX_LEN));
    }

    let coThanhCong = false;
    for (const id of danhSachDich) {
      for (let idx = 0; idx < cacDoan.length; idx++) {
        const laDoanCuoi = idx === cacDoan.length - 1;
        const payload = {
          chat_id: id,
          text: cacDoan[idx],
          parse_mode: "HTML",
          disable_web_page_preview: true,
        };
        if (laDoanCuoi && replyMarkup) {
          payload.reply_markup = replyMarkup;
        }
        let kq = await this.goiApi("sendMessage", payload);
        // Nếu Telegram từ chối parse HTML do thẻ lỗi -> fallback gửi plain text an toàn
        if (kq && !kq.ok && String(kq.description || "").includes("parse")) {
          delete payload.parse_mode;
          payload.text = cacDoan[idx].replace(/<[^>]+>/g, "");
          kq = await this.goiApi("sendMessage", payload);
        }
        if (kq && kq.ok) coThanhCong = true;
      }
    }
    return coThanhCong;
  }

  /**
   * Tạo nút bấm Inline Keyboard phù hợp theo trạng thái hiện tại của đơn hàng
   */
  taoBanPhimDonHang(donHang) {
    const id = String(donHang._id || "");
    const tt = donHang.trangThaiDonHang;
    if (!id || tt === "da-giao" || tt === "da-huy") return null;

    const hangNut = [];
    if (tt === "cho-xac-nhan") {
      hangNut.push([
        { text: "✅ Xác nhận đơn", callback_data: `dh:da-xac-nhan:${id}` },
        { text: "🍳 Chiên ngay", callback_data: `dh:dang-che-bien:${id}` },
      ]);
      hangNut.push([{ text: "❌ Hủy đơn", callback_data: `dh:da-huy:${id}` }]);
    } else if (tt === "da-xac-nhan") {
      hangNut.push([
        { text: "🍳 Đang chiên gà", callback_data: `dh:dang-che-bien:${id}` },
        { text: "🛵 Giao hàng", callback_data: `dh:dang-giao:${id}` },
      ]);
      hangNut.push([{ text: "❌ Hủy đơn", callback_data: `dh:da-huy:${id}` }]);
    } else if (tt === "dang-che-bien") {
      hangNut.push([
        { text: "🛵 Bàn giao shipper", callback_data: `dh:dang-giao:${id}` },
        { text: "🎉 Đã giao", callback_data: `dh:da-giao:${id}` },
      ]);
      hangNut.push([{ text: "❌ Hủy đơn", callback_data: `dh:da-huy:${id}` }]);
    } else if (tt === "dang-giao") {
      hangNut.push([
        { text: "🎉 Xác nhận đã giao", callback_data: `dh:da-giao:${id}` },
        { text: "❌ Hủy đơn", callback_data: `dh:da-huy:${id}` },
      ]);
    }

    return hangNut.length > 0 ? { inline_keyboard: hangNut } : null;
  }

  /**
   * Định dạng nội dung chi tiết 1 đơn hàng chuẩn HTML Telegram
   */
  dinhDangNoiDungDonHang(donHang, tieuDe = "🍗 ĐƠN HÀNG MỚI - CHIPCHIP") {
    const nguoiNhan = donHang.thongTinNguoiNhan || {};
    const danhSachMon = Array.isArray(donHang.danhSachMon) ? donHang.danhSachMon : [];
    const dongMon = danhSachMon
      .map((item, idx) => {
        const ghiChuMon = item.ghiChu ? `\n     <i>📝 ${escapeHtml(item.ghiChu)}</i>` : "";
        return `  ${idx + 1}. <b>${escapeHtml(item.tenSanPham)}</b> x${item.soLuong} — ${dinhDangTien(item.thanhTien || 0)}${ghiChuMon}`;
      })
      .join("\n");

    const pttt = NHAN_THANH_TOAN[donHang.phuongThucThanhToan] || donHang.phuongThucThanhToan || "Tiền mặt";
    const ttThanhToan = donHang.trangThaiThanhToan === "da-thanh-toan" ? "✅ Đã thanh toán" : "⏳ Chưa thanh toán";
    const ttDon = NHAN_TRANG_THAI_DON[donHang.trangThaiDonHang] || donHang.trangThaiDonHang;

    const dong = [
      `<b>${escapeHtml(tieuDe)}</b>`,
      `━━━━━━━━━━━━━━━━━━`,
      `🧾 <b>Mã đơn:</b> <code>${escapeHtml(donHang.maDonHang)}</code>`,
      `📌 <b>Trạng thái:</b> ${ttDon}`,
      `💳 <b>Thanh toán:</b> ${escapeHtml(pttt)} (${ttThanhToan})`,
      `👤 <b>Khách hàng:</b> ${escapeHtml(nguoiNhan.hoTen || "Khách lẻ")}`,
      `📞 <b>SĐT:</b> <code>${escapeHtml(nguoiNhan.soDienThoai || "")}</code>`,
      `📍 <b>Địa chỉ:</b> ${escapeHtml(nguoiNhan.diaChi || "")}`,
    ];

    if (nguoiNhan.ghiChu) {
      dong.push(`💬 <b>Ghi chú khách:</b> <i>${escapeHtml(nguoiNhan.ghiChu)}</i>`);
    }

    dong.push("", `<b>📦 Danh sách món (${danhSachMon.length}):</b>`, dongMon || "  (Không có món)");
    dong.push("", `💵 Tiền món: ${dinhDangTien(donHang.tongTienMon || 0)}`);
    dong.push(`🚚 Phí ship: ${dinhDangTien(donHang.phiVanChuyen || 0)}`);
    if (donHang.tienGiamGia > 0) {
      dong.push(
        `🎟️ Giảm giá${donHang.maGiamGia ? ` (${escapeHtml(donHang.maGiamGia)})` : ""}: -${dinhDangTien(donHang.tienGiamGia)}`
      );
    }
    dong.push(`🔥 <b>TỔNG THANH TOÁN: ${dinhDangTien(donHang.tongThanhToan || 0)}</b>`);

    if (donHang.trangThaiDonHang === "da-huy" && donHang.lyDoHuy) {
      dong.push(`❗ <b>Lý do hủy:</b> ${escapeHtml(donHang.lyDoHuy)}`);
    }
    if (donHang.createdAt) {
      dong.push(`🕒 <i>${dinhDangNgay(donHang.createdAt)}</i>`);
    }

    return dong.join("\n");
  }

  /**
   * 1. Thông báo ngay khi có đơn hàng mới
   */
  async thongBaoDonHangMoi(donHang) {
    if (!this.daCauHinh() || !donHang) return false;
    const noiDung = this.dinhDangNoiDungDonHang(donHang, "🍗 ĐƠN HÀNG MỚI TỪ WEBSITE CHIPCHIP");
    const replyMarkup = this.taoBanPhimDonHang(donHang);
    return await this.guiTinNhan(noiDung, { replyMarkup });
  }

  /**
   * 2. Thông báo khi trạng thái đơn hàng thay đổi (Admin hoặc Khách tự hủy)
   */
  async thongBaoCapNhatDonHang(donHang, nguon = "Hệ thống") {
    if (!this.daCauHinh() || !donHang) return false;
    const ttMoi = NHAN_TRANG_THAI_DON[donHang.trangThaiDonHang] || donHang.trangThaiDonHang;
    const dong = [
      `🔔 <b>CẬP NHẬT ĐƠN HÀNG #${escapeHtml(donHang.maDonHang)}</b>`,
      `• Trạng thái mới: <b>${ttMoi}</b>`,
      `• Thanh toán: ${donHang.trangThaiThanhToan === "da-thanh-toan" ? "✅ Đã thanh toán" : "⏳ Chưa thanh toán"}`,
      `• Tổng tiền: <b>${dinhDangTien(donHang.tongThanhToan || 0)}</b>`,
      `• Nguồn cập nhật: ${escapeHtml(nguon)}`,
    ];
    if (donHang.trangThaiDonHang === "da-huy" && donHang.lyDoHuy) {
      dong.push(`• Lý do hủy: <i>${escapeHtml(donHang.lyDoHuy)}</i>`);
    }
    const replyMarkup = this.taoBanPhimDonHang(donHang);
    return await this.guiTinNhan(dong.join("\n"), { replyMarkup });
  }

  /**
   * 3. Thông báo khi nhận tiền thành công qua VietQR / SePay
   */
  async thongBaoThanhToanThanhCong(donHang, soTienNhan = 0, kenh = "VietQR / SePay") {
    if (!this.daCauHinh() || !donHang) return false;
    const tien = Number(soTienNhan) > 0 ? Number(soTienNhan) : donHang.tongThanhToan || 0;
    const noiDung = [
      `💰 <b>NHẬN THANH TOÁN THÀNH CÔNG!</b>`,
      `━━━━━━━━━━━━━━━━━━`,
      `🧾 <b>Mã đơn:</b> <code>${escapeHtml(donHang.maDonHang)}</code>`,
      `💵 <b>Số tiền nhận:</b> <b>${dinhDangTien(tien)}</b>`,
      `🏦 <b>Kênh:</b> ${escapeHtml(kenh)}`,
      `👤 <b>Khách hàng:</b> ${escapeHtml(donHang.thongTinNguoiNhan?.hoTen || "Khách hàng")}`,
      `📌 <b>Trạng thái đơn:</b> ${NHAN_TRANG_THAI_DON[donHang.trangThaiDonHang] || donHang.trangThaiDonHang}`,
    ].join("\n");
    const replyMarkup = this.taoBanPhimDonHang(donHang);
    return await this.guiTinNhan(noiDung, { replyMarkup });
  }

  /**
   * 4. Cảnh báo tồn kho thấp / hết hàng
   */
  async thongBaoCanhBaoTonKho(danhSachMon = []) {
    if (!this.daCauHinh() || !Array.isArray(danhSachMon) || danhSachMon.length === 0) return false;
    const dongMon = danhSachMon
      .map((m) =>
        m.soLuongTon <= 0
          ? `  🔴 <b>${escapeHtml(m.tenSanPham)}</b>: <b>HẾT HÀNG (0 phần)</b>`
          : `  🟠 <b>${escapeHtml(m.tenSanPham)}</b>: còn <b>${m.soLuongTon} phần</b>`
      )
      .join("\n");

    const noiDung = [
      `⚠️ <b>CẢNH BÁO TỒN KHO BẾP CHIPCHIP</b>`,
      `━━━━━━━━━━━━━━━━━━`,
      dongMon,
      ``,
      `👉 <i>Vui lòng bổ sung nguyên liệu hoặc cập nhật kho tại /admin/san-pham</i>`,
    ].join("\n");

    return await this.guiTinNhan(noiDung);
  }

  /**
   * Kiểm tra xem chatId có nằm trong danh sách quản trị được cấp phép không
   */
  laChatDuocPhep(chatId) {
    const ds = this.layDanhSachChatId();
    if (ds.length === 0) return false;
    return ds.includes(String(chatId));
  }

  /**
   * =========================================================================
   * AI CHATBOT CHẾ ĐỘ ADMIN: Gọi trực tiếp Agentic AI (tro-ly-ai.service.js)
   * Có tra cứu DB thật + tạo thẻ Xác nhận CRUD bằng Inline Keyboard trên Telegram
   * =========================================================================
   */
  async traLoiAiAdmin(chatId, tinNhan, tenNguoiDung = "Quản trị viên") {
    const troLyAiService = require("./tro-ly-ai.service");
    const lichSu = this.layLichSuChat(chatId);

    const kq = await troLyAiService.xuLyChatAgent({
      message: tinNhan,
      history: lichSu,
      currentPage: "/admin",
      adminUser: {
        _id: `tg_${chatId}`,
        hoTen: tenNguoiDung,
        vaiTro: "admin",
      },
    });

    const noiDungTraLoi = kq?.reply || "Dạ hiện Trợ lý AI chưa phản hồi được, bạn thử nhắn lại giúp mình nhé!";
    this.luuLichSuChat(chatId, "user", tinNhan);
    this.luuLichSuChat(chatId, "assistant", noiDungTraLoi);

    // Nếu AI đề xuất thao tác CRUD (Thêm/Sửa/Xóa/Duyệt đơn...) -> đính kèm nút Xác nhận/Hủy trên Telegram
    let replyMarkup = null;
    let phanBoSungAction = "";
    const actions = Array.isArray(kq?.pendingActions) ? kq.pendingActions : [];
    if (actions.length > 0) {
      const hangNut = [];
      const moTaActions = [];
      for (const act of actions.slice(0, 3)) {
        const actionId = act.id || act.actionId;
        if (!actionId) continue;
        const tieuDeAct = act.title || act.summary || act.type || "Thao tác quản trị";
        moTaActions.push(`• <b>${escapeHtml(tieuDeAct)}</b>${act.summary && act.summary !== tieuDeAct ? `\n  <i>${escapeHtml(act.summary)}</i>` : ""}`);
        hangNut.push([
          { text: `✅ Xác nhận: ${String(tieuDeAct).slice(0, 22)}`, callback_data: `ai_ok:${actionId}` },
          { text: "❌ Hủy", callback_data: `ai_no:${actionId}` },
        ]);
      }
      phanBoSungAction = `\n\n⚡ <b>THAO TÁC CHỜ XÁC NHẬN:</b>\n${moTaActions.join("\n")}`;
      replyMarkup = { inline_keyboard: hangNut };
    }

    const html = `${markdownSangTelegramHtml(noiDungTraLoi)}${phanBoSungAction}`;
    return { html, replyMarkup, raw: noiDungTraLoi, pendingActions: actions };
  }

  /**
   * =========================================================================
   * AI CHATBOT CHẾ ĐỘ KHÁCH HÀNG: Tư vấn thực đơn, combo, mã giảm giá & tra đơn
   * 100% lấy dữ liệu món đang bán + voucher thật từ MongoDB (không lộ dữ liệu Admin)
   * =========================================================================
   */
  async traLoiAiKhachHang(chatId, tinNhan) {
    const troLyAiService = require("./tro-ly-ai.service");
    const websiteUrl = this.layWebsiteUrl();
    const homNay = new Date();

    // 1. Kiểm tra nếu khách hỏi tra cứu mã đơn hàng (VD: CC-261215-1234)
    const matchMaDon = String(tinNhan || "").match(/CC-\d{6}-\d{4}/i);
    let thongTinDonTraCuu = "";
    if (matchMaDon) {
      const don = await DonHang.findOne({ maDonHang: matchMaDon[0].toUpperCase() }).lean();
      if (don) {
        const ttDon = NHAN_TRANG_THAI_DON[don.trangThaiDonHang] || don.trangThaiDonHang;
        const ttThanhToan = don.trangThaiThanhToan === "da-thanh-toan" ? "Đã thanh toán" : "Chưa thanh toán";
        const dsMon = (don.danhSachMon || []).map((m) => `${m.tenSanPham} x${m.soLuong}`).join(", ");
        thongTinDonTraCuu =
          `\n[KẾT QUẢ TRA CỨU ĐƠN ${don.maDonHang}]:\n` +
          `- Trạng thái: ${ttDon}\n` +
          `- Thanh toán: ${ttThanhToan}\n` +
          `- Món đã đặt: ${dsMon}\n` +
          `- Tổng tiền: ${dinhDangTien(don.tongThanhToan || 0)}\n` +
          `- Thời gian đặt: ${dinhDangNgay(don.createdAt)}`;
      } else {
        thongTinDonTraCuu = `\n[KẾT QUẢ TRA CỨU ĐƠN ${matchMaDon[0].toUpperCase()}]: Không tìm thấy đơn hàng này trong hệ thống.`;
      }
    }

    // 2. Lấy dữ liệu công khai thật từ MongoDB (Danh mục hiển thị + Món đang bán + Voucher đang hoạt động)
    const [danhMucs, vouchers] = await Promise.all([
      DanhMuc.find({ trangThai: "hien-thi" }).sort({ thuTu: 1 }).lean(),
      KhuyenMai.find({
        trangThai: "hoat-dong",
        $or: [{ ngayKetThuc: null }, { ngayKetThuc: { $exists: false } }, { ngayKetThuc: { $gte: homNay } }],
      })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);
    const dsIdDm = danhMucs.map((d) => d._id);
    const sanPhams = await SanPham.find({ trangThai: "dang-ban", maDanhMuc: { $in: dsIdDm } })
      .populate("maDanhMuc", "tenDanhMuc")
      .sort({ daBan: -1 })
      .limit(25)
      .lean();

    const menuText = sanPhams
      .map((sp) => {
        const gia = sp.giaKhuyenMai > 0 && sp.giaKhuyenMai < sp.giaGoc ? sp.giaKhuyenMai : sp.giaGoc;
        const giaGocTxt = sp.giaKhuyenMai > 0 && sp.giaKhuyenMai < sp.giaGoc ? ` (gốc ${dinhDangTien(sp.giaGoc)})` : "";
        return `- ${sp.tenSanPham} [${sp.maDanhMuc?.tenDanhMuc || "Thực đơn"}]: ${dinhDangTien(gia)}${giaGocTxt} | ${sp.khauPhan || "1 phần"} | Đã bán: ${sp.daBan || 0} | Link: ${websiteUrl}/san-pham/${sp.slug}`;
      })
      .join("\n");

    const voucherHopLe = vouchers.filter((km) => {
      if (km.ngayBatDau && new Date(km.ngayBatDau) > homNay) return false;
      if (km.soLuong > 0 && (km.daSuDung || 0) >= km.soLuong) return false;
      return true;
    });
    const voucherText =
      voucherHopLe.length > 0
        ? voucherHopLe
            .map((km) => {
              const mucGiam =
                km.loaiGiamGia === "phan-tram"
                  ? `Giảm ${km.giaTriGiam}%${km.giamToiDa > 0 ? ` (tối đa ${dinhDangTien(km.giamToiDa)})` : ""}`
                  : `Giảm ${dinhDangTien(km.giaTriGiam)}`;
              return `- Mã ${km.maCode}: ${km.tieuDe} — ${mucGiam}, đơn tối thiểu ${dinhDangTien(km.donHangToiThieu || 0)}`;
            })
            .join("\n")
        : "Hiện chưa có mã giảm giá công khai.";

    const systemPrompt = `Bạn là **ChipChip AI** — nhân viên tư vấn thân thiện của chuỗi **Gà Rán ChipChip** trên Telegram.
Hãy trả lời khách hàng bằng Tiếng Việt tự nhiên, ngắn gọn, ấm áp, nhiệt tình (có thể dùng emoji 🍗🔥🥤).

[THÔNG TIN CỬA HÀNG]:
- Giờ mở cửa: 09:00 - 22:30 (Thứ 2 - Chủ Nhật)
- Hotline: 1900 6868
- Website đặt món: ${websiteUrl}/thuc-don
- Cam kết: Giao nóng giòn hỏa tốc 30 phút, phí ship đồng giá 15.000đ, hỗ trợ COD & chuyển khoản VietQR tự động.

[THỰC ĐƠN ĐANG BÁN (DỮ LIỆU THẬT TỪ DB)]:
${menuText || "Đang cập nhật thực đơn."}

[MÃ KHUYẾN MÃI ĐANG HOẠT ĐỘNG]:
${voucherText}
${thongTinDonTraCuu}

[QUY TẮC BẮT BUỘC]:
1. Chỉ tư vấn đúng các món và đúng giá trong [THỰC ĐƠN ĐANG BÁN] ở trên, KHÔNG bịa món hoặc giá khác.
2. Khi gợi ý món, nên chèn link đặt món của quán (${websiteUrl}/thuc-don) để khách đặt ngay.
3. Tuyệt đối KHÔNG trả lời về doanh thu nội bộ, tài khoản khách khác hay dữ liệu quản trị.
4. Nếu khách hỏi ngoài lề (lập trình, toán học, chính trị...), lịch sự từ chối và mời khách xem thực đơn Gà Rán ChipChip.`;

    const lichSu = this.layLichSuChat(chatId);
    const messages = [
      { role: "system", content: systemPrompt },
      ...lichSu.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: tinNhan },
    ];

    const kqAi = await troLyAiService.goi9RouterChatCompletions({ messages, timeoutMs: 22000 });
    let traLoi = kqAi?.thanhCong && kqAi?.text ? kqAi.text.trim() : "";

    if (!traLoi) {
      // Fallback thông minh nếu 9Router tạm bận
      const top3 = sanPhams
        .slice(0, 3)
        .map((sp) => `• **${sp.tenSanPham}** — ${dinhDangTien(sp.giaKhuyenMai > 0 ? sp.giaKhuyenMai : sp.giaGoc)}`)
        .join("\n");
      traLoi =
        `Chào bạn đến với **Gà Rán ChipChip** 🍗!\n\n` +
        (thongTinDonTraCuu ? `${thongTinDonTraCuu}\n\n` : "") +
        `Top món bán chạy nhất hôm nay:\n${top3}\n\n` +
        `👉 Đặt món nóng giòn ngay tại: ${websiteUrl}/thuc-don`;
    }

    this.luuLichSuChat(chatId, "user", tinNhan);
    this.luuLichSuChat(chatId, "assistant", traLoi);

    const html = markdownSangTelegramHtml(traLoi);
    const replyMarkup = {
      inline_keyboard: [
        [
          { text: "🍗 Xem Thực đơn & Đặt ngay", url: `${websiteUrl}/thuc-don` },
          { text: "🎟️ Săn Voucher", url: `${websiteUrl}/khuyen-mai` },
        ],
      ],
    };

    return { html, replyMarkup, raw: traLoi, model: kqAi?.model || "fallback" };
  }

  /**
   * Xử lý tin nhắn gửi tới Bot Telegram (hỗ trợ cả lệnh `/` lẫn chat tự nhiên với AI)
   */
  async xuLyLenhTinNhan(message) {
    const chatId = message?.chat?.id;
    const text = String(message?.text || "").trim();
    if (!chatId || !text) return;

    const tenNguoiGui =
      [message?.from?.first_name, message?.from?.last_name].filter(Boolean).join(" ") ||
      message?.from?.username ||
      "Người dùng Telegram";
    const laAdmin = this.laChatDuocPhep(chatId);

    // 1. Nếu là tin nhắn chat tự nhiên (KHÔNG bắt đầu bằng `/`) -> kích hoạt AI Chatbot!
    if (!text.startsWith("/")) {
      if (laAdmin) {
        await this.guiTrangThaiDangNhap(chatId);
        try {
          const { html, replyMarkup } = await this.traLoiAiAdmin(chatId, text, tenNguoiGui);
          await this.guiTinNhan(html, { chatId, replyMarkup });
        } catch (err) {
          console.error("[TELEGRAM AI ADMIN LỖI]:", err.message);
          await this.guiTinNhan(`⚠️ Trợ lý AI tạm thời gặp sự cố: ${escapeHtml(err.message)}`, { chatId });
        }
        return;
      }

      if (this.choPhepAiKhachHang()) {
        await this.guiTrangThaiDangNhap(chatId);
        try {
          const { html, replyMarkup } = await this.traLoiAiKhachHang(chatId, text);
          await this.guiTinNhan(html, { chatId, replyMarkup });
        } catch (err) {
          console.error("[TELEGRAM AI KHÁCH LỖI]:", err.message);
          await this.guiTinNhan(
            `🍗 Chào bạn! Bạn có thể xem thực đơn nóng giòn của Gà Rán ChipChip tại: ${this.layWebsiteUrl()}/thuc-don`,
            { chatId }
          );
        }
      }
      return;
    }

    // 2. Xử lý các lệnh bắt đầu bằng `/`
    const lenhGoc = text.split(/\s+/)[0].split("@")[0].toLowerCase();
    const thamSo = text.slice(text.split(/\s+/)[0].length).trim();

    if (lenhGoc === "/myid") {
      await this.guiTinNhan(
        `🆔 <b>Chat ID của bạn là:</b> <code>${chatId}</code>\nHãy dán mã này vào biến <code>TELEGRAM_CHAT_ID</code> trong file <code>.env</code>.`,
        { chatId }
      );
      return;
    }

    if (lenhGoc === "/xoa" || lenhGoc === "/reset") {
      this.xoaLichSuChat(chatId);
      if (laAdmin) {
        try {
          require("./tro-ly-ai.service").xoaNguCanhChat(`tg_${chatId}`);
        } catch {}
      }
      await this.guiTinNhan(`🧹 Đã làm mới phiên trò chuyện AI của bạn!`, { chatId });
      return;
    }

    if (lenhGoc === "/ai") {
      if (!thamSo) {
        await this.guiTinNhan(
          `🤖 <b>Hướng dẫn dùng AI Chatbot:</b>\nBạn chỉ cần nhắn trực tiếp câu hỏi bất kỳ (không cần gõ /ai)!\nVí dụ: <i>"Gợi ý combo gà dưới 100k"</i> hoặc <i>"Doanh thu hôm nay bao nhiêu?"</i>`,
          { chatId }
        );
        return;
      }
      await this.guiTrangThaiDangNhap(chatId);
      try {
        const ketQua = laAdmin
          ? await this.traLoiAiAdmin(chatId, thamSo, tenNguoiGui)
          : await this.traLoiAiKhachHang(chatId, thamSo);
        await this.guiTinNhan(ketQua.html, { chatId, replyMarkup: ketQua.replyMarkup });
      } catch (err) {
        console.error("[TELEGRAM /ai LỖI]:", err.message);
        await this.guiTinNhan(`⚠️ Trợ lý AI tạm bận, bạn thử nhắn lại sau vài giây nhé!`, { chatId });
      }
      return;
    }

    // Khách hàng bấm /start hoặc /help -> lời chào thân thiện + hướng dẫn chat AI đặt gà
    if (!laAdmin) {
      if (lenhGoc === "/start" || lenhGoc === "/help") {
        const chaoKhach = [
          `🍗 <b>CHÀO MỪNG BẠN ĐẾN VỚI GÀ RÁN CHIPCHIP AI!</b>`,
          `━━━━━━━━━━━━━━━━━━`,
          `Bạn cứ nhắn tự nhiên bất kỳ câu hỏi nào, mình sẽ tư vấn ngay:`,
          `• <i>"Quán có những món gà nào bán chạy?"</i>`,
          `• <i>"Gợi ý combo dưới 100k cho 2 người"</i>`,
          `• <i>"Hiện có mã giảm giá nào không?"</i>`,
          `• <i>"Kiểm tra đơn hàng CC-261215-1234"</i>`,
          ``,
          `🧹 Gõ /reset để làm mới cuộc trò chuyện.`,
        ].join("\n");
        await this.guiTinNhan(chaoKhach, {
          chatId,
          replyMarkup: {
            inline_keyboard: [
              [
                { text: "🍗 Mở Thực đơn ChipChip", url: `${this.layWebsiteUrl()}/thuc-don` },
                { text: "🎟️ Săn Voucher", url: `${this.layWebsiteUrl()}/khuyen-mai` },
              ],
            ],
          },
        });
        return;
      }

      await this.guiTinNhan(
        `⛔ Lệnh quản trị chỉ dành cho Admin ChipChip.\nBạn cứ nhắn tin bình thường để trò chuyện với <b>Trợ lý AI ChipChip</b> hoặc dùng /myid để lấy Chat ID nhé!`,
        { chatId }
      );
      return;
    }

    if (lenhGoc === "/start" || lenhGoc === "/help") {
      const huongDan = [
        `🍗 <b>TRỢ LÝ AI & BOT QUẢN TRỊ GÀ RÁN CHIPCHIP</b>`,
        `━━━━━━━━━━━━━━━━━━`,
        `🤖 <b>Chat AI tự nhiên (không cần dấu /):</b>`,
        `  • <i>"Có ai mua hàng không?"</i>`,
        `  • <i>"Doanh thu tuần này và top 3 món bán chạy?"</i>`,
        `  • <i>"Thêm món Gà Sốt Tiêu Đen giá 55k"</i> (có nút xác nhận)`,
        ``,
        `⚡ <b>Lệnh nhanh quản trị:</b>`,
        `• /donhang — Xem & duyệt nhanh 5 đơn đang xử lý`,
        `• /thongke — Báo cáo doanh thu & đơn hôm nay`,
        `• /tim <code>MÃ_ĐƠN</code> — Tra cứu & đổi trạng thái 1 đơn`,
        `• /tonkho — Kiểm tra món hết / sắp hết kho`,
        `• /reset — Làm mới cuộc trò chuyện AI`,
        `• /myid — Xem Chat ID hiện tại`,
      ].join("\n");
      await this.guiTinNhan(huongDan, {
        chatId,
        replyMarkup: {
          inline_keyboard: [
            [
              { text: "📦 Đơn đang xử lý", callback_data: "cmd:donhang" },
              { text: "📊 Báo cáo hôm nay", callback_data: "cmd:thongke" },
            ],
            [
              { text: "⚠️ Tồn kho bếp", callback_data: "cmd:tonkho" },
              { text: "🌐 Mở trang Admin", url: `${this.layWebsiteUrl()}/admin` },
            ],
          ],
        },
      });
      return;
    }

    if (lenhGoc === "/thongke" || lenhGoc === "/baocao") {
      await this.guiBaoCaoNhanh(chatId);
      return;
    }

    if (lenhGoc === "/donhang") {
      await this.guiDanhSachDonDangXuLy(chatId);
      return;
    }

    if (lenhGoc === "/tim") {
      if (!thamSo) {
        await this.guiTinNhan(`👉 Vui lòng nhập mã đơn. Ví dụ: <code>/tim CC-261215-1234</code>`, { chatId });
        return;
      }
      const don = await DonHang.findOne({
        maDonHang: new RegExp(thamSo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
      }).lean();

      if (!don) {
        await this.guiTinNhan(`❌ Không tìm thấy đơn hàng khớp với mã <code>${escapeHtml(thamSo)}</code>.`, { chatId });
        return;
      }

      const noiDung = this.dinhDangNoiDungDonHang(don, `🔎 CHI TIẾT ĐƠN HÀNG #${don.maDonHang}`);
      const replyMarkup = this.taoBanPhimDonHang(don);
      await this.guiTinNhan(noiDung, { chatId, replyMarkup });
      return;
    }

    if (lenhGoc === "/tonkho") {
      await this.guiCanhBaoTonKho(chatId);
      return;
    }

    await this.guiTinNhan(
      `❓ Lệnh <code>${escapeHtml(lenhGoc)}</code> chưa hỗ trợ.\n👉 Bấm /start để xem menu nhanh hoặc nhắn tin tự nhiên để hỏi Trợ lý AI!`,
      { chatId }
    );
  }

  /**
   * Gửi báo cáo nhanh hôm nay (dùng chung cho lệnh /thongke & nút nhanh)
   */
  async guiBaoCaoNhanh(chatId) {
    const dauNgay = layDauNgayVN(new Date());

    const [donHomNay, choDuyet, dangXuLy, monSapHet] = await Promise.all([
      DonHang.find({ createdAt: { $gte: dauNgay } }).lean(),
      DonHang.countDocuments({ trangThaiDonHang: "cho-xac-nhan" }),
      DonHang.countDocuments({ trangThaiDonHang: { $in: ["da-xac-nhan", "dang-che-bien", "dang-giao"] } }),
      SanPham.countDocuments({ $or: [{ trangThai: "het-hang" }, { soLuongTon: { $lte: 15 } }] }),
    ]);

    const donHopLe = donHomNay.filter((d) => d.trangThaiDonHang !== "da-huy");
    const doanhThuHomNay = donHopLe.reduce((sum, d) => sum + (Number(d.tongThanhToan) || 0), 0);
    const daGiaoHomNay = donHomNay.filter((d) => d.trangThaiDonHang === "da-giao").length;
    const daHuyHomNay = donHomNay.filter((d) => d.trangThaiDonHang === "da-huy").length;

    const baoCao = [
      `📊 <b>BÁO CÁO NHANH HÔM NAY - CHIPCHIP</b>`,
      `━━━━━━━━━━━━━━━━━━`,
      `🧾 Tổng đơn hôm nay: <b>${donHomNay.length}</b> (✅ ${daGiaoHomNay} đã giao • ❌ ${daHuyHomNay} hủy)`,
      `💰 Doanh thu tạm tính: <b>${dinhDangTien(doanhThuHomNay)}</b>`,
      `🟡 Đang chờ xác nhận: <b>${choDuyet}</b> đơn`,
      `🍳 Đang chế biến / giao: <b>${dangXuLy}</b> đơn`,
      `⚠️ Món hết / sắp hết kho: <b>${monSapHet}</b> món`,
    ].join("\n");

    await this.guiTinNhan(baoCao, {
      chatId,
      replyMarkup: {
        inline_keyboard: [
          [
            { text: "📦 Xem đơn đang xử lý", callback_data: "cmd:donhang" },
            { text: "⚠️ Xem tồn kho", callback_data: "cmd:tonkho" },
          ],
        ],
      },
    });
  }

  /**
   * Gửi danh sách 5 đơn đang xử lý kèm nút 1 chạm mở chi tiết & duyệt đơn
   */
  async guiDanhSachDonDangXuLy(chatId) {
    const dsDon = await DonHang.find({
      trangThaiDonHang: { $in: ["cho-xac-nhan", "da-xac-nhan", "dang-che-bien", "dang-giao"] },
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    if (dsDon.length === 0) {
      await this.guiTinNhan(`✨ Hiện không có đơn hàng nào đang chờ xử lý!`, { chatId });
      return;
    }

    const dong = [`📋 <b>5 ĐƠN ĐANG XỬ LÝ MỚI NHẤT</b>`, `━━━━━━━━━━━━━━━━━━`];
    const hangNut = [];
    dsDon.forEach((d, idx) => {
      const tt = NHAN_TRANG_THAI_DON[d.trangThaiDonHang] || d.trangThaiDonHang;
      dong.push(
        `${idx + 1}. <code>${escapeHtml(d.maDonHang)}</code> • ${tt}\n` +
          `   👤 ${escapeHtml(d.thongTinNguoiNhan?.hoTen || "Khách")} — <b>${dinhDangTien(d.tongThanhToan || 0)}</b>`
      );
      hangNut.push([
        {
          text: `🔎 Xử lý #${d.maDonHang} (${dinhDangTien(d.tongThanhToan || 0)})`,
          callback_data: `xem_dh:${d._id}`,
        },
      ]);
    });
    dong.push("", `👇 Bấm trực tiếp vào đơn bên dưới để xem chi tiết & đổi trạng thái:`);

    await this.guiTinNhan(dong.join("\n"), {
      chatId,
      replyMarkup: { inline_keyboard: hangNut },
    });
  }

  /**
   * Gửi danh sách món hết / sắp hết kho
   */
  async guiCanhBaoTonKho(chatId) {
    const dsSapHet = await SanPham.find({
      $or: [{ trangThai: "het-hang" }, { soLuongTon: { $lte: 15 } }],
    })
      .sort({ soLuongTon: 1 })
      .limit(15)
      .lean();

    if (dsSapHet.length === 0) {
      await this.guiTinNhan(`✅ Kho bếp ổn định! Tất cả món đều còn trên 15 phần.`, { chatId });
      return;
    }

    const dong = [`📦 <b>DANH SÁCH MÓN HẾT / SẮP HẾT KHO</b>`, `━━━━━━━━━━━━━━━━━━`];
    dsSapHet.forEach((sp) => {
      const icon = sp.soLuongTon <= 0 ? "🔴" : "🟠";
      dong.push(`${icon} <b>${escapeHtml(sp.tenSanPham)}</b>: còn <b>${sp.soLuongTon}</b> phần`);
    });
    await this.guiTinNhan(dong.join("\n"), { chatId });
  }

  /**
   * Xử lý khi Admin bấm nút Inline Keyboard trên Telegram (Duyệt đơn `dh:...` hoặc Xác nhận AI CRUD `ai_ok:...` / `ai_no:...`)
   */
  async xuLyCallbackQuery(callbackQuery) {
    const callbackId = callbackQuery?.id;
    const chatId = callbackQuery?.message?.chat?.id;
    const messageId = callbackQuery?.message?.message_id;
    const data = String(callbackQuery?.data || "");
    const tenNguoiBam =
      [callbackQuery?.from?.first_name, callbackQuery?.from?.last_name].filter(Boolean).join(" ") ||
      callbackQuery?.from?.username ||
      "Admin Telegram";

    if (!callbackId || !chatId) return;

    if (!this.laChatDuocPhep(chatId)) {
      await this.goiApi("answerCallbackQuery", {
        callback_query_id: callbackId,
        text: "Bạn không có quyền thao tác quản trị!",
        show_alert: true,
      });
      return;
    }

    // 0. Nút menu nhanh (cmd:...) & nút xem nhanh chi tiết đơn (xem_dh:...)
    if (data.startsWith("cmd:")) {
      const lenh = data.slice(4);
      await this.goiApi("answerCallbackQuery", { callback_query_id: callbackId }).catch(() => {});
      if (lenh === "donhang") return await this.guiDanhSachDonDangXuLy(chatId);
      if (lenh === "thongke") return await this.guiBaoCaoNhanh(chatId);
      if (lenh === "tonkho") return await this.guiCanhBaoTonKho(chatId);
      return;
    }

    if (data.startsWith("xem_dh:")) {
      const donId = data.slice(7);
      const don = await DonHang.findById(donId).lean().catch(() => null);
      if (!don) {
        await this.goiApi("answerCallbackQuery", {
          callback_query_id: callbackId,
          text: "Không tìm thấy đơn hàng này!",
          show_alert: true,
        });
        return;
      }
      await this.goiApi("answerCallbackQuery", { callback_query_id: callbackId }).catch(() => {});
      const noiDung = this.dinhDangNoiDungDonHang(don, `🔎 CHI TIẾT ĐƠN HÀNG #${don.maDonHang}`);
      const replyMarkup = this.taoBanPhimDonHang(don);
      await this.guiTinNhan(noiDung, { chatId, replyMarkup });
      return;
    }

    // 1. Nút xác nhận / hủy thao tác CRUD do AI đề xuất
    if (data.startsWith("ai_ok:") || data.startsWith("ai_no:")) {
      const laXacNhan = data.startsWith("ai_ok:");
      const actionId = data.slice(6);
      const troLyAiService = require("./tro-ly-ai.service");
      try {
        if (laXacNhan) {
          const kq = await troLyAiService.xacNhanVaThucThiCrud(actionId, `tg_${chatId}`, {
            vaiTro: "admin",
            hoTen: tenNguoiBam,
          });
          await this.goiApi("answerCallbackQuery", {
            callback_query_id: callbackId,
            text: "✅ Đã thực thi thao tác AI thành công!",
          });
          await this.guiTinNhan(
            `✅ <b>ĐÃ THỰC THI THAO TÁC AI</b> (bởi ${escapeHtml(tenNguoiBam)})\n${markdownSangTelegramHtml(kq?.message || "Cập nhật dữ liệu thành công!")}`,
            { chatId }
          );
        } else {
          troLyAiService.huyBoCrud(actionId);
          await this.goiApi("answerCallbackQuery", {
            callback_query_id: callbackId,
            text: "Đã hủy thao tác đề xuất.",
          });
          await this.guiTinNhan(`🚫 Đã hủy bỏ thao tác AI theo yêu cầu của ${escapeHtml(tenNguoiBam)}.`, { chatId });
        }
        // Xóa bàn phím cũ để tránh bấm lại 2 lần
        if (messageId) {
          await this.goiApi("editMessageReplyMarkup", {
            chat_id: chatId,
            message_id: messageId,
            reply_markup: { inline_keyboard: [] },
          }).catch(() => {});
        }
      } catch (error) {
        await this.goiApi("answerCallbackQuery", {
          callback_query_id: callbackId,
          text: error.message || "Không thể thực thi thao tác AI!",
          show_alert: true,
        });
      }
      return;
    }

    // 2. Nút chuyển trạng thái đơn hàng
    if (data.startsWith("dh:")) {
      const [, trangThaiMoi, donId] = data.split(":");
      try {
        const donHangService = require("./don-hang.service");
        const donSau = await donHangService.capNhatTrangThai(donId, {
          trangThaiDonHang: trangThaiMoi,
          ...(trangThaiMoi === "da-huy" ? { lyDoHuy: `Hủy nhanh qua Telegram bởi ${tenNguoiBam}` } : {}),
          boQuaTelegram: true,
        });

        const nhanMoi = NHAN_TRANG_THAI_DON[donSau.trangThaiDonHang] || donSau.trangThaiDonHang;
        await this.goiApi("answerCallbackQuery", {
          callback_query_id: callbackId,
          text: `Đã chuyển đơn #${donSau.maDonHang} sang ${nhanMoi}`,
        });

        if (messageId) {
          const noiDungMoi = this.dinhDangNoiDungDonHang(
            donSau,
            `🍗 ĐƠN HÀNG #${donSau.maDonHang} (Cập nhật bởi ${tenNguoiBam})`
          );
          const banPhimMoi = this.taoBanPhimDonHang(donSau);
          await this.goiApi("editMessageText", {
            chat_id: chatId,
            message_id: messageId,
            text: noiDungMoi,
            parse_mode: "HTML",
            reply_markup: banPhimMoi || { inline_keyboard: [] },
          });
        }
      } catch (error) {
        await this.goiApi("answerCallbackQuery", {
          callback_query_id: callbackId,
          text: error.message || "Không thể cập nhật trạng thái đơn hàng!",
          show_alert: true,
        });
      }
    }
  }

  /**
   * Khởi động vòng lặp Long Polling nhẹ nhàng để nhận tin nhắn AI, lệnh & nút bấm từ Telegram
   */
  async khoiDongBotTelegram() {
    if (!this.layToken()) {
      console.log("[TELEGRAM BOT] Chưa cấu hình TELEGRAM_BOT_TOKEN -> Bỏ qua khởi động Bot.");
      return;
    }
    if (process.env.TELEGRAM_ENABLE_POLLING === "false") {
      console.log("[TELEGRAM BOT] Chế độ gửi thông báo 1 chiều (TELEGRAM_ENABLE_POLLING=false).");
      return;
    }
    if (this.dangChayPolling) return;

    const me = await this.goiApi("getMe", {}, 10000);
    if (!me || !me.ok) {
      console.warn("[TELEGRAM BOT] Không thể kết nối Telegram API:", me?.description || "Token không hợp lệ");
      return;
    }

    this.thongTinBot = me.result;
    this.dangChayPolling = true;
    console.log(
      `[TELEGRAM AI BOT] Đã kết nối @${me.result.username} (Admin Chat ID: ${this.layDanhSachChatId().join(", ") || "Chưa đặt - gửi /myid cho bot để lấy"} | AI Khách hàng: ${this.choPhepAiKhachHang() ? "BẬT" : "TẮT"})`
    );

    const vongLap = async () => {
      if (!this.dangChayPolling) return;
      try {
        const res = await this.goiApi(
          "getUpdates",
          {
            offset: this.updateOffset,
            timeout: 20,
            allowed_updates: ["message", "callback_query"],
          },
          28000
        );

        if (res && res.ok && Array.isArray(res.result)) {
          for (const update of res.result) {
            this.updateOffset = Math.max(this.updateOffset, update.update_id + 1);
            if (update.message) {
              await this.xuLyLenhTinNhan(update.message);
            } else if (update.callback_query) {
              await this.xuLyCallbackQuery(update.callback_query);
            }
          }
        }
      } catch (err) {
        console.error("[TELEGRAM POLLING LỖI]:", err.message);
      }

      if (this.dangChayPolling) {
        this.timerPolling = setTimeout(vongLap, 1500);
      }
    };

    vongLap();
  }

  /**
   * Trả về trạng thái cấu hình để hiển thị / kiểm tra qua Admin API
   */
  layTrangThaiCauHinh() {
    return {
      daCauHinhToken: Boolean(this.layToken()),
      soLuongChatId: this.layDanhSachChatId().length,
      sanSang: this.daCauHinh(),
      dangChayPolling: this.dangChayPolling,
      aiKhachHangBat: this.choPhepAiKhachHang(),
      botUsername: this.thongTinBot?.username || null,
    };
  }

  /**
   * Gửi tin nhắn test từ Admin API
   */
  async guiTinNhanThu(noiDung = "") {
    if (!this.daCauHinh()) {
      throw new Error("Chưa cấu hình đầy đủ TELEGRAM_BOT_TOKEN và TELEGRAM_CHAT_ID trong file .env!");
    }
    const text =
      noiDung && noiDung.trim()
        ? `🧪 <b>TIN NHẮN THỬ NGHIỆM - CHIPCHIP</b>\n${escapeHtml(noiDung.trim())}`
        : `✅ <b>Kết nối AI Chatbot Telegram Gà Rán ChipChip thành công!</b>\n🤖 Nhắn tin tự nhiên bất kỳ để trò chuyện với Trợ lý AI.\n🕒 <i>${dinhDangNgay(new Date())}</i>`;
    const ok = await this.guiTinNhan(text);
    if (!ok) {
      throw new Error("Không gửi được tin nhắn tới Telegram. Hãy kiểm tra lại Token và Chat ID!");
    }
    return true;
  }
}

module.exports = new TelegramService();
