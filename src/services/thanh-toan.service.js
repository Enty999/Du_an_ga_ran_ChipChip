// Service Thanh Toán: Xử lý đối soát SePay, xác nhận thanh toán atomic & khuyến mãi áp dụng
const DonHang = require("../models/don-hang.model");
const KhuyenMai = require("../models/khuyen-mai.model");
const SanPham = require("../models/san-pham.model");
const donHangService = require("./don-hang.service");
const khuyenMaiService = require("./khuyen-mai.service");
const telegramService = require("./telegram.service");
const { phatThongBaoAdmin } = require("../config/socket.config");
const { dinhDangTien } = require("../utils/dinh-dang.util");

class ThanhToanService {
  /**
   * Kiểm tra quyền sở hữu đơn hàng (chủ đơn hoặc admin/nhan-vien)
   */
  kiemTraQuyenSoHuuDon(donHang, nguoiDung) {
    if (!donHang || !nguoiDung || !nguoiDung._id) return false;
    if (nguoiDung.vaiTro === "admin" || nguoiDung.vaiTro === "nhan-vien") return true;
    const chuDonId = donHang.maNguoiDung?._id || donHang.maNguoiDung;
    if (!chuDonId) return false;
    return String(chuDonId) === String(nguoiDung._id);
  }

  /**
   * Lấy danh sách mã khuyến mãi đang hoạt động, đã tới ngày bắt đầu & còn lượt sử dụng
   */
  async layDanhSachKhuyenMaiHieuLuc() {
    await khuyenMaiService.dongBoTrangThaiHetHan();
    const homNay = new Date();
    const tatCa = await KhuyenMai.find({
      trangThai: "hoat-dong",
      $or: [
        { ngayKetThuc: null },
        { ngayKetThuc: { $exists: false } },
        { ngayKetThuc: { $gte: homNay } },
      ],
    })
      .sort({ createdAt: -1 })
      .lean();

    return tatCa.filter((km) => {
      if (km.ngayBatDau && new Date(km.ngayBatDau) > homNay) return false;
      if (km.soLuong > 0 && (km.daSuDung || 0) >= km.soLuong) return false;
      return true;
    });
  }

  /** Tổng tiền món theo giá thật trong DB */
  async tinhTongTienMonTuDb(danhSachMon) {
    let tongTienMon = 0;
    for (const item of danhSachMon) {
      const sp = await SanPham.findById(item.maSanPham);
      if (sp) {
        const gia = donHangService.tinhGiaThucTeMon(sp, item.khauPhan);
        tongTienMon += gia * item.soLuong;
      }
    }
    return tongTienMon;
  }

  /** Tìm voucher đang hoạt động chưa hết hạn theo mã */
  async timVoucherConHan(maCode) {
    const homNay = new Date();
    return KhuyenMai.findOne({
      maCode,
      trangThai: "hoat-dong",
      $or: [
        { ngayKetThuc: null },
        { ngayKetThuc: { $exists: false } },
        { ngayKetThuc: { $gte: homNay } },
      ],
    });
  }

  /** Tìm voucher hoạt động theo mã (chưa kiểm tra hạn) */
  async timVoucherHoatDong(maCode) {
    return KhuyenMai.findOne({ maCode, trangThai: "hoat-dong" });
  }

  async timDonHangLean(maDonHang) {
    return DonHang.findOne({ maDonHang }).lean();
  }

  async timDonHang(maDonHang) {
    return DonHang.findOne({ maDonHang });
  }

  /**
   * Tính số tiền giảm giá cho 1 voucher dựa trên tổng tiền món
   */
  tinhTienGiamVoucher(voucher, tongTienMon) {
    const tongTien = Number(tongTienMon) || 0;
    let tienGiam = 0;
    if (voucher.loaiGiamGia === "phan-tram") {
      tienGiam = Math.round((tongTien * voucher.giaTriGiam) / 100);
      if (voucher.giamToiDa > 0 && tienGiam > voucher.giamToiDa) {
        tienGiam = voucher.giamToiDa;
      }
    } else {
      tienGiam = voucher.giaTriGiam;
    }
    return Math.min(tienGiam, tongTien);
  }

  /**
   * Đối soát giao dịch chuyển khoản thật qua SePay API
   */
  async timGiaoDichSePayKhop(maDonHang, tongThanhToan) {
    const apiKey = process.env.SEPAY_API_KEY;
    if (!apiKey) {
      return { thieuCauHinh: true, giaoDich: null };
    }

    const response = await fetch("https://my.sepay.vn/userapi/transactions/list?limit=20", {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(`Không thể kết nối SePay API (HTTP ${response.status})`);
    }

    const data = await response.json();
    const transactions = Array.isArray(data?.transactions) ? data.transactions : [];
    const cleanMaDon = String(maDonHang || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

    const khopGiaoDich = transactions.find((gd) => {
      const noiDungCK = String(gd.transaction_content || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const soTienVao = parseFloat(gd.amount_in || 0);
      return cleanMaDon && noiDungCK.includes(cleanMaDon) && soTienVao >= Number(tongThanhToan || 0);
    });

    return { thieuCauHinh: false, giaoDich: khopGiaoDich || null };
  }

  /**
   * Đánh dấu đơn hàng đã thanh toán nguyên tử (atomic) và phát thông báo Realtime + Telegram
   */
  async xacNhanThanhToanAtomic(donHang, khopGiaoDich, { tieuDeThongBao, nguonTelegram }) {
    const donCapNhat = await DonHang.findOneAndUpdate(
      {
        _id: donHang._id,
        trangThaiDonHang: { $ne: "da-huy" },
        trangThaiThanhToan: { $ne: "da-thanh-toan" },
      },
      {
        $set: {
          trangThaiThanhToan: "da-thanh-toan",
          ...(donHang.trangThaiDonHang === "cho-xac-nhan" ? { trangThaiDonHang: "da-xac-nhan" } : {}),
        },
      },
      { returnDocument: "after" }
    );

    if (!donCapNhat) {
      const donMoiNhat = await DonHang.findById(donHang._id);
      if (donMoiNhat?.trangThaiDonHang === "da-huy") {
        return { trangThai: "da-huy", donHang: donMoiNhat };
      }
      if (donMoiNhat?.trangThaiThanhToan === "da-thanh-toan") {
        return { trangThai: "da-thanh-toan-truoc-do", donHang: donMoiNhat };
      }
      return { trangThai: "khong-tim-thay", donHang: null };
    }

    const soTienNhan = Number(khopGiaoDich?.amount_in) || donCapNhat.tongThanhToan;
    phatThongBaoAdmin({
      loai: "don-hang",
      tieuDe: tieuDeThongBao || `Đã thanh toán đơn #${donCapNhat.maDonHang}`,
      noiDung: `SePay xác nhận đã nhận ${dinhDangTien(soTienNhan)} qua chuyển khoản VietQR`,
      duongDan: `/admin/don-hang/chi-tiet/${donCapNhat._id}`,
      bieuTuong: "receipt",
      mauSac: "success",
      lamMoiDashboard: true,
      duLieuBoSung: { maDonHang: donCapNhat.maDonHang, trangThaiThanhToan: "da-thanh-toan" },
    });
    telegramService
      .thongBaoThanhToanThanhCong(donCapNhat, soTienNhan, nguonTelegram || "VietQR / SePay")
      .catch(() => {});

    return { trangThai: "thanh-cong", donHang: donCapNhat, soTienNhan };
  }
}

module.exports = new ThanhToanService();
