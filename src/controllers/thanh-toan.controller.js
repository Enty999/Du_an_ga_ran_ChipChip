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

/**
 * Kiểm tra quyền sở hữu đơn hàng (chủ đơn hoặc admin/nhan-vien)
 */
const kiemTraQuyenSoHuuDon = (donHang, nguoiDung) => {
  if (!donHang || !nguoiDung || !nguoiDung._id) return false;
  if (nguoiDung.vaiTro === "admin" || nguoiDung.vaiTro === "nhan-vien") return true;
  const chuDonId = donHang.maNguoiDung?._id || donHang.maNguoiDung;
  if (!chuDonId) return false;
  return String(chuDonId) === String(nguoiDung._id);
};

/**
 * Đối soát giao dịch chuyển khoản thật qua SePay API
 * Trả về giao dịch khớp mã đơn + đủ tiền, hoặc null nếu chưa có tiền về
 */
const timGiaoDichSePayKhop = async (maDonHang, tongThanhToan) => {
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
};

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
        if (km.soLuong > 0 && (km.daSuDung || 0) >= km.soLuong) return false;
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

            let giamChoMa = 0;
            if (voucherGiuCho.loaiGiamGia === "phan-tram") {
              giamChoMa = Math.round((tongTienMon * voucherGiuCho.giaTriGiam) / 100);
              if (voucherGiuCho.giamToiDa > 0 && giamChoMa > voucherGiuCho.giamToiDa) {
                giamChoMa = voucherGiuCho.giamToiDa;
              }
            } else {
              giamChoMa = voucherGiuCho.giaTriGiam;
            }

            tienGiamGia = Math.min(giamChoMa, tongTienMon);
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
      const donHang = await DonHang.findOne({ maDonHang }).lean();
      if (!donHang) {
        return res.redirect("/");
      }
      if (!kiemTraQuyenSoHuuDon(donHang, res.locals.nguoiDung)) {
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
      const donCheck = await DonHang.findOne({ maDonHang });
      if (!donCheck) {
        return res.status(404).json({ thanhCong: false, thongBao: "Không tìm thấy đơn hàng" });
      }
      if (!kiemTraQuyenSoHuuDon(donCheck, res.locals.nguoiDung)) {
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
      const { thieuCauHinh, giaoDich: khopGiaoDich } = await timGiaoDichSePayKhop(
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

      const donHang = await DonHang.findOneAndUpdate(
        {
          _id: donCheck._id,
          trangThaiDonHang: { $ne: "da-huy" },
          trangThaiThanhToan: { $ne: "da-thanh-toan" },
        },
        {
          $set: {
            trangThaiThanhToan: "da-thanh-toan",
            ...(donCheck.trangThaiDonHang === "cho-xac-nhan" ? { trangThaiDonHang: "da-xac-nhan" } : {}),
          },
        },
        { returnDocument: "after" }
      );

      if (!donHang) {
        const donMoiNhat = await DonHang.findOne({ maDonHang });
        if (donMoiNhat?.trangThaiDonHang === "da-huy") {
          return res.status(409).json({
            thanhCong: false,
            daHuy: true,
            thongBao: "Đơn hàng đã bị hủy, không thể xác nhận thanh toán",
          });
        }
        if (donMoiNhat?.trangThaiThanhToan === "da-thanh-toan") {
          return res.json({ thanhCong: true, daThanhToan: true, maDonHang });
        }
        return res.status(404).json({ thanhCong: false, thongBao: "Không tìm thấy đơn hàng" });
      }

      const soTienNhan = Number(khopGiaoDich.amount_in) || donHang.tongThanhToan;
      phatThongBaoAdmin({
        loai: "don-hang",
        tieuDe: `Đã thanh toán đơn #${donHang.maDonHang}`,
        noiDung: `SePay xác nhận đã nhận ${dinhDangTien(soTienNhan)} qua chuyển khoản VietQR`,
        duongDan: `/admin/don-hang/chi-tiet/${donHang._id}`,
        bieuTuong: "receipt",
        mauSac: "success",
        lamMoiDashboard: true,
        duLieuBoSung: { maDonHang: donHang.maDonHang, trangThaiThanhToan: "da-thanh-toan" },
      });
      telegramService.thongBaoThanhToanThanhCong(donHang, soTienNhan, "VietQR / SePay xác nhận").catch(() => {});

      return res.json({ thanhCong: true, daThanhToan: true, maDonHang: donHang.maDonHang });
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
      const donHang = await DonHang.findOne({ maDonHang });
      if (!donHang) {
        return res.status(404).json({ daThanhToan: false, thongBao: "Không tìm thấy đơn hàng" });
      }
      if (!kiemTraQuyenSoHuuDon(donHang, res.locals.nguoiDung)) {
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
      const { thieuCauHinh, giaoDich: khopGiaoDich } = await timGiaoDichSePayKhop(
        maDonHang,
        donHang.tongThanhToan
      );
      if (thieuCauHinh) {
        return res.json({ daThanhToan: false, thongBao: "Chưa cấu hình SePay API Key" });
      }

      if (khopGiaoDich) {
        // Cập nhật nguyên tử (atomic) để tránh gửi thông báo trùng khi nhiều request polling chạy song song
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
            return res.status(409).json({ daThanhToan: false, daHuy: true, thongBao: "Đơn hàng đã bị hủy" });
          }
          if (donMoiNhat?.trangThaiThanhToan === "da-thanh-toan") {
            return res.json({ daThanhToan: true, maDonHang: donMoiNhat.maDonHang });
          }
          return res.json({ daThanhToan: false });
        }

        const soTienNhan = Number(khopGiaoDich.amount_in) || donCapNhat.tongThanhToan;
        phatThongBaoAdmin({
          loai: "don-hang",
          tieuDe: `SePay nhận tiền đơn #${donCapNhat.maDonHang}`,
          noiDung: `Đã nhận ${dinhDangTien(soTienNhan)} qua chuyển khoản VietQR`,
          duongDan: `/admin/don-hang/chi-tiet/${donCapNhat._id}`,
          bieuTuong: "receipt",
          mauSac: "success",
          lamMoiDashboard: true,
          duLieuBoSung: { maDonHang: donCapNhat.maDonHang, trangThaiThanhToan: "da-thanh-toan" },
        });
        telegramService
          .thongBaoThanhToanThanhCong(donCapNhat, soTienNhan, "VietQR / SePay tự động")
          .catch(() => {});

        console.log(`[SEPAY THÀNH CÔNG]: Đơn hàng ${maDonHang} đã được thanh toán ${khopGiaoDich.amount_in}đ`);
        return res.json({ daThanhToan: true, maDonHang: donCapNhat.maDonHang });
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