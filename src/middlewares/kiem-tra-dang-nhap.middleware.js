const jwt = require("jsonwebtoken");
const NguoiDung = require("../models/nguoi-dung.model");

// Middleware 1: Lấy thông tin người dùng từ cookie hoặc Authorization header (chạy ở mọi trang)
const ganThongTinNguoiDung = async (req, res, next) => {
  let token = req.cookies ? req.cookies.maXacThuc : null;

  // Hỗ trợ chuẩn RESTful API: Authorization: Bearer <token>
  if (!token && req.headers && req.headers.authorization) {
    const authHeader = req.headers.authorization;
    if (authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    }
  }

  // Nếu không có token -> chưa đăng nhập, gán null cho view và cho đi tiếp
  if (!token) {
    req.user = null;
    req.nguoiDung = null;
    res.locals.nguoiDung = null;
    return next();
  }

  try {
    // Giải mã token lấy ID người dùng
    const giaiMa = jwt.verify(token, process.env.JWT_SECRET);
    
    // Tìm người dùng trong DB (lấy tất cả trừ mật khẩu)
    const nguoiDung = await NguoiDung.findById(giaiMa.id).select("-password");

    // Nếu tài khoản không tồn tại hoặc đã bị Admin khóa -> buộc đăng xuất ngay
    if (!nguoiDung || nguoiDung.trangThai === "khoa") {
      if (req.cookies && req.cookies.maXacThuc) {
        res.clearCookie("maXacThuc");
      }
      req.user = null;
      req.nguoiDung = null;
      res.locals.nguoiDung = null;
      return next();
    }

    // Gán vào req và res.locals theo chuẩn MVC & RESTful
    req.user = nguoiDung;
    req.nguoiDung = nguoiDung;
    res.locals.nguoiDung = nguoiDung;
    next();
  } catch (error) {
    // Token không hợp lệ hoặc hết hạn -> Xóa cookie và coi như chưa đăng nhập
    if (req.cookies && req.cookies.maXacThuc) {
      res.clearCookie("maXacThuc");
    }
    req.user = null;
    req.nguoiDung = null;
    res.locals.nguoiDung = null;
    next();
  }
};

// Middleware 2: Bắt buộc phải đăng nhập (dùng để bảo vệ trang cá nhân, thanh toán...)
const yeuCauDangNhap = (req, res, next) => {
  // Nếu chưa có thông tin người dùng đăng nhập -> trả 401 cho API hoặc chuyển hướng sang đăng nhập
  if (!res.locals.nguoiDung) {
    const loginUrl = `/auth/dang-nhap?redirect=${encodeURIComponent(req.originalUrl || "/")}`;
    const laApiJson =
      req.xhr ||
      req.is("application/json") ||
      (req.headers.accept && req.headers.accept.includes("application/json"));

    if (laApiJson) {
      return res.status(401).json({
        thanhCong: false,
        yeuCauDangNhap: true,
        thongBao: "Vui lòng đăng nhập để tiếp tục!",
        redirectUrl: loginUrl,
      });
    }
    return res.redirect(loginUrl);
  }
  next();
};

module.exports = {
  ganThongTinNguoiDung,
  yeuCauDangNhap,
};
