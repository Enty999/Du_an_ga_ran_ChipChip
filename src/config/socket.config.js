// Cấu hình Socket.IO Realtime dành riêng cho Phân hệ Quản trị Admin ChipChip
// Tách biệt hoàn toàn bằng Namespace /admin và kiểm tra quyền Admin qua JWT Cookie/Bearer
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const NguoiDung = require("../models/nguoi-dung.model");

let ioInstance = null;
const PHONG_QUAN_TRI = "phong-quan-tri";

/**
 * Trích xuất giá trị một cookie cụ thể từ header Cookie thô
 */
const layGiaTriCookie = (chuoiCookie = "", tenCookie = "maXacThuc") => {
  if (!chuoiCookie || typeof chuoiCookie !== "string") return "";
  const cacPhan = chuoiCookie.split(";");
  for (const phan of cacPhan) {
    const [khoa, ...giaTri] = phan.trim().split("=");
    if (khoa === tenCookie) {
      return decodeURIComponent(giaTri.join("="));
    }
  }
  return "";
};

/**
 * Khởi tạo Socket.IO Server gắn vào HTTP Server
 */
const khoiTaoSocket = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    transports: ["websocket", "polling"],
  });

  // Namespace riêng /admin — tách biệt 100% khỏi trang Khách hàng
  const adminNamespace = ioInstance.of("/admin");

  // Middleware xác thực JWT + quyền Quản trị viên trước khi cho phép kết nối
  adminNamespace.use(async (socket, next) => {
    try {
      const cookieToken = layGiaTriCookie(socket.handshake.headers?.cookie, "maXacThuc");
      const authHeader = socket.handshake.headers?.authorization || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const token = socket.handshake.auth?.token || bearerToken || cookieToken;

      if (!token) {
        return next(new Error("UNAUTHORIZED_ADMIN: Thiếu mã xác thực Quản trị viên"));
      }

      const giaiMa = jwt.verify(token, process.env.JWT_SECRET);
      const nguoiDung = await NguoiDung.findById(giaiMa.id)
        .select("_id hoTen email vaiTro trangThai")
        .lean();

      if (
        !nguoiDung ||
        (nguoiDung.vaiTro !== "admin" && nguoiDung.vaiTro !== "nhan-vien") ||
        nguoiDung.trangThai !== "hoat-dong"
      ) {
        return next(new Error("FORBIDDEN_ADMIN: Không có quyền truy cập kênh Quản trị"));
      }

      socket.admin = nguoiDung;
      return next();
    } catch (error) {
      return next(new Error("UNAUTHORIZED_ADMIN: Phiên đăng nhập không hợp lệ hoặc đã hết hạn"));
    }
  });

  adminNamespace.on("connection", (socket) => {
    socket.join(PHONG_QUAN_TRI);

    const soAdminTrucTuyen = adminNamespace.adapter.rooms.get(PHONG_QUAN_TRI)?.size || 1;

    // Xác nhận kết nối thành công về client vừa vào
    socket.emit("admin:ket-noi-thanh-cong", {
      thongBao: "Đã kết nối kênh Realtime Quản trị ChipChip",
      admin: {
        hoTen: socket.admin.hoTen,
        email: socket.admin.email,
      },
      soAdminTrucTuyen,
      thoiGian: new Date().toISOString(),
    });

    // Cập nhật số quản trị viên đang online cho cả phòng
    adminNamespace.to(PHONG_QUAN_TRI).emit("admin:truc-tuyen", {
      soAdminTrucTuyen,
    });

    socket.on("disconnect", () => {
      const conLai = adminNamespace.adapter.rooms.get(PHONG_QUAN_TRI)?.size || 0;
      adminNamespace.to(PHONG_QUAN_TRI).emit("admin:truc-tuyen", {
        soAdminTrucTuyen: conLai,
      });
    });
  });

  return ioInstance;
};

/**
 * Phát sự kiện realtime bất kỳ tới toàn bộ Quản trị viên đang mở trang Admin
 */
const phatSuKienAdmin = (tenSuKien, duLieu = {}) => {
  if (!ioInstance) return false;
  try {
    ioInstance.of("/admin").to(PHONG_QUAN_TRI).emit(tenSuKien, {
      ...duLieu,
      thoiGian: duLieu.thoiGian || new Date().toISOString(),
    });
    return true;
  } catch (error) {
    console.error("[Socket.IO] Lỗi phát sự kiện Admin:", error.message);
    return false;
  }
};

/**
 * Helper phát sự kiện thông báo nghiệp vụ chuẩn hóa cho Chuông thông báo, Badge & Dashboard
 */
const phatThongBaoAdmin = ({
  loai = "he-thong",
  tieuDe = "Cập nhật hệ thống",
  noiDung = "",
  duongDan = "/admin",
  bieuTuong = "bell",
  mauSac = "primary",
  lamMoiDashboard = false,
  duLieuBoSung = {},
} = {}) => {
  return phatSuKienAdmin("admin:su-kien-moi", {
    id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    loai,
    tieuDe,
    noiDung,
    duongDan,
    bieuTuong,
    mauSac,
    lamMoiDashboard,
    duLieuBoSung,
    thoiGian: new Date().toISOString(),
  });
};

const layTrangThaiSocket = () => {
  if (!ioInstance) return { dangHoatDong: false, soAdminTrucTuyen: 0 };
  const adminNs = ioInstance.of("/admin");
  const soAdminTrucTuyen = adminNs.adapter.rooms.get(PHONG_QUAN_TRI)?.size || 0;
  return { dangHoatDong: true, soAdminTrucTuyen };
};

module.exports = {
  khoiTaoSocket,
  phatSuKienAdmin,
  phatThongBaoAdmin,
  layTrangThaiSocket,
};
