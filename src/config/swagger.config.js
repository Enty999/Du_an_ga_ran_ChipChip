// Cấu hình Đặc tả Tài liệu RESTful API chuẩn OpenAPI 3.0.3 - Website Gà Rán ChipChip
const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "🍗 Gà Rán ChipChip — Hệ thống RESTful API Quản trị (Admin API)",
    version: "2.0.0",
    description:
      "Tài liệu đặc tả **RESTful API chuẩn OpenAPI 3.0.3** cho phân hệ Quản trị Admin của **Website Bán Gà Rán ChipChip** (Express.js 5 + MongoDB Mongoose + Cloudinary + 9Router AI Studio).\n\n" +
      "### 🔐 Hướng dẫn Xác thực (Authentication)\n" +
      "- **Cách 1 (Tự động qua trình duyệt):** Nếu bạn đã đăng nhập trang `/admin`, trình duyệt sẽ tự gửi Cookie `maXacThuc` khi bấm **Try it out**.\n" +
      "- **Cách 2 (Bearer JWT Token cho Postman / FE tách riêng):** Gọi `POST /api/v1/auth/dang-nhap` để lấy `token`, sau đó bấm nút **Authorize 🔒** ở góc phải và dán token vào ô `BearerAuth`.\n\n" +
      "### 🌐 Prefix đường dẫn API hỗ trợ song song\n" +
      "- Chuẩn RESTful quốc tế: `/api/v1/admin/...`\n" +
      "- Tương thích ngắn gọn: `/api/admin/...` và `/admin/api/...`",
    contact: {
      name: "Đội ngũ Phát triển Gà Rán ChipChip",
      email: "admin@chipchip.vn",
    },
  },
  servers: [
    {
      url: "http://localhost:3000",
      description: "Máy chủ Local Development",
    },
    {
      url: "https://chipchip.onrender.com",
      description: "Máy chủ Production (Render)",
    },
  ],
  tags: [
    { name: "1. Xác thực (Auth)", description: "Đăng nhập lấy JWT Token, xem phiên hiện tại và đăng xuất" },
    { name: "2. Tổng quan & Thông báo", description: "Thống kê doanh thu đa mốc thời gian, biểu đồ và thông báo sự kiện Realtime" },
    { name: "3. Sản phẩm / Thực đơn", description: "Quản lý toàn bộ món gà rán, combo, giá bán, tồn kho và trạng thái bán" },
    { name: "4. Danh mục", description: "Quản lý nhóm danh mục thực đơn và số lượng món liên kết" },
    { name: "5. Đơn hàng", description: "Tra cứu, cập nhật tiến trình giao nhận, thanh toán và hoàn kho tự động" },
    { name: "6. Mã khuyến mãi (Voucher)", description: "Phát hành, chỉnh sửa, bật/tắt và đồng bộ hạn sử dụng voucher" },
    { name: "7. Người dùng & Phân quyền", description: "Quản lý tài khoản khách hàng, nhân viên, quản trị viên và khóa/mở khóa" },
    { name: "8. Upload Ảnh (Cloudinary)", description: "Tải ảnh tự nén WebP lên Cloudinary theo cây thư mục chipchip/*" },
    { name: "9. Trợ lý AI & AI Studio", description: "Agentic AI trò chuyện tra cứu DB, thẻ xác nhận CRUD, viết mô tả & Render ảnh 1:1" },
    { name: "10. Bot Telegram Quản trị", description: "Kiểm tra trạng thái kết nối và gửi tin nhắn thử nghiệm tới Bot Telegram thông báo đơn hàng" },
    { name: "11. API Khách hàng (Client)", description: "Đồng bộ tồn kho giỏ hàng, quản lý sổ địa chỉ 3 cấp VN, áp dụng mã giảm giá & kiểm tra VietQR/SePay" },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Nhập JWT Token nhận được từ API POST /api/v1/auth/dang-nhap",
      },
      CookieAuth: {
        type: "apiKey",
        in: "cookie",
        name: "maXacThuc",
        description: "Cookie xác thực tự động khi đã đăng nhập Admin trên trình duyệt",
      },
    },
    schemas: {
      ApiSuccess: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          thanhCong: { type: "boolean", example: true },
          message: { type: "string", example: "Thao tác thành công!" },
          data: { type: "object" },
        },
      },
      ApiError: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          thanhCong: { type: "boolean", example: false },
          message: { type: "string", example: "Dữ liệu đầu vào không hợp lệ!" },
          error: { type: "string", example: "VALIDATION_ERROR" },
        },
      },
      SanPhamInput: {
        type: "object",
        required: ["tenSanPham", "maDanhMuc", "giaGoc"],
        properties: {
          tenSanPham: { type: "string", example: "Gà Rán Giòn Sốt Phô Mai Hàn Quốc" },
          tenTiengAnh: { type: "string", example: "Korean Cheese Crispy Chicken" },
          maDanhMuc: { type: "string", example: "6acdebe4a736c88b8709423e" },
          khauPhan: { type: "string", example: "2 miếng" },
          giaGoc: { type: "number", example: 65000 },
          giaKhuyenMai: { type: "number", example: 55000 },
          soLuongTon: { type: "integer", example: 80 },
          hinhAnh: { type: "string", example: "https://res.cloudinary.com/vqwalxor/image/upload/v1/chipchip/san-pham/demo.jpg" },
          huyHieu: { type: "string", example: "Bán chạy nhất" },
          trangThai: { type: "string", enum: ["dang-ban", "het-hang", "ngung-ban"], example: "dang-ban" },
          noiBat: { type: "boolean", example: true },
          banChay: { type: "boolean", example: true },
          moTa: { type: "string", example: "Lớp vỏ vàng giòn rụm hòa quyện sốt phô mai béo ngậy nóng hổi." },
        },
      },
      DanhMucInput: {
        type: "object",
        required: ["tenDanhMuc"],
        properties: {
          tenDanhMuc: { type: "string", example: "Gà Sốt Phô Mai" },
          thuTu: { type: "integer", example: 6 },
          trangThai: { type: "string", enum: ["hien-thi", "an"], example: "hien-thi" },
          bieuTuong: { type: "string", example: "restaurant_menu" },
          hinhAnh: { type: "string", example: "/images/trang-chu/thuc-don-01.jpg" },
          moTa: { type: "string", example: "Các món gà rán phủ sốt phô mai đặc trưng ChipChip." },
        },
      },
      DonHangStatusInput: {
        type: "object",
        properties: {
          trangThaiDonHang: {
            type: "string",
            enum: ["cho-xac-nhan", "da-xac-nhan", "dang-che-bien", "dang-giao", "da-giao", "da-huy"],
            example: "da-xac-nhan",
          },
          trangThaiThanhToan: {
            type: "string",
            enum: ["chua-thanh-toan", "da-thanh-toan"],
            example: "da-thanh-toan",
          },
          lyDoHuy: { type: "string", example: "" },
          ghiChu: { type: "string", example: "Khách yêu cầu thêm tương ớt" },
        },
      },
      KhuyenMaiInput: {
        type: "object",
        required: ["maCode", "tieuDe", "giaTriGiam"],
        properties: {
          maCode: { type: "string", example: "CHIPCHIP25" },
          tieuDe: { type: "string", example: "Giảm 25% Combo Tiệc Gà Cuối Tuần" },
          loaiGiamGia: { type: "string", enum: ["phan-tram", "tien-mat"], example: "phan-tram" },
          giaTriGiam: { type: "number", example: 25 },
          giamToiDa: { type: "number", example: 40000 },
          donHangToiThieu: { type: "number", example: 120000 },
          soLuong: { type: "integer", example: 100 },
          trangThai: { type: "string", enum: ["hoat-dong", "tam-dung", "het-han"], example: "hoat-dong" },
          moTa: { type: "string", example: "Áp dụng cho đơn từ 120.000đ." },
        },
      },
      NguoiDungInput: {
        type: "object",
        required: ["hoTen", "email"],
        properties: {
          hoTen: { type: "string", example: "Nguyễn Minh Trí" },
          email: { type: "string", format: "email", example: "nhanvien@chipchip.vn" },
          password: { type: "string", example: "123456" },
          SDT: { type: "string", example: "0901234567" },
          vaiTro: { type: "string", enum: ["khach-hang", "nhan-vien", "admin"], example: "nhan-vien" },
          trangThai: { type: "string", enum: ["hoat-dong", "khoa"], example: "hoat-dong" },
          diaChi: { type: "string", example: "Quận 1, TP.HCM" },
          ghiChuGiaoHang: { type: "string", example: "Gọi trước khi giao" },
        },
      },
    },
  },
  security: [{ BearerAuth: [] }, { CookieAuth: [] }],
  paths: {
    // =========================================================================
    // 1. XÁC THỰC (AUTH API)
    // =========================================================================
    "/api/v1/auth/dang-nhap": {
      post: {
        tags: ["1. Xác thực (Auth)"],
        summary: "Đăng nhập hệ thống để lấy JWT Bearer Token",
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", example: "admin@chipchip.vn" },
                  password: { type: "string", example: "admin123" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Đăng nhập thành công, trả về JWT token và thiết lập Cookie maXacThuc" },
          401: { description: "Sai email hoặc mật khẩu" },
        },
      },
    },
    "/api/v1/auth/toi": {
      get: {
        tags: ["1. Xác thực (Auth)"],
        summary: "Lấy thông tin tài khoản đang đăng nhập hiện tại",
        responses: {
          200: { description: "Thông tin người dùng hiện tại" },
          401: { description: "Chưa đăng nhập" },
        },
      },
    },
    "/api/v1/auth/dang-xuat": {
      post: {
        tags: ["1. Xác thực (Auth)"],
        summary: "Đăng xuất và xóa Cookie xác thực",
        responses: {
          200: { description: "Đăng xuất thành công" },
        },
      },
    },

    // =========================================================================
    // 2. TỔNG QUAN & THÔNG BÁO
    // =========================================================================
    "/api/v1/admin/tong-quan": {
      get: {
        tags: ["2. Tổng quan & Thông báo"],
        summary: "Lấy báo cáo doanh thu, KPI và dữ liệu biểu đồ Realtime",
        parameters: [
          {
            name: "khoangThoiGian",
            in: "query",
            schema: {
              type: "string",
              enum: ["tat-ca", "hom-nay", "hom-qua", "7-ngay", "30-ngay", "thang-nay", "nam-nay"],
              default: "tat-ca",
            },
            description: "Mốc thời gian thống kê",
          },
          { name: "tuNgay", in: "query", schema: { type: "string", example: "2026-10-01" }, description: "Ngày bắt đầu (YYYY-MM-DD)" },
          { name: "denNgay", in: "query", schema: { type: "string", example: "2026-12-31" }, description: "Ngày kết thúc (YYYY-MM-DD)" },
        ],
        responses: { 200: { description: "Dữ liệu KPI, biểu đồ đa trục và Donut trạng thái đơn" } },
      },
    },
    "/api/v1/admin/thong-bao": {
      get: {
        tags: ["2. Tổng quan & Thông báo"],
        summary: "Lấy danh sách thông báo sự kiện cửa hàng & số đếm Badge Sidebar",
        responses: { 200: { description: "Danh sách thông báo và sidebarCounts" } },
      },
    },

    // =========================================================================
    // 3. SẢN PHẨM / THỰC ĐƠN
    // =========================================================================
    "/api/v1/admin/san-pham": {
      get: {
        tags: ["3. Sản phẩm / Thực đơn"],
        summary: "Lấy danh sách món ăn có tìm kiếm, lọc và phân trang",
        parameters: [
          { name: "tuKhoa", in: "query", schema: { type: "string" } },
          { name: "maDanhMuc", in: "query", schema: { type: "string" } },
          { name: "trangThai", in: "query", schema: { type: "string", enum: ["tat-ca", "dang-ban", "het-hang", "ngung-ban"] } },
          { name: "trang", in: "query", schema: { type: "integer", default: 1 } },
          { name: "gioiHan", in: "query", schema: { type: "integer", default: 10 } },
        ],
        responses: { 200: { description: "Danh sách sản phẩm thành công" } },
      },
      post: {
        tags: ["3. Sản phẩm / Thực đơn"],
        summary: "Tạo món ăn mới vào thực đơn",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/SanPhamInput" } } },
        },
        responses: { 201: { description: "Tạo món ăn mới thành công" }, 400: { description: "Lỗi dữ liệu đầu vào" } },
      },
    },
    "/api/v1/admin/san-pham/{id}": {
      get: {
        tags: ["3. Sản phẩm / Thực đơn"],
        summary: "Lấy chi tiết một món ăn theo ID",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Chi tiết món ăn" }, 404: { description: "Không tìm thấy món ăn" } },
      },
      put: {
        tags: ["3. Sản phẩm / Thực đơn"],
        summary: "Cập nhật toàn bộ thông tin món ăn",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/SanPhamInput" } } },
        },
        responses: { 200: { description: "Cập nhật thành công" } },
      },
      delete: {
        tags: ["3. Sản phẩm / Thực đơn"],
        summary: "Xóa món ăn khỏi thực đơn",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Đã xóa món ăn thành công" } },
      },
    },
    "/api/v1/admin/san-pham/{id}/trang-thai": {
      patch: {
        tags: ["3. Sản phẩm / Thực đơn"],
        summary: "Bật / Tắt trạng thái kinh doanh món ăn tức thì",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["trangThai"],
                properties: { trangThai: { type: "string", enum: ["dang-ban", "het-hang", "ngung-ban"], example: "dang-ban" } },
              },
            },
          },
        },
        responses: { 200: { description: "Cập nhật trạng thái thành công" } },
      },
    },

    // =========================================================================
    // 4. DANH MỤC
    // =========================================================================
    "/api/v1/admin/danh-muc": {
      get: {
        tags: ["4. Danh mục"],
        summary: "Lấy toàn bộ danh mục kèm số lượng món ăn (chống N+1 query)",
        responses: { 200: { description: "Danh sách danh mục" } },
      },
      post: {
        tags: ["4. Danh mục"],
        summary: "Tạo danh mục thực đơn mới",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/DanhMucInput" } } },
        },
        responses: { 201: { description: "Tạo danh mục thành công" } },
      },
    },
    "/api/v1/admin/danh-muc/{id}": {
      get: {
        tags: ["4. Danh mục"],
        summary: "Lấy chi tiết danh mục theo ID",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Chi tiết danh mục" } },
      },
      put: {
        tags: ["4. Danh mục"],
        summary: "Cập nhật thông tin danh mục",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/DanhMucInput" } } },
        },
        responses: { 200: { description: "Cập nhật danh mục thành công" } },
      },
      delete: {
        tags: ["4. Danh mục"],
        summary: "Xóa danh mục (chặn xóa nếu còn món ăn liên kết)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Xóa danh mục thành công" }, 400: { description: "Danh mục đang có món ăn" } },
      },
    },
    "/api/v1/admin/danh-muc/{id}/trang-thai": {
      patch: {
        tags: ["4. Danh mục"],
        summary: "Ẩn / Hiện danh mục trên website",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["trangThai"],
                properties: { trangThai: { type: "string", enum: ["hien-thi", "an"], example: "hien-thi" } },
              },
            },
          },
        },
        responses: { 200: { description: "Đổi trạng thái thành công" } },
      },
    },

    // =========================================================================
    // 5. ĐƠN HÀNG
    // =========================================================================
    "/api/v1/admin/don-hang": {
      get: {
        tags: ["5. Đơn hàng"],
        summary: "Lấy danh sách đơn hàng có tìm kiếm, lọc trạng thái & thanh toán",
        parameters: [
          { name: "tuKhoa", in: "query", schema: { type: "string" } },
          { name: "trangThaiDonHang", in: "query", schema: { type: "string" } },
          { name: "trangThaiThanhToan", in: "query", schema: { type: "string" } },
          { name: "trang", in: "query", schema: { type: "integer", default: 1 } },
          { name: "gioiHan", in: "query", schema: { type: "integer", default: 10 } },
        ],
        responses: { 200: { description: "Danh sách đơn hàng" } },
      },
    },
    "/api/v1/admin/don-hang/{id}": {
      get: {
        tags: ["5. Đơn hàng"],
        summary: "Lấy chi tiết đơn hàng và danh sách món ăn đã đặt",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Chi tiết đơn hàng" } },
      },
      delete: {
        tags: ["5. Đơn hàng"],
        summary: "Xóa đơn hàng (tự động hoàn lại tồn kho món ăn)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Đã xóa đơn hàng và hoàn kho" } },
      },
    },
    "/api/v1/admin/don-hang/{id}/trang-thai": {
      patch: {
        tags: ["5. Đơn hàng"],
        summary: "Cập nhật tiến trình đơn hàng & trạng thái thanh toán (tự động hoàn kho khi hủy)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/DonHangStatusInput" } } },
        },
        responses: { 200: { description: "Cập nhật đơn hàng thành công" } },
      },
    },

    // =========================================================================
    // 6. MÃ KHUYẾN MÃI (VOUCHER)
    // =========================================================================
    "/api/v1/admin/khuyen-mai": {
      get: {
        tags: ["6. Mã khuyến mãi (Voucher)"],
        summary: "Lấy danh sách mã khuyến mãi (tự động đồng bộ trạng thái hết hạn)",
        responses: { 200: { description: "Danh sách khuyến mãi" } },
      },
      post: {
        tags: ["6. Mã khuyến mãi (Voucher)"],
        summary: "Phát hành mã khuyến mãi mới",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/KhuyenMaiInput" } } },
        },
        responses: { 201: { description: "Tạo mã khuyến mãi thành công" } },
      },
    },
    "/api/v1/admin/khuyen-mai/{id}": {
      get: {
        tags: ["6. Mã khuyến mãi (Voucher)"],
        summary: "Lấy chi tiết mã khuyến mãi",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Chi tiết khuyến mãi" } },
      },
      put: {
        tags: ["6. Mã khuyến mãi (Voucher)"],
        summary: "Cập nhật mã khuyến mãi",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/KhuyenMaiInput" } } },
        },
        responses: { 200: { description: "Cập nhật thành công" } },
      },
      delete: {
        tags: ["6. Mã khuyến mãi (Voucher)"],
        summary: "Xóa mã khuyến mãi",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Đã xóa mã khuyến mãi" } },
      },
    },
    "/api/v1/admin/khuyen-mai/{id}/trang-thai": {
      patch: {
        tags: ["6. Mã khuyến mãi (Voucher)"],
        summary: "Bật / Tạm dừng mã khuyến mãi",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["trangThai"],
                properties: { trangThai: { type: "string", enum: ["hoat-dong", "tam-dung", "het-han"], example: "hoat-dong" } },
              },
            },
          },
        },
        responses: { 200: { description: "Đổi trạng thái voucher thành công" } },
      },
    },

    // =========================================================================
    // 7. NGƯỜI DÙNG & PHÂN QUYỀN
    // =========================================================================
    "/api/v1/admin/nguoi-dung": {
      get: {
        tags: ["7. Người dùng & Phân quyền"],
        summary: "Lấy danh sách tài khoản người dùng có lọc vai trò & trạng thái",
        parameters: [
          { name: "tuKhoa", in: "query", schema: { type: "string" } },
          { name: "vaiTro", in: "query", schema: { type: "string", enum: ["tat-ca", "khach-hang", "nhan-vien", "admin"] } },
          { name: "trangThai", in: "query", schema: { type: "string", enum: ["tat-ca", "hoat-dong", "khoa"] } },
        ],
        responses: { 200: { description: "Danh sách người dùng" } },
      },
      post: {
        tags: ["7. Người dùng & Phân quyền"],
        summary: "Tạo tài khoản mới (Khách hàng / Nhân viên / Admin)",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/NguoiDungInput" } } },
        },
        responses: { 201: { description: "Tạo tài khoản thành công" } },
      },
    },
    "/api/v1/admin/nguoi-dung/{id}": {
      get: {
        tags: ["7. Người dùng & Phân quyền"],
        summary: "Lấy chi tiết tài khoản người dùng",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Chi tiết tài khoản" } },
      },
      put: {
        tags: ["7. Người dùng & Phân quyền"],
        summary: "Cập nhật thông tin & phân quyền tài khoản (chặn tự hạ quyền Admin đang đăng nhập)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/NguoiDungInput" } } },
        },
        responses: { 200: { description: "Cập nhật tài khoản thành công" } },
      },
      delete: {
        tags: ["7. Người dùng & Phân quyền"],
        summary: "Xóa tài khoản người dùng (bảo vệ tài khoản Admin & tài khoản đang đăng nhập)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Xóa tài khoản thành công" } },
      },
    },
    "/api/v1/admin/nguoi-dung/{id}/trang-thai": {
      patch: {
        tags: ["7. Người dùng & Phân quyền"],
        summary: "Khóa / Mở khóa tài khoản người dùng tức thì",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["trangThai"],
                properties: { trangThai: { type: "string", enum: ["hoat-dong", "khoa"], example: "khoa" } },
              },
            },
          },
        },
        responses: { 200: { description: "Cập nhật trạng thái tài khoản thành công" } },
      },
    },

    // =========================================================================
    // 8. UPLOAD HÌNH ẢNH (CLOUDINARY)
    // =========================================================================
    "/api/v1/admin/upload-anh": {
      post: {
        tags: ["8. Upload Ảnh (Cloudinary)"],
        summary: "Tải ảnh Base64 đã nén lên Cloudinary (tự phân loại thư mục chipchip/*)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["duLieuBase64"],
                properties: {
                  duLieuBase64: { type: "string", example: "data:image/webp;base64,..." },
                  tenFile: { type: "string", example: "ga-ran-gion" },
                  thuMuc: { type: "string", enum: ["san-pham", "san-pham-ai", "danh-muc", "nguoi-dung", "chung"], example: "san-pham" },
                },
              },
            },
          },
        },
        responses: { 201: { description: "Upload thành công, trả về secure_url Cloudinary" } },
      },
    },
    "/api/v1/admin/kho-anh-mau": {
      get: {
        tags: ["8. Upload Ảnh (Cloudinary)"],
        summary: "Lấy danh sách ảnh thực đơn mẫu có sẵn trong hệ thống",
        responses: { 200: { description: "Danh sách URL ảnh mẫu" } },
      },
    },

    // =========================================================================
    // 9. TRỢ LÝ AI & AI STUDIO
    // =========================================================================
    "/api/v1/admin/ai/chat": {
      post: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "Trò chuyện với Trợ lý AI Quản trị (Tra cứu DB thật, tạo Thẻ xác nhận CRUD, nhận ảnh Ctrl+V)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  message: { type: "string", example: "Báo cáo doanh thu hôm nay và các đơn chờ duyệt" },
                  currentPage: { type: "string", example: "/admin" },
                  history: { type: "array", items: { type: "object" } },
                  imageBase64: { type: "string", example: "" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Câu trả lời AI kèm pendingActions, navigate và suggestions" } },
      },
    },
    "/api/v1/admin/ai/xac-nhan-action": {
      post: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "Xác nhận và thực thi thao tác CRUD từ Thẻ xác nhận AI (Human-in-the-loop)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["actionId"],
                properties: { actionId: { type: "string", example: "act_1a2b3c4d5e6f" } },
              },
            },
          },
        },
        responses: { 200: { description: "Thực thi thao tác vào MongoDB thành công" } },
      },
    },
    "/api/v1/admin/ai/mo-ta": {
      post: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "AI viết mô tả hương vị món ăn chuẩn phong cách ChipChip",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["tenSanPham"],
                properties: {
                  tenSanPham: { type: "string", example: "Gà Rán Sốt Cay Seoul" },
                  tenDanhMuc: { type: "string", example: "Gà sốt đậm vị" },
                  giaGoc: { type: "number", example: 55000 },
                  khauPhan: { type: "string", example: "2 miếng" },
                  yeuCauThem: { type: "string", example: "Nhấn mạnh vị cay ngọt giòn rụm" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Đoạn mô tả món ăn do AI tạo" } },
      },
    },
    "/api/v1/admin/ai/render-anh": {
      post: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "AI Render ảnh món ăn Studio 1:1 (1024×1024) và tự động đẩy lên Cloudinary",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["tenSanPham"],
                properties: {
                  tenSanPham: { type: "string", example: "Gà Rán Giòn Sốt Phô Mai" },
                  tenDanhMuc: { type: "string", example: "Gà sốt đậm vị" },
                  moTa: { type: "string", example: "Gà giòn rụm phủ sốt phô mai béo ngậy" },
                  yeuCauThem: { type: "string", example: "Đĩa gỗ ấm cúng, ánh sáng studio" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "URL ảnh 1:1 trên Cloudinary cùng kích thước & model đã dùng" } },
      },
    },
    "/api/v1/admin/ai/goi-y-voucher": {
      post: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "AI đề xuất chiến dịch mã giảm giá tối ưu theo số liệu cửa hàng",
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { mucTieu: { type: "string", example: "Kích cầu combo gà rán cuối tuần" } },
              },
            },
          },
        },
        responses: { 200: { description: "JSON voucher đề xuất" } },
      },
    },
    "/api/v1/admin/ai/so-lieu": {
      get: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "Lấy snapshot số liệu cửa hàng thời gian thực dùng cho Trợ lý AI",
        responses: { 200: { description: "Số liệu kinh doanh thời gian thực" } },
      },
    },
    "/api/v1/admin/ai/cau-hinh": {
      get: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "Lấy cấu hình Model AI đang áp dụng (Model chính, dự phòng, tạo ảnh)",
        responses: { 200: { description: "Thông tin cấu hình Model AI hiện tại" } },
      },
      put: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "Lưu và áp dụng nóng cấu hình Model AI mới lên MongoDB (không cần restart server)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["proxyModel"],
                properties: {
                  proxyModel: { type: "string", example: "ag/gemini-3-flash" },
                  proxyBackupModel: { type: "string", example: "ag/gemini-4-hydrogen-low" },
                  imageModel: { type: "string", example: "ag/gemini-3.1-flash-image" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Đã lưu và kích hoạt cấu hình AI mới tức thì" } },
      },
    },
    "/api/v1/admin/ai/models": {
      get: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "Lấy danh sách toàn bộ Model AI khả dụng trực tiếp từ máy chủ 9Router",
        responses: { 200: { description: "Danh sách model khả dụng" } },
      },
    },
    "/api/v1/admin/ai/kiem-tra-model": {
      post: {
        tags: ["9. Trợ lý AI & AI Studio"],
        summary: "Kiểm tra kết nối sống và đo tốc độ phản hồi (ms) của một Model AI bất kỳ",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["model"],
                properties: {
                  model: { type: "string", example: "ag/gemini-4-hydrogen-low" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Kết quả kiểm tra hoạt động và thời gian phản hồi" } },
      },
    },

    // =========================================================================
    // 10. BOT TELEGRAM QUẢN TRỊ & THÔNG BÁO ĐƠN HÀNG
    // =========================================================================
    "/api/v1/admin/telegram/trang-thai": {
      get: {
        tags: ["10. Bot Telegram Quản trị"],
        summary: "Kiểm tra trạng thái kết nối Bot Telegram (Token, Chat ID, Polling)",
        responses: { 200: { description: "Trạng thái cấu hình và kết nối Bot Telegram hiện tại" } },
      },
    },
    "/api/v1/admin/telegram/test": {
      post: {
        tags: ["10. Bot Telegram Quản trị"],
        summary: "Gửi tin nhắn thử nghiệm tới nhóm/tài khoản Telegram Admin",
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  noiDung: { type: "string", example: "Kiểm tra kết nối Bot Telegram Gà Rán ChipChip!" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Đã gửi tin nhắn thử nghiệm thành công" },
          400: { description: "Thiếu cấu hình TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID hoặc gửi thất bại" },
        },
      },
    },

    // =========================================================================
    // 11. API KHÁCH HÀNG (CLIENT)
    // =========================================================================
    "/san-pham/api/ton-kho": {
      get: {
        tags: ["11. API Khách hàng (Client)"],
        security: [],
        summary: "Lấy tồn kho thời gian thực theo danh sách ID sản phẩm (đồng bộ Giỏ hàng)",
        parameters: [
          {
            name: "ids",
            in: "query",
            required: true,
            schema: { type: "string" },
            description: "Danh sách ObjectId món ăn cách nhau bởi dấu phẩy",
          },
        ],
        responses: { 200: { description: "Map { productId: soLuongTon }" } },
      },
    },
    "/tai-khoan/so-dia-chi": {
      post: {
        tags: ["11. API Khách hàng (Client)"],
        summary: "Thêm địa chỉ giao hàng mới (3 cấp hành chính VN) vào Sổ địa chỉ",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["hoTen", "soDienThoai", "tinhThanhTen", "quanHuyenTen", "phuongXaTen", "diaChiChiTiet"],
                properties: {
                  hoTen: { type: "string", example: "Nguyễn Văn A" },
                  soDienThoai: { type: "string", example: "0912345678" },
                  tinhThanhCode: { type: "string", example: "79" },
                  tinhThanhTen: { type: "string", example: "Thành phố Hồ Chí Minh" },
                  quanHuyenCode: { type: "string", example: "760" },
                  quanHuyenTen: { type: "string", example: "Quận 1" },
                  phuongXaCode: { type: "string", example: "26734" },
                  phuongXaTen: { type: "string", example: "Phường Bến Nghé" },
                  diaChiChiTiet: { type: "string", example: "123 Lê Lợi" },
                  macDinh: { type: "boolean", example: true },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Lưu địa chỉ vào Sổ địa chỉ thành công" } },
      },
    },
    "/thanh-toan/ap-dung-ma": {
      post: {
        tags: ["11. API Khách hàng (Client)"],
        summary: "Kiểm tra hợp lệ & tính số tiền giảm của mã Voucher",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["maCode", "tongTienMon"],
                properties: {
                  maCode: { type: "string", example: "CHIPCHIPHE" },
                  tongTienMon: { type: "number", example: 150000 },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Trả về hopLe, maCode, tienGiam" } },
      },
    },
    "/thanh-toan/kiem-tra/{maDonHang}": {
      get: {
        tags: ["11. API Khách hàng (Client)"],
        summary: "Polling kiểm tra tự động giao dịch chuyển khoản VietQR qua SePay",
        parameters: [
          {
            name: "maDonHang",
            in: "path",
            required: true,
            schema: { type: "string" },
            example: "CC-261215-1234",
          },
        ],
        responses: { 200: { description: "Trả về { daThanhToan: true/false, maDonHang }" } },
      },
    },
  },
};

module.exports = swaggerSpec;
