// Controller xử lý luồng thanh toán và tạo đơn hàng ChipChip
const donHangService = require("../services/don-hang.service");
const khuyenMaiService = require("../services/khuyen-mai.service");
const nguoiDungService = require("../services/nguoi-dung.service");
const thanhToanService = require("../services/thanh-toan.service");
const { THOI_GIAN_HUY_DON_MS } = require("../config/constants");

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
      const danhSachKhuyenMai = await thanhToanService.layDanhSachKhuyenMaiHieuLuc();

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

      // Kiểm tra tính tiền giảm giá thật từ Database (giữ chỗ atomic để chống vượt trần soLuong khi đặt hàng đồng thời)
      let tienGiamGia = 0;
      let maGiamGiaChuan = "";
      let daGiuChoVoucher = false;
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
        const tongTienMon = await thanhToanService.tinhTongTienMonTuDb(danhSachMonChuanHoa);

        const homNay = new Date();
        for (const code of danhSachMa) {
          const voucher = await thanhToanService.timVoucherConHan(code);

          if (!voucher) continue;
          if (voucher.ngayBatDau && new Date(voucher.ngayBatDau) > homNay) continue;
          if (voucher.soLuong > 0 && (voucher.daSuDung || 0) >= voucher.soLuong) continue;

          if (tongTienMon >= (voucher.donHangToiThieu || 0)) {
            // Giữ lượt nguyên tử trước khi tạo đơn để chặn race condition vượt trần soLuong
            const voucherGiuCho = await khuyenMaiService.giuLuotSuDung(voucher._id);
            if (!voucherGiuCho) {
              return res.status(400).json({
                thanhCong: false,
                thongBao: `Mã giảm giá "${voucher.maCode}" đã hết lượt sử dụng hoặc hết hạn, vui lòng chọn mã khác!`,
              });
            }

            tienGiamGia = thanhToanService.tinhTienGiamVoucher(voucherGiuCho, tongTienMon);
            maGiamGiaChuan = voucherGiuCho.maCode;
            daGiuChoVoucher = true;
            // Mỗi đơn chỉ áp dụng tối đa 1 mã khuyến mãi
            break;
          }
        }
      }

      let donHangMoi;
      try {
        donHangMoi = await donHangService.taoDonHang({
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
      } catch (errTaoDon) {
        // Nếu tạo đơn thất bại sau khi đã giữ chỗ voucher -> hoàn lượt ngay lập tức
        if (daGiuChoVoucher && maGiamGiaChuan) {
          await khuyenMaiService.hoanLuotSuDung(maGiamGiaChuan).catch(() => {});
        }
        throw errTaoDon;
      }

      // Set cookie tham khảo (server đã xác thực hủy đơn trực tiếp từ DB)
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
      if (!maDonHang) {
        return res.redirect("/");
      }
      const donHang = await thanhToanService.timDonHangLean(maDonHang);
      if (!donHang) {
        return res.redirect("/");
      }
      if (!thanhToanService.kiemTraQuyenSoHuuDon(donHang, res.locals.nguoiDung)) {
        return res.status(403).render("pages/auth/khong-co-quyen", {
          title: "Không có quyền truy cập",
          message: "Bạn không có quyền xem thông tin thanh toán của đơn hàng này.",
        });
      }
      if (donHang.trangThaiDonHang === "da-huy") {
        return res.redirect("/tai-khoan/don-hang");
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
   * Xác nhận thanh toán thành công (bắt buộc kiểm tra chủ đơn & đối soát giao dịch thật qua SePay)
   * POST /thanh-toan/xac-nhan
   */
  async xacNhanThanhToan(req, res) {
    try {
      const maDonHang = String(req.body?.maDonHang || "").trim();
      if (!maDonHang) {
        return res.status(400).json({ thanhCong: false, thongBao: "Thiếu mã đơn hàng!" });
      }
      const donCheck = await thanhToanService.timDonHang(maDonHang);
      if (!donCheck) {
        return res.status(404).json({ thanhCong: false, thongBao: "Không tìm thấy đơn hàng" });
      }
      if (!thanhToanService.kiemTraQuyenSoHuuDon(donCheck, res.locals.nguoiDung)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: "Bạn không có quyền xác nhận thanh toán cho đơn hàng này!",
        });
      }
      if (donCheck.trangThaiDonHang === "da-huy") {
        return res.status(409).json({
          thanhCong: false,
          daHuy: true,
          thongBao: "Đơn hàng đã bị hủy, không thể xác nhận thanh toán",
        });
      }
      if (donCheck.trangThaiThanhToan === "da-thanh-toan") {
        return res.json({ thanhCong: true, daThanhToan: true, maDonHang: donCheck.maDonHang });
      }

      // Bắt buộc đối soát giao dịch thật từ SePay trước khi đánh dấu đã thanh toán
      const { thieuCauHinh, giaoDich: khopGiaoDich } = await thanhToanService.timGiaoDichSePayKhop(
        donCheck.maDonHang,
        donCheck.tongThanhToan
      );
      if (thieuCauHinh) {
        return res.status(503).json({
          thanhCong: false,
          daThanhToan: false,
          thongBao: "Hệ thống chưa cấu hình cổng đối soát SePay, không thể tự xác nhận thanh toán!",
        });
      }
      if (!khopGiaoDich) {
        return res.status(400).json({
          thanhCong: false,
          daThanhToan: false,
          thongBao: "Hệ thống chưa ghi nhận giao dịch chuyển khoản đủ tiền cho đơn hàng này. Vui lòng đợi vài giây rồi thử lại!",
        });
      }

      const ketQua = await thanhToanService.xacNhanThanhToanAtomic(donCheck, khopGiaoDich, {
        tieuDeThongBao: `Đã thanh toán đơn #${donCheck.maDonHang}`,
        nguonTelegram: "VietQR / SePay xác nhận",
      });
      if (ketQua.trangThai === "da-huy") {
        return res.status(409).json({
          thanhCong: false,
          daHuy: true,
          thongBao: "Đơn hàng đã bị hủy, không thể xác nhận thanh toán",
        });
      }
      if (ketQua.trangThai === "khong-tim-thay") {
        return res.status(404).json({ thanhCong: false, thongBao: "Không tìm thấy đơn hàng" });
      }

      return res.json({ thanhCong: true, daThanhToan: true, maDonHang: ketQua.donHang.maDonHang });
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

      // 1. Tìm đơn hàng trong database & kiểm tra quyền sở hữu
      const donHang = await thanhToanService.timDonHang(maDonHang);
      if (!donHang) {
        return res.status(404).json({ daThanhToan: false, thongBao: "Không tìm thấy đơn hàng" });
      }
      if (!thanhToanService.kiemTraQuyenSoHuuDon(donHang, res.locals.nguoiDung)) {
        return res.status(403).json({ daThanhToan: false, thongBao: "Bạn không có quyền kiểm tra đơn hàng này!" });
      }

      // Nếu đơn đã bị hủy -> trả HTTP 409 kèm daHuy: true để trang VietQR dừng polling ngay
      if (donHang.trangThaiDonHang === "da-huy") {
        return res.status(409).json({
          daThanhToan: false,
          daHuy: true,
          thongBao: "Đơn hàng đã bị hủy!",
        });
      }

      // Nếu đơn đã được xác nhận thanh toán rồi thì trả về true luôn
      if (donHang.trangThaiThanhToan === "da-thanh-toan") {
        return res.json({ daThanhToan: true, maDonHang: donHang.maDonHang });
      }

      // 2. Gọi SePay API đối soát giao dịch khớp mã đơn & đủ tiền
      const { thieuCauHinh, giaoDich: khopGiaoDich } = await thanhToanService.timGiaoDichSePayKhop(
        maDonHang,
        donHang.tongThanhToan
      );
      if (thieuCauHinh) {
        return res.json({ daThanhToan: false, thongBao: "Chưa cấu hình SePay API Key" });
      }

      if (khopGiaoDich) {
        const ketQua = await thanhToanService.xacNhanThanhToanAtomic(donHang, khopGiaoDich, {
          tieuDeThongBao: `SePay nhận tiền đơn #${donHang.maDonHang}`,
          nguonTelegram: "VietQR / SePay tự động",
        });
        if (ketQua.trangThai === "da-huy") {
          return res.status(409).json({ daThanhToan: false, daHuy: true, thongBao: "Đơn hàng đã bị hủy" });
        }
        if (ketQua.trangThai === "khong-tim-thay") {
          return res.json({ daThanhToan: false });
        }
        return res.json({ daThanhToan: true, maDonHang: ketQua.donHang.maDonHang });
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

      const voucher = await thanhToanService.timVoucherHoatDong(maCode.trim().toUpperCase());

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

      const tienGiam = thanhToanService.tinhTienGiamVoucher(voucher, tongTien);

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