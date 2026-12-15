// Cấu hình Hằng số Hệ thống ChipChip - Single Source of Truth chuẩn 2026

module.exports = {
  // 1. Phân quyền người dùng (User Roles)
  VAI_TRO: {
    ADMIN: "admin",
    NHAN_VIEN: "nhan-vien",
    KHACH_HANG: "khach-hang",
  },

  // 2. Trạng thái đơn hàng (Order Statuses)
  TRANG_THAI_DON_HANG: {
    CHO_XAC_NHAN: "cho-xac-nhan",
    DA_XAC_NHAN: "da-xac-nhan",
    DANG_CHE_BIEN: "dang-che-bien",
    DANG_GIAO: "dang-giao",
    DA_GIAO: "da-giao",
    DA_HUY: "da-huy",
  },

  // 3. Trạng thái thanh toán (Payment Statuses)
  TRANG_THAI_THANH_TOAN: {
    CHUA_THANH_TOAN: "chua-thanh-toan",
    DA_THANH_TOAN: "da-thanh-toan",
    HOAN_TIEN: "hoan-tien",
  },

  // 4. Phương thức thanh toán (Payment Methods)
  PHUONG_THUC_THANH_TOAN: {
    TIEN_MAT: "tien-mat",
    CHUYEN_KHOAN: "chuyen-khoan",
    PAYOS: "payos",
    MOMO: "momo",
    VNPAY: "vnpay",
  },

  // 5. Trạng thái sản phẩm / danh mục
  TRANG_THAI_HOAT_DONG: {
    DANG_BAN: "dang-ban",
    TAM_NGUNG: "tam-ngung",
    HET_HANG: "het-hang",
    HOAT_DONG: "hoat-dong",
    KHOA: "khoa",
  },

  // 6. Cấu hình phân trang mặc định
  PHAN_TRANG_MAC_DINH: {
    TRANG: 1,
    GIOI_HAN: 10,
  },

  // 7. Thời gian cho phép khách tự hủy đơn hàng (ms) - Chuẩn nghiệp vụ 5 phút (có thể ghi đè qua biến môi trường)
  THOI_GIAN_HUY_DON_MS: Number(process.env.THOI_GIAN_HUY_DON_MS) || 5 * 60 * 1000,

  // 8. Thông tin cửa hàng dùng chung toàn hệ thống (Express res.locals.cuaHang)
  THONG_TIN_CUA_HANG: {
    tenThuongHieu: "Gà Rán ChipChip",
    tieuDeGiaoHang: "Giao nóng Tới Tay 30 Phút",
    moTaGiaoHang: "Hộp chuyên dụng 2 lớp giúp giữ độ giòn không hấp hơi nước.",
    nhanGiaoHang: "ĐỔI MỚI NẾU NGUỘI",
    camKetChatLuong: "Đổi mới nếu không hài lòng • Giao hỏa tốc 30 phút • Đóng gói hộp giữ nhiệt",
  },
};
