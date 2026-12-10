// Controller Tài Khoản: Quản lý thông tin cá nhân, đổi mật khẩu và đơn hàng của khách hàng
const NguoiDung = require("../models/nguoi-dung.model");
const donHangService = require("../services/don-hang.service");
const { dinhDangTien, dinhDangNgay } = require("../utils/dinh-dang.util");
const { THOI_GIAN_HUY_DON_MS } = require("../config/constants");
const bcrypt = require("bcryptjs");

/**
 * [GET] /tai-khoan -> Hiển thị trang thông tin cá nhân & giao hàng
 */
const trangThongTin = (req, res) => {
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

    const nguoiDungCapNhat = await NguoiDung.findByIdAndUpdate(
      userId,
      {
        hoTen: hoTen.trim(),
        SDT: SDT ? SDT.trim() : "",
        diaChi: diaChi ? diaChi.trim() : "",
        ghiChuGiaoHang: ghiChuGiaoHang ? ghiChuGiaoHang.trim() : "",
      },
      { returnDocument: "after" }
    ).select("-password");

    if (!nguoiDungCapNhat) {
      return res.redirect("/auth/dang-nhap");
    }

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

    const cookies = req.cookies || {};
    const now = Date.now();
    const donHangList = (ketQua.danhSach || []).map((don) => {
      const daTroiQua = now - new Date(don.createdAt).getTime();
      const conCookie = Boolean(cookies[`huy_don_${don.maDonHang}`]);
      const coTheHuy =
        don.trangThaiDonHang === "cho-xac-nhan" &&
        conCookie &&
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

    res.render("pages/tai-khoan/don-hang", {
      title: "Đơn hàng của tôi",
      donHangList,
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

    const cookieKey = `huy_don_${donHang.maDonHang}`;
    const conCookie = Boolean(req.cookies && req.cookies[cookieKey]);
    const daTroiQua = Date.now() - new Date(donHang.createdAt).getTime();

    if (!conCookie || daTroiQua > THOI_GIAN_HUY_DON_MS) {
      return res.status(400).json({
        thanhCong: false,
        thongBao: "Đã quá thời gian cho phép hủy đơn!",
      });
    }

    await donHangService.capNhatTrangThai(id, {
      trangThaiDonHang: "da-huy",
      lyDoHuy,
    });

    res.clearCookie(cookieKey);
    return res.json({ thanhCong: true, thongBao: "Hủy đơn hàng thành công!" });
  } catch (error) {
    console.error("[LỖI HỦY ĐƠN]:", error);
    return res.status(500).json({ thanhCong: false, thongBao: "Có lỗi xảy ra khi hủy đơn!" });
  }
};

module.exports = {
  trangThongTin,
  xuLiCapNhat,
  trangDonHang,
  huyDonHang,
  trangDoiMatKhau,
  doiMatKhau,
  // Alias tương thích
  renderThongTin: trangThongTin,
  xuLiCapNhatThongTin: xuLiCapNhat,
  renderDonHang: trangDonHang,
};
