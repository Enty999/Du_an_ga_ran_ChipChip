// Service Đơn Hàng: Xử lý nghiệp vụ đặt món, quản lý tiến trình và hoàn kho tự động
const DonHang = require("../models/don-hang.model");
const SanPham = require("../models/san-pham.model");
const KhuyenMai = require("../models/khuyen-mai.model");
const { taoMaDonHang, dinhDangTien } = require("../utils/dinh-dang.util");
const { phatThongBaoAdmin } = require("../config/socket.config");
const telegramService = require("./telegram.service");

const NHAN_TRANG_THAI_DON = {
  "cho-xac-nhan": "Chờ xác nhận",
  "da-xac-nhan": "Đã xác nhận",
  "dang-che-bien": "Đang chiên gà",
  "dang-giao": "Đang giao hàng",
  "da-giao": "Giao thành công",
  "da-huy": "Đã hủy",
};

// Ma trận luồng chuyển trạng thái hợp lệ (Rào chặt nghiệp vụ F&B)
const LUONG_CHUYEN_HOP_LE = {
  "cho-xac-nhan": ["da-xac-nhan", "dang-che-bien", "da-huy"],
  "da-xac-nhan": ["dang-che-bien", "dang-giao", "da-huy"],
  "dang-che-bien": ["dang-giao", "da-giao", "da-huy"],
  "dang-giao": ["da-giao", "da-huy"],
  "da-giao": [],
  "da-huy": [],
};

class DonHangService {
  /**
   * Lấy danh sách đơn hàng có tìm kiếm, phân trang và thống kê nhanh
   */
  async layDanhSach({
    tuKhoa = "",
    trangThaiDonHang = "",
    trangThaiThanhToan = "",
    maNguoiDung = "",
    trang = 1,
    gioiHan = 10,
    sapXep = { createdAt: -1 },
  } = {}) {
    const dieuKien = {};

    // Tìm kiếm theo mã đơn, họ tên, số điện thoại hoặc địa chỉ (escape ký tự regex đặc biệt)
    if (tuKhoa && tuKhoa.trim() !== "") {
      const reg = new RegExp(tuKhoa.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      dieuKien.$or = [
        { maDonHang: reg },
        { "thongTinNguoiNhan.hoTen": reg },
        { "thongTinNguoiNhan.soDienThoai": reg },
        { "thongTinNguoiNhan.diaChi": reg },
      ];
    }

    if (trangThaiDonHang && trangThaiDonHang !== "tat-ca") {
      dieuKien.trangThaiDonHang = trangThaiDonHang;
    }

    if (trangThaiThanhToan && trangThaiThanhToan !== "tat-ca") {
      dieuKien.trangThaiThanhToan = trangThaiThanhToan;
    }

    if (maNguoiDung) {
      dieuKien.maNguoiDung = maNguoiDung;
    }

    const [tongSo, soChoDuyet, soDangXuLy, soHoanTat, soDaThanhToan] = await Promise.all([
      DonHang.countDocuments(dieuKien),
      DonHang.countDocuments({ trangThaiDonHang: "cho-xac-nhan" }),
      DonHang.countDocuments({ trangThaiDonHang: { $in: ["da-xac-nhan", "dang-che-bien", "dang-giao"] } }),
      DonHang.countDocuments({ trangThaiDonHang: "da-giao" }),
      DonHang.countDocuments({ trangThaiThanhToan: "da-thanh-toan" }),
    ]);

    const tongSoTrang = Math.ceil(tongSo / gioiHan) || 1;
    const trangHienTai = Math.max(1, Math.min(Number(trang), tongSoTrang));
    const boQua = (trangHienTai - 1) * gioiHan;

    const danhSach = await DonHang.find(dieuKien)
      .populate("maNguoiDung", "hoTen email SDT")
      .sort(sapXep)
      .skip(boQua)
      .limit(gioiHan)
      .lean();

    return {
      danhSach,
      tongSo,
      tongSoTrang,
      trangHienTai,
      gioiHan,
      thongKeNhanh: {
        choDuyet: soChoDuyet,
        dangXuLy: soDangXuLy,
        hoanTat: soHoanTat,
        daThanhToan: soDaThanhToan,
      },
    };
  }

  /**
   * Lấy chi tiết đơn hàng theo ID
   */
  async layTheoId(id) {
    return await DonHang.findById(id)
      .populate("maNguoiDung", "hoTen email SDT")
      .populate("danhSachMon.maSanPham", "tenSanPham hinhAnh slug")
      .lean();
  }

  /**
   * Cập nhật trạng thái đơn hàng, trạng thái thanh toán & tự động hoàn kho khi Hủy đơn
   */
  async capNhatTrangThai(id, { trangThaiDonHang, trangThaiThanhToan, lyDoHuy, ghiChu, boQuaTelegram = false, nguonCapNhat = "Quản trị viên" }) {
    const donHienTai = await DonHang.findById(id);
    if (!donHienTai) {
      throw new Error("Không tìm thấy đơn hàng cần cập nhật!");
    }

    const trangThaiCu = donHienTai.trangThaiDonHang;
    const capNhat = {};

    // Rào chặt các luồng trạng thái chốt cuối (Đã giao / Đã hủy)
    if (trangThaiCu === "da-giao") {
      if (trangThaiDonHang && trangThaiDonHang !== "da-giao") {
        throw new Error("Đơn hàng đã giao thành công — không thể hủy hoặc đổi ngược trạng thái!");
      }
      if (trangThaiThanhToan && trangThaiThanhToan !== "da-thanh-toan") {
        throw new Error("Đơn hàng đã hoàn tất — không thể chuyển lại thành chưa thanh toán!");
      }
    }

    if (trangThaiCu === "da-huy" && trangThaiDonHang && trangThaiDonHang !== "da-huy") {
      throw new Error("Đơn hàng đã bị hủy và đã hoàn tồn kho — không thể khôi phục lại trạng thái!");
    }

    // Kiểm tra luồng chuyển trạng thái hợp lệ (chống nhảy cóc hoặc đi ngược quy trình)
    if (trangThaiDonHang && trangThaiDonHang !== trangThaiCu) {
      const dsHopLe = LUONG_CHUYEN_HOP_LE[trangThaiCu] || [];
      if (!dsHopLe.includes(trangThaiDonHang)) {
        const tenCu = NHAN_TRANG_THAI_DON[trangThaiCu] || trangThaiCu;
        const tenMoi = NHAN_TRANG_THAI_DON[trangThaiDonHang] || trangThaiDonHang;
        throw new Error(`Không thể chuyển trực tiếp từ "${tenCu}" sang "${tenMoi}"! Vui lòng cập nhật đúng quy trình.`);
      }
    }

    if (trangThaiDonHang) capNhat.trangThaiDonHang = trangThaiDonHang;
    if (trangThaiThanhToan) capNhat.trangThaiThanhToan = trangThaiThanhToan;
    if (lyDoHuy !== undefined) capNhat.lyDoHuy = lyDoHuy.trim();
    if (ghiChu !== undefined) capNhat.ghiChu = ghiChu.trim();

    // 1. Nếu đơn chuyển sang "da-giao", tự động đánh dấu "da-thanh-toan"
    if (trangThaiDonHang === "da-giao") {
      capNhat.trangThaiThanhToan = "da-thanh-toan";
    }

    // 2. Hoàn lại tồn kho, giảm số lượng đã bán (không âm) & hoàn lượt dùng voucher nếu đơn chuyển sang "da-huy"
    if (trangThaiDonHang && trangThaiCu !== "da-huy" && trangThaiDonHang === "da-huy") {
      for (const item of donHienTai.danhSachMon || []) {
        if (item.maSanPham) {
          const sp = await SanPham.findById(item.maSanPham);
          if (sp) {
            const tonMoi = (sp.soLuongTon || 0) + (item.soLuong || 0);
            const daBanMoi = Math.max(0, (sp.daBan || 0) - (item.soLuong || 0));
            await SanPham.findByIdAndUpdate(sp._id, {
              $set: {
                soLuongTon: tonMoi,
                daBan: daBanMoi,
                ...(sp.trangThai === "het-hang" && tonMoi > 0 ? { trangThai: "dang-ban" } : {}),
              },
            });
          }
        }
      }
      if (donHienTai.maGiamGia) {
        await KhuyenMai.updateOne(
          { maCode: donHienTai.maGiamGia, daSuDung: { $gt: 0 } },
          { $inc: { daSuDung: -1 } }
        ).catch(() => {});
      }
      await this.dongBoTopBanChay();
    }

    const donSau = await DonHang.findByIdAndUpdate(id, capNhat, { returnDocument: "after" }).lean();

    if (donSau) {
      const nhanMoi = NHAN_TRANG_THAI_DON[donSau.trangThaiDonHang] || donSau.trangThaiDonHang;
      phatThongBaoAdmin({
        loai: "don-hang",
        tieuDe: `Cập nhật đơn #${donSau.maDonHang}`,
        noiDung: `Trạng thái chuyển sang "${nhanMoi}" • Tổng ${dinhDangTien(donSau.tongThanhToan || 0)}`,
        duongDan: `/admin/don-hang/chi-tiet/${donSau._id}`,
        bieuTuong: "receipt",
        mauSac: donSau.trangThaiDonHang === "da-giao" ? "success" : donSau.trangThaiDonHang === "da-huy" ? "danger" : "info",
        lamMoiDashboard: true,
        duLieuBoSung: { maDonHang: donSau.maDonHang, trangThaiDonHang: donSau.trangThaiDonHang },
      });

      // Thông báo cập nhật đơn qua Bot Telegram (không chặn luồng chính)
      if (!boQuaTelegram) {
        telegramService.thongBaoCapNhatDonHang(donSau, nguonCapNhat).catch(() => {});
      }
    }

    return donSau;
  }

  /**
   * Tính giá bán thực tế 1 món từ DB (đối chiếu biến thể khẩu phần để chống sai lệch giá)
   */
  tinhGiaThucTeMon(sp, khauPhan = "") {
    const giaMacDinh =
      sp.giaKhuyenMai && sp.giaKhuyenMai > 0 && sp.giaKhuyenMai < sp.giaGoc
        ? sp.giaKhuyenMai
        : sp.giaGoc;
    const kpSach = String(khauPhan || "").trim().toLowerCase();
    if (!kpSach || kpSach === "tiêu chuẩn" || kpSach === "mặc định") {
      return giaMacDinh;
    }

    // Đối chiếu trực tiếp với danh sách biến thể Admin cấu hình trong DB
    if (Array.isArray(sp.bienTheKhauPhan) && sp.bienTheKhauPhan.length > 0) {
      const khop = sp.bienTheKhauPhan.find(
        (bt) => String(bt.ten || "").trim().toLowerCase() === kpSach
      );
      if (khop && Number(khop.gia) >= 0) {
        return Number(khop.gia);
      }
    }

    // Nếu khớp khẩu phần mặc định của món (VD: "4 miếng", "1 phần") hoặc không có biến thể riêng -> dùng giá chuẩn của món
    return giaMacDinh;
  }

  /**
   * Tạo đơn hàng mới từ giỏ hàng / form đặt hàng
   */
  async taoDonHang({
    maNguoiDung = null,
    thongTinNguoiNhan,
    danhSachMon,
    phiVanChuyen = 15000,
    maGiamGia = "",
    tienGiamGia = 0,
    phuongThucThanhToan = "tien-mat",
  }) {
    let tongTienMon = 0;
    const danhSachChiTiet = [];
    // Pha 1: Kiểm tra toàn bộ món & cộng dồn tổng số lượng theo từng sản phẩm TRƯỚC khi trừ kho (chống trừ kho oan nếu 1 món sau bị lỗi)
    const cacheSanPham = new Map();
    const tongSoLuongTheoSp = new Map();

    for (const item of danhSachMon) {
      const idStr = String(item.maSanPham || "");
      let sp = cacheSanPham.get(idStr);
      if (!sp) {
        sp = await SanPham.findById(idStr);
        if (!sp) {
          throw new Error(`Sản phẩm với ID ${idStr} không tồn tại`);
        }
        cacheSanPham.set(idStr, sp);
      }
      if (sp.trangThai !== "dang-ban") {
        throw new Error(`Món "${sp.tenSanPham}" hiện tạm hết hàng hoặc ngừng kinh doanh!`);
      }
      const soLuongMua = Math.max(1, Number(item.soLuong) || 1);
      const tongCanMua = (tongSoLuongTheoSp.get(idStr) || 0) + soLuongMua;
      if ((sp.soLuongTon || 0) < tongCanMua) {
        throw new Error(`Món "${sp.tenSanPham}" chỉ còn ${sp.soLuongTon || 0} phần trong bếp!`);
      }
      tongSoLuongTheoSp.set(idStr, tongCanMua);

      const giaBan = this.tinhGiaThucTeMon(sp, item.khauPhan);
      const thanhTien = giaBan * soLuongMua;
      tongTienMon += thanhTien;

      // Gắn chi tiết khẩu phần & tùy chọn vào tên món để bếp & Admin nhìn rõ khi xử lý đơn
      const chiTietChon = [item.khauPhan, item.capDoCay || item.doCay]
        .map((v) => String(v || "").trim())
        .filter((v) => v && v !== "Tiêu chuẩn" && v !== "Mặc định");
      const tenHienThi = chiTietChon.length > 0
        ? `${sp.tenSanPham} (${chiTietChon.join(" • ")})`
        : sp.tenSanPham;

      danhSachChiTiet.push({
        maSanPham: sp._id,
        tenSanPham: tenHienThi,
        hinhAnh: sp.hinhAnh,
        gia: giaBan,
        soLuong: soLuongMua,
        thanhTien,
        khauPhan: item.khauPhan || "",
        doCay: item.doCay || "",
        ghiChu: item.ghiChu || "",
      });
    }

    // Pha 2: Toàn bộ món đều hợp lệ & đủ kho -> tiến hành trừ tồn kho và tăng đã bán
    const sanPhamSapHet = [];
    for (const [idStr, tongSoLuongMua] of tongSoLuongTheoSp.entries()) {
      const sp = cacheSanPham.get(idStr);
      const tonConLai = Math.max(0, (sp.soLuongTon || 0) - tongSoLuongMua);
      await SanPham.findByIdAndUpdate(sp._id, {
        $inc: { daBan: tongSoLuongMua },
        $set: {
          soLuongTon: tonConLai,
          ...(tonConLai === 0 && sp.trangThai === "dang-ban" ? { trangThai: "het-hang" } : {}),
        },
      });
      if (tonConLai <= 10) {
        sanPhamSapHet.push({ tenSanPham: sp.tenSanPham, soLuongTon: tonConLai });
      }
    }

    const tongThanhToan = Math.max(0, tongTienMon + Number(phiVanChuyen) - Number(tienGiamGia));
    const maDon = taoMaDonHang();

    const donMoi = await DonHang.create({
      maDonHang: maDon,
      maNguoiDung,
      thongTinNguoiNhan,
      danhSachMon: danhSachChiTiet,
      tongTienMon,
      phiVanChuyen,
      maGiamGia,
      tienGiamGia,
      tongThanhToan,
      phuongThucThanhToan,
      trangThaiThanhToan: "chua-thanh-toan",
      trangThaiDonHang: "cho-xac-nhan",
    });

    // Tự động đồng bộ cờ "Món bán chạy" (banChay) cho Top 6 món bán nhiều nhất từ đơn hàng thật (khớp Top 6 Best Seller trang chủ)
    await this.dongBoTopBanChay();

    // Bắn thông báo Realtime qua Socket.IO tới phòng Quản trị (/admin) ngay lập tức
    phatThongBaoAdmin({
      loai: "don-hang",
      tieuDe: `Đơn hàng mới #${donMoi.maDonHang}`,
      noiDung: `${thongTinNguoiNhan?.hoTen || "Khách hàng"} vừa đặt ${danhSachChiTiet.length} món • ${dinhDangTien(tongThanhToan)}`,
      duongDan: `/admin/don-hang/chi-tiet/${donMoi._id}`,
      bieuTuong: "bell",
      mauSac: "warning",
      lamMoiDashboard: true,
      duLieuBoSung: { maDonHang: donMoi.maDonHang, tongThanhToan },
    });

    // Bắn thông báo đơn hàng mới & cảnh báo tồn kho thấp (nếu có) qua Bot Telegram
    telegramService.thongBaoDonHangMoi(donMoi).catch(() => {});
    if (sanPhamSapHet.length > 0) {
      telegramService.thongBaoCanhBaoTonKho(sanPhamSapHet).catch(() => {});
    }

    return donMoi;
  }

  /**
   * Đồng bộ cờ banChay cho đúng Top 6 món có lượt bán cao nhất (khớp giao diện Top 6 Best Seller trang chủ)
   */
  async dongBoTopBanChay() {
    try {
      const topBanChay = await SanPham.find({ daBan: { $gt: 0 }, trangThai: "dang-ban" })
        .sort({ daBan: -1, createdAt: -1 })
        .limit(6)
        .select("_id")
        .lean();
      const topIds = topBanChay.map((s) => s._id);
      await SanPham.updateMany({}, { $set: { banChay: false } });
      if (topIds.length > 0) {
        await SanPham.updateMany({ _id: { $in: topIds } }, { $set: { banChay: true } });
      }
    } catch {}
  }

  /**
   * Xóa đơn hàng (Chặn xóa đơn đã giao thành công; nếu đơn chưa hủy thì hoàn lại tồn kho trước khi xóa)
   */
  async xoa(id) {
    const don = await DonHang.findById(id);
    if (!don) {
      throw new Error("Không tìm thấy đơn hàng cần xóa!");
    }
    if (don.trangThaiDonHang === "da-giao") {
      throw new Error("Không thể xóa đơn hàng đã giao thành công để bảo toàn báo cáo doanh thu!");
    }
    if (don.trangThaiDonHang !== "da-huy") {
      for (const item of don.danhSachMon || []) {
        if (item.maSanPham) {
          const sp = await SanPham.findById(item.maSanPham);
          if (sp) {
            const tonMoi = (sp.soLuongTon || 0) + (item.soLuong || 0);
            const daBanMoi = Math.max(0, (sp.daBan || 0) - (item.soLuong || 0));
            await SanPham.findByIdAndUpdate(sp._id, {
              $set: {
                soLuongTon: tonMoi,
                daBan: daBanMoi,
                ...(sp.trangThai === "het-hang" && tonMoi > 0 ? { trangThai: "dang-ban" } : {}),
              },
            });
          }
        }
      }
      if (don.maGiamGia) {
        await KhuyenMai.updateOne(
          { maCode: don.maGiamGia, daSuDung: { $gt: 0 } },
          { $inc: { daSuDung: -1 } }
        ).catch(() => {});
      }
      await this.dongBoTopBanChay();
    }
    return await DonHang.findByIdAndDelete(id);
  }
}

module.exports = new DonHangService();
