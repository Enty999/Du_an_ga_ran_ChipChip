// Validation Middleware cho phân hệ Xác thực (Đăng ký tài khoản)
const kiemTraDangKy = (req, res, next) => {
  const { hoTen, email, password, confirmPassword } = req.body;
  const errors = [];

  if (!hoTen || !hoTen.trim()) {
    errors.push("Họ tên không được để trống!");
  }

  const dinhDangEmail = /^[a-zA-Z0-9._%+-]+@gmail\.com$/i;
  if (!email || !dinhDangEmail.test(email)) {
    errors.push("Email không hợp lệ bắt buộc phải có đuôi @gmail.com!");
  }

  if (!password || password.length < 6) {
    errors.push("Mật khẩu phải chứa ít nhất 6 ký tự!");
  }

  if (password !== confirmPassword) {
    errors.push("Mật khẩu xác nhận không khớp!");
  }

  if (errors.length > 0) {
    return res.render("pages/auth/dang-ky", {
      title: "Đăng ký",
      errors,
      values: req.body,
    });
  }

  next();
};

module.exports = {
  kiemTraDangKy,
};
