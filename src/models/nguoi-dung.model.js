// Import thư viện Mongoose để tương tác với cơ sở dữ liệu MongoDB
const mongoose = require("mongoose");
// Import thư viện bcryptjs dùng để mã hóa (băm) và kiểm tra mật khẩu bảo mật
const bcrypt = require("bcryptjs");

// Định nghĩa cấu trúc Schema (lược đồ dữ liệu) cho Người Dùng
const soDoNguoiDung = new mongoose.Schema(
  {
    // Họ và tên người dùng
    hoTen: {
      type: String,     // Kiểu dữ liệu là chuỗi
      required: true,   // Bắt buộc phải có
      trim: true,       // Tự động loại bỏ khoảng trắng thừa ở hai đầu chuỗi
    },
    // Địa chỉ email người dùng
    email: {
      type: String,     // Kiểu dữ liệu là chuỗi
      required: true,   // Bắt buộc phải có
      lowercase: true,  // Tự động chuyển toàn bộ ký tự thành chữ thường
      unique: true,     // Đảm bảo không trùng lặp email giữa các tài khoản
    },
    // Mật khẩu của tài khoản (sẽ được mã hóa trước khi lưu)
    password: {
      type: String,     // Kiểu dữ liệu là chuỗi
      required: true,   // Bắt buộc phải có
    },
    SDT: {
      type: String,
      trim: true,
      default: "",
    },
    diaChi: {
      type: String,
      trim: true,
      default: "",
    },
    ghiChuGiaoHang: {
      type: String,
      trim: true,
      default: "",
    },
    // Sổ địa chỉ giao hàng (có cờ Mặc định để chọn nhanh khi Thanh toán)
    soDiaChi: [
      {
        hoTen: { type: String, trim: true, default: "" },
        soDienThoai: { type: String, trim: true, default: "" },
        tinhThanhCode: { type: String, trim: true, default: "" },
        tinhThanhTen: { type: String, trim: true, default: "" },
        quanHuyenCode: { type: String, trim: true, default: "" },
        quanHuyenTen: { type: String, trim: true, default: "" },
        phuongXaCode: { type: String, trim: true, default: "" },
        phuongXaTen: { type: String, trim: true, default: "" },
        diaChiChiTiet: { type: String, trim: true, default: "" },
        diaChiDayDu: { type: String, trim: true, default: "" },
        macDinh: { type: Boolean, default: false },
      },
    ],
    // Giỏ hàng đồng bộ đa thiết bị (laptop <-> mobile) cho tài khoản đã đăng nhập
    gioHang: [
      {
        id: { type: String, required: true },
        tenSanPham: { type: String, default: "" },
        slug: { type: String, default: "" },
        hinhAnh: { type: String, default: "" },
        gia: { type: Number, default: 0 },
        khauPhan: { type: String, default: "Tiêu chuẩn" },
        doCay: { type: String, default: "Tiêu chuẩn" },
        ghiChu: { type: String, default: "" },
        soLuong: { type: Number, default: 1 },
        soLuongTon: { type: Number, default: null },
        selected: { type: Boolean, default: true },
      },
    ],
    // Phân quyền người dùng: "khach-hang", "nhan-vien", "admin"
    vaiTro: {
      type: String,
      enum: ["khach-hang", "nhan-vien", "admin"],
      default: "khach-hang",
    },
    // Trạng thái tài khoản: "hoat-dong" hoặc "khoa"
    trangThai: {
      type: String,
      enum: ["hoat-dong", "khoa"],
      default: "hoat-dong",
    },
    // Ảnh đại diện
    anhDaiDien: {
      type: String,
      default: "",
    },
    // ID liên kết đăng nhập Google OAuth
    googleId: {
      type: String,
      default: null,
    },
    // Dành cho tính năng Quên mật khẩu (Chuẩn bảo mật băm OTP)
    resetPasswordOTP: {
      type: String,
      default: null,
    },
    resetPasswordExpires: {
      type: Date,
      default: null,
    },
  },
  { 
    // Tự động thêm hai trường createdAt (thời gian tạo) và updatedAt (thời gian cập nhật gần nhất)
    timestamps: true 
  },
);

// Middleware Mongoose (pre-hook): Chạy tự động trước mỗi lần lưu (save) tài liệu vào cơ sở dữ liệu
soDoNguoiDung.pre("save", async function () {
  // Bỏ qua nếu mật khẩu không đổi hoặc đã được băm sẵn trước đó (VD: từ MaOTP)
  if (!this.isModified("password") || this.$locals?.passwordDaBam) return;

  // Nếu mật khẩu đã được băm bcrypt sẵn (VD: chuyển từ bản ghi MaOTP đã hash) -> không băm kép
  if (typeof this.password === "string" && /^\$2[aby]\$\d{2}\$.{53}$/.test(this.password)) {
    return;
  }

  // Tạo chuỗi muối (salt) ngẫu nhiên với độ phức tạp là 10 rounds
  const salt = await bcrypt.genSalt(10);
  // Thực hiện băm (mã hóa) mật khẩu với chuỗi muối vừa tạo
  this.password = await bcrypt.hash(this.password, salt);
});

// Phương thức đối tượng (instance method): Dùng để so sánh mật khẩu người dùng nhập vào với mật khẩu đã mã hóa trong database
soDoNguoiDung.methods.kiemTraMatKhau = async function(matKhauNhap){
  // Trả về true nếu mật khẩu nhập khớp với mật khẩu đã băm, ngược lại trả về false
  return await bcrypt.compare(matKhauNhap, this.password);
}

// Khởi tạo và xuất (export) Model "NguoiDung" để có thể sử dụng ở các controller/service khác
module.exports = mongoose.model("NguoiDung", soDoNguoiDung);
