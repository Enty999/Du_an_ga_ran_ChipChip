/**
 * ============================================================================
 * SERVICE UPLOAD HÌNH ẢNH (CLOUDINARY + LOCAL FALLBACK) - CHIPCHIP
 * ============================================================================
 * Luồng hoạt động:
 *   1. Nhận chuỗi ảnh Base64 đã nén nhẹ từ trình duyệt (tối đa 5MB, chuẩn WebP/JPG/PNG/GIF).
 *   2. Nếu có đủ biến môi trường `CLOUDINARY_*` -> ký SHA-1 và đẩy thẳng lên Cloudinary.
 *   3. Nếu chưa cấu hình Cloudinary -> tự lưu vào `src/public/uploads/<thuMuc>/` và trả URL tĩnh.
 *   4. Hàm `layDanhSachAnhMau()` quét thư mục `src/public/images/trang-chu` làm kho ảnh mẫu chọn nhanh.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { taoSlug } = require("../utils/dinh-dang.util");

const THU_MUC_UPLOAD_GOC = path.join(__dirname, "../public/uploads");
const DANH_SACH_THU_MUC_HOP_LE = ["san-pham", "san-pham-ai", "danh-muc", "nguoi-dung", "chung"];

class UploadAnhService {
  /**
   * Tải ảnh lên từ chuỗi Base64 đã được nén ở Client
   * - Nếu cấu hình CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET -> đẩy thẳng lên Cloudinary
   * - Ngược lại -> lưu file ảnh đã nén vào src/public/uploads/<thuMuc>/ và trả về đường dẫn tĩnh
   */
  async taiAnhLen({ duLieuBase64, tenFile = "hinh-anh", thuMuc = "san-pham" }) {
    if (!duLieuBase64 || typeof duLieuBase64 !== "string") {
      throw new Error("Không tìm thấy dữ liệu hình ảnh tải lên!");
    }

    const match = duLieuBase64.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
    if (!match) {
      throw new Error("Định dạng ảnh không hợp lệ! Chỉ chấp nhận PNG, JPG, WEBP, GIF.");
    }

    const dinhDang = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
    const chuoiBase64 = match[2];
    const buffer = Buffer.from(chuoiBase64, "base64");

    // Giới hạn kích thước tối đa sau nén là 5MB
    if (buffer.length > 5 * 1024 * 1024) {
      throw new Error("Dung lượng ảnh vượt quá 5MB! Vui lòng chọn ảnh nhẹ hơn.");
    }

    const thuMucChuan = DANH_SACH_THU_MUC_HOP_LE.includes(thuMuc) ? thuMuc : "san-pham";
    const tenGoc = path.parse(tenFile).name || "chipchip";
    const tenSach = taoSlug(tenGoc) || "hinh-anh";
    const maNgauNhien = `${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    // 1. Ưu tiên tải lên Cloudinary nếu đã cấu hình biến môi trường
    if (
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
    ) {
      const thuMucGocCloud = (process.env.CLOUDINARY_FOLDER || "chipchip")
        .trim()
        .replace(/^\/+|\/+$/g, "");
      return await this.taiLenCloudinary({
        duLieuBase64,
        publicId: `${tenSach}-${maNgauNhien}`,
        folder: `${thuMucGocCloud}/${thuMucChuan}`,
      });
    }

    // 2. Lưu vào thư mục tĩnh src/public/uploads/<thuMucChuan>
    const duongDanThuMuc = path.join(THU_MUC_UPLOAD_GOC, thuMucChuan);
    if (!fs.existsSync(duongDanThuMuc)) {
      fs.mkdirSync(duongDanThuMuc, { recursive: true });
    }

    const tenFileLuu = `${tenSach}-${maNgauNhien}.${dinhDang}`;
    const duongDanFile = path.join(duongDanThuMuc, tenFileLuu);

    await fs.promises.writeFile(duongDanFile, buffer);

    return {
      url: `/uploads/${thuMucChuan}/${tenFileLuu}`,
      nguon: "local",
      kichThuoc: buffer.length,
      dinhDang,
    };
  }

  /**
   * Đẩy ảnh trực tiếp lên Cloudinary qua HTTPS REST API (Không cần cài thêm thư viện nặng)
   */
  async taiLenCloudinary({ duLieuBase64, publicId, folder }) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const timestamp = Math.floor(Date.now() / 1000);

    // Tạo chữ ký xác thực SHA-1 theo chuẩn Cloudinary (kèm asset_folder để hiển thị đúng cây thư mục trên Media Library mới)
    const chuoiKy = `asset_folder=${folder}&folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash("sha1").update(chuoiKy).digest("hex");

    const formData = new URLSearchParams();
    formData.append("file", duLieuBase64);
    formData.append("api_key", apiKey);
    formData.append("timestamp", String(timestamp));
    formData.append("asset_folder", folder);
    formData.append("folder", folder);
    formData.append("public_id", publicId);
    formData.append("signature", signature);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(20000),
    });

    const ketQua = await response.json();
    if (!response.ok || !ketQua.secure_url) {
      throw new Error(ketQua.error?.message || "Lỗi khi tải ảnh lên Cloudinary!");
    }

    return {
      url: ketQua.secure_url,
      publicId: ketQua.public_id,
      nguon: "cloudinary",
      kichThuoc: ketQua.bytes,
      dinhDang: ketQua.format,
    };
  }

  /**
   * Lấy danh sách ảnh mẫu có sẵn trong kho thực đơn để Admin có thể chọn nhanh
   */
  layDanhSachAnhMau() {
    const thuMucAnh = path.join(__dirname, "../public/images/trang-chu");
    if (!fs.existsSync(thuMucAnh)) return [];

    return fs
      .readdirSync(thuMucAnh)
      .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f))
      .sort()
      .map((f) => `/images/trang-chu/${f}`);
  }
}

module.exports = new UploadAnhService();
