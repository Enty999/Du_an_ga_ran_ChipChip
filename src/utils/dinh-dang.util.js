// Utility định dạng dữ liệu và xử lý múi giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7) cho toàn bộ website và trang quản trị ChipChip
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Lấy thông tin năm/tháng/ngày/giờ/phút theo múi giờ Việt Nam (UTC+7), độc lập múi giờ OS/Server
 */
const layThongTinNgayVN = (ngay = new Date()) => {
  const d = new Date(ngay);
  if (isNaN(d.getTime())) return null;
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  return {
    nam: vn.getUTCFullYear(),
    thang: vn.getUTCMonth() + 1,
    ngay: vn.getUTCDate(),
    gio: vn.getUTCHours(),
    phut: vn.getUTCMinutes(),
  };
};

/**
 * Lấy mốc đầu ngày (00:00:00.000+07:00) theo múi giờ Việt Nam, có thể dịch +/- lechNgay ngày
 */
const layDauNgayVN = (ngay = new Date(), lechNgay = 0) => {
  const d = new Date(ngay);
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  const utcStart = Date.UTC(
    vn.getUTCFullYear(),
    vn.getUTCMonth(),
    vn.getUTCDate() + Number(lechNgay || 0),
    0,
    0,
    0,
    0
  );
  return new Date(utcStart - VN_OFFSET_MS);
};

/**
 * Lấy mốc cuối ngày (23:59:59.999+07:00) theo múi giờ Việt Nam
 */
const layCuoiNgayVN = (ngay = new Date(), lechNgay = 0) => {
  const dauNgayTiep = layDauNgayVN(ngay, Number(lechNgay || 0) + 1);
  return new Date(dauNgayTiep.getTime() - 1);
};

/**
 * Lấy mốc đầu tháng (ngày 1 lúc 00:00:00.000+07:00) theo múi giờ Việt Nam
 */
const layDauThangVN = (ngay = new Date()) => {
  const d = new Date(ngay);
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  return new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), 1, 0, 0, 0, 0) - VN_OFFSET_MS);
};

/**
 * Lấy mốc đầu năm (01/01 lúc 00:00:00.000+07:00) theo múi giờ Việt Nam
 */
const layDauNamVN = (ngay = new Date()) => {
  const d = new Date(ngay);
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  return new Date(Date.UTC(vn.getUTCFullYear(), 0, 1, 0, 0, 0, 0) - VN_OFFSET_MS);
};

/**
 * Parse chuỗi ngày YYYY-MM-DD (từ input type="date") theo đúng múi giờ Việt Nam (+07:00)
 * - laCuoiNgay = false -> 00:00:00.000+07:00
 * - laCuoiNgay = true  -> 23:59:59.999+07:00
 */
const parseNgayVN = (giaTri, laCuoiNgay = false) => {
  if (!giaTri) return null;
  if (giaTri instanceof Date) return isNaN(giaTri.getTime()) ? null : giaTri;
  const str = String(giaTri).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const gio = laCuoiNgay ? "23:59:59.999" : "00:00:00.000";
    const parsed = new Date(`${str}T${gio}+07:00`);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Định dạng số thành chuỗi tiền tệ Việt Nam (VNĐ)
 * Ví dụ: 45000 -> "45.000đ"
 */
const dinhDangTien = (soTien) => {
  if (soTien === undefined || soTien === null || isNaN(soTien)) return "0đ";
  return new Intl.NumberFormat("vi-VN").format(Number(soTien)) + "đ";
};

/**
 * Định dạng ngày giờ chuẩn Việt Nam (DD/MM/YYYY hoặc DD/MM/YYYY HH:mm) theo múi giờ UTC+7
 */
const dinhDangNgay = (ngay, baoGomGio = true) => {
  if (!ngay) return "";
  const tt = layThongTinNgayVN(ngay);
  if (!tt) return "";

  const ngayStr = String(tt.ngay).padStart(2, "0");
  const thangStr = String(tt.thang).padStart(2, "0");
  const namStr = tt.nam;

  if (!baoGomGio) {
    return `${ngayStr}/${thangStr}/${namStr}`;
  }

  const gioStr = String(tt.gio).padStart(2, "0");
  const phutStr = String(tt.phut).padStart(2, "0");

  return `${ngayStr}/${thangStr}/${namStr} ${gioStr}:${phutStr}`;
};

/**
 * Tạo slug chuẩn từ tiếng Việt có dấu
 * Ví dụ: "Gà Sốt Cay Ngọt Seoul 123" -> "ga-sot-cay-ngot-seoul-123"
 */
const taoSlug = (chuoi) => {
  if (!chuoi) return "";
  let str = chuoi.toString().toLowerCase().trim();

  // Đổi ký tự có dấu thành không dấu
  str = str
    .replace(/[áàảãạăắằẳẵặâấầẩẫậ]/g, "a")
    .replace(/[éèẻẽẹêếềểễệ]/g, "e")
    .replace(/[íìỉĩị]/g, "i")
    .replace(/[óòỏõọôốồổỗộơớờởỡợ]/g, "o")
    .replace(/[úùủũụưứừửữự]/g, "u")
    .replace(/[ýỳỷỹỵ]/g, "y")
    .replace(/đ/g, "d");

  // Xóa ký tự đặc biệt, thay khoảng trắng bằng gạch nối
  str = str
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

  return str;
};

/**
 * Sinh mã đơn hàng ngẫu nhiên duy nhất theo ngày Việt Nam (UTC+7)
 * Ví dụ: CC-261013-8921
 */
const taoMaDonHang = () => {
  const tt = layThongTinNgayVN(new Date());
  const nam = String(tt.nam).slice(-2);
  const thang = String(tt.thang).padStart(2, "0");
  const ngay = String(tt.ngay).padStart(2, "0");
  const ngauNhien = Math.floor(1000 + Math.random() * 9000);
  return `CC-${nam}${thang}${ngay}-${ngauNhien}`;
};

module.exports = {
  VN_OFFSET_MS,
  layThongTinNgayVN,
  layDauNgayVN,
  layCuoiNgayVN,
  layDauThangVN,
  layDauNamVN,
  parseNgayVN,
  dinhDangTien,
  dinhDangNgay,
  taoSlug,
  taoMaDonHang,
};
