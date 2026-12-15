require("dotenv").config();

const http = require("http");
const app = require("./src/app");
const connectDatabase = require("./src/config/database");
const { khoiTaoSocket } = require("./src/config/socket.config");

const PORT = process.env.PORT || 3007;

// Các biến môi trường bắt buộc phải có trong file .env
const BIEN_MOI_TRUONG_BAT_BUOC = ["MONGODB_URI", "JWT_SECRET"];

const startServer = async () => {
  // Thiếu biến môi trường -> Báo lỗi rõ ràng và dừng server ngay, không kết nối DB
  const bienThieu = BIEN_MOI_TRUONG_BAT_BUOC.filter((ten) => !process.env[ten]);
  if (bienThieu.length > 0) {
    console.error(
      `Thieu bien moi truong bat buoc: ${bienThieu.join(", ")}. ` +
        "Hay tao file .env (tham khao .env.example) va dien day du gia tri."
    );
    process.exit(1);
  }

  await connectDatabase();

  // Nạp sẵn cấu hình Model AI đã lưu từ MongoDB (nếu có)
  const { taiCauHinhAiTuDb } = require("./src/services/tro-ly-ai.service");
  await taiCauHinhAiTuDb();

  // Tạo HTTP Server dùng chung cho cả Express và Socket.IO Realtime
  const httpServer = http.createServer(app);
  khoiTaoSocket(httpServer);

  // Khởi động Bot Telegram quản trị đơn hàng & thông báo realtime (tự bỏ qua nếu chưa cấu hình .env)
  const telegramService = require("./src/services/telegram.service");
  telegramService.khoiDongBotTelegram().catch((err) => {
    console.error("[TELEGRAM BOT LỖI KHỞI ĐỘNG]:", err.message);
  });

  httpServer.listen(PORT, () => {
    console.log(`Server dang chay tai http://localhost:${PORT} (Socket.IO Admin Realtime san sang)`);
  });
};

startServer();
