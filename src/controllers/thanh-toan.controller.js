// Controller xử lý luồng thanh toán và tạo đơn hàng ChipChip
const donHangService = require("../services/don-hang.service");
const DonHang = require("../models/don-hang.model");
const KhuyenMai = require("../models/khuyen-mai.model");
const khuyenMaiService = require("../services/khuyen-mai.service");
const nguoiDungService = require("../services/nguoi-dung.service");
const SanPham = require("../models/san-pham.model");
const { THOI_GIAN_HUY_DON_MS } = require("../config/constants");
const { phatThongBaoAdmin } = require("../config/socket.config");
const { dinhDangTien } = require("../utils/dinh-dang.util");
const telegramService = require("../services/telegram.service");

class ThanhToanController {
  /**
   * Hiển thị giao diện trang thanh toán
   * GET /thanh-toan
   */
  async renderTrangThanhToan(req, res) {
    try {
      let nguoiDung = res.locals.nguoiDung || null;
      if (nguoiDung) {
        nguoiDung = await nguoiDungService.dongBoSoDiaChiNeuThieu(nguoiDung);
        res.locals.nguoiDung = nguoiDung;
      }
      await khuyenMaiService.dongBoTrangThaiHetHan();
      const homNay = new Date();
      const tatCaKhuyenMai = await KhuyenMai.find({
        trangThai: "hoat-dong",
        $or: [
          { ngayKetThuc: null },
          { ngayKetThuc: { $exists: false } },
          { ngayKetThuc: { $gte: homNay } },
        ],
      })
        .sort({ createdAt: -1 })
        .lean();

      const danhSachKhuyenMai = tatCaKhuyenMai.filter((km) => {
        if (km.ngayBatDau && new Date(km.ngayBatDau) > homNay) return false;
        if (km.soLuong && (km.daSuDung || 0) >= km.soLuong) return false;
        return true;
      });

      res.render("pages/thanh-toan/thanh-toan", {
        title: "Thanh toán đơn hàng",
        nguoiDung,
        danhSachKhuyenMai,
      });
    } catch (error) {
      console.error("[LỖI RENDER THANH TOÁN]:", error);
      res.status(500).send("Có lỗi xảy ra khi tải trang thanh toán");
    }
  }

  /**
   * Xử lý gửi đơn hàng (Submit form đặt hàng)
   * POST /thanh-toan
   */
  async xuLyDatHang(req, res) {
    try {
      const {
        hoTen,
        soDienThoai,
        email,
        diaChi,
        ghiChu,
        phuongThucThanhToan,
        danhSachMonJson,
        maGiamGia,
      } = req.body;

      const hoTenSach = String(hoTen || "").trim();
      const sdtSach = String(soDienThoai || "").trim();
      const diaChiSach = String(diaChi || "").trim();

      if (!hoTenSach) {
        return res.status(400).json({ thanhCong: false, thongBao: "Vui lòng nhập họ và tên người nhận!" });
      }
      if (!/^(0[3|5|7|8|9])[0-9]{8}$/.test(sdtSach)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: "Số điện thoại không hợp lệ! Vui lòng nhập đúng 10 số (bắt đầu bằng 03, 05, 07, 08, 09).",
        });
      }
      if (!diaChiSach) {
        return res.status(400).json({ thanhCong: false, thongBao: "Vui lòng nhập đầy đủ địa chỉ nhận hàng!" });
      }

      let danhSachMon = [];
      try {
        danhSachMon = JSON.parse(danhSachMonJson || "[]");
      } catch (err) {
        return res.status(400).json({ thanhCong: false, thongBao: "Dữ liệu giỏ hàng không hợp lệ" });
      }

      if (!danhSachMon || danhSachMon.length === 0) {
        return res.status(400).json({ thanhCong: false, thongBao: "Giỏ hàng của bạn đang trống" });
      }

      const danhSachMonChuanHoa = danhSachMon.map((item) => ({
        maSanPham: item.id || item.maSanPham,
        soLuong: Math.max(1, Number(item.soLuong) || 1),
        khauPhan: item.khauPhan ? String(item.khauPhan).trim() : "",
        doCay: item.doCay ? String(item.doCay).trim() : "",
        capDoCay: item.capDoCay || item.doCay || "",
        ghiChu: item.ghiChu ? String(item.ghiChu).trim() : "",
      }));

      // Kiểm tra tính tiền giảm giá thật từ Database (hỗ trợ chọn từ checkbox ở trang thanh toán, tối đa 1 mã hợp lệ)
      let tienGiamGia = 0;
      let maGiamGiaChuan = "";
      let voucherDaApDungId = null;
      const danhSachMa = [
        ...new Set(
          String(maGiamGia || "")
            .split(",")
            .map((m) => m.trim().toUpperCase())
            .filter(Boolean)
        ),
      ];

      if (danhSachMa.length > 0) {
        // Tính tổng tiền các món từ giá thật trong DB (bao gồm biến thể kích cỡ)
        let tongTienMon = 0;
        for (const item of danhSachMonChuanHoa) {
          const sp = await SanPham.findById(item.maSanPham);
          if (sp) {
            const gia = donHangService.tinhGiaThucTeMon(sp, item.khauPhan);
            tongTienMon += gia * item.soLuong;
          }
        }

        const homNay = new Date();
        for (const code of danhSachMa) {
          const voucher = await KhuyenMai.findOne({
            maCode: code,
            trangThai: "hoat-dong",
            $or: [
              { ngayKetThuc: null },
              { ngayKetThuc: { $exists: false } },
              { ngayKetThuc: { $gte: homNay } },
            ],
          });

          if (!voucher) continue;
          if (voucher.ngayBatDau && new Date(voucher.ngayBatDau) > homNay) continue;
          if (voucher.soLuong && (voucher.daSuDung || 0) >= voucher.soLuong) continue;

          if (tongTienMon >= (voucher.donHangToiThieu || 0)) {
            let giamChoMa = 0;
            if (voucher.loaiGiamGia === "phan-tram") {
              giamChoMa = Math.round((tongTienMon * voucher.giaTriGiam) / 100);
              if (voucher.giamToiDa > 0 && giamChoMa > voucher.giamToiDa) {
                giamChoMa = voucher.giamToiDa;
              }
            } else {
              giamChoMa = voucher.giaTriGiam;
            }

            tienGiamGia = Math.min(giamChoMa, tongTienMon);
            maGiamGiaChuan = voucher.maCode;
            voucherDaApDungId = voucher._id;
            // Mỗi đơn chỉ áp dụng tối đa 1 mã khuyến mãi
            break;
          }
        }
      }

      const donHangMoi = await donHangService.taoDonHang({
        maNguoiDung: res.locals.nguoiDung ? res.locals.nguoiDung._id : null,
        thongTinNguoiNhan: {
          hoTen: hoTenSach,
          soDienThoai: sdtSach,
          email: email ? String(email).trim() : "",
          diaChi: diaChiSach,
          ghiChu: ghiChu ? String(ghiChu).trim() : "",
        },
        danhSachMon: danhSachMonChuanHoa,
        phiVanChuyen: 15000,
        maGiamGia: maGiamGiaChuan,
        tienGiamGia,
        phuongThucThanhToan: phuongThucThanhToan || "tien-mat",
      });

      // Chỉ tăng lượt đã sử dụng của mã khi tạo đơn hàng thành công
      if (voucherDaApDungId) {
        await KhuyenMai.findByIdAndUpdate(voucherDaApDungId, { $inc: { daSuDung: 1 } });
      }

      // Set cookie cho phép khách tự hủy đơn trong thời gian quy định (THOI_GIAN_HUY_DON_MS)
      res.cookie(`huy_don_${donHangMoi.maDonHang}`, Date.now().toString(), {
        maxAge: THOI_GIAN_HUY_DON_MS,
        httpOnly: false,
      });

      // Xác định đường dẫn chuyển hướng tiếp theo
      let redirectUrl = `/thanh-toan/thanh-cong?maDonHang=${donHangMoi.maDonHang}`;
      if (phuongThucThanhToan === "payos") {
        redirectUrl = `/thanh-toan/vietqr?maDonHang=${donHangMoi.maDonHang}`;
      }

      return res.json({
        thanhCong: true,
        maDonHang: donHangMoi.maDonHang,
        phuongThucThanhToan: donHangMoi.phuongThucThanhToan,
        redirectUrl,
      });
    } catch (error) {
      console.error("[LỖI ĐẶT HÀNG]:", error);
      return res.status(400).json({
        thanhCong: false,
        thongBao: error.message || "Đặt hàng thất bại, vui lòng thử lại!",
      });
    }
  }

  /**
   * Cổng thanh toán VietQR Napas247
   * GET /thanh-toan/vietqr?maDonHang=...
   */
  async renderVietQR(req, res) {
    try {
      const { maDonHang } = req.query;
      const donHang = await DonHang.findOne({ maDonHang }).lean();
      if (!donHang) {
        return res.redirect("/");
      }
      if (donHang.trangThaiThanhToan === "da-thanh-toan") {
        return res.redirect(`/thanh-toan/thanh-cong?maDonHang=${donHang.maDonHang}`);
      }

      // Thông tin tài khoản ngân hàng OCB (Dùng Virtual Account SePay)
      const bankId = process.env.BANK_NAME || "OCB";
      const accountNo = process.env.BANK_ACCOUNT || "SEPCHIPCHIP";
      const accountName = process.env.BANK_ACCOUNT_NAME || "NGUYEN NHUT TAN";
      const noiDung = `CHIPCHIP ${donHang.maDonHang}`;

      // Tạo link mã QR động chuẩn VietQR
      const qrUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-compact2.png?amount=${donHang.tongThanhToan}&addInfo=${encodeURIComponent(noiDung)}&accountName=${encodeURIComponent(accountName)}`;

      res.render("pages/thanh-toan/vietqr", {
        title: "Cổng thanh toán VietQR - ChipChip",
        donHang,
        bankId,
        accountNo,
        accountName,
        noiDung,
        qrUrl,
      });
    } catch (error) {
      console.error("[LỖI RENDER VIETQR]:", error);
      res.redirect("/");
    }
  }

  /**
   * Xác nhận thanh toán thành công
   * POST /thanh-toan/xac-nhan
   */
  async xacNhanThanhToan(req, res) {
    try {
      const { maDonHang } = req.body;
      const donCheck = await DonHang.findOne({ maDonHang });
      if (!donCheck) {
        return res.status(404).json({ thanhCong: false, thongBao: "Không tìm thấy đơn hàng" });
      }
      if (donCheck.trangThaiDonHang === "da-huy") {
        return res.status(400).json({ thanhCong: false, thongBao: "Đơn hàng đã bị hủy, không thể xác nhận thanh toán" });
      }
      const donHang = await DonHang.findOneAndUpdate(
        { maDonHang },
        {
          trangThaiThanhToan: "da-thanh-toan",
          ...(donCheck.trangThaiDonHang === "cho-xac-nhan" ? { trangThaiDonHang: "da-xac-nhan" } : {}),
        },
        { returnDocument: "after" }
      );

      if (!donHang) {
        return res.status(404).json({ thanhCong: false, thongBao: "Không tìm thấy đơn hàng" });
      }

      phatThongBaoAdmin({
        loai: "don-hang",
        tieuDe: `Đã thanh toán đơn #${donHang.maDonHang}`,
        noiDung: `Khách hàng đã xác nhận thanh toán • ${dinhDangTien(donHang.tongThanhToan || 0)}`,
        duongDan: `/admin/don-hang/chi-tiet/${donHang._id}`,
        bieuTuong: "receipt",
        mauSac: "success",
        lamMoiDashboard: true,
        duLieuBoSung: { maDonHang: donHang.maDonHang, trangThaiThanhToan: "da-thanh-toan" },
      });
      telegramService.thongBaoThanhToanThanhCong(donHang, donHang.tongThanhToan, "Xác nhận chuyển khoản").catch(() => {});

      return res.json({ thanhCong: true, maDonHang: donHang.maDonHang });
    } catch (error) {
      console.error("[LỖI XÁC NHẬN THANH TOÁN]:", error);
      res.status(500).json({ thanhCong: false, thongBao: error.message });
    }
  }

  /**
   * Trang thông báo đặt hàng thành công
   * GET /thanh-toan/thanh-cong
   */
  async renderThanhCong(req, res) {
    try {
      const { maDonHang } = req.query;
      res.render("pages/thanh-toan/thanh-cong", {
        title: "Đặt hàng thành công",
        maDonHang: maDonHang || "CHIPCHIP",
      });
    } catch (error) {
      console.error("[LỖI TRANG THÀNH CÔNG]:", error);
      res.redirect("/");
    }
  }
    /**
   * API kiểm tra giao dịch tự động từ SePay (Polling)
   * GET /thanh-toan/kiem-tra/:maDonHang
   */
  async kiemTraThanhToan(req, res) {
    try {
      const { maDonHang } = req.params;

      // 1. Tìm đơn hàng trong database
      const donHang = await DonHang.findOne({ maDonHang });
      if (!donHang) {
        return res.status(404).json({ daThanhToan: false, thongBao: "Không tìm thấy đơn hàng" });
      }

      // Nếu đơn đã bị hủy -> không tự động hồi sinh trạng thái đơn
      if (donHang.trangThaiDonHang === "da-huy") {
        return res.json({ daThanhToan: false, thongBao: "Đơn hàng đã bị hủy" });
      }

      // Nếu đơn đã được xác nhận thanh toán rồi thì trả về true luôn
      if (donHang.trangThaiThanhToan === "da-thanh-toan") {
        return res.json({ daThanhToan: true, maDonHang: donHang.maDonHang });
      }

      // 2. Gọi SePay API lấy danh sách giao dịch gần nhất
      const apiKey = process.env.SEPAY_API_KEY;
      if (!apiKey) {
        return res.json({ daThanhToan: false, thongBao: "Chưa cấu hình SePay API Key" });
      }

      const response = await fetch("https://my.sepay.vn/userapi/transactions/list?limit=20", {
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
      });

      const data = await response.json();
      const transactions = data.transactions || [];

      // 3. Kiểm tra xem có giao dịch nào khớp mã đơn hàng và đủ tiền không
      const khopGiaoDich = transactions.find((gd) => {
        // Loại bỏ mọi ký tự đặc biệt (dấu gạch ngang, khoảng trắng...) trước khi so sánh
        const noiDungCK = (gd.transaction_content || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const soTienVao = parseFloat(gd.amount_in || 0);

        const cleanMaDon = maDonHang.toUpperCase().replace(/[^A-Z0-9]/g, "");
        const dungMaDon = noiDungCK.includes(cleanMaDon);
        const duTien = soTienVao >= donHang.tongThanhToan;

        return dungMaDon && duTien;
      });

      if (khopGiaoDich) {
        // Cập nhật trạng thái đơn hàng sang đã thanh toán (chỉ tự nâng sang da-xac-nhan nếu đang cho-xac-nhan)
        donHang.trangThaiThanhToan = "da-thanh-toan";
        if (donHang.trangThaiDonHang === "cho-xac-nhan") {
          donHang.trangThaiDonHang = "da-xac-nhan";
        }
        await donHang.save();

        phatThongBaoAdmin({
          loai: "don-hang",
          tieuDe: `SePay nhận tiền đơn #${donHang.maDonHang}`,
          noiDung: `Đã nhận ${dinhDangTien(Number(khopGiaoDich.amount_in) || donHang.tongThanhToan)} qua chuyển khoản VietQR`,
          duongDan: `/admin/don-hang/chi-tiet/${donHang._id}`,
          bieuTuong: "receipt",
          mauSac: "success",
          lamMoiDashboard: true,
          duLieuBoSung: { maDonHang: donHang.maDonHang, trangThaiThanhToan: "da-thanh-toan" },
        });
        telegramService
          .thongBaoThanhToanThanhCong(donHang, Number(khopGiaoDich.amount_in) || donHang.tongThanhToan, "VietQR / SePay tự động")
          .catch(() => {});

        console.log(`[SEPAY THÀNH CÔNG]: Đơn hàng ${maDonHang} đã được thanh toán ${khopGiaoDich.amount_in}đ`);
        return res.json({ daThanhToan: true, maDonHang: donHang.maDonHang });
      }

      return res.json({ daThanhToan: false });
    } catch (error) {
      console.error("[LỖI KIỂM TRA SEPAY]:", error);
      return res.status(500).json({ daThanhToan: false, error: error.message });
    }
  }
    /**
   * API Kiểm tra & Áp dụng mã giảm giá
   * POST /thanh-toan/ap-dung-ma
   */
  async kiemTraMaGiamGia(req, res) {
    try {
      const { maCode, tongTienMon } = req.body;
      if (!maCode) {
        return res.status(400).json({ hopLe: false, thongBao: "Vui lòng nhập mã giảm giá!" });
      }

      const voucher = await KhuyenMai.findOne({
        maCode: maCode.trim().toUpperCase(),
        trangThai: "hoat-dong",
      });

      if (!voucher) {
        return res.status(404).json({ hopLe: false, thongBao: "Mã giảm giá không tồn tại hoặc đã hết hạn!" });
      }

      // Kiểm tra hạn sử dụng & lượt sử dụng
      const homNay = new Date();
      if (voucher.ngayBatDau && new Date(voucher.ngayBatDau) > homNay) {
        return res.status(400).json({ hopLe: false, thongBao: "Mã giảm giá chưa đến ngày bắt đầu áp dụng!" });
      }
      if (voucher.ngayKetThuc && new Date(voucher.ngayKetThuc) < homNay) {
        return res.status(400).json({ hopLe: false, thongBao: "Mã giảm giá này đã hết hạn sử dụng!" });
      }
      if (voucher.soLuong > 0 && (voucher.daSuDung || 0) >= voucher.soLuong) {
        return res.status(400).json({ hopLe: false, thongBao: "Mã giảm giá đã hết lượt sử dụng!" });
      }

      // Kiểm tra đơn hàng tối thiểu
      const tongTien = Number(tongTienMon) || 0;
      if (voucher.donHangToiThieu > 0 && tongTien < voucher.donHangToiThieu) {
        return res.status(400).json({
          hopLe: false,
          thongBao: `Đơn hàng tối thiểu phải từ ${voucher.donHangToiThieu.toLocaleString("vi-VN")}đ để dùng mã này!`,
        });
      }

      // Tính số tiền giảm
      let tienGiam = 0;
      if (voucher.loaiGiamGia === "phan-tram") {
        tienGiam = Math.round((tongTien * voucher.giaTriGiam) / 100);
        if (voucher.giamToiDa > 0 && tienGiam > voucher.giamToiDa) {
          tienGiam = voucher.giamToiDa;
        }
      } else {
        tienGiam = voucher.giaTriGiam;
      }

      return res.json({
        hopLe: true,
        maCode: voucher.maCode,
        tienGiam,
        thongBao: `Áp dụng thành công! Bạn được giảm ${tienGiam.toLocaleString("vi-VN")}đ`,
      });
    } catch (error) {
      console.error("[LỖI ÁP DỤNG MÃ]:", error);
      return res.status(500).json({ hopLe: false, thongBao: error.message });
    }
  }
}

module.exports = new ThanhToanController();