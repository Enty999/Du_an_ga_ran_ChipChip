// Controller Tài Khoản: Quản lý thông tin cá nhân, đổi mật khẩu và đơn hàng của khách hàng
const NguoiDung = require("../models/nguoi-dung.model");
const nguoiDungService = require("../services/nguoi-dung.service");
const donHangService = require("../services/don-hang.service");
const { dinhDangTien, dinhDangNgay } = require("../utils/dinh-dang.util");
const { THOI_GIAN_HUY_DON_MS } = require("../config/constants");
const bcrypt = require("bcryptjs");

/**
 * [GET] /tai-khoan -> Hiển thị trang thông tin cá nhân & giao hàng
 */
const trangThongTin = async (req, res) => {
  if (res.locals.nguoiDung) {
    res.locals.nguoiDung = await nguoiDungService.dongBoSoDiaChiNeuThieu(res.locals.nguoiDung);
  }
  res.render("pages/tai-khoan/thong-tin", {
    title: "Thông tin tài khoản",
    message: req.query.message || null,
  });
};

/**
 * [POST] /tai-khoan/cap-nhat -> Xử lý lưu thông tin giao hàng cá nhân
 */
const xuLiCapNhat = async (req, res) => {
  try {
    const { hoTen, SDT, diaChi, ghiChuGiaoHang } = req.body;
    const userId = res.locals.nguoiDung._id;
    const errors = [];

    if (!hoTen || !hoTen.trim()) {
      errors.push("Họ và tên không được để trống!");
    }
    const dinhDangSDT = /^(0[3|5|7|8|9])[0-9]{8}$/;
    if (!SDT || !dinhDangSDT.test(SDT.trim())) {
      errors.push("Số điện thoại không hợp lệ! Vui lòng nhập đúng 10 số (bắt đầu bằng 03, 05, 07, 08, 09).");
    }

    if (errors.length > 0) {
      return res.render("pages/tai-khoan/thong-tin", {
        title: "Thông tin tài khoản",
        errors,
      });
    }

    const nguoiDungCapNhat = await NguoiDung.findById(userId).select("-password");
    if (!nguoiDungCapNhat) {
      return res.redirect("/auth/dang-nhap");
    }

    const hoTenSach = hoTen.trim();
    const sdtSach = SDT ? SDT.trim() : "";
    nguoiDungCapNhat.hoTen = hoTenSach;
    nguoiDungCapNhat.SDT = sdtSach;
    nguoiDungCapNhat.ghiChuGiaoHang = ghiChuGiaoHang ? ghiChuGiaoHang.trim() : "";
    if (diaChi !== undefined) {
      nguoiDungCapNhat.diaChi = diaChi ? diaChi.trim() : "";
    }

    // Đồng bộ 2 chiều vào địa chỉ mặc định trong Sổ địa chỉ (soDiaChi)
    if (!Array.isArray(nguoiDungCapNhat.soDiaChi)) {
      nguoiDungCapNhat.soDiaChi = [];
    }
    const dcSach = (nguoiDungCapNhat.diaChi || "").trim();
    if (nguoiDungCapNhat.soDiaChi.length === 0 && dcSach) {
      nguoiDungCapNhat.soDiaChi.push({
        hoTen: hoTenSach,
        soDienThoai: sdtSach,
        diaChiChiTiet: dcSach,
        diaChiDayDu: dcSach,
        macDinh: true,
      });
    } else if (nguoiDungCapNhat.soDiaChi.length > 0) {
      const dcMacDinh =
        nguoiDungCapNhat.soDiaChi.find((d) => d.macDinh) || nguoiDungCapNhat.soDiaChi[0];
      if (dcMacDinh) {
        dcMacDinh.hoTen = hoTenSach;
        if (sdtSach) dcMacDinh.soDienThoai = sdtSach;
        if (diaChi !== undefined && dcSach) {
          dcMacDinh.diaChiDayDu = dcSach;
          if (!dcMacDinh.tinhThanhTen) dcMacDinh.diaChiChiTiet = dcSach;
        }
      }
    }

    await nguoiDungCapNhat.save();
    res.locals.nguoiDung = nguoiDungCapNhat;

    res.render("pages/tai-khoan/thong-tin", {
      title: "Thông tin tài khoản",
      message: "Cập nhật thông tin nhận hàng thành công!",
    });
  } catch (error) {
    res.status(500).render("pages/tai-khoan/thong-tin", {
      title: "Thông tin tài khoản",
      errors: ["Đã có lỗi xảy ra: " + error.message],
    });
  }
};

/**
 * [GET] /tai-khoan/don-hang -> Hiển thị lịch sử đơn hàng của khách
 */
const trangDonHang = async (req, res) => {
  try {
    const nguoiDungId = res.locals.nguoiDung._id;
    const ketQua = await donHangService.layDanhSach({
      maNguoiDung: nguoiDungId,
      gioiHan: 50,
    });

    const now = Date.now();
    const donHangList = (ketQua.danhSach || []).map((don) => {
      const daTroiQua = now - new Date(don.createdAt).getTime();
      // Xác thực hoàn toàn từ dữ liệu server (createdAt), không phụ thuộc cookie trình duyệt
      // Nếu đơn đã thanh toán VietQR, khi hủy hệ thống sẽ tự đánh dấu "hoan-tien" để cửa hàng hoàn tiền
      const coTheHuy =
        don.trangThaiDonHang === "cho-xac-nhan" &&
        daTroiQua >= 0 &&
        daTroiQua < THOI_GIAN_HUY_DON_MS;
      const thoiGianConLaiGiay = coTheHuy
        ? Math.max(1, Math.ceil((THOI_GIAN_HUY_DON_MS - daTroiQua) / 1000))
        : 0;
      return {
        ...don,
        coTheHuy,
        thoiGianConLaiGiay,
      };
    });

    const nhanThoiGianHuy =
      THOI_GIAN_HUY_DON_MS >= 60 * 1000
        ? `${Math.round(THOI_GIAN_HUY_DON_MS / (60 * 1000))} phút`
        : `${Math.round(THOI_GIAN_HUY_DON_MS / 1000)} giây`;

    res.render("pages/tai-khoan/don-hang", {
      title: "Đơn hàng của tôi",
      donHangList,
      nhanThoiGianHuy,
      dinhDangTien,
      dinhDangNgay,
    });
  } catch (error) {
    console.error("Lỗi tải lịch sử đơn hàng:", error);
    res.render("pages/tai-khoan/don-hang", {
      title: "Đơn hàng của tôi",
      donHangList: [],
      dinhDangTien,
      dinhDangNgay,
    });
  }
};

/**
 * [GET] /tai-khoan/doi-mat-khau -> Hiển thị trang đổi mật khẩu
 */
const trangDoiMatKhau = (req, res) => {
  res.render("pages/tai-khoan/doi-mat-khau", {
    title: "Đổi mật khẩu",
  });
};

/**
 * [POST] /tai-khoan/doi-mat-khau -> Xử lý đổi mật khẩu tài khoản
 */
const doiMatKhau = async (req, res) => {
  try {
    const { matKhauHienTai, matKhauMoi, xacNhanMatKhauMoi } = req.body;
    const userId = res.locals.nguoiDung._id;
    const errors = [];

    // 1. Kiểm tra không để trống
    if (!matKhauHienTai || !matKhauMoi || !xacNhanMatKhauMoi) {
      errors.push("Vui lòng nhập đầy đủ tất cả các trường mật khẩu!");
    }

    // 2. Mật khẩu mới tối thiểu 6 ký tự
    if (matKhauMoi && matKhauMoi.length < 6) {
      errors.push("Mật khẩu mới phải có ít nhất 6 ký tự!");
    }

    // 3. Mật khẩu mới và xác nhận phải trùng nhau
    if (matKhauMoi !== xacNhanMatKhauMoi) {
      errors.push("Xác nhận mật khẩu mới không trùng khớp!");
    }

    // 4. Mật khẩu mới không được trùng mật khẩu cũ
    if (matKhauHienTai && matKhauMoi && matKhauHienTai === matKhauMoi) {
      errors.push("Mật khẩu mới không được trùng với mật khẩu hiện tại!");
    }

    if (errors.length > 0) {
      return res.render("pages/tai-khoan/doi-mat-khau", {
        title: "Đổi mật khẩu",
        errors,
      });
    }

    // 5. Tìm người dùng trong DB
    const nguoiDung = await NguoiDung.findById(userId);
    if (!nguoiDung) {
      return res.redirect("/auth/dang-nhap");
    }

    // 6. Kiểm tra mật khẩu hiện tại
    const matKhauChinhXac = await bcrypt.compare(matKhauHienTai, nguoiDung.password);
    if (!matKhauChinhXac) {
      return res.render("pages/tai-khoan/doi-mat-khau", {
        title: "Đổi mật khẩu",
        errors: ["Mật khẩu hiện tại không chính xác!"],
      });
    }

    // 7. Cập nhật mật khẩu mới và lưu lại
    nguoiDung.password = matKhauMoi;
    await nguoiDung.save();

    res.render("pages/tai-khoan/doi-mat-khau", {
      title: "Đổi mật khẩu",
      message: "Đổi mật khẩu thành công! Mật khẩu mới đã có hiệu lực.",
    });
  } catch (error) {
    res.status(500).render("pages/tai-khoan/doi-mat-khau", {
      title: "Đổi mật khẩu",
      errors: ["Lỗi server: " + error.message],
    });
  }
};

/**
 * [POST] /tai-khoan/don-hang/:id/huy -> Khách hàng tự hủy đơn trong thời gian cho phép
 */
const huyDonHang = async (req, res) => {
  try {
    const userId = res.locals.nguoiDung._id;
    const { id } = req.params;
    const lyDoHuy = (req.body.lyDoHuy || "").trim() || "Khách hàng tự hủy đơn";

    const donHang = await donHangService.layTheoId(id);
    if (!donHang || String(donHang.maNguoiDung?._id || donHang.maNguoiDung) !== String(userId)) {
      return res.status(404).json({ thanhCong: false, thongBao: "Không tìm thấy đơn hàng!" });
    }

    if (donHang.trangThaiDonHang !== "cho-xac-nhan") {
      return res.status(400).json({ thanhCong: false, thongBao: "Đơn hàng đã được xác nhận, không thể hủy!" });
    }

    // Xác thực thời gian hủy hoàn toàn từ dữ liệu server (createdAt), không phụ thuộc cookie trình duyệt
    const daTroiQua = Date.now() - new Date(donHang.createdAt).getTime();
    if (daTroiQua > THOI_GIAN_HUY_DON_MS) {
      return res.status(400).json({
        thanhCong: false,
        thongBao: "Đã quá thời gian cho phép hủy đơn!",
      });
    }

    const daThanhToanTruoc = donHang.trangThaiThanhToan === "da-thanh-toan";
    const donSauHuy = await donHangService.capNhatTrangThai(id, {
      trangThaiDonHang: "da-huy",
      lyDoHuy,
      nguonCapNhat: daThanhToanTruoc ? "Khách hàng tự hủy (Cần hoàn tiền VietQR)" : "Khách hàng tự hủy",
    });

    res.clearCookie(`huy_don_${donHang.maDonHang}`);
    return res.json({
      thanhCong: true,
      canHoanTien: Boolean(daThanhToanTruoc && donSauHuy?.trangThaiThanhToan === "hoan-tien"),
      thongBao: daThanhToanTruoc
        ? "Hủy đơn hàng thành công! Hệ thống đã ghi nhận yêu cầu hoàn tiền cho đơn đã thanh toán."
        : "Hủy đơn hàng thành công!",
    });
  } catch (error) {
    console.error("[LỖI HỦY ĐƠN]:", error);
    return res.status(500).json({ thanhCong: false, thongBao: "Có lỗi xảy ra khi hủy đơn!" });
  }
};

const laYeuCauJson = (req) =>
  req.xhr ||
  req.is("application/json") ||
  (req.headers.accept && req.headers.accept.includes("application/json"));

/**
 * [POST] /tai-khoan/so-dia-chi -> Thêm địa chỉ mới vào sổ địa chỉ
 */
const themDiaChi = async (req, res) => {
  try {
    const userId = res.locals.nguoiDung._id;
    const {
      hoTen = "",
      soDienThoai = "",
      tinhThanhCode = "",
      tinhThanhTen = "",
      quanHuyenCode = "",
      quanHuyenTen = "",
      phuongXaCode = "",
      phuongXaTen = "",
      diaChiChiTiet = "",
      macDinh,
    } = req.body;

    const tenSach = String(hoTen).trim();
    const sdtSach = String(soDienThoai).trim();
    const chiTietSach = String(diaChiChiTiet).trim();
    const tinhTenSach = String(tinhThanhTen).trim();
    const quanTenSach = String(quanHuyenTen).trim();
    const phuongTenSach = String(phuongXaTen).trim();

    if (!tenSach || !sdtSach || !tinhTenSach || !quanTenSach || !phuongTenSach || !chiTietSach) {
      const msg = "Vui lòng điền đầy đủ họ tên, số điện thoại, Tỉnh/Thành, Quận/Huyện, Phường/Xã và số nhà.";
      if (laYeuCauJson(req)) return res.status(400).json({ thanhCong: false, thongBao: msg });
      return res.redirect(`/tai-khoan?message=${encodeURIComponent(msg)}`);
    }

    const dinhDangSDT = /^(0[3|5|7|8|9])[0-9]{8}$/;
    if (!dinhDangSDT.test(sdtSach)) {
      const msg = "Số điện thoại không hợp lệ! Vui lòng nhập đúng 10 số (bắt đầu bằng 03, 05, 07, 08, 09).";
      if (laYeuCauJson(req)) return res.status(400).json({ thanhCong: false, thongBao: msg });
      return res.redirect(`/tai-khoan?message=${encodeURIComponent(msg)}`);
    }

    const nguoiDung = await NguoiDung.findById(userId).select("-password");
    if (!nguoiDung) return res.redirect("/auth/dang-nhap");

    if (!Array.isArray(nguoiDung.soDiaChi)) nguoiDung.soDiaChi = [];

    const laMacDinh =
      macDinh === true || macDinh === "true" || macDinh === "on" || nguoiDung.soDiaChi.length === 0;

    if (laMacDinh) {
      nguoiDung.soDiaChi.forEach((item) => {
        item.macDinh = false;
      });
    }

    const diaChiDayDu = [chiTietSach, phuongTenSach, quanTenSach, tinhTenSach]
      .filter(Boolean)
      .join(", ");

    const diaChiMoi = {
      hoTen: tenSach,
      soDienThoai: sdtSach,
      tinhThanhCode: String(tinhThanhCode).trim(),
      tinhThanhTen: tinhTenSach,
      quanHuyenCode: String(quanHuyenCode).trim(),
      quanHuyenTen: quanTenSach,
      phuongXaCode: String(phuongXaCode).trim(),
      phuongXaTen: phuongTenSach,
      diaChiChiTiet: chiTietSach,
      diaChiDayDu,
      macDinh: laMacDinh,
    };

    nguoiDung.soDiaChi.push(diaChiMoi);
    if (laMacDinh) {
      nguoiDung.diaChi = diaChiDayDu;
      nguoiDung.SDT = sdtSach;
    }

    await nguoiDung.save();

    if (laYeuCauJson(req)) {
      return res.json({
        thanhCong: true,
        thongBao: "Đã lưu địa chỉ vào Sổ địa chỉ!",
        soDiaChi: nguoiDung.soDiaChi,
      });
    }
    return res.redirect("/tai-khoan?message=" + encodeURIComponent("Đã thêm địa chỉ mới thành công!"));
  } catch (error) {
    console.error("[LỖI THÊM ĐỊA CHỈ]:", error);
    if (laYeuCauJson(req)) {
      return res.status(500).json({ thanhCong: false, thongBao: error.message });
    }
    return res.redirect("/tai-khoan");
  }
};

/**
 * [POST] /tai-khoan/so-dia-chi/:diaChiId/mac-dinh -> Đặt địa chỉ mặc định
 */
const datDiaChiMacDinh = async (req, res) => {
  try {
    const userId = res.locals.nguoiDung._id;
    const { diaChiId } = req.params;
    const nguoiDung = await NguoiDung.findById(userId).select("-password");
    if (!nguoiDung) return res.redirect("/auth/dang-nhap");

    let timThay = false;
    (nguoiDung.soDiaChi || []).forEach((item) => {
      if (String(item._id) === String(diaChiId)) {
        item.macDinh = true;
        nguoiDung.diaChi = item.diaChiDayDu || nguoiDung.diaChi;
        if (item.soDienThoai) nguoiDung.SDT = item.soDienThoai;
        timThay = true;
      } else {
        item.macDinh = false;
      }
    });

    if (!timThay) {
      if (laYeuCauJson(req)) return res.status(404).json({ thanhCong: false, thongBao: "Không tìm thấy địa chỉ." });
      return res.redirect("/tai-khoan");
    }

    await nguoiDung.save();
    if (laYeuCauJson(req)) {
      return res.json({ thanhCong: true, thongBao: "Đã đặt làm địa chỉ mặc định!", soDiaChi: nguoiDung.soDiaChi });
    }
    return res.redirect("/tai-khoan?message=" + encodeURIComponent("Đã cập nhật địa chỉ mặc định!"));
  } catch (error) {
    console.error("[LỖI ĐẶT ĐỊA CHỈ MẶC ĐỊNH]:", error);
    if (laYeuCauJson(req)) return res.status(500).json({ thanhCong: false, thongBao: error.message });
    return res.redirect("/tai-khoan");
  }
};

/**
 * [POST] /tai-khoan/so-dia-chi/:diaChiId/xoa -> Xóa địa chỉ khỏi sổ địa chỉ
 */
const xoaDiaChi = async (req, res) => {
  try {
    const userId = res.locals.nguoiDung._id;
    const { diaChiId } = req.params;
    const nguoiDung = await NguoiDung.findById(userId).select("-password");
    if (!nguoiDung) return res.redirect("/auth/dang-nhap");

    const cu = nguoiDung.soDiaChi || [];
    const biXoa = cu.find((item) => String(item._id) === String(diaChiId));
    nguoiDung.soDiaChi = cu.filter((item) => String(item._id) !== String(diaChiId));

    if (biXoa && biXoa.macDinh) {
      if (nguoiDung.soDiaChi.length > 0) {
        nguoiDung.soDiaChi[0].macDinh = true;
        nguoiDung.diaChi = nguoiDung.soDiaChi[0].diaChiDayDu || nguoiDung.diaChi;
        if (nguoiDung.soDiaChi[0].soDienThoai) {
          nguoiDung.SDT = nguoiDung.soDiaChi[0].soDienThoai;
        }
      } else {
        nguoiDung.diaChi = "";
      }
    }

    await nguoiDung.save();
    if (laYeuCauJson(req)) {
      return res.json({ thanhCong: true, thongBao: "Đã xóa địa chỉ!", soDiaChi: nguoiDung.soDiaChi });
    }
    return res.redirect("/tai-khoan?message=" + encodeURIComponent("Đã xóa địa chỉ khỏi sổ địa chỉ!"));
  } catch (error) {
    console.error("[LỖI XÓA ĐỊA CHỈ]:", error);
    if (laYeuCauJson(req)) return res.status(500).json({ thanhCong: false, thongBao: error.message });
    return res.redirect("/tai-khoan");
  }
};

const chuanHoaGioHang = (danhSach) => {
  if (!Array.isArray(danhSach)) return [];
  return danhSach
    .filter((item) => item && item.id)
    .map((item) => ({
      id: String(item.id),
      tenSanPham: String(item.tenSanPham || "").trim(),
      slug: String(item.slug || "").trim(),
      hinhAnh: String(item.hinhAnh || "").trim(),
      gia: Math.max(0, Number(item.gia) || 0),
      khauPhan: String(item.khauPhan || "Tiêu chuẩn").trim(),
      doCay: String(item.doCay || "Tiêu chuẩn").trim(),
      ghiChu: String(item.ghiChu || "").trim(),
      soLuong: Math.max(1, Number(item.soLuong) || 1),
      soLuongTon:
        item.soLuongTon !== undefined && item.soLuongTon !== null && !Number.isNaN(Number(item.soLuongTon))
          ? Number(item.soLuongTon)
          : null,
      selected: item.selected !== false,
    }));
};

/**
 * [GET] /tai-khoan/gio-hang -> Lấy giỏ hàng đã lưu trong MongoDB của tài khoản
 */
const layGioHang = async (req, res) => {
  try {
    const userId = res.locals.nguoiDung._id;
    const nguoiDung = await NguoiDung.findById(userId).select("gioHang").lean();
    return res.json({
      thanhCong: true,
      gioHang: Array.isArray(nguoiDung?.gioHang) ? nguoiDung.gioHang : [],
    });
  } catch (error) {
    return res.status(500).json({ thanhCong: false, thongBao: error.message });
  }
};

/**
 * [PUT] /tai-khoan/gio-hang -> Lưu giỏ hàng của tài khoản lên MongoDB
 */
const luuGioHangDb = async (req, res) => {
  try {
    const userId = res.locals.nguoiDung._id;
    const gioHangSach = chuanHoaGioHang(req.body?.gioHang);
    await NguoiDung.findByIdAndUpdate(userId, { gioHang: gioHangSach });
    return res.json({ thanhCong: true, gioHang: gioHangSach });
  } catch (error) {
    return res.status(500).json({ thanhCong: false, thongBao: error.message });
  }
};

module.exports = {
  trangThongTin,
  xuLiCapNhat,
  trangDonHang,
  huyDonHang,
  trangDoiMatKhau,
  doiMatKhau,
  themDiaChi,
  datDiaChiMacDinh,
  xoaDiaChi,
  layGioHang,
  luuGioHangDb,
  // Alias tương thích
  renderThongTin: trangThongTin,
  xuLiCapNhatThongTin: xuLiCapNhat,
  renderDonHang: trangDonHang,
};
